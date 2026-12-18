

export const SPORT_ICONS = {
  Cricket: "🏏",
};

export const fmt = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(n || 0));

export const fmtD = (d) => {
  if (!d) return "—";
  const dt = new Date(`${d}T00:00:00`);
  return Number.isNaN(dt.getTime())
    ? "—"
    : dt.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
};

export const pl = (n) => `${Number(n) > 0 ? "+" : ""}${fmt(Number(n || 0))}`;

export const RC = {
  Win: {
    cls: "#1F7A4D",
    bg: "rgba(31,122,77,0.08)",
    border: "rgba(31,122,77,0.25)",
    badge: "rgba(31,122,77,0.15)",
    lbdr: "#1F7A4D",
  },
  Loss: {
    cls: "#9B2C2C",
    bg: "rgba(155,44,44,0.08)",
    border: "rgba(155,44,44,0.25)",
    badge: "rgba(155,44,44,0.15)",
    lbdr: "#9B2C2C",
  },
  Void: {
    cls: "#8A8270",
    bg: "rgba(138,130,112,0.06)",
    border: "rgba(138,130,112,0.2)",
    badge: "rgba(138,130,112,0.12)",
    lbdr: "#8A8270",
  },
  Pending: {
    cls: "#B5720E",
    bg: "rgba(181,114,14,0.08)",
    border: "rgba(181,114,14,0.25)",
    badge: "rgba(181,114,14,0.15)",
    lbdr: "#B5720E",
  },
};

export const getMatchKey = (bet) => [bet?.sport || "", bet?.tournament || "", bet?.matchNo || "", bet?.matchName || ""].join("||");

// The server sends full timestamps; the filters compare plain days (YYYY-MM-DD).
// A date picked without a time is stored as midnight UTC, so its own day is kept.
// Real timestamps (paper trades) are turned into the day on the person's own clock.
export const dayOf = (value) => {
  if (!value) return "";
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  if (/T00:00:00(\.0+)?Z$/.test(text)) return text.slice(0, 10);
  const d = new Date(text);
  if (Number.isNaN(d.getTime())) return text.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Money put into one entry. A paper trade knows its stake (a lay risks (odds - 1) x stake).
// A plain profit/loss entry knows it only when the person said how much was invested.
export const investedOf = (bet) => {
  if (bet.result === "Pending") return 0;
  if (bet.isManual) return Number(bet.matchInfo && bet.matchInfo.invested) || 0;
  const stake = Number(bet.stake) || 0;
  return bet.betType === "Lay" ? Math.max(0, (Number(bet.odds) - 1) * stake) : stake;
};

// Return on the money invested, in %. Only entries with a known amount count, so both sides use the same entries.
export const returnOf = (bets) => {
  let invested = 0;
  let pl = 0;
  bets.forEach((b) => {
    const money = investedOf(b);
    if (money > 0) {
      invested += money;
      pl += Number(b.profitLoss) || 0;
    }
  });
  return { invested, pct: invested > 0 ? (pl / invested) * 100 : null };
};
// The same for several matches
export const returnOfMatches = (matches) => returnOf(matches.flatMap((m) => m.bets));
// "+12.5%" / "-4.0%" / "" when it cannot be worked out
export const pctText = (pct) => (pct === null || pct === undefined || !Number.isFinite(pct) ? "" : `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`);

export const buildMatchSummaries = (bets = []) => {
  const groups = {};

  bets.forEach((bet) => {
    const key = getMatchKey(bet);
    if (!groups[key]) groups[key] = [];
    groups[key].push(bet);
  });

  return Object.entries(groups).map(([key, matchBets]) => {
    const bet0 = matchBets[0] || {};
    const totalStake = matchBets.reduce((sum, b) => sum + Number(b.stake || 0), 0);
    const netPL = matchBets.reduce((sum, b) => sum + Number(b.profitLoss || 0), 0);
    const anyPending = matchBets.some((b) => b.result === "Pending");
    const result = anyPending ? "Pending" : netPL > 0 ? "Win" : netPL < 0 ? "Loss" : "Void";
    const latestDate = matchBets
      .map((b) => dayOf(b.date))
      .sort()
      .slice(-1)[0] || "";

    return {
      key,
      bets: matchBets,
      sport: bet0.sport || "",
      tournament: bet0.tournament || "",
      matchInfo: (matchBets.find((b) => b.matchInfo) || {}).matchInfo || null,
      matchNo: bet0.matchNo || "",
      matchName: bet0.matchName || "",
      date: latestDate,
      result,
      totalStake,
      netPL,
      ...(() => { const r = returnOf(matchBets); return { invested: r.invested, returnPct: r.pct }; })(),
      betCount: matchBets.length,
    };
  });
};

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
