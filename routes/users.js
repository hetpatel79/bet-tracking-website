import User from "../models/User.js";
export const getMe = (req, res) => {
  const u = req.user;
  res.json({ id: u.id, username: u.username, email: u.email, walletBalance: u.walletBalance, bets: u.bets });
};

export const updateWallet = async (req, res) => {
  try {
    const { action, amount } = req.body;
    const user = req.user;

    const numericAmount = Number(amount);

    if (!numericAmount || numericAmount <= 0) {
      return res.status(400).json({ message: "Invalid amount" });
    }

    if (action === "deposit") {
      user.walletBalance += numericAmount;
    } else if (action === "withdraw") {
      if (user.walletBalance < numericAmount) {
        return res.status(400).json({ message: "Insufficient balance" });
      }
      user.walletBalance -= numericAmount;
    } else {
      return res.status(400).json({ message: "Invalid action" });
    }

    res.json({ walletBalance: user.walletBalance });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};