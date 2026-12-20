import { sameName } from "./scanMatch.js";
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
  format: "",
  teams: [{ name: "", short: "" }, { name: "", short: "" }],
});

// Returns a message for the first problem, or "" when the series can be saved
export function seriesError(series, others) {
  const tour = series.type === "tour";
  if (!capitals(series.sport)) return "Enter the sport.";
  if (!tour && !capitals(series.name)) return "Enter the tournament name.";
  if (!/^(19|20)\d\d$/.test(series.year)) return "Enter a 4-digit year.";
  if (!tour && series.sport === "Cricket" && !FORMATS.includes(series.format)) return "Select the match format.";
  for (let i = 0; i < series.teams.length; i += 1) {
    const label = tour ? (i ? "Touring nation" : "Host nation") : `Team ${i + 1}`;
    const { name, short } = series.teams[i];
    if (!capitals(name)) return `${label}: enter the name.`;
    if (!capitals(short)) return `${label}: enter the short name.`;
    if (/ VS /i.test(` ${name} `) || / VS /i.test(` ${short} `)) return `${label}: a team name cannot contain "vs".`;
  }
  const names = series.teams.map((t) => capitals(t.name));
  if (new Set(names).size !== names.length) return "Each team needs a different name.";
  const shorts = series.teams.map((t) => capitals(t.short));
  if (new Set(shorts).size !== shorts.length) return "Each team needs a different short name.";
  const title = seriesTitle(series);
  const same = others.find((o) => o.id !== series.id && o.sport === series.sport && (seriesTitle(o) === title || (o.type === "tournament" && series.type === "tournament" && String(o.year) === String(series.year) && sameName(o.name, series.name))));
  if (same) return seriesTitle(same) === title ? `${title} is already added.` : `${title} is the same as ${seriesTitle(same)}, which is already added.`;
  return "";
}

// Cricket match formats
export const FORMATS = ["T20", "ODI", "TEST", "T10", "HUNDRED"];

// "5" -> "Match 5"; "qualifier 1" -> "Qualifier 1"; "eliminator" -> "Eliminator". "" if it is not usable.
export function matchLabel(value) {
  const text = String(value ?? "").replace(/[^\p{L}\p{N} -]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 30);
  if (!text) return "";
  if (/^\d+$/.test(text)) {
    const n = Number(text);
    return n >= 1 && n <= 500 ? `Match ${n}` : "";
  }
  return text.toLowerCase().replace(/(^|[ -])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(Odi|Ipl|Bbl)\b/g, (w) => w.toUpperCase());
}

export const EMPTY_PICK = { type: "tournament", seriesId: "", mine: "", other: "", format: "", number: "", draw: false };

// Where a new entry starts: the kind added last, already selected if it is the only one
export function startingPick(list) {
  const type = list[0]?.type || EMPTY_PICK.type;
  const same = list.filter((s) => s.type === type);
  return { ...EMPTY_PICK, type, seriesId: same.length === 1 ? same[0].id : "" };
}

// What is saved as "your pick": Draw, "SA to lose" (you win if SA does not win) or the team you back
export const pickSelection = (pick, mine) => (pick.draw && pick.format === "TEST" ? (pick.lose ? "Draw to lose" : "Draw") : pick.lose && pick.format === "TEST" && mine ? `${mine} to lose` : mine);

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
  const format = series.type === "tournament" && series.format ? series.format : pick.format;
  if (cricket && !format) return { error: "Select the match format." };
  const label = matchLabel(pick.number);
  if (!label) return { error: "Enter the match number or stage (for example 3, Qualifier 1, Eliminator or Final)." };

  const match = {
    sport: series.sport,
    tournament: seriesTitle(series),
    matchNo: `${cricket ? `${format} · ` : ""}${label}`,
    matchName: series.type === "tour" ? `${shorts[0]} vs ${shorts[1]}` : `${mine} vs ${other}`,
  };
  // The same match entered again must keep one name, or it would show as two matches
  const earlier = bets.find((b) => b.tournament === match.tournament && b.matchNo === match.matchNo && b.matchName === `${other} vs ${mine}`);
  if (earlier) match.matchName = earlier.matchName;
  return { match, mine, other };
}

// ---- Sample data for trying the app (open the site with ?sample). Never saved. ----
const dayAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function sampleSeries() {
  const year = String(new Date().getFullYear());
  const team = (name, short) => ({ name, short });
  return [
    { id: "sample-ipl", type: "tournament", sport: "Cricket", name: "IPL", year, teams: [team("CHENNAI SUPER KINGS", "CSK"), team("MUMBAI INDIANS", "MI"), team("ROYAL CHALLENGERS", "RCB"), team("KOLKATA KNIGHT RIDERS", "KKR")] },
    { id: "sample-bbl", type: "tournament", sport: "Cricket", name: "BBL", year, teams: [team("SYDNEY SIXERS", "SS"), team("PERTH SCORCHERS", "PS"), team("MELBOURNE STARS", "MS")] },
    { id: "sample-wpl", type: "tournament", sport: "Cricket", name: "WPL", year, teams: [team("DELHI CAPITALS", "DC"), team("UP WARRIORZ", "UPW")] },
    { id: "sample-eng", type: "tour", sport: "Cricket", name: "", year, teams: [team("ENGLAND", "ENG"), team("INDIA", "IND")] },
    { id: "sample-nz", type: "tour", sport: "Cricket", name: "", year, teams: [team("AUSTRALIA", "AUS"), team("NEW ZEALAND", "NZ")] },
    { id: "sample-sa", type: "tour", sport: "Cricket", name: "", year, teams: [team("INDIA", "IND"), team("SOUTH AFRICA", "SA")] },
    { id: "sample-sl", type: "tour", sport: "Cricket", name: "", year, teams: [team("SRI LANKA", "SL"), team("ENGLAND", "ENG")] },
    { id: "sample-wi", type: "tour", sport: "Cricket", name: "", year, teams: [team("WEST INDIES", "WI"), team("INDIA", "IND")] },
    { id: "sample-pak", type: "tour", sport: "Cricket", name: "", year, teams: [team("PAKISTAN", "PAK"), team("NEW ZEALAND", "NZ")] },
  ];
}

export function sampleBets() {
  const year = new Date().getFullYear();
  let n = 0;
  // A manual profit/loss entry
  const manual = (tournament, matchNo, matchName, selection, profitLoss, ago) => ({ id: `sample-${++n}`, sport: "Cricket", tournament, matchNo, matchName, selection, isManual: true, betType: "Back", odds: 0, stake: 0, profitLoss, result: profitLoss > 0 ? "Win" : "Loss", remark: "", date: dayAgo(ago) });
  // One bet of a paper-trading match
  const paper = (tournament, matchNo, matchName, selection, odds, stake, profitLoss, result, ago) => ({ id: `sample-${++n}`, sport: "Cricket", tournament, matchNo, matchName, selection, isManual: false, betType: "Back", odds, stake, profitLoss, result, remark: "", date: dayAgo(ago) });
  const ipl = `IPL ${year}`, bbl = `BBL ${year}`, wpl = `WPL ${year}`, eng = `INDIA TOUR OF ENGLAND ${year}`, nz = `NEW ZEALAND TOUR OF AUSTRALIA ${year}`;
  const sa = `SOUTH AFRICA TOUR OF INDIA ${year}`, sl = `ENGLAND TOUR OF SRI LANKA ${year}`, wi = `INDIA TOUR OF WEST INDIES ${year}`, pak = `NEW ZEALAND TOUR OF PAKISTAN ${year}`;
  return [
    // IPL: overall profit
    manual(ipl, "T20 · Match 1", "CSK vs MI", "CSK", 1200, 12),
    manual(ipl, "T20 · Match 2", "RCB vs KKR", "RCB", -400, 10),
    manual(ipl, "T20 · Match 3", "CSK vs RCB", "CSK", 900, 7),
    paper(ipl, "T20 · Match 4", "MI vs KKR", "MI", 2.1, 500, 550, "Win", 3),
    paper(ipl, "T20 · Match 4", "MI vs KKR", "KKR", 2.0, 300, -300, "Loss", 3),
    manual(ipl, "T20 · Match 5", "CSK vs KKR", "KKR", -600, 0),
    // BBL: overall loss
    manual(bbl, "T20 · Match 1", "SS vs PS", "SS", -1500, 9),
    manual(bbl, "T20 · Match 2", "MS vs SS", "MS", 300, 6),
    paper(bbl, "T20 · Match 3", "PS vs MS", "PS", 1.8, 1000, -1000, "Loss", 1),
    // WPL: small profit, one pending match
    manual(wpl, "T20 · Match 1", "DC vs UPW", "DC", 250, 5),
    paper(wpl, "T20 · Match 2", "UPW vs DC", "UPW", 2.4, 400, 0, "Pending", 0),
    // Tours
    manual(eng, "ODI · Match 1", "ENG vs IND", "IND", 2000, 15),
    manual(eng, "ODI · Match 2", "ENG vs IND", "IND", -2500, 13),
    manual(eng, "TEST · Match 1", "ENG vs IND", "ENG", 700, 4),
    manual(nz, "T20 · Match 1", "AUS vs NZ", "NZ", -350, 2),
    // More tours: SA tour of India (profit), England in Sri Lanka (loss), India in West Indies (mixed), NZ in Pakistan (one pending)
    manual(sa, "TEST · Match 1", "IND vs SA", "IND", 1800, 18),
    manual(sa, "TEST · Match 2", "IND vs SA", "SA", -700, 11),
    paper(sa, "ODI · Match 1", "IND vs SA", "IND", 1.6, 1000, 600, "Win", 6),
    paper(sa, "ODI · Match 2", "IND vs SA", "SA", 2.2, 500, 600, "Win", 4),
    manual(sl, "T20 · Match 1", "SL vs ENG", "ENG", -1200, 16),
    manual(sl, "T20 · Match 2", "SL vs ENG", "SL", -300, 14),
    paper(sl, "T20 · Match 3", "SL vs ENG", "ENG", 1.9, 800, 720, "Win", 8),
    manual(wi, "ODI · Match 1", "WI vs IND", "IND", 500, 19),
    manual(wi, "ODI · Match 2", "WI vs IND", "WI", -500, 17),
    manual(wi, "T20 · Match 1", "WI vs IND", "IND", 0, 5),
    paper(pak, "TEST · Match 1", "PAK vs NZ", "NZ", 3.0, 300, -300, "Loss", 12),
    paper(pak, "ODI · Match 1", "PAK vs NZ", "PAK", 1.7, 600, 420, "Win", 2),
    paper(pak, "ODI · Match 2", "PAK vs NZ", "NZ", 2.5, 400, 0, "Pending", 0),
    // An older match with no saved tournament, to show the "Other matches" group
    paper("Asia Cup", "Match 1", "IND vs PAK", "IND", 1.8, 100, 80, "Win", 20),
  ];
}

// Which team an entry backed: a Back on X backs X, a Lay on X backs the other side. null when it cannot be told.
export function backedTeam(bet, matchName, teams) {
  const short = (text) => {
    const t = String(text || "").trim().toUpperCase();
    const hit = teams.find((x) => x.short.toUpperCase() === t || x.name.toUpperCase() === t);
    return hit ? hit.short.toUpperCase() : t;
  };
  const sides = String(matchName || "").split(/\s+vs\s+/i).map(short);
  const pick = short(bet.selection);
  if (sides.length !== 2 || !sides.includes(pick)) return null;
  const other = sides[0] === pick ? sides[1] : sides[0];
  return bet.betType === "Lay" ? other : pick;
}


// "Chennai Super Kings (CSK)" for a short name; the short name itself when the team is not in the list
export function teamLabel(teams, short) {
  const key = String(short || "").trim().toUpperCase();
  const hit = teams.find((t) => t.short.toUpperCase() === key || t.name.toUpperCase() === key);
  return hit ? `${hit.name} (${hit.short.toUpperCase()})` : String(short || "");
}

// "CSK vs MI" -> "Chennai Super Kings (CSK) vs Mumbai Indians (MI)"
export function fullMatchName(teams, matchName) {
  return String(matchName || "").split(/\s+vs\s+/i).map((t) => teamLabel(teams, t)).join(" vs ");
}
