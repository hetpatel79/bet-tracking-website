import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import authMiddleware from "./middleware/auth.js";
import { login, signup } from "./routes/auth.js";
import { getBets, addBet, updateBet, deleteBet, getStats } from "./routes/bets.js";
import { getMe, updateWallet } from "./routes/users.js";

dotenv.config();
const app = express();
const PORT = process.env.PORT || 4000;

// ✅ FIXED CORS
app.use(cors({
  origin: [
    "https://bet-tracking-website.netlify.app",
    "https://69c940ded24c920008fadda3--bet-tracking-website.netlify.app",
    "http://localhost:5173"
  ],
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

app.options("*", cors());

// ✅ VERY IMPORTANT (preflight fix)


app.use(express.json());

// Routes
app.post("/api/auth/login", login);
app.post("/api/auth/signup", signup);

app.get("/api/users/me", authMiddleware, getMe);
app.put("/api/users/wallet", authMiddleware, updateWallet);

app.get("/api/bets", authMiddleware, getBets);
app.post("/api/bets", authMiddleware, addBet);
app.get("/api/bets/stats", authMiddleware, getStats);
app.put("/api/bets/:betId", authMiddleware, updateBet);
app.delete("/api/bets/:betId", authMiddleware, deleteBet);

app.get("/", (req,res)=>res.send("BetVault backend is running"));

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});