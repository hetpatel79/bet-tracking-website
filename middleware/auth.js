import jwt from "jsonwebtoken";
import db from "../db.js";

const JWT_SECRET = process.env.JWT_SECRET || "betvault-secret-2026";

export default async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return res.status(401).json({ message: "Missing token" });
  const token = authHeader.split(" ")[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await db.prisma.user.findUnique({
      where: { id: payload.id },
      include: { bets: true },
    });
    if (!user) return res.status(401).json({ message: "Invalid token user" });
    // The login was ended (account locked or password reset), so this token no longer counts
    if ((payload.tv || 0) !== (user.tokenVersion || 0)) return res.status(401).json({ message: "Session ended. Please sign in again." });
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid token", error: err.message });
  }
}