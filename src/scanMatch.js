import { capitals, shortFrom, matchFromPick, matchLabel } from "./seriesData.js";
import { newId, expiryOf } from "./ongoing.js";

// Turns matches read from a picture into saved tournaments, teams and upcoming matches.
const norm = (s) => capitals(s).replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

// "2026-27", "2026/27" and "2026" are seasons, not part of the name
const SEASON = /\b((?:19|20)\d{2})\s*[-\u2013\u2014/]\s*(?:\d{4}|\d{2})\b/;
const seasonYear = (text) => {
  const t = capitals(text);
  const m = SEASON.exec(t) || /\b((?:19|20)\d{2})\b/.exec(t);
  return m ? m[1] : "";
};
const NOISE = new Set(["THE", "OF", "CRICKET", "CLUB", "CC", "SEASON", "EDITION"]);
// Words that make a different team or tournament: "Women", "U19" and so on
const BLOCK = new Set(["W", "WOMEN", "WOMENS", "WOMAN", "LADIES", "GIRLS", "U19", "U23", "U21", "U17", "U16", "A", "XI", "II", "LEGENDS", "MASTERS", "ACADEMY"]);
const tokens = (s) => norm(capitals(s).replace(new RegExp(SEASON.source, "g"), " ").replace(/\b(19|20)\d{2}\b/g, " ")).split(" ").filter((w) => w && !NOISE.has(w));
const initials = (t) => t.map((w) => w[0]).join("");
const noTrailingDigits = (x) => x.replace(/\d+$/, "");

// Well-known tournaments under their short and long names. "Women" versions are their own groups.
const ALIASES = [["BBL", "BIG BASH LEAGUE"], ["WBBL", "WOMENS BIG BASH LEAGUE", "WOMEN S BIG BASH LEAGUE"], ["ILT20", "ILT", "INTERNATIONAL LEAGUE T20", "DP WORLD ILT20"], ["SA20", "SA T20", "SOUTH AFRICA T20"], ["IPL", "INDIAN PREMIER LEAGUE", "TATA IPL"], ["WPL", "WOMENS PREMIER LEAGUE", "WOMEN S PREMIER LEAGUE"], ["PSL", "PAKISTAN SUPER LEAGUE", "HBL PSL"], ["CPL", "CARIBBEAN PREMIER LEAGUE"], ["LPL", "LANKA PREMIER LEAGUE"], ["BPL", "BANGLADESH PREMIER LEAGUE"], ["MLC", "MAJOR LEAGUE CRICKET"], ["THE HUNDRED", "HUNDRED", "100 BALL"], ["T20 BLAST", "VITALITY BLAST", "BLAST"], ["WORLD CUP", "ICC WORLD CUP"]].map((g) => new Set(g.map((x) => x.replace(/[^A-Z0-9]/g, ""))));
const aliasGroup = (joined) => ALIASES.findIndex((g) => g.has(joined));

// Same tournament or team under another spelling: "BBL" = "Big Bash League 2026-27",
// "ILT20" = "International League T20", "Sixers" = "Sydney Sixers". "Women" and "U19" versions stay separate.
export function sameName(a, b) {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.length || !tb.length) return false;
  const ca = ta.join("");
  const cb = tb.join("");
  if (ca === cb) return true;
  const ga = aliasGroup(ca);
  if (ga >= 0 && ga === aliasGroup(cb)) return true;
  const sa = new Set(ta);
  const sb = new Set(tb);
  const differ = [...sa].filter((w) => !sb.has(w)).concat([...sb].filter((w) => !sa.has(w)));
  if (differ.some((w) => BLOCK.has(w))) return false;
  if (noTrailingDigits(ca) === noTrailingDigits(cb) && noTrailingDigits(ca).length >= 3) return true;
  const short = (one, many) => many.length >= 2 && one.length === 1 && (initials(many) === one[0] || initials(many) === noTrailingDigits(one[0]));
  if (short(ta, tb) || short(tb, ta)) return true;
  const [small, big] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  return small.length < big.length && small.join("").length >= 5 && small.every((w) => big.includes(w));
}

const sameTeam = (t, name) => {
  const n = norm(name);
  return norm(t.name) === n || norm(t.short) === n || sameName(t.name, name) || (tokens(name).length >= 2 && initials(tokens(name)) === norm(t.short)) || (tokens(t.name).length >= 2 && initials(tokens(t.name)) === n);
};

const when = (startsAt) => {
  const d = startsAt ? new Date(startsAt) : null;
  const ok = d && !Number.isNaN(d.getTime());
  return { year: ok ? d.getFullYear() : new Date().getFullYear(), month: ok ? d.getMonth() : new Date().getMonth() };
};

// Seasons that run over New Year (like the Big Bash) belong to the year they started in
const seasonYears = (text, startsAt) => {
  const { year, month } = when(startsAt);
  const named = seasonYear(text);
  return [named, String(year), month <= 5 ? String(year - 1) : ""].filter(Boolean);
};

function findTeam(series, name) {
  if (!norm(name)) return null;
  return series.teams.find((t) => norm(t.name) === norm(name) || norm(t.short) === norm(name)) || series.teams.find((t) => sameTeam(t, name)) || null;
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
  const years = seasonYears(row.tournament, row.startsAt);
  const year = years[0];
  const sport = row.sport || "Cricket";
  const cricket = sport === "Cricket";
  const copy = list.map((s) => ({ ...s, teams: s.teams.map((t) => ({ ...t })) }));
  const inYears = (cands) => years.map((y) => cands.find((s) => String(s.year) === y)).find(Boolean);
  let series = row.tournament ? inYears(copy.filter((s) => s.type === "tournament" && s.sport === sport && sameName(s.name, row.tournament))) : undefined;
  if (!series) series = inYears(copy.filter((s) => s.type === "tour" && s.sport === sport && findTeam(s, row.teamA) && findTeam(s, row.teamB)));
  // Two nations playing each other ("Australia Women in Sri Lanka 3 ODI Series", or an ODI/Test with no tournament name) is a tour of those two teams
  const bilateral = cricket && (/\b(series|tour|tours)\b|\bin\b|\bvs?\b/i.test(row.tournament || "") || (!row.tournament && ["ODI", "TEST"].includes(row.format)));
  if (!series && bilateral) {
    const team = (name) => ({ name: capitals(name).slice(0, 60), short: shortFrom(name) || "TM" });
    const a = team(row.teamA);
    const b = team(row.teamB);
    if (a.short === b.short) b.short = `${b.short.slice(0, 4)}2`;
    // "X in Y": Y is the host, and tours save the host first
    const after = (/\bin\s+(.*)$/i.exec(row.tournament || "") || [])[1]?.toUpperCase() || "";
    const firstWord = (name) => tokens(name)[0] || "~";
    const swap = after && after.includes(firstWord(row.teamB)) && !after.includes(firstWord(row.teamA));
    series = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, type: "tour", sport, name: "", year, teams: swap ? [b, a] : [a, b] };
    copy.push(series);
  }
  if (!series) {
    series = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: "tournament",
      sport,
      name: capitals(tokens(row.tournament).join(" ") || "OTHER MATCHES").slice(0, 60),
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
  const number = matchLabel(row.number) ? String(row.number).trim() : "";
  if (!number) return { error: "Enter the match number or stage (3, Qualifier 1, Final...)." };
  let start = new Date(row.startsAt);
  const live = row.status === "Live";
  // A match that is on right now: its start time is already past (or not shown), so count it as started an hour ago
  if (live && (!row.startsAt || Number.isNaN(start.getTime()) || expiryOf(row.format || "T20", start).getTime() <= Date.now())) start = new Date(Date.now() - 3600 * 1000);
  if (Number.isNaN(start.getTime()) || (!live && !row.startsAt)) return { error: "Enter the start time." };
  const r = resolveMatch(list, row);
  if (!r.shortA || !r.shortB || r.shortA === r.shortB) return { error: "The teams do not match the saved tour. Add this match by hand." };
  const cricket = r.series.sport === "Cricket";
  const draw = row.mine === "DRAW" && cricket && (r.series.type === "tournament" && r.series.format ? r.series.format : row.format) === "TEST";
  const mine = row.mine === "B" ? r.shortB : r.shortA;
  const other = row.mine === "B" ? r.shortA : r.shortB;
  const format = r.series.type === "tournament" && r.series.format ? r.series.format : row.format || "T20";
  const pick = { type: r.series.type, seriesId: r.series.id, mine, other, format: cricket ? format : "", number, draw, lose: Boolean(row.lose && format === "TEST") };
  const { match, error } = matchFromPick(pick, r.list, []);
  if (error) return { error };
  const item = {
    id: newId(),
    ...match,
    selection: draw ? (pick.lose ? "Draw to lose" : "Draw") : pick.lose ? `${mine} to lose` : mine,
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
  // blocked: cannot be added at all. Otherwise the person can still fix it (match number, start time)
  const built = buildItem(list, row);
  if (built.error) return { ok: false, blocked: built.error.startsWith("The teams"), reason: built.error };
  const { item } = built;
  if (row.status === "Completed" || (row.status !== "Live" && expiryOf(item.format, new Date(item.startsAt)).getTime() <= now)) return { ok: false, blocked: true, reason: "This match has already finished." };
  if (ongoing.some((m) => m.tournament === item.tournament && m.matchNo === item.matchNo && sameTeams(m.matchName, item.matchName))) return { ok: false, blocked: true, reason: "Already in Upcoming / Ongoing." };
  return { ok: true, blocked: false, reason: "" };
}

export function rowsFromScan(found) {
  const seen = new Set();
  const rows = [];
  for (const f of found) {
    const key = [[norm(f.teamA), norm(f.teamB)].sort().join("|"), f.date].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ key: `${rows.length}-${key}`, sport: f.sport || "Cricket", tournament: f.tournament || "", teamA: f.teamA, teamB: f.teamB, format: f.format || "", number: f.matchNumber ? String(f.matchNumber) : f.stage || "", startsAt: f.date && f.time ? `${f.date}T${f.time}` : "", date: f.date || "", mine: "A", fromWeb: Boolean(f.fromWeb), unconfirmed: Boolean(f.unconfirmed), category: f.category || "", status: f.status || "" });
  }
  return rows;
}
