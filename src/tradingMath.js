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
// Null if no odds from 1.00 up can produce it.
export function exitOddsForProfit({ entry, investment, profit, marginPct = 0 }) {
  const gross = profit > 0 ? profit / keepRate(marginPct) : profit;
  const denom = investment + gross;
  if (denom <= 0) return null;
  const exit = (investment * entry) / denom;
  return exit >= 1 - 1e-9 ? Math.max(exit, 1) : null;
}

// One cashout rate for all entries where nothing is won or lost (the platform fee only takes a cut of wins).
// Searches between the lowest and highest back odds, and rounds down so the result is never a loss.
export function breakEvenOdds(entries, marginPct = 0) {
  const odds = entries.map((e) => e.entry);
  let low = Math.min(...odds);
  let high = Math.max(...odds);
  if (high - low < 1e-9) return high;
  for (let i = 0; i < 60; i += 1) {
    const mid = (low + high) / 2;
    if (layeredProfit(entries.map((e) => ({ ...e, exit: mid })), marginPct).profit > 0) low = mid;
    else high = mid;
  }
  return low;
}

// Round down to 2 decimals so the target is still met
export const safeExitOdds = (odds) => Math.floor(odds * 100 + 1e-7) / 100;

// Two-team match (no draw): back odds from the opposite team's lay odds, and the reverse.
// Opposite team's chance is 1 / lay, this team's is the rest, odds are 1 / that.
export const backOddsFromOpposite = (layOdds) => 1 / (1 - 1 / layOdds);

// Average back odds across several entries, from the total stake and the total
// profit shown if the team wins
export const averageBackOdds = (investment, profit) => 1 + profit / investment;

// Several back entries, each cashed out separately. The platform fee is charged
// on each entry's own profit, so it applies even if later cashouts never happen.
const entryProfit = (e, exit, marginPct) => {
  const gross = e.investment * (e.entry / exit - 1);
  return gross > 0 ? gross * keepRate(marginPct) : gross;
};

export function layeredProfit(entries, marginPct = 0) {
  const investment = entries.reduce((sum, e) => sum + e.investment, 0);
  const profit = entries.reduce((sum, e) => sum + entryProfit(e, e.exit, marginPct), 0);
  return { investment, profit, returnPct: (profit / investment) * 100 };
}

// Result if the team loses, for each level the odds may fall to: entries whose
// cashout was reached are closed, the rest lose their stake. `level` null means
// none was reached. A cashout above its back odds is a stop-loss, which has no
// levels, so only the final result (`level` "all") is returned.
export function layeredLevels(entries, marginPct = 0) {
  const final = layeredProfit(entries, marginPct);
  if (entries.some((e) => e.exit > e.entry + 0.005)) return [{ level: "all", ...final }];
  const levels = [...new Set(entries.map((e) => e.exit))].sort((a, b) => b - a);
  return [null, ...levels].map((level) => {
    const profit = entries.reduce(
      (sum, e) => sum + (level !== null && e.exit >= level ? entryProfit(e, e.exit, marginPct) : -e.investment),
      0,
    );
    return { level, profit, returnPct: (profit / final.investment) * 100 };
  });
}

// Input limits. Odds use the usual exchange range, except that cashout may be 1.00
// (the full win, as if held to the end). The opposite team's odds stop
// at 101 because anything higher means back odds below 1.01.
export const LIMITS = { minCashout: 1, minOdds: 1.01, maxOdds: 1000, maxOpposite: 101, maxAmount: 100000000, maxMargin: 99.99 };

// Each check returns an error message, or "" when the box is empty or valid
const range = (text, min, max, message) => {
  if (text === "") return "";
  const n = Number(text);
  return n >= min && n <= max ? "" : message;
};
export const oddsError = (text, name, max = LIMITS.maxOdds) =>
  range(text, LIMITS.minOdds, max, `${name} must be between ${LIMITS.minOdds} and ${max}`);
export const cashoutError = (text, name) =>
  range(text, LIMITS.minCashout, LIMITS.maxOdds, `${name} must be between 1.00 and ${LIMITS.maxOdds}`);
export const amountError = (text, name) =>
  range(text, 0.01, LIMITS.maxAmount, `${name} must be more than 0 and at most ₹10 crore`);
export const targetError = (text) =>
  range(text, -LIMITS.maxAmount, LIMITS.maxAmount, "Target profit must be within ₹10 crore");
export const marginError = (text) =>
  range(text, 0, LIMITS.maxMargin, `Platform margin must be between 0 and ${LIMITS.maxMargin}`);
