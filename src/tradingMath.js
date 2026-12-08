// Pure maths for the Trading Calculator: back a team, then lay it to cash out
// for the same profit/loss whichever way the match finishes.
//
// investment   back stake
// marginPct    platform's cut, taken only from a positive profit

const keepRate = (marginPct) => 1 - marginPct / 100;

export function tradeFromInvestment({ entry, exit, investment, marginPct = 0 }) {
  const gross = investment * (entry / exit - 1);
  const profit = gross > 0 ? gross * keepRate(marginPct) : gross;
  return { investment, profit, returnPct: (profit / investment) * 100 };
}

// Investment needed to reach a target profit. Null if these odds make no profit.
export function investmentForProfit({ entry, exit, profit, marginPct = 0 }) {
  const unit = tradeFromInvestment({ entry, exit, investment: 1, marginPct });
  if (unit.profit <= 1e-12) return null;
  return tradeFromInvestment({ entry, exit, investment: profit / unit.profit, marginPct });
}

// Cashout odds needed to make `profit` (negative = the most you are willing to lose).
// Null if no odds above 1 can produce it.
export function exitOddsForProfit({ entry, investment, profit, marginPct = 0 }) {
  const gross = profit > 0 ? profit / keepRate(marginPct) : profit;
  const denom = investment + gross;
  if (denom <= 0) return null;
  const exit = (investment * entry) / denom;
  return exit > 1 ? exit : null;
}

// Round down to 2 decimals so the target is still met
export const safeExitOdds = (odds) => Math.floor(odds * 100 + 1e-7) / 100;

// Two-team match (no draw): back odds from the opposite team's lay odds, and the reverse.
// Opposite team's chance is 1 / lay, this team's is the rest, odds are 1 / that.
export const backOddsFromOpposite = (layOdds) => 1 / (1 - 1 / layOdds);

// Average back odds across several entries, from the total stake and the total
// profit shown if the team wins
export const averageBackOdds = (investment, profit) => 1 + profit / investment;

// Several back entries, each closed at its own `exit` odds. The platform margin
// is charged once, on the combined profit.
export function layeredProfit(entries, marginPct = 0) {
  const investment = entries.reduce((sum, e) => sum + e.investment, 0);
  const gross = entries.reduce((sum, e) => sum + e.investment * (e.entry / e.exit - 1), 0);
  const profit = gross > 0 ? gross * keepRate(marginPct) : gross;
  return { investment, gross, profit, returnPct: (profit / investment) * 100 };
}
