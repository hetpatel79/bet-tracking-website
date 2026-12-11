import jwt from "jsonwebtoken";
import db from "../db.js";
import { JWT_SECRET } from "../config.js";

export default async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return res.status(401).json({ message: "Missing token" });
  const token = authHeader.split(" ")[1];

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }

  try {
    const user = await db.prisma.user.findUnique({ where: { id: payload.id } });
    if (!user) return res.status(401).json({ message: "Invalid token user" });
    // The login was ended (account locked or password reset), so this token no longer counts
    if ((payload.tv || 0) !== (user.tokenVersion || 0)) return res.status(401).json({ message: "Session ended. Please sign in again." });
    req.user = user;
    next();
  } catch (err) {
    // A database problem must not look like a bad login, or everyone would be signed out
    console.error("Auth lookup failed:", err.message);
    return res.status(503).json({ message: "Service is busy. Please try again." });
  }
}
