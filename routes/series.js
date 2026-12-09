import db from "../db.js";

// Each user's saved tournaments and tours, with their teams, kept as one JSON list.
// The table is created here if it is missing, so no separate migration step is needed.
let ready = null;
function ensureTable() {
  if (!ready) {
    ready = db.prisma
      .$executeRawUnsafe(
        `CREATE TABLE IF NOT EXISTS "UserSeries" (
          "userId" TEXT PRIMARY KEY,
          "data" JSONB NOT NULL DEFAULT '[]',
          "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
        )`
      )
      .catch((err) => {
        ready = null; // try again on the next request
        throw err;
      });
  }
  return ready;
}

const text = (value, max) => String(value ?? "").trim().replace(/\s+/g, " ").toUpperCase().slice(0, max);

// Keeps only the fields the app uses and rejects anything malformed
function clean(list) {
  if (!Array.isArray(list) || list.length > 200) return null;
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (!item || typeof item !== "object") return null;
    const id = String(item.id ?? "").slice(0, 64);
    const type = item.type === "tour" ? "tour" : item.type === "tournament" ? "tournament" : null;
    const year = String(item.year ?? "");
    const teams = Array.isArray(item.teams) ? item.teams : null;
    if (!id || seen.has(id) || !type || !/^(19|20)\d\d$/.test(year) || !teams || teams.length < 2 || teams.length > 30) return null;
    if (type === "tour" && teams.length !== 2) return null;
    const cleanTeams = teams.map((t) => ({ name: text(t?.name, 60), short: text(t?.short, 6) }));
    if (cleanTeams.some((t) => !t.name || !t.short)) return null;
    const name = text(item.name, 60);
    const sport = String(item.sport ?? "").trim().slice(0, 30);
    if (!sport || (type === "tournament" && !name)) return null;
    seen.add(id);
    out.push({ id, type, sport, name: type === "tour" ? "" : name, year, teams: cleanTeams });
  }
  return out;
}

export const getSeries = async (req, res) => {
  try {
    await ensureTable();
    const rows = await db.prisma.$queryRaw`SELECT "data" FROM "UserSeries" WHERE "userId" = ${req.user.id}`;
    // saved: false means nothing has been stored yet (as opposed to an empty list)
    res.json({ saved: rows.length > 0, series: rows.length ? rows[0].data : [] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};

export const saveSeries = async (req, res) => {
  try {
    const series = clean(req.body?.series);
    if (!series) return res.status(400).json({ message: "Invalid tournaments list" });
    await ensureTable();
    const json = JSON.stringify(series);
    await db.prisma.$executeRaw`
      INSERT INTO "UserSeries" ("userId", "data", "updatedAt")
      VALUES (${req.user.id}, ${json}::jsonb, now())
      ON CONFLICT ("userId") DO UPDATE SET "data" = EXCLUDED."data", "updatedAt" = now()`;
    res.json({ saved: true, series });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};
