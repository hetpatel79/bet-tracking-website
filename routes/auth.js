import jwt from "jsonwebtoken";
import bcryptjs from "bcryptjs";
import { createHash } from "crypto";
import db from "../db.js";
import { JWT_SECRET } from "../config.js";
import { SECURITY_QUESTIONS, normalizeAnswer, MIN_ANSWER_LENGTH } from "../shared/securityQuestions.js";

const MAX_ATTEMPTS = 3;
const BLOCK_MS = 24 * 60 * 60 * 1000; // one kind of attempt used up: it comes back after 24 hours
const LOCK_MS = 48 * 60 * 60 * 1000; // password AND answer attempts both used up: account locked for 48 hours
const MIN_PASSWORD = 4;
const QUESTION_IDS = SECURITY_QUESTIONS.map((q) => q.id);

// tv ties a login to the account's tokenVersion, so raising it signs out every device at once
function generateToken(user) {
  return jwt.sign({ id: user.id, username: user.username, tv: user.tokenVersion || 0 }, JWT_SECRET, { expiresIn: "90d" });
}

const publicUser = (user, bets = []) => ({ id: user.id, username: user.username, email: user.email, walletBalance: user.walletBalance, bets });

const inFuture = (d) => Boolean(d && new Date(d) > new Date());

const lockedReply = (res, until) =>
  res.status(423).json({
    message: "This account is locked for 48 hours because all password and security answer attempts are used up.",
    locked: true,
    lockedUntil: until,
  });

const PASSWORD_BLOCKED = "You used all 3 password attempts. Use Forgot password and answer a security question, or try the password again after 24 hours.";
const ANSWERS_BLOCKED = "You used all 3 security answer attempts. Sign in with your password, or try the answers again after 24 hours.";

const attemptsText = (n, what = "password") => `${n} ${what} ${n === 1 ? "attempt" : "attempts"} left.`;

// Finds an account by username or email
async function findAccount(identifier, withBets = false) {
  const id = String(identifier || "").trim();
  if (!id) return null;
  return db.prisma.user.findFirst({
    where: { OR: [{ username: id }, { email: id }, { email: id.toLowerCase() }] },
    ...(withBets ? { include: { bets: true } } : {}),
  });
}

// Clears locks and blocks whose time is up, so the attempts come back
async function settle(user) {
  const now = new Date();
  const data = {};
  if (user.lockedUntil && new Date(user.lockedUntil) <= now) {
    Object.assign(data, { lockedUntil: null, failedLogins: 0, failedAnswers: 0, passwordBlockedUntil: null, answerBlockedUntil: null });
  }
  if (user.passwordBlockedUntil && new Date(user.passwordBlockedUntil) <= now) Object.assign(data, { passwordBlockedUntil: null, failedLogins: 0 });
  if (user.answerBlockedUntil && new Date(user.answerBlockedUntil) <= now) Object.assign(data, { answerBlockedUntil: null, failedAnswers: 0 });
  if (!Object.keys(data).length) return user;
  return { ...user, ...(await db.prisma.user.update({ where: { id: user.id }, data })) };
}

// Counts one wrong password or wrong security answer (3 tries each).
// When one kind is used up it is blocked for 24 hours. When both are blocked together the account locks for 48 hours
// and every device is signed out.
async function registerFailure(user, kind) {
  const countField = kind === "answer" ? "failedAnswers" : "failedLogins";
  const untilField = kind === "answer" ? "answerBlockedUntil" : "passwordBlockedUntil";
  const otherUntilField = kind === "answer" ? "passwordBlockedUntil" : "answerBlockedUntil";
  const after = await db.prisma.user.update({ where: { id: user.id }, data: { [countField]: { increment: 1 } } });
  if ((after[countField] || 0) < MAX_ATTEMPTS) return { attemptsLeft: MAX_ATTEMPTS - after[countField] };

  if (inFuture(after[otherUntilField])) {
    const lockedUntil = new Date(Date.now() + LOCK_MS);
    await db.prisma.user.update({
      where: { id: user.id },
      data: { failedLogins: 0, failedAnswers: 0, passwordBlockedUntil: null, answerBlockedUntil: null, lockedUntil, tokenVersion: { increment: 1 } },
    });
    return { locked: true, lockedUntil };
  }
  const blockedUntil = new Date(Date.now() + BLOCK_MS);
  await db.prisma.user.update({ where: { id: user.id }, data: { [countField]: 0, [untilField]: blockedUntil } });
  return { blocked: true, blockedUntil };
}

