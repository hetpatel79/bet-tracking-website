import "./config.js"; // loads .env first
import express from "express";
import cors from "cors";
import authMiddleware from "./middleware/auth.js";
import { login, signup, forgotQuestions, resetPassword, changePassword, changeSecurityQuestions, changeUsername } from "./routes/auth.js";
import { getBets, addBet, updateBet, deleteBet, getStats, clipText } from "./routes/bets.js";
import { getMe, updateWallet } from "./routes/users.js";
import { getSeries, saveSeries } from "./routes/series.js";
import { scanImage, scanSeries } from "./routes/scan.js";
import { getOngoing, saveOngoing, deleteOngoing } from "./routes/ongoing.js";
import { resetIfRequested } from "./resetData.js";

const app = express();
const PORT = process.env.PORT || 4000;

app.disable("x-powered-by");
app.set("trust proxy", 1); // behind Render's proxy, so the real visitor address is used for limits

// A thrown error inside an async route goes to the error handler instead of crashing the server
const safe = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Small per-address limit on sign-in routes, on top of the per-account lock
const hits = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [ip, h] of hits) if (h.resetAt <= now) hits.delete(ip);
}, 60 * 1000).unref();
const authLimit = (max, windowMs) => (req, res, next) => {
  const now = Date.now();
  const h = hits.get(req.ip) && hits.get(req.ip).resetAt > now ? hits.get(req.ip) : { count: 0, resetAt: now + windowMs };
  h.count += 1;
  hits.set(req.ip, h);
  if (h.count > max) {
    res.set("Retry-After", String(Math.ceil((h.resetAt - now) / 1000)));
    return res.status(429).json({ message: "Too many requests. Please wait a few minutes and try again." });
  }
  next();
};

const allowedOrigins = [
  "https://bet-tracking-website.netlify.app",
  "https://69c940ded24c920008fadda3--bet-tracking-website.netlify.app",
  "http://localhost:5173",
  "http://localhost:3000",
  ...(process.env.CORS_ORIGINS || "").split(",").map((o) => o.trim()).filter(Boolean), // extra allowed sites, comma separated
];

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin) return callback(null, true);

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(null, false);
    },
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: false,
  })
);

app.use((req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" });
  next();
});
// Pictures are larger than other requests, so this route reads its own bigger body first
app.post("/api/scan", authMiddleware, express.json({ limit: "3mb" }), safe(scanImage));
app.post("/api/scan/series", authMiddleware, express.json({ limit: "9mb" }), safe(scanSeries));
app.use(express.json({ limit: "300kb" }));

app.get("/", (req, res) => {
  res.send("BetVault backend is running");
});

// Routes
app.use("/api/auth", authLimit(100, 15 * 60 * 1000));
app.post("/api/auth/login", login);
app.post("/api/auth/signup", signup);
app.post("/api/auth/forgot/questions", forgotQuestions);
app.post("/api/auth/forgot/reset", resetPassword);
app.post("/api/auth/change-password", authMiddleware, changePassword);
app.post("/api/auth/change-username", authMiddleware, changeUsername);
app.post("/api/auth/security-questions", authMiddleware, changeSecurityQuestions);

app.get("/api/users/me", authMiddleware, safe(getMe));
app.put("/api/users/wallet", authMiddleware, safe(updateWallet));

app.get("/api/series", authMiddleware, safe(getSeries));
app.put("/api/series", authMiddleware, safe(saveSeries));

app.get("/api/ongoing", authMiddleware, safe(getOngoing));
app.put("/api/ongoing/:id", authMiddleware, safe(saveOngoing));
app.delete("/api/ongoing/:id", authMiddleware, safe(deleteOngoing));

app.get("/api/bets", authMiddleware, safe(getBets));
app.post("/api/bets", authMiddleware, clipText, safe(addBet));
app.get("/api/bets/stats", authMiddleware, safe(getStats));
app.put("/api/bets/:betId", authMiddleware, clipText, safe(updateBet));
app.delete("/api/bets/:betId", authMiddleware, safe(deleteBet));

app.use((req, res) => res.status(404).json({ message: "Not found" }));

// Bad JSON bodies and unexpected errors answer with JSON, never a stack trace
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === "entity.parse.failed") return res.status(400).json({ message: "Invalid request" });
  if (err.type === "entity.too.large") return res.status(413).json({ message: "Request is too large" });
  console.error(err);
  res.status(500).json({ message: "Server error" });
});

await resetIfRequested();

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});