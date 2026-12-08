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

// How a layered plan compares with cashing out everything at once at `rate`, for
// each point the odds may fall to. Null when there is nothing to compare: the two
// plans are the same, or a cashout is above its back odds (that is a stop-loss).
export function compareLayered(entries, rate, marginPct = 0) {
  if (entries.some((e) => e.exit > e.entry + 0.005 || rate > e.entry + 0.005)) return null;
  if (entries.every((e) => e.exit === rate)) return null;
  const levels = [...new Set([...entries.map((e) => e.exit), rate])].sort((a, b) => b - a);
  const capital = entries.reduce((sum, e) => sum + e.investment, 0);
  const net = (gross) => (gross > 0 ? gross * keepRate(marginPct) : gross);

  // exitFor returns the odds an entry was cashed out at, or null if still open.
  // Results are percentages of the total investment.
  const results = (exitFor) => {
    let lose = 0;
    let win = 0;
    for (const e of entries) {
      const exit = exitFor(e);
      const locked = exit === null ? null : e.investment * (e.entry / exit - 1);
      lose += locked === null ? -e.investment : locked;
      win += locked === null ? e.investment * (e.entry - 1) : locked;
    }
    return { lose: (net(lose) / capital) * 100, win: (net(win) / capital) * 100 };
  };

  return [null, ...levels].map((level) => ({
    level,
    layered: results((e) => (level !== null && e.exit >= level ? e.exit : null)),
    atOnce: results(() => (level !== null && level <= rate ? rate : null)),
  }));
}
