import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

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

    if (!numericAmount || numericAmount <= 0) {
      return res.status(400).json({ message: "Invalid amount" });
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
    });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    let newBalance = Number(user.walletBalance || 0);

    if (action === "deposit") {
      newBalance += numericAmount;
    } else if (action === "withdraw") {
      if (newBalance < numericAmount) {
        return res.status(400).json({ message: "Insufficient balance" });
      }
      newBalance -= numericAmount;
    } else {
      return res.status(400).json({ message: "Invalid action" });
    }

    const updatedUser = await prisma.user.update({
      where: { id: req.user.id },
      data: { walletBalance: newBalance },
    });

    res.json({ walletBalance: updatedUser.walletBalance });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};