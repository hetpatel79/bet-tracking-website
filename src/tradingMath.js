// Pure maths for the Trading Calculator: open a position, then exit it for the
// same profit/loss whichever way the selection finishes.
//
// side         "back" (back first, lay to exit) or "lay" (lay first, back to exit)
// investment   money at risk: the stake for a back, the liability for a lay
// marginPct    platform's cut, taken only from a positive profit

const keepRate = (marginPct) => 1 - marginPct / 100;

const stakeFrom = (side, entry, investment) =>
  side === "back" ? investment : investment / (entry - 1);

export function tradeFromInvestment({ side, entry, exit, investment, marginPct = 0 }) {
  const stake = stakeFrom(side, entry, investment);
  const exitStake = (stake * entry) / exit;
  const gross = side === "back" ? exitStake - stake : stake - exitStake;
  const profit = gross > 0 ? gross * keepRate(marginPct) : gross;

  return {
    investment,
    stake,
    liability: side === "lay" ? investment : null,
    exitStake,
    // Laying to exit also puts money at risk on the exchange
    exitLiability: side === "back" ? exitStake * (exit - 1) : null,
    gross,
    profit,
    returnPct: (profit / investment) * 100,
  };
}

// Investment needed to reach a target profit. Null if these odds make no profit.
export function investmentForProfit({ side, entry, exit, profit, marginPct = 0 }) {
  const unit = tradeFromInvestment({ side, entry, exit, investment: 1, marginPct });
  if (unit.profit <= 1e-12) return null;
  return tradeFromInvestment({ side, entry, exit, investment: profit / unit.profit, marginPct });
}

// Exit odds needed to make `profit` (negative = the most you are willing to lose).
// Null if no odds above 1 can produce it.
export function exitOddsForProfit({ side, entry, investment, profit, marginPct = 0 }) {
  const stake = stakeFrom(side, entry, investment);
  const gross = profit > 0 ? profit / keepRate(marginPct) : profit;
  const denom = side === "back" ? stake + gross : stake - gross;
  if (denom <= 0) return null;
  const exit = (stake * entry) / denom;
  return exit > 1 ? exit : null;
}

// Round to 2 decimals in the direction that still meets the target
export const safeExitOdds = (side, odds) =>
  (side === "back" ? Math.floor(odds * 100 + 1e-7) : Math.ceil(odds * 100 - 1e-7)) / 100;

// Two-team match (no draw): the other team's odds expressed as odds on your team.
// Laying the other team at X is the same position as backing yours at X / (X - 1).
// The conversion works in both directions.
export const flipOdds = (odds) => odds / (odds - 1);
