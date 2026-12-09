// Saved tournaments and tours with their teams. Kept in this browser, per user.
const key = (userId) => `betvault_series_${userId}`;

export function loadSeries(userId) {
  try {
    const list = JSON.parse(localStorage.getItem(key(userId)) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveSeries(userId, list) {
  localStorage.setItem(key(userId), JSON.stringify(list));
}

export const capitals = (text) => String(text || "").trim().replace(/\s+/g, " ").toUpperCase();

// "Chennai Super Kings" -> "CSK", "India" -> "IND"
export function shortFrom(name) {
  const words = capitals(name).split(" ").filter(Boolean);
  if (words.length > 1) return words.map((w) => w[0]).join("").slice(0, 5);
  return (words[0] || "").slice(0, 3);
}

// Tour teams are saved as [host, touring]
export function seriesTitle({ type, name, year, teams }) {
  const base = type === "tour"
    ? `${capitals(teams[1]?.name)} TOUR OF ${capitals(teams[0]?.name)}`
    : capitals(name);
  return /\b(19|20)\d\d\b/.test(base) ? base : `${base} ${year}`;
}

export const emptySeries = (type = "tournament") => ({
  id: "",
  type,
  sport: "Cricket",
  name: "",
  year: String(new Date().getFullYear()),
  teams: [{ name: "", short: "" }, { name: "", short: "" }],
});

// Returns a message for the first problem, or "" when the series can be saved
export function seriesError(series, others) {
  const tour = series.type === "tour";
  if (!capitals(series.sport)) return "Enter the sport.";
  if (!tour && !capitals(series.name)) return "Enter the tournament name.";
  if (!/^(19|20)\d\d$/.test(series.year)) return "Enter a 4-digit year.";
  for (let i = 0; i < series.teams.length; i += 1) {
    const label = tour ? (i ? "Touring nation" : "Host nation") : `Team ${i + 1}`;
    const { name, short } = series.teams[i];
    if (!capitals(name)) return `${label}: enter the name.`;
    if (!capitals(short)) return `${label}: enter the short name.`;
    if (/ VS /i.test(` ${name} `) || / VS /i.test(` ${short} `)) return `${label}: a team name cannot contain "vs".`;
  }
  const shorts = series.teams.map((t) => capitals(t.short));
  if (new Set(shorts).size !== shorts.length) return "Each team needs a different short name.";
  const title = seriesTitle(series);
  if (others.some((o) => o.id !== series.id && o.sport === series.sport && seriesTitle(o) === title)) return `${title} is already added.`;
  return "";
}

export const EMPTY_PICK = { type: "tournament", seriesId: "", mine: "", other: "", format: "", number: "" };

// Where a new entry starts: the kind added last, already selected if it is the only one
export function startingPick(list) {
  const type = list[0]?.type || EMPTY_PICK.type;
  const same = list.filter((s) => s.type === type);
  return { ...EMPTY_PICK, type, seriesId: same.length === 1 ? same[0].id : "" };
}

// Turns the picked series and teams into the fields stored with a match
export function matchFromPick(pick, list, bets = []) {
  const series = list.find((s) => s.id === pick.seriesId);
  if (!series) return { error: `Select a ${pick.type === "tour" ? "tour" : "tournament"}.` };
  const shorts = series.teams.map((t) => capitals(t.short));
  const mine = shorts.includes(pick.mine) ? pick.mine : "";
  const other = series.type === "tour" ? shorts.find((s) => mine && s !== mine) : shorts.includes(pick.other) ? pick.other : "";
  if (!mine) return { error: "Select your team." };
  if (!other || other === mine) return { error: "Select the opposite team." };
  const cricket = series.sport === "Cricket";
  if (cricket && !pick.format) return { error: "Select the match format." };
  if (!(Number(pick.number) > 0)) return { error: "Enter the match number." };

  const match = {
    sport: series.sport,
    tournament: seriesTitle(series),
    matchNo: `${cricket ? `${pick.format} · ` : ""}Match ${Number(pick.number)}`,
    matchName: series.type === "tour" ? `${shorts[0]} vs ${shorts[1]}` : `${mine} vs ${other}`,
  };
  // The same match entered again must keep one name, or it would show as two matches
  const earlier = bets.find((b) => b.tournament === match.tournament && b.matchNo === match.matchNo && b.matchName === `${other} vs ${mine}`);
  if (earlier) match.matchName = earlier.matchName;
  return { match, mine, other };
}
