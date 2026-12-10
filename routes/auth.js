import jwt from "jsonwebtoken";
import bcryptjs from "bcryptjs";
import db from "../db.js";

const JWT_SECRET = process.env.JWT_SECRET || "betvault-secret-2026";

function generateToken(user) {
  return jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: "90d" });
}

export const login = async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ message: "username and password required" });

  const user = await db.prisma.user.findUnique({
    where: { username },
    include: { bets: true },
  });

  if (!user) return res.status(401).json({ message: "Invalid username or password" });

  const match = await bcryptjs.compare(password, user.passwordHash);
  if (!match) return res.status(401).json({ message: "Invalid username or password" });

  const token = generateToken(user);
  res.json({ token, user: { id: user.id, username: user.username, email: user.email, walletBalance: user.walletBalance, bets: user.bets || [] } });
};

export const signup = async (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password) return res.status(400).json({ message: "username, email, password required" });

  const existingUser = await db.prisma.user.findFirst({ where: { OR: [{ username }, { email }] } });
  if (existingUser) {
    if (existingUser.username === username) return res.status(409).json({ message: "Username already exists" });
    return res.status(409).json({ message: "Email already exists" });
  }

  const hashed = await bcryptjs.hash(password, 10);

  const newUser = await db.prisma.user.create({
    data: {
      username,
      email,
      passwordHash: hashed,
      walletBalance: 10000,
    },
  });

  const token = generateToken(newUser);
  res.status(201).json({ token, user: { id: newUser.id, username: newUser.username, email: newUser.email, walletBalance: newUser.walletBalance, bets: [] } });
};