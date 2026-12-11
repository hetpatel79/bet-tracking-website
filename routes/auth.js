import jwt from "jsonwebtoken";
import bcryptjs from "bcryptjs";
import { createHash } from "crypto";
import db from "../db.js";
import { SECURITY_QUESTIONS, normalizeAnswer, MIN_ANSWER_LENGTH } from "../shared/securityQuestions.js";

const JWT_SECRET = process.env.JWT_SECRET || "betvault-secret-2026";
const MAX_ATTEMPTS = 3;
const LOCK_MS = 24 * 60 * 60 * 1000;
const MIN_PASSWORD = 4;
const QUESTION_IDS = SECURITY_QUESTIONS.map((q) => q.id);

// tv ties a login to the account's tokenVersion, so raising it signs out every device at once
function generateToken(user) {
  return jwt.sign({ id: user.id, username: user.username, tv: user.tokenVersion || 0 }, JWT_SECRET, { expiresIn: "90d" });
}

const publicUser = (user, bets = []) => ({ id: user.id, username: user.username, email: user.email, walletBalance: user.walletBalance, bets });

const lockedReply = (res, until) =>
  res.status(423).json({ message: "This account is locked for 24 hours because the password and security answer attempts are all used up.", locked: true, lockedUntil: until });

// Clears a lock that has run out; returns the user as it stands now
async function refreshLock(user) {
  if (user.lockedUntil && user.lockedUntil <= new Date()) {
    return db.prisma.user.update({ where: { id: user.id }, data: { lockedUntil: null, failedLogins: 0, failedAnswers: 0 } });
  }
  return user;
}

const isLocked = (user) => Boolean(user.lockedUntil && user.lockedUntil > new Date());

// Wrong passwords and wrong security answers have 3 tries each. When both are used up, the account
// is locked for 24 hours and every device is signed out.
async function registerFailure(user, kind) {
  const field = kind === "answer" ? "failedAnswers" : "failedLogins";
  const after = await db.prisma.user.update({ where: { id: user.id }, data: { [field]: { increment: 1 } } });
  const passwordsLeft = Math.max(0, MAX_ATTEMPTS - (after.failedLogins || 0));
  const answersLeft = Math.max(0, MAX_ATTEMPTS - (after.failedAnswers || 0));
  if (passwordsLeft === 0 && answersLeft === 0) {
    const lockedUntil = new Date(Date.now() + LOCK_MS);
    await db.prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, failedAnswers: 0, lockedUntil, tokenVersion: { increment: 1 } } });
    return { locked: true, lockedUntil };
  }
  return { locked: false, attemptsLeft: kind === "answer" ? answersLeft : passwordsLeft, passwordsLeft, answersLeft };
}

const passwordsUsedUp = (user) => (user.failedLogins || 0) >= MAX_ATTEMPTS;
const answersUsedUp = (user) => (user.failedAnswers || 0) >= MAX_ATTEMPTS;

const PASSWORD_BLOCKED = "You have used all 3 password attempts. Use Forgot password and answer a security question. If those attempts are used up too, the account is locked for 24 hours.";
const ANSWERS_BLOCKED = "You have used all 3 security answer attempts. Sign in with your password instead. If the password attempts are used up too, the account is locked for 24 hours.";

const attemptsText = (n, what = "password") => `${n} ${what} ${n === 1 ? "attempt" : "attempts"} left.`;
export const login = async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ message: "username and password required" });

    let user = await db.prisma.user.findUnique({ where: { username }, include: { bets: true } });
    if (!user) return res.status(401).json({ message: "Invalid username or password", canReset: true });

    user = { ...user, ...(await refreshLock(user)) };
    if (isLocked(user)) return lockedReply(res, user.lockedUntil);

    // Password tries are used up: only a security answer can get the user back in, and only to reset the password
    if (passwordsUsedUp(user)) return res.status(403).json({ message: PASSWORD_BLOCKED, passwordBlocked: true, canReset: true });

    const match = await bcryptjs.compare(password, user.passwordHash);
    if (!match) {
      const result = await registerFailure(user, "password");
      if (result.locked) return lockedReply(res, result.lockedUntil);
      if (result.attemptsLeft === 0) return res.status(403).json({ message: PASSWORD_BLOCKED, passwordBlocked: true, canReset: true });
      return res.status(401).json({ message: `Wrong password. ${attemptsText(result.attemptsLeft)}`, attemptsLeft: result.attemptsLeft, canReset: true });
    }

    if (user.failedLogins || user.failedAnswers) await db.prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, failedAnswers: 0 } });
    res.json({ token: generateToken(user), user: publicUser(user, user.bets || []) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};

// Three different questions, each with an answer of a few letters at least
function cleanQuestions(list) {
  if (!Array.isArray(list) || list.length !== 3) return null;
  const ids = new Set();
  const out = [];
  for (const item of list) {
    const id = item && item.id;
    const answer = normalizeAnswer(item && item.answer);
    if (!QUESTION_IDS.includes(id) || ids.has(id) || answer.length < MIN_ANSWER_LENGTH || answer.length > 100) return null;
    ids.add(id);
    out.push({ id, answer });
  }
  return out;
}

export const signup = async (req, res) => {
  try {
    const { username, email, password, securityQuestions } = req.body;
    if (!username || !email || !password) return res.status(400).json({ message: "username, email, password required" });
    if (String(password).length < MIN_PASSWORD) return res.status(400).json({ message: `Password must be at least ${MIN_PASSWORD} characters` });
    const questions = cleanQuestions(securityQuestions);
    if (!questions) return res.status(400).json({ message: "Choose 3 different security questions and answer each one" });

    const existingUser = await db.prisma.user.findFirst({ where: { OR: [{ username }, { email }] } });
    if (existingUser) {
      if (existingUser.username === username) return res.status(409).json({ message: "Username already exists" });
      return res.status(409).json({ message: "Email already exists" });
    }

    const hashed = await bcryptjs.hash(password, 10);
    const stored = await Promise.all(questions.map(async (q) => ({ id: q.id, hash: await bcryptjs.hash(q.answer, 10) })));

    const newUser = await db.prisma.user.create({
      data: { username, email, passwordHash: hashed, walletBalance: 10000, securityQuestions: stored },
    });

    res.status(201).json({ token: generateToken(newUser), user: publicUser(newUser) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};

// Unknown names get believable questions too, so this cannot be used to find out who has an account
function fakeQuestionIds(username) {
  const digest = createHash("sha256").update(String(username)).digest();
  const pool = [...QUESTION_IDS];
  const out = [];
  for (let i = 0; i < 3; i++) out.push(pool.splice(digest[i] % pool.length, 1)[0]);
  return out;
}

export const forgotQuestions = async (req, res) => {
  try {
    const { username } = req.body;
    if (!username) return res.status(400).json({ message: "username required" });
    let user = await db.prisma.user.findUnique({ where: { username } });
    if (user) {
      user = await refreshLock(user);
      if (isLocked(user)) return lockedReply(res, user.lockedUntil);
    }
    const ids = user && Array.isArray(user.securityQuestions) && user.securityQuestions.length ? user.securityQuestions.map((q) => q.id) : fakeQuestionIds(username);
    res.json({ questions: ids });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { username, questionId, answer, newPassword } = req.body;
    if (!username || !questionId || !answer || !newPassword) return res.status(400).json({ message: "All fields are required" });
    if (String(newPassword).length < MIN_PASSWORD) return res.status(400).json({ message: `Password must be at least ${MIN_PASSWORD} characters` });

    let user = await db.prisma.user.findUnique({ where: { username } });
    const wrong = () => res.status(401).json({ message: "That answer is not correct." });
    if (!user) return wrong();

    user = await refreshLock(user);
    if (isLocked(user)) return lockedReply(res, user.lockedUntil);

    const saved = Array.isArray(user.securityQuestions) ? user.securityQuestions.find((q) => q.id === questionId) : null;
    if (!saved) return wrong();

    if (answersUsedUp(user)) return res.status(403).json({ message: ANSWERS_BLOCKED, answersBlocked: true });

    const ok = await bcryptjs.compare(normalizeAnswer(answer), saved.hash);
    if (!ok) {
      const result = await registerFailure(user, "answer");
      if (result.locked) return lockedReply(res, result.lockedUntil);
      if (result.attemptsLeft === 0) return res.status(403).json({ message: ANSWERS_BLOCKED, answersBlocked: true });
      return res.status(401).json({ message: `That answer is not correct. ${attemptsText(result.attemptsLeft, "answer")}`, attemptsLeft: result.attemptsLeft });
    }

    // A correct answer sets the new password and signs the account out everywhere
    await db.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcryptjs.hash(newPassword, 10), failedLogins: 0, failedAnswers: 0, lockedUntil: null, tokenVersion: { increment: 1 } },
    });
    res.json({ message: "Password changed. Please sign in with your new password." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};

// Signed-in user changes the password by typing the current one. Wrong tries count toward the same 3-strike lock.
export const changePassword = async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    if (!oldPassword || !newPassword) return res.status(400).json({ message: "Old and new password are required" });
    if (String(newPassword).length < MIN_PASSWORD) return res.status(400).json({ message: `Password must be at least ${MIN_PASSWORD} characters` });

    let user = await refreshLock(req.user);
    if (isLocked(user)) return lockedReply(res, user.lockedUntil);

    if (passwordsUsedUp(user)) return res.status(403).json({ message: PASSWORD_BLOCKED, passwordBlocked: true });

    const ok = await bcryptjs.compare(String(oldPassword), user.passwordHash);
    if (!ok) {
      const result = await registerFailure(user, "password");
      if (result.locked) return lockedReply(res, result.lockedUntil);
      if (result.attemptsLeft === 0) return res.status(403).json({ message: PASSWORD_BLOCKED, passwordBlocked: true });
      return res.status(401).json({ message: `Old password is wrong. ${attemptsText(result.attemptsLeft)}`, attemptsLeft: result.attemptsLeft, wrongOld: true });
    }

    await db.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcryptjs.hash(newPassword, 10), failedLogins: 0, failedAnswers: 0, lockedUntil: null, tokenVersion: { increment: 1 } },
    });
    res.json({ message: "Password changed. Please sign in with your new password." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};

// Signed-in user replaces the 3 security questions by typing the login password.
// 3 wrong passwords here block only this action for 24 hours. The user stays signed in.
export const changeSecurityQuestions = async (req, res) => {
  try {
    const { password, securityQuestions } = req.body;
    if (!password) return res.status(400).json({ message: "Enter your password" });
    const cleaned = cleanQuestions(securityQuestions);
    if (!cleaned) return res.status(400).json({ message: "Choose 3 different questions and answer each (at least 2 characters)" });

    const user = req.user;
    if (user.questionEditBlockedUntil && user.questionEditBlockedUntil > new Date()) {
      return res.status(429).json({
        message: "Too many wrong passwords. You can change your security questions again after 24 hours.",
        blocked: true,
        blockedUntil: user.questionEditBlockedUntil,
      });
    }

    // Not 401, so the app does not treat it as an ended session
    const ok = await bcryptjs.compare(String(password), user.passwordHash);
    if (!ok) {
      const after = await db.prisma.user.update({ where: { id: user.id }, data: { questionEditFails: { increment: 1 } } });
      if (after.questionEditFails >= MAX_ATTEMPTS) {
        const blockedUntil = new Date(Date.now() + LOCK_MS);
        await db.prisma.user.update({ where: { id: user.id }, data: { questionEditFails: 0, questionEditBlockedUntil: blockedUntil } });
        return res.status(429).json({
          message: "Too many wrong passwords. You can change your security questions again after 24 hours.",
          blocked: true,
          blockedUntil,
        });
      }
      const left = MAX_ATTEMPTS - after.questionEditFails;
      return res.status(403).json({ message: `Wrong password. ${left} ${left === 1 ? "attempt" : "attempts"} left to change security questions.`, attemptsLeft: left });
    }

    const stored = [];
    for (const q of cleaned) stored.push({ id: q.id, hash: await bcryptjs.hash(q.answer, 10) });
    await db.prisma.user.update({
      where: { id: user.id },
      data: { securityQuestions: stored, questionEditFails: 0, questionEditBlockedUntil: null },
    });
    res.json({ message: "Security questions updated." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};
