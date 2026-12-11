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
  res.status(423).json({ message: "This account is locked for 24 hours after too many wrong attempts. Please try again later.", locked: true, lockedUntil: until });

// Clears a lock that has run out; returns the user as it stands now
async function refreshLock(user) {
  if (user.lockedUntil && user.lockedUntil <= new Date()) {
    return db.prisma.user.update({ where: { id: user.id }, data: { lockedUntil: null, failedLogins: 0 } });
  }
  return user;
}

const isLocked = (user) => Boolean(user.lockedUntil && user.lockedUntil > new Date());

// Counts one wrong password or wrong answer. The third in a row locks the account for 24 hours and signs out all devices.
async function registerFailure(user) {
  const after = await db.prisma.user.update({ where: { id: user.id }, data: { failedLogins: { increment: 1 } } });
  if (after.failedLogins >= MAX_ATTEMPTS) {
    const lockedUntil = new Date(Date.now() + LOCK_MS);
    await db.prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil, tokenVersion: { increment: 1 } } });
    return { locked: true, lockedUntil };
  }
  return { locked: false, attemptsLeft: MAX_ATTEMPTS - after.failedLogins };
}

const attemptsText = (n) => `${n} ${n === 1 ? "attempt" : "attempts"} left before the account is locked for 24 hours.`;

export const login = async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ message: "username and password required" });

    let user = await db.prisma.user.findUnique({ where: { username }, include: { bets: true } });
    if (!user) return res.status(401).json({ message: "Invalid username or password", canReset: true });

    user = { ...user, ...(await refreshLock(user)) };
    if (isLocked(user)) return lockedReply(res, user.lockedUntil);

    const match = await bcryptjs.compare(password, user.passwordHash);
    if (!match) {
      const result = await registerFailure(user);
      if (result.locked) return lockedReply(res, result.lockedUntil);
      return res.status(401).json({ message: `Wrong password. ${attemptsText(result.attemptsLeft)}`, attemptsLeft: result.attemptsLeft, canReset: true });
    }

    if (user.failedLogins) await db.prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0 } });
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

    const ok = await bcryptjs.compare(normalizeAnswer(answer), saved.hash);
    if (!ok) {
      const result = await registerFailure(user);
      if (result.locked) return lockedReply(res, result.lockedUntil);
      return res.status(401).json({ message: `That answer is not correct. ${attemptsText(result.attemptsLeft)}`, attemptsLeft: result.attemptsLeft });
    }

    // A correct answer sets the new password and signs the account out everywhere
    await db.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcryptjs.hash(newPassword, 10), failedLogins: 0, lockedUntil: null, tokenVersion: { increment: 1 } },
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

    const ok = await bcryptjs.compare(String(oldPassword), user.passwordHash);
    if (!ok) {
      const result = await registerFailure(user);
      if (result.locked) return lockedReply(res, result.lockedUntil);
      return res.status(401).json({ message: `Old password is wrong. ${attemptsText(result.attemptsLeft)}`, attemptsLeft: result.attemptsLeft, wrongOld: true });
    }

    await db.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcryptjs.hash(newPassword, 10), failedLogins: 0, lockedUntil: null, tokenVersion: { increment: 1 } },
    });
    res.json({ message: "Password changed. Please sign in with your new password." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};
