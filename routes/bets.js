import db from "../db.js";
import { Prisma } from "@prisma/client";

// Optional match details (odds before the match, toss, winner): keeps only known, well-formed values
const word = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
// Longest text accepted for each field, so one request cannot store huge strings
const TEXT_LIMITS = { remark: 1000, matchRemark: 1000, learningRemark: 1000, matchName: 120, tournament: 120, sport: 40, matchNo: 60, selection: 40 };
const clipFields = (o) => {
  if (!o || typeof o !== "object") return;
  for (const [key, max] of Object.entries(TEXT_LIMITS)) if (typeof o[key] === "string" && o[key].length > max) o[key] = o[key].slice(0, max);
};
export function clipText(req, _res, next) {
  clipFields(req.body);
  if (req.body && Array.isArray(req.body.bets)) req.body.bets.forEach(clipFields);
  next();
}

// The odds of both teams must not add up to more than 100% (1/odds of each team)
export function oddsTotalError(info) {
  const odds = info && typeof info === "object" && info.odds && typeof info.odds === "object" ? Object.values(info.odds).map(Number).filter((n) => Number.isFinite(n) && n >= 1.01) : [];
  if (odds.length < 2) return "";
  const total = odds.slice(0, 3).reduce((sum, o) => sum + 1 / o, 0); // both teams, and the draw in a Test
  return total > 1 + 1e-9 ? `The odds add up to ${(total * 100).toFixed(1)}%. They must not be more than 100%.` : "";
}

export function cleanMatchInfo(info) {
  if (!info || typeof info !== "object" || Array.isArray(info)) return null;
  const out = {};
  if (info.odds && typeof info.odds === "object") {
    const odds = {};
    for (const [team, value] of Object.entries(info.odds).slice(0, 3)) {
      const n = Number(value);
      if (word(team, 20) && Number.isFinite(n) && n >= 1.01 && n <= 1000) odds[word(team, 20)] = Math.round(n * 100) / 100;
    }
    if (Object.keys(odds).length) out.odds = odds;
  }
  if (word(info.tossWinner, 20)) {
    out.tossWinner = word(info.tossWinner, 20);
    if (info.tossDecision === "Bat" || info.tossDecision === "Bowl") out.tossDecision = info.tossDecision;
  }
  if (word(info.winner, 20)) out.winner = word(info.winner, 20);
  const invested = Number(info.invested); // money put into a match entered as a plain profit/loss, for the return %
  if (Number.isFinite(invested) && invested > 0 && invested <= 100000000) out.invested = Math.round(invested * 100) / 100;
  return Object.keys(out).length ? out : null;
}

const calcProfitLoss = (result, odds, stake, betType = "Back") => {
  const numericOdds = Number(odds);
  const numericStake = Number(stake);
  const type = betType || "Back";

  if (result === "Pending" || result === "Void") return 0;

  if (type === "Lay") {
    if (result === "Win") return numericStake;
    if (result === "Loss") return -Math.round((numericOdds - 1) * numericStake);
    return 0;
  }

  // Back
  if (result === "Win") return Math.round((numericOdds - 1) * numericStake);
  if (result === "Loss") return -numericStake;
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

const MAX_AMOUNT = 100000000; // ₹10 crore, same as the app
const MAX_ODDS = 1000;

// A date that is not a real date, or a manual result dated in the future (a day of slack for time zones)
function dateProblem(value, manual) {
  if (value === undefined || value === null || value === "") return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Invalid date";
  if (manual && d.getTime() > Date.now() + 36 * 3600 * 1000) return "The date of a profit/loss entry cannot be in the future";
  return "";
}

export const addBet = async (req, res) => {
  const userId = req.user.id;
  const { sport, tournament, matchName, matchNo, odds, stake, date, matchRemark, matchInfo, bets, isManual, profitLoss: manualPL } = req.body;

  // For manual bets, matchNo and tournament can be optional
  if (!sport || !matchName) {
    return res.status(400).json({ 
      message: "Missing match fields: sport and matchName are required"
    });
  }

  const oddsProblem = oddsTotalError(matchInfo);
  if (oddsProblem) return res.status(400).json({ message: oddsProblem });

  // If it's not a manual bet or doesn't have bets array, also require tournament and matchNo
  if (!isManual && (!tournament || !matchNo)) {
    return res.status(400).json({ 
      message: "Missing match fields - tournament and matchNo required for non-manual bets" 
    });
  }

  const createBetRecord = async (bInfo) => {
    const isManualBet = bInfo.isManual || false;
    const betType = bInfo.betType || bInfo.type || ""
    const selection = bInfo.selection || "";
    const remark = bInfo.remark || "";
    const learningRemark = bInfo.learningRemark || "";
    const _odds = Number(bInfo.odds || odds || 0);
    const _stake = Number(bInfo.stake || stake || 0);
    const betResult = bInfo.result || "Pending";

    if (!isManualBet) {
      if (isNaN(_odds) || isNaN(_stake)) throw new Error("Invalid numeric fields");
      if (_odds < 1) throw new Error("Odds must be at least 1");
      if (_stake <= 0) throw new Error("Stake must be greater than 0");
      if (_odds > MAX_ODDS) throw new Error(`Odds cannot be more than ${MAX_ODDS}`);
      if (_stake > MAX_AMOUNT) throw new Error("Stake is too large");
      if (!isValidResult(betResult)) throw new Error("Invalid result value");
    }
    const badDate = dateProblem(date, isManualBet);
    if (badDate) throw new Error(badDate);

    let profitLoss;
    let finalResult = betResult;
    if (isManualBet) {
      profitLoss = Number(bInfo.profitLoss || manualPL || 0);
      if (!Number.isFinite(profitLoss) || profitLoss === 0 || Math.abs(profitLoss) > MAX_AMOUNT) throw new Error("Profit/loss amount is not valid");
      if (profitLoss > 0) finalResult = "Win";
      else if (profitLoss < 0) finalResult = "Loss";
      else finalResult = "Void";
    } else {
      profitLoss = calcProfitLoss(betResult, _odds, _stake, betType);
    }

    return db.prisma.bet.create({
      data: {
        userId,
        sport,
        tournament: tournament || "Manual",
        matchName,
        matchNo: matchNo || "Manual",
        matchRemark: matchRemark || "",
        matchInfo: cleanMatchInfo(matchInfo) || undefined,
        betType,
        selection,
        remark,
        learningRemark,
        odds: _odds,
        stake: _stake,
        result: finalResult,
        profitLoss,
        date: date ? new Date(date) : new Date(),
        isManual: isManualBet,
      },
    });
  };

  try {
    // ── Locked-balance check ─────────────────────────────────────────────────
    const user = await db.prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(404).json({ message: "User not found" });

    const existingPendingBets = await db.prisma.bet.findMany({
      where: { userId, result: "Pending" },
    });

    const currentLockedAmount = existingPendingBets.reduce((sum, b) => {
      const type = b.betType || b.type || "Back";
      const _stake = Number(b.stake || 0);
      const _odds = Number(b.odds || 0);
      return type === "Lay"
        ? sum + Math.max(0, (_odds - 1) * _stake)
        : sum + _stake;
    }, 0);

    if (Array.isArray(bets) && (bets.length === 0 || bets.length > 50)) return res.status(400).json({ message: "Add between 1 and 50 entries at a time" });
    const incomingBets = bets && Array.isArray(bets) ? bets : [req.body];
    const newLockedAmount = incomingBets.reduce((sum, b) => {
      const type = b.betType || b.type || "Back";
      const _stake = Number(b.stake || 0);
      const _odds = Number(b.odds || 0);
      const betResult = b.result || "Pending";
      if (betResult !== "Pending") return sum; // non-pending bets don't lock funds
      return type === "Lay"
        ? sum + Math.max(0, (_odds - 1) * _stake)
        : sum + _stake;
    }, 0);

    const availableBalance = Number(user.walletBalance || 0) - currentLockedAmount;

    if (newLockedAmount > availableBalance) {
      return res.status(400).json({
        message: `Insufficient available balance. Available: ₹${availableBalance.toFixed(0)}, required: ₹${newLockedAmount.toFixed(0)}`,
      });
    }
    // ────────────────────────────────────────────────────────────────────────

    let createdBets = [];
    if (bets && Array.isArray(bets)) {
      createdBets = await Promise.all(bets.map(createBetRecord));
    } else {
      // For manual bets, odds/stake are optional. For regular bets, they are required.
      if (!isManual && (!odds || !stake)) {
        return res.status(400).json({ 
          message: "Missing bet fields - odds and stake required for non-manual bets"
        });
      }
      const singleBet = await createBetRecord(req.body);
      createdBets = [singleBet];
    }

    const totalWinLoss = createdBets.reduce((sum, b) => sum + Number(b.profitLoss || 0), 0);
    if (totalWinLoss !== 0) {
      await db.prisma.user.update({ where: { id: userId }, data: { walletBalance: { increment: totalWinLoss } } });
    }

    const updatedUser = await db.prisma.user.findUnique({ where: { id: userId } });

    res.status(201).json({ bets: createdBets, walletBalance: updatedUser.walletBalance });
  } catch (error) {
    const clientErrors = ["Invalid numeric fields", "Invalid result value", "Odds must be at least 1", "Stake must be greater than 0"];
    if (clientErrors.includes(error.message) || /^(Odds cannot|Stake is too large|Profit\/loss amount|Invalid date|The date of)/.test(error.message)) {
      return res.status(400).json({ message: error.message });
    }
    console.error("Add bet error:", error);
    res.status(500).json({ message: "Failed to add bet" });
  }
};

export const updateBet = async (req, res) => {
  const userId = req.user.id;
  const betId = req.params.betId;
  const existingBet = await db.prisma.bet.findUnique({ where: { id: betId } });
  if (!existingBet || existingBet.userId !== userId) return res.status(404).json({ message: "Bet not found" });

  const updates = req.body;
  const isManualBet = updates.isManual ?? existingBet.isManual;
  const updatedOdds = Number(updates.odds ?? existingBet.odds);
  const updatedStake = Number(updates.stake ?? existingBet.stake);
  const updatedResult = updates.result ?? existingBet.result;
  const updatedBetType = updates.betType ?? updates.type ?? existingBet.betType ?? "Back";

  if (!isManualBet) {
    if (isNaN(updatedOdds) || isNaN(updatedStake)) return res.status(400).json({ message: "Invalid numeric fields" });
    if (updatedOdds < 1) return res.status(400).json({ message: "Odds must be at least 1" });
    if (updatedStake <= 0) return res.status(400).json({ message: "Stake must be greater than 0" });
    if (updatedOdds > MAX_ODDS) return res.status(400).json({ message: `Odds cannot be more than ${MAX_ODDS}` });
    if (updatedStake > MAX_AMOUNT) return res.status(400).json({ message: "Stake is too large" });
    if (!isValidResult(updatedResult)) return res.status(400).json({ message: "Invalid result value" });
  }

  const badDate = dateProblem(updates.date, isManualBet);
  if (badDate) return res.status(400).json({ message: badDate });
  const oddsProblem = oddsTotalError(updates.matchInfo);
  if (oddsProblem) return res.status(400).json({ message: oddsProblem });
  if (isManualBet && updates.profitLoss !== undefined && (!Number.isFinite(Number(updates.profitLoss)) || Number(updates.profitLoss) === 0 || Math.abs(Number(updates.profitLoss)) > MAX_AMOUNT)) {
    return res.status(400).json({ message: "Profit/loss amount is not valid" });
  }

  // ── Locked-balance check when keeping/changing a Pending bet ────────────
  // Only applies if the updated result is still Pending and not manual
  if (updatedResult === "Pending" && !isManualBet) {
    const user = await db.prisma.user.findUnique({ where: { id: userId } });
    const allPendingBets = await db.prisma.bet.findMany({ where: { userId, result: "Pending" } });

    // Current locked amount excluding THIS bet (we'll replace it with new values)
    const lockedExcludingThis = allPendingBets
      .filter((b) => b.id !== betId)
      .reduce((sum, b) => {
        const type = b.betType || "Back";
        const s = Number(b.stake || 0);
        const o = Number(b.odds || 0);
        return type === "Lay" ? sum + Math.max(0, (o - 1) * s) : sum + s;
      }, 0);

    const newLockForThisBet =
      updatedBetType === "Lay"
        ? Math.max(0, (updatedOdds - 1) * updatedStake)
        : updatedStake;

    const availableBalance = Number(user.walletBalance || 0) - lockedExcludingThis;
    if (newLockForThisBet > availableBalance) {
      return res.status(400).json({
        message: `Insufficient available balance. Available: ₹${availableBalance.toFixed(0)}, required: ₹${newLockForThisBet.toFixed(0)}`,
      });
    }
  }
  // ────────────────────────────────────────────────────────────────────────

  let newProfitLoss;
  let finalResult = updatedResult;
  if (isManualBet) {
    newProfitLoss = updates.profitLoss !== undefined ? Number(updates.profitLoss) : Number(existingBet.profitLoss);
    if (newProfitLoss > 0) finalResult = "Win";
    else if (newProfitLoss < 0) finalResult = "Loss";
    else finalResult = "Void";
  } else {
    newProfitLoss = calcProfitLoss(updatedResult, updatedOdds, updatedStake, updatedBetType);
  }
  const walletDelta = newProfitLoss - Number(existingBet.profitLoss || 0);

  const updatedBet = await db.prisma.bet.update({
    where: { id: betId },
    data: {
      sport: updates.sport ?? existingBet.sport,
      tournament: updates.tournament ?? existingBet.tournament,
      matchName: updates.matchName ?? existingBet.matchName,
      matchNo: updates.matchNo ?? existingBet.matchNo,
      matchRemark: updates.matchRemark ?? existingBet.matchRemark,
      matchInfo: updates.matchInfo === undefined ? undefined : cleanMatchInfo(updates.matchInfo) || Prisma.DbNull,
      betType: updatedBetType,
      selection: updates.selection ?? existingBet.selection,
      remark: updates.remark ?? existingBet.remark,
      learningRemark: updates.learningRemark ?? existingBet.learningRemark,
      odds: updatedOdds,
      stake: updatedStake,
      result: finalResult,
      profitLoss: newProfitLoss,
      date: updates.date ? new Date(updates.date) : existingBet.date,
      isManual: isManualBet,
    },
  });

  if (walletDelta !== 0) {
    await db.prisma.user.update({ where: { id: userId }, data: { walletBalance: { increment: walletDelta } } });
  }

  const user = await db.prisma.user.findUnique({ where: { id: userId } });
  res.json({ bet: updatedBet, walletBalance: user.walletBalance });
};

export const deleteBet = async (req, res) => {
  const userId = req.user.id;
  const betId = req.params.betId;
  const existingBet = await db.prisma.bet.findUnique({ where: { id: betId } });
  if (!existingBet || existingBet.userId !== userId) return res.status(404).json({ message: "Bet not found" });

  await db.prisma.bet.delete({ where: { id: betId } });

  // Reverse the wallet impact: if profitLoss was +500 (Win), subtract 500.
  // If profitLoss was -500 (Loss), add 500 back. Pending bets have profitLoss=0, no-op.
  const profitLossNum = Number(existingBet.profitLoss || 0);
  if (profitLossNum !== 0) {
    await db.prisma.user.update({
      where: { id: userId },
      data: { walletBalance: { increment: -profitLossNum } },
    });
  }

  const user = await db.prisma.user.findUnique({ where: { id: userId } });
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