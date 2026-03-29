import db from "../db.js";

const calcProfitLoss = (result, odds, stake) => {
  if (result === "Win") return Math.round(odds * stake - stake);
  if (result === "Loss") return -stake;
  return 0;
};

const isValidResult = (value) => ["Win", "Loss", "Void", "Pending"].includes(value);

export const getBets = async (req, res) => {
  const userId = req.user.id;
  const { sport, result, dateFrom, dateTo } = req.query;

  const where = { userId };
  if (sport) where.sport = sport;
  if (result) where.result = result;
  if (dateFrom || dateTo) {
    where.date = {};
    if (dateFrom) where.date.gte = new Date(dateFrom);
    if (dateTo) where.date.lte = new Date(dateTo);
  }

  const bets = await db.prisma.bet.findMany({ where, orderBy: { date: "desc" } });
  res.json(bets);
};

export const addBet = async (req, res) => {
  const userId = req.user.id;
  const { sport, tournament, matchName, matchNo, odds, stake, date, matchRemark, bets } = req.body;

  if (!sport || !tournament || !matchName || !matchNo) return res.status(400).json({ message: "Missing match fields" });

  const createBetRecord = async (bInfo) => {
    const betType = bInfo.betType || bInfo.type || ""
    const selection = bInfo.selection || "";
    const remark = bInfo.remark || "";
    const learningRemark = bInfo.learningRemark || "";
    const _odds = Number(bInfo.odds || odds);
    const _stake = Number(bInfo.stake || stake);
    const betResult = bInfo.result || "Pending";

    if (isNaN(_odds) || isNaN(_stake)) throw new Error("Invalid numeric fields");
    if (!isValidResult(betResult)) throw new Error("Invalid result value");

    const profitLoss = calcProfitLoss(betResult, _odds, _stake);

    return db.prisma.bet.create({
      data: {
        userId,
        sport,
        tournament,
        matchName,
        matchNo,
        matchRemark: matchRemark || "",
        betType,
        selection,
        remark,
        learningRemark,
        odds: _odds,
        stake: _stake,
        result: betResult,
        profitLoss,
        date: date ? new Date(date) : new Date(),
      },
    });
  };

  try {
    let createdBets = [];
    if (bets && Array.isArray(bets)) {
      createdBets = await Promise.all(bets.map(createBetRecord));
    } else {
      if (!odds || !stake) return res.status(400).json({ message: "Missing bet fields" });
      const singleBet = await createBetRecord(req.body);
      createdBets = [singleBet];
    }

    const totalWinLoss = createdBets.reduce((sum, b) => sum + Number(b.profitLoss || 0), 0);
    if (totalWinLoss !== 0) {
      await db.prisma.user.update({ where: { id: userId }, data: { walletBalance: { increment: totalWinLoss } } });
    }

    const user = await db.prisma.user.findUnique({ where: { id: userId }, include: { bets: true } });

    res.status(201).json({ bets: createdBets, walletBalance: user.walletBalance });
  } catch (error) {
    if (error.message === "Invalid numeric fields" || error.message === "Invalid result value") {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: "Failed to add bet", error: error.message });
  }
};

export const updateBet = async (req, res) => {
  const userId = req.user.id;
  const betId = req.params.betId;
  const existingBet = await db.prisma.bet.findUnique({ where: { id: betId } });
  if (!existingBet || existingBet.userId !== userId) return res.status(404).json({ message: "Bet not found" });

  const updates = req.body;
  const updatedOdds = Number(updates.odds ?? existingBet.odds);
  const updatedStake = Number(updates.stake ?? existingBet.stake);
  const updatedResult = updates.result ?? existingBet.result;

  if (isNaN(updatedOdds) || isNaN(updatedStake)) return res.status(400).json({ message: "Invalid numeric fields" });
  if (!isValidResult(updatedResult)) return res.status(400).json({ message: "Invalid result value" });

  const newProfitLoss = calcProfitLoss(updatedResult, updatedOdds, updatedStake);
  const walletDelta = newProfitLoss - Number(existingBet.profitLoss || 0);

  const updatedBet = await db.prisma.bet.update({
    where: { id: betId },
    data: {
      sport: updates.sport ?? existingBet.sport,
      tournament: updates.tournament ?? existingBet.tournament,
      matchName: updates.matchName ?? existingBet.matchName,
      matchNo: updates.matchNo ?? existingBet.matchNo,
      matchRemark: updates.matchRemark ?? existingBet.matchRemark,
      betType: updates.betType ?? updates.type ?? existingBet.betType,
      selection: updates.selection ?? existingBet.selection,
      remark: updates.remark ?? existingBet.remark,
      learningRemark: updates.learningRemark ?? existingBet.learningRemark,
      odds: updatedOdds,
      stake: updatedStake,
      result: updatedResult,
      profitLoss: newProfitLoss,
      date: updates.date ? new Date(updates.date) : existingBet.date,
    },
  });

  if (walletDelta !== 0) {
    await db.prisma.user.update({ where: { id: userId }, data: { walletBalance: { increment: walletDelta } } });
  }

  const user = await db.prisma.user.findUnique({ where: { id: userId }, include: { bets: true } });
  res.json({ bet: updatedBet, walletBalance: user.walletBalance });
};

export const deleteBet = async (req, res) => {
  const userId = req.user.id;
  const betId = req.params.betId;
  const existingBet = await db.prisma.bet.findUnique({ where: { id: betId } });
  if (!existingBet || existingBet.userId !== userId) return res.status(404).json({ message: "Bet not found" });

  await db.prisma.bet.delete({ where: { id: betId } });

  if (existingBet.profitLoss !== 0) {
    await db.prisma.user.update({ where: { id: userId }, data: { walletBalance: { decrement: Number(existingBet.profitLoss || 0) } } });
  }

  const user = await db.prisma.user.findUnique({ where: { id: userId }, include: { bets: true } });
  res.json({ message: "Bet removed", walletBalance: user.walletBalance });
};

export const getStats = async (req, res) => {
  const userId = req.user.id;
  const bets = await db.prisma.bet.findMany({ where: { userId } });

  const total = bets.length;
  const win = bets.filter(b => b.result === "Win").length;
  const loss = bets.filter(b => b.result === "Loss").length;
  const voidCount = bets.filter(b => b.result === "Void").length;
  const pending = bets.filter(b => b.result === "Pending").length;

  const netPL = bets.reduce((acc, b) => acc + Number(b.profitLoss || 0), 0);
  const totalStake = bets.reduce((acc,b)=>acc+Number(b.stake||0),0);

  res.json({ total, win, loss, void: voidCount, pending, netPL, totalStake, winRate: total ? parseFloat((win/total*100).toFixed(1)) : 0 });
};