// Short names follow Cricbuzz. Ready-made cricket leagues, so a new tournament starts with its teams already filled in.
// Teams change from year to year, so the form tells the person to check them.
const t = (name, short) => ({ name, short });

export const PRESETS = [
  { name: "IPL", format: "T20", teams: [t("CHENNAI SUPER KINGS", "CSK"), t("MUMBAI INDIANS", "MI"), t("ROYAL CHALLENGERS BENGALURU", "RCB"), t("KOLKATA KNIGHT RIDERS", "KKR"), t("DELHI CAPITALS", "DC"), t("SUNRISERS HYDERABAD", "SRH"), t("RAJASTHAN ROYALS", "RR"), t("PUNJAB KINGS", "PBKS"), t("LUCKNOW SUPER GIANTS", "LSG"), t("GUJARAT TITANS", "GT")] },
  { name: "BBL", format: "T20", teams: [t("ADELAIDE STRIKERS", "ADS"), t("BRISBANE HEAT", "BRH"), t("HOBART HURRICANES", "HBH"), t("MELBOURNE RENEGADES", "MLR"), t("MELBOURNE STARS", "MLS"), t("PERTH SCORCHERS", "PRS"), t("SYDNEY SIXERS", "SYS"), t("SYDNEY THUNDER", "SYT")] },
  { name: "SA20", format: "T20", teams: [t("MI CAPE TOWN", "MICT"), t("DURBAN'S SUPER GIANTS", "DSG"), t("JOBURG SUPER KINGS", "JSK"), t("PAARL ROYALS", "PR"), t("PRETORIA CAPITALS", "PC"), t("SUNRISERS EASTERN CAPE", "SEC")] },
  { name: "THE HUNDRED", format: "HUNDRED", teams: [t("BIRMINGHAM PHOENIX", "BRM"), t("LONDON SPIRIT", "LDN"), t("MANCHESTER SUPER GIANTS", "MSG"), t("SUNRISERS LEEDS", "SUL"), t("MI LONDON", "MIL"), t("SOUTHERN BRAVE", "SOU"), t("TRENT ROCKETS", "TRE"), t("WELSH FIRE", "WEF")] },
];

// Tournaments saved in an earlier year, newest first, one per name, ready for this year.
// A league runs once a year, so one already saved for this year is not offered again.
export function earlierTournaments(series, thisYear = new Date().getFullYear()) {
  const latest = new Map();
  for (const s of series) {
    if (s.type !== "tournament" || s.sport !== "Cricket") continue;
    const key = String(s.name).trim().toUpperCase();
    const year = Number(s.year) || 0;
    if (!latest.has(key) || year > Number(latest.get(key).year)) latest.set(key, s);
  }
  return [...latest.values()]
    .filter((s) => Number(s.year) < thisYear)
    .sort((a, b) => Number(b.year) - Number(a.year))
    .map((s) => ({ name: s.name, format: s.format || "T20", year: String(thisYear), teams: s.teams.map((x) => ({ name: x.name, short: x.short })), from: s.year }));
}
