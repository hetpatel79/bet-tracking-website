import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import authMiddleware from "./middleware/auth.js";
import { login, signup, forgotQuestions, resetPassword, changePassword, changeSecurityQuestions } from "./routes/auth.js";
import { getBets, addBet, updateBet, deleteBet, getStats } from "./routes/bets.js";
import { getMe, updateWallet } from "./routes/users.js";
import { getSeries, saveSeries } from "./routes/series.js";
import { resetIfRequested } from "./resetData.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

const allowedOrigins = [
  "https://bet-tracking-website.netlify.app",
  "https://69c940ded24c920008fadda3--bet-tracking-website.netlify.app",
  "http://localhost:5173",
  "http://localhost:3000",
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

app.use(express.json());

app.get("/", (req, res) => {
  res.send("BetVault backend is running");
});

// Routes
app.post("/api/auth/login", login);
app.post("/api/auth/signup", signup);
app.post("/api/auth/forgot/questions", forgotQuestions);
app.post("/api/auth/forgot/reset", resetPassword);
app.post("/api/auth/change-password", authMiddleware, changePassword);
app.post("/api/auth/security-questions", authMiddleware, changeSecurityQuestions);

app.get("/api/users/me", authMiddleware, getMe);
app.put("/api/users/wallet", authMiddleware, updateWallet);

app.get("/api/series", authMiddleware, getSeries);
app.put("/api/series", authMiddleware, saveSeries);

app.get("/api/bets", authMiddleware, getBets);
app.post("/api/bets", authMiddleware, addBet);
app.get("/api/bets/stats", authMiddleware, getStats);
app.put("/api/bets/:betId", authMiddleware, updateBet);
app.delete("/api/bets/:betId", authMiddleware, deleteBet);

await resetIfRequested();

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});