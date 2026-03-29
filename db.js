import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const SPORT_ICONS = { Cricket:"🏏" };

export default {
  prisma,
  SPORT_ICONS,
};