export const login = async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ message: "username or email, and password required" });

    let user = await findAccount(username, true);
    if (!user) return res.status(401).json({ message: "Invalid username or password", canReset: true });

    user = await settle(user);
    if (inFuture(user.lockedUntil)) return lockedReply(res, user.lockedUntil);

    // Password tries are used up: only a security answer can get the user back in, and only to reset the password
    const blocked = () => res.status(403).json({ message: PASSWORD_BLOCKED, passwordBlocked: true, canReset: true, blockedUntil: user.passwordBlockedUntil });
    if (inFuture(user.passwordBlockedUntil)) return blocked();

    const match = await bcryptjs.compare(password, user.passwordHash);
    if (!match) {
      const result = await registerFailure(user, "password");
      if (result.locked) return lockedReply(res, result.lockedUntil);
      if (result.blocked) {
        user.passwordBlockedUntil = result.blockedUntil;
        return blocked();
      }
      return res.status(401).json({ message: `Wrong password. ${attemptsText(result.attemptsLeft)}`, attemptsLeft: result.attemptsLeft, canReset: true });
    }

    if (user.failedLogins || user.failedAnswers || user.answerBlockedUntil) {
      await db.prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, failedAnswers: 0, answerBlockedUntil: null } });
    }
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
    const { username, password, securityQuestions } = req.body;
    const email = String(req.body.email || "").trim().toLowerCase(); // stored lower-case so email login ignores case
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
    if (!username) return res.status(400).json({ message: "username or email required" });
    let user = await findAccount(username);
    if (user) {
      user = await settle(user);
      if (inFuture(user.lockedUntil)) return lockedReply(res, user.lockedUntil);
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

    let user = await findAccount(username);
    const wrong = () => res.status(401).json({ message: "That answer is not correct." });
    if (!user) return wrong();

    user = await settle(user);
    if (inFuture(user.lockedUntil)) return lockedReply(res, user.lockedUntil);

    const saved = Array.isArray(user.securityQuestions) ? user.securityQuestions.find((q) => q.id === questionId) : null;
    if (!saved) return wrong();

    const blocked = () => res.status(403).json({ message: ANSWERS_BLOCKED, answersBlocked: true, blockedUntil: user.answerBlockedUntil });
    if (inFuture(user.answerBlockedUntil)) return blocked();

    const ok = await bcryptjs.compare(normalizeAnswer(answer), saved.hash);
    if (!ok) {
      const result = await registerFailure(user, "answer");
      if (result.locked) return lockedReply(res, result.lockedUntil);
      if (result.blocked) {
        user.answerBlockedUntil = result.blockedUntil;
        return blocked();
      }
      return res.status(401).json({ message: `That answer is not correct. ${attemptsText(result.attemptsLeft, "answer")}`, attemptsLeft: result.attemptsLeft });
    }

    // A correct answer sets the new password and signs the account out everywhere. It does not sign anyone in.
    await db.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcryptjs.hash(newPassword, 10),
        failedLogins: 0,
        failedAnswers: 0,
        passwordBlockedUntil: null,
        answerBlockedUntil: null,
        lockedUntil: null,
        tokenVersion: { increment: 1 },
      },
    });
    res.json({ message: "Password changed. Please sign in with your new password." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};

// Signed-in user changes the password with the old password OR a security answer.
// 3 wrong tries in total (either kind) block this for 24 hours. The user stays signed in.
// A successful change signs out every device.
export const changePassword = async (req, res) => {
  try {
    const { oldPassword, questionId, answer, newPassword } = req.body;
    if (!newPassword || (!oldPassword && !(questionId && answer))) return res.status(400).json({ message: "Enter your old password or answer a security question, and a new password" });
    if (String(newPassword).length < MIN_PASSWORD) return res.status(400).json({ message: `Password must be at least ${MIN_PASSWORD} characters` });

    let user = req.user;
    if (user.changeBlockedUntil && new Date(user.changeBlockedUntil) <= new Date()) {
      user = { ...user, ...(await db.prisma.user.update({ where: { id: user.id }, data: { changeBlockedUntil: null, changeFails: 0 } })) };
    }
    const blockedReply = (until) =>
      res.status(429).json({ message: "Too many wrong attempts. You can change your password here again after 24 hours.", blocked: true, blockedUntil: until });
    if (inFuture(user.changeBlockedUntil)) return blockedReply(user.changeBlockedUntil);

    let ok = false;
    let what = "Old password is wrong.";
    if (oldPassword) {
      ok = await bcryptjs.compare(String(oldPassword), user.passwordHash);
    } else {
      what = "That answer is not correct.";
      const saved = Array.isArray(user.securityQuestions) ? user.securityQuestions.find((q) => q.id === questionId) : null;
      ok = Boolean(saved) && (await bcryptjs.compare(normalizeAnswer(answer), saved.hash));
    }

    // Wrong tries answer 403, not 401, so the app does not treat them as an ended session
    if (!ok) {
      const after = await db.prisma.user.update({ where: { id: user.id }, data: { changeFails: { increment: 1 } } });
      if (after.changeFails >= MAX_ATTEMPTS) {
        const blockedUntil = new Date(Date.now() + BLOCK_MS);
        await db.prisma.user.update({ where: { id: user.id }, data: { changeFails: 0, changeBlockedUntil: blockedUntil } });
        return blockedReply(blockedUntil);
      }
      const left = MAX_ATTEMPTS - after.changeFails;
      return res.status(403).json({ message: `${what} ${left} ${left === 1 ? "attempt" : "attempts"} left.`, attemptsLeft: left });
    }

    await db.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcryptjs.hash(newPassword, 10), changeFails: 0, changeBlockedUntil: null, tokenVersion: { increment: 1 } },
    });
    res.json({ message: "Password changed. Please sign in with your new password." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};

// Signed-in user picks a new username by typing the login password.
// Wrong passwords count with the security-questions ones: 3 wrong block both for 24 hours. The user stays signed in.
const USERNAME_RE = /^[A-Za-z0-9._-]{3,30}$/;
export const changeUsername = async (req, res) => {
  try {
    const username = String(req.body.username || "").trim();
    const { password } = req.body;
    if (!password) return res.status(400).json({ message: "Enter your password" });
    if (!USERNAME_RE.test(username)) return res.status(400).json({ message: "Username must be 3 to 30 letters, numbers, dots, dashes or underscores (no spaces or @)" });

    const user = req.user;
    if (user.username === username) return res.status(400).json({ message: "That is already your username" });
    if (user.questionEditBlockedUntil && user.questionEditBlockedUntil > new Date()) {
      return res.status(429).json({ message: "Too many wrong passwords. You can change your username again after 24 hours.", blocked: true, blockedUntil: user.questionEditBlockedUntil });
    }

    // Not 401, so the app does not treat it as an ended session
    const ok = await bcryptjs.compare(String(password), user.passwordHash);
    if (!ok) {
      const after = await db.prisma.user.update({ where: { id: user.id }, data: { questionEditFails: { increment: 1 } } });
      if (after.questionEditFails >= MAX_ATTEMPTS) {
        const blockedUntil = new Date(Date.now() + LOCK_MS);
        await db.prisma.user.update({ where: { id: user.id }, data: { questionEditFails: 0, questionEditBlockedUntil: blockedUntil } });
        return res.status(429).json({ message: "Too many wrong passwords. You can change your username again after 24 hours.", blocked: true, blockedUntil });
      }
      const left = MAX_ATTEMPTS - after.questionEditFails;
      return res.status(403).json({ message: `Wrong password. ${left} ${left === 1 ? "attempt" : "attempts"} left.`, attemptsLeft: left });
    }

    // Login accepts a username or an email, so a new name must not match anyone's username (any letter case) or email
    const taken = await db.prisma.user.findFirst({
      where: { id: { not: user.id }, OR: [{ username: { equals: username, mode: "insensitive" } }, { email: username.toLowerCase() }] },
    });
    if (taken) return res.status(409).json({ message: "Username already exists" });

    await db.prisma.user.update({ where: { id: user.id }, data: { username, questionEditFails: 0, questionEditBlockedUntil: null } });
    res.json({ message: "Username changed.", username });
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
