import db from "../db.js";

const prisma = db.prisma; // one shared database connection pool
const MAX_AMOUNT = 100000000; // ₹10 crore, same as the app

export const getMe = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { bets: true },
    });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({
      id: user.id,
      username: user.username,
      email: user.email,
      walletBalance: user.walletBalance,
      bets: user.bets,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};

export const updateWallet = async (req, res) => {
  try {
    const { action, amount } = req.body;
    const numericAmount = Number(amount);

    if (!Number.isInteger(numericAmount) || numericAmount <= 0 || numericAmount > MAX_AMOUNT) {
      return res.status(400).json({ message: "Enter a whole amount between 1 and 10,00,00,000" });
    }

    const user = req.user; // loaded by the auth check
    let delta;

    if (action === "deposit") {
      delta = numericAmount;
    } else if (action === "withdraw") {
      // Block withdrawing locked funds (funds tied up in pending bets)
      const pendingBets = await prisma.bet.findMany({ where: { userId: user.id, result: "Pending" } });
      const lockedAmount = pendingBets.reduce((sum, b) => {
        const type = b.betType || "Back";
        const s = Number(b.stake || 0);
        const o = Number(b.odds || 0);
        return type === "Lay" ? sum + Math.max(0, (o - 1) * s) : sum + s;
      }, 0);
      const available = Number(user.walletBalance || 0) - lockedAmount;
      if (numericAmount > available) {
        return res.status(400).json({
          message: `Insufficient available balance. Available: ₹${Math.max(0, available).toFixed(0)}, locked in pending bets: ₹${lockedAmount.toFixed(0)}`,
        });
      }
      delta = -numericAmount;
    } else {
      return res.status(400).json({ message: "Invalid action" });
    }

    // Added in the database in one step, so two quick requests cannot overwrite each other
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: { walletBalance: { increment: delta } },
    });

    res.json({ walletBalance: updatedUser.walletBalance });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};
