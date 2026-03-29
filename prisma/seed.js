import { PrismaClient } from "@prisma/client";
import bcryptjs from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const hash1 = await bcryptjs.hash("het123", 10);
  const hash2 = await bcryptjs.hash("demo123", 10);

  const het = await prisma.user.upsert({
    where: { username: "het" },
    update: {},
    create: {
      username: "het",
      email: "het@gmail.com",
      passwordHash: hash1,
      walletBalance: 15230,
      bets: {
        create: [
          { sport: "Cricket", tournament: "IPL 2026", matchName: "CSK vs MI", matchNo: "M1", betType: "Back", selection: "CSK", odds: 1.85, stake: 1000, result: "Win", profitLoss: 850, date: new Date("2026-01-15") },
          { sport: "Football", tournament: "Premier League", matchName: "Arsenal vs Chelsea", matchNo: "GW22", betType: "Back", selection: "Arsenal", odds: 2.1, stake: 500, result: "Loss", profitLoss: -500, date: new Date("2026-01-18") }
        ]
      }
    }
  });

  await prisma.user.upsert({
    where: { username: "demo" },
    update: {},
    create: {
      username: "demo",
      email: "demo@gmail.com",
      passwordHash: hash2,
      walletBalance: 8500,
      bets: {
        create: [
          { sport: "Football", tournament: "Champions League", matchName: "Man City vs PSG", matchNo: "QF1", betType: "Back", selection: "Man City", odds: 1.7, stake: 2000, result: "Win", profitLoss: 1400, date: new Date("2026-01-10") }
        ]
      }
    }
  });

  console.log("Seeding done.");
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
