import db from "./db.js";

// One-time fresh start. Set RESET_ALL_DATA to any text (for example "2026-12-10") in the server settings
// and restart: every account, match and tournament is deleted once. The text is remembered, so leaving
// the setting in place does nothing on later restarts; use a different text to reset again.
export async function resetIfRequested() {
  const token = (process.env.RESET_ALL_DATA || "").trim();
  if (!token) return;
  try {
    await db.prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "ResetLog" ("token" TEXT PRIMARY KEY, "doneAt" TIMESTAMPTZ NOT NULL DEFAULT now())`);
    const done = await db.prisma.$queryRaw`SELECT 1 FROM "ResetLog" WHERE "token" = ${token}`;
    if (done.length) {
      console.log("RESET_ALL_DATA already used, nothing deleted.");
      return;
    }
    await db.prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "UserSeries" ("userId" TEXT PRIMARY KEY, "data" JSONB NOT NULL DEFAULT '[]', "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now())`);
    await db.prisma.$transaction([
      db.prisma.$executeRawUnsafe(`DELETE FROM "Bet"`),
      db.prisma.$executeRawUnsafe(`DELETE FROM "UserSeries"`),
      db.prisma.$executeRawUnsafe(`DELETE FROM "User"`),
      db.prisma.$executeRaw`INSERT INTO "ResetLog" ("token") VALUES (${token})`,
    ]);
    console.log("RESET_ALL_DATA: all accounts and data were deleted.");
  } catch (err) {
    console.error("RESET_ALL_DATA failed, nothing was deleted:", err.message);
  }
}
