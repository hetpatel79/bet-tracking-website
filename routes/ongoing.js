import db from "../db.js";
import { cleanMatchInfo, oddsTotalError } from "./bets.js";

// Matches the user is following but has not settled yet. One row per match; the table is created here if missing.
let ready = null;
function ensureTable() {
  if (!ready) {
    ready = db.prisma
      .$executeRawUnsafe(
        `CREATE TABLE IF NOT EXISTS "UserOngoing" (
          "id" TEXT PRIMARY KEY,
          "userId" TEXT NOT NULL,
          "data" JSONB NOT NULL,
          "expiresAt" TIMESTAMPTZ NOT NULL,
          "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
        )`
      )
      .then(() => db.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "UserOngoing_userId_idx" ON "UserOngoing" ("userId")`))
      .catch((err) => {
        ready = null;
        throw err;
      });
  }
  return ready;
}

const FORMATS = ["T20", "ODI", "TEST", "T10", "HUNDRED"];
// Usual length of a match in hours. A match is removed 2 hours after it should have finished.
const HOURS = { T10: 1.5, T20: 3.5, HUNDRED: 3, ODI: 8, TEST: 120 };
const OTHER_HOURS = 3;
const GRACE_HOURS = 2;
const MAX_PER_USER = 50;
const DAY = 24 * 3600 * 1000;

export const expiryOf = (format, startsAt) => new Date(startsAt.getTime() + ((HOURS[format] ?? OTHER_HOURS) + GRACE_HOURS) * 3600 * 1000);

const str = (value, max) => String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);
const small = (value, max) => {
  if (value === null || value === undefined) return null;
  if (typeof value !== "object" || Array.isArray(value)) return undefined;
  const json = JSON.stringify(value);
  return json.length <= max ? JSON.parse(json) : undefined;
};

// Returns { data, expiresAt } or { error }
export function cleanOngoing(body, now = Date.now()) {
  if (!body || typeof body !== "object") return { error: "Invalid match" };
  const startsAt = new Date(body.startsAt);
  if (Number.isNaN(startsAt.getTime())) return { error: "Enter the match start date and time." };
  if (startsAt.getTime() > now + 30 * DAY) return { error: "The start time is too far ahead." };
  const format = FORMATS.includes(body.format) ? body.format : "";
  const expiresAt = expiryOf(format, startsAt);
  if (expiresAt.getTime() <= now) return { error: "That match has already finished, so enter the profit or loss directly." };

  const sport = str(body.sport, 40);
  const tournament = str(body.tournament, 120);
  const matchNo = str(body.matchNo, 60);
  const matchName = str(body.matchName, 60);
  const selection = str(body.selection, 40);
  if (!sport || !tournament || !matchNo || !matchName || !selection) return { error: "Match details are incomplete." };
  const pick = small(body.pick, 2000);
  const calc = small(body.calc, 20000);
  const summary = small(body.summary, 20000);
  if (pick === undefined || calc === undefined || summary === undefined) return { error: "Invalid match" };
  const matchInfo = cleanMatchInfo(body.matchInfo);
  const oddsProblem = oddsTotalError(matchInfo);
  if (oddsProblem) return { error: oddsProblem };
  return {
    expiresAt,
    data: { sport, tournament, matchNo, matchName, selection, format, startsAt: startsAt.toISOString(), pick: pick || {}, matchInfo, remark: str(body.remark, 1000), calc, summary },
  };
}

export const getOngoing = async (req, res) => {
  await ensureTable();
  await db.prisma.$executeRaw`DELETE FROM "UserOngoing" WHERE "userId" = ${req.user.id} AND "expiresAt" <= now()`;
  const rows = await db.prisma.$queryRaw`SELECT "id", "data", "expiresAt" FROM "UserOngoing" WHERE "userId" = ${req.user.id} ORDER BY "expiresAt" ASC`;
  res.json({ matches: rows.map((r) => ({ ...r.data, id: r.id, expiresAt: new Date(r.expiresAt).toISOString() })) });
};

export const saveOngoing = async (req, res) => {
  const id = String(req.params.id || "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) return res.status(400).json({ message: "Invalid match" });
  const { data, expiresAt, error } = cleanOngoing(req.body);
  if (error) return res.status(400).json({ message: error });
  await ensureTable();
  const existing = await db.prisma.$queryRaw`SELECT "userId" FROM "UserOngoing" WHERE "id" = ${id}`;
  if (existing.length && existing[0].userId !== req.user.id) return res.status(404).json({ message: "Not found" });
  if (!existing.length) {
    const count = await db.prisma.$queryRaw`SELECT count(*)::int AS "n" FROM "UserOngoing" WHERE "userId" = ${req.user.id} AND "expiresAt" > now()`;
    if (count[0].n >= MAX_PER_USER) return res.status(400).json({ message: `You can follow up to ${MAX_PER_USER} matches at a time.` });
  }
  const json = JSON.stringify(data);
  await db.prisma.$executeRaw`
    INSERT INTO "UserOngoing" ("id", "userId", "data", "expiresAt", "updatedAt")
    VALUES (${id}, ${req.user.id}, ${json}::jsonb, ${expiresAt.toISOString()}::timestamptz, now())
    ON CONFLICT ("id") DO UPDATE SET "data" = EXCLUDED."data", "expiresAt" = EXCLUDED."expiresAt", "updatedAt" = now()
    WHERE "UserOngoing"."userId" = ${req.user.id}`;
  res.json({ match: { ...data, id, expiresAt: expiresAt.toISOString() } });
};

export const deleteOngoing = async (req, res) => {
  await ensureTable();
  await db.prisma.$executeRaw`DELETE FROM "UserOngoing" WHERE "id" = ${String(req.params.id || "")} AND "userId" = ${req.user.id}`;
  res.json({ deleted: true });
};
