import { capitals, shortFrom, matchFromPick } from "./seriesData.js";
import { newId, expiryOf } from "./ongoing.js";

// Turns matches read from a picture into saved tournaments, teams and upcoming matches.
const norm = (s) => capitals(s).replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const noYear = (s) => norm(s).replace(/\b(19|20)\d\d\b/g, "").replace(/\s+/g, " ").trim();

const yearOf = (startsAt) => {
  const d = startsAt ? new Date(startsAt) : null;
  return String(d && !Number.isNaN(d.getTime()) ? d.getFullYear() : new Date().getFullYear());
};

function findTeam(series, name) {
  const n = norm(name);
  if (!n) return null;
  // Only the same name or short name counts as the same team; "Mumbai Indians" and "Mumbai Indians Women" are different
  return series.teams.find((t) => norm(t.name) === n || norm(t.short) === n) || null;
}

function uniqueShort(series, name) {
  const base = shortFrom(name) || "TM";
  const taken = new Set(series.teams.map((t) => t.short));
  if (!taken.has(base)) return base;
  for (let i = 2; i < 100; i += 1) {
    const next = `${base.slice(0, 5 - String(i).length)}${i}`;
    if (!taken.has(next)) return next;
  }
  return base;
}

// Finds (or makes) the tournament or tour and both teams. Never changes the list it is given.
export function resolveMatch(list, row) {
  const year = yearOf(row.startsAt);
  const sport = row.sport || "Cricket";
  const cricket = sport === "Cricket";
  const copy = list.map((s) => ({ ...s, teams: s.teams.map((t) => ({ ...t })) }));
  let series = copy.find((s) => s.type === "tournament" && s.sport === sport && s.year === year && row.tournament && noYear(s.name) === noYear(row.tournament));
  if (!series) series = copy.find((s) => s.type === "tour" && s.sport === sport && s.year === year && findTeam(s, row.teamA) && findTeam(s, row.teamB));
  if (!series) {
    series = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: "tournament",
      sport,
      name: capitals(noYear(row.tournament) || "OTHER MATCHES").slice(0, 60),
      year,
      ...(cricket ? { format: row.format || "T20" } : {}),
      teams: [],
    };
    copy.push(series);
  }
  const shortOf = (name) => {
    const found = findTeam(series, name);
    if (found) return found.short;
    if (series.type === "tour") return "";
    const team = { name: capitals(name).slice(0, 60), short: uniqueShort(series, name) };
    series.teams.push(team);
    return team.short;
  };
  const shortA = shortOf(row.teamA);
  const shortB = shortOf(row.teamB);
  // A tournament needs at least two teams to be saved
  while (series.type === "tournament" && series.teams.length < 2) series.teams.push({ name: `TEAM ${series.teams.length + 1}`, short: `T${series.teams.length + 1}` });
  return { list: copy, series, shortA, shortB };
}

// Row: { sport, tournament, teamA, teamB, format, number, startsAt ("YYYY-MM-DDTHH:mm"), mine ("A" | "B") }
export function buildItem(list, row) {
  const number = Number(row.number);
  if (!Number.isInteger(number) || number < 1 || number > 500) return { error: "Enter the match number." };
  const start = new Date(row.startsAt);
  if (!row.startsAt || Number.isNaN(start.getTime())) return { error: "Enter the start time." };
  const r = resolveMatch(list, row);
  if (!r.shortA || !r.shortB || r.shortA === r.shortB) return { error: "The teams do not match the saved tour. Add this match by hand." };
  const cricket = r.series.sport === "Cricket";
  const mine = row.mine === "B" ? r.shortB : r.shortA;
  const other = row.mine === "B" ? r.shortA : r.shortB;
  const format = r.series.type === "tournament" && r.series.format ? r.series.format : row.format || "T20";
  const pick = { type: r.series.type, seriesId: r.series.id, mine, other, format: cricket ? format : "", number: String(number), draw: false };
  const { match, error } = matchFromPick(pick, r.list, []);
  if (error) return { error };
  const item = {
    id: newId(),
    ...match,
    selection: mine,
    format: cricket ? format : "",
    startsAt: start.toISOString(),
    pick,
    matchInfo: null,
    remark: "",
    calc: null,
    summary: null,
  };
  return { list: r.list, item };
}

const sameTeams = (a, b) => {
  const x = String(a).split(/\s+vs\s+/i).map(norm).sort().join("|");
  const y = String(b).split(/\s+vs\s+/i).map(norm).sort().join("|");
  return x === y;
};

// "ok", or the reason this row cannot be added
export function rowStatus(list, row, ongoing, now = Date.now()) {
  const built = buildItem(list, row);
  if (built.error) return { ok: false, reason: built.error };
  const { item } = built;
  if (expiryOf(item.format, new Date(item.startsAt)).getTime() <= now) return { ok: false, reason: "This match has already finished." };
  if (ongoing.some((m) => m.tournament === item.tournament && m.matchNo === item.matchNo && sameTeams(m.matchName, item.matchName))) return { ok: false, reason: "Already in Upcoming / Ongoing." };
  return { ok: true, reason: "" };
}

export function rowsFromScan(found) {
  const seen = new Set();
  const rows = [];
  for (const f of found) {
    const key = [norm(f.tournament), norm(f.teamA), norm(f.teamB), f.date].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ key: `${rows.length}-${key}`, sport: f.sport || "Cricket", tournament: f.tournament || "", teamA: f.teamA, teamB: f.teamB, format: f.format || "", number: f.matchNumber ? String(f.matchNumber) : "", startsAt: f.date && f.time ? `${f.date}T${f.time}` : "", mine: "A", fromWeb: Boolean(f.fromWeb) });
  }
  return rows;
}
