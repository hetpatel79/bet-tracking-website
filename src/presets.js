// Ready-made cricket leagues, so a new tournament starts with its teams already filled in.
// Teams change from year to year, so the form tells the person to check them.
const t = (name, short) => ({ name, short });

export const PRESETS = [
  { name: "IPL", format: "T20", teams: [t("CHENNAI SUPER KINGS", "CSK"), t("MUMBAI INDIANS", "MI"), t("ROYAL CHALLENGERS BENGALURU", "RCB"), t("KOLKATA KNIGHT RIDERS", "KKR"), t("DELHI CAPITALS", "DC"), t("SUNRISERS HYDERABAD", "SRH"), t("RAJASTHAN ROYALS", "RR"), t("PUNJAB KINGS", "PBKS"), t("LUCKNOW SUPER GIANTS", "LSG"), t("GUJARAT TITANS", "GT")] },
  { name: "BBL", format: "T20", teams: [t("ADELAIDE STRIKERS", "ADS"), t("BRISBANE HEAT", "BRH"), t("HOBART HURRICANES", "HOB"), t("MELBOURNE RENEGADES", "REN"), t("MELBOURNE STARS", "STA"), t("PERTH SCORCHERS", "SCO"), t("SYDNEY SIXERS", "SIX"), t("SYDNEY THUNDER", "THU")] },
  { name: "SA20", format: "T20", teams: [t("MI CAPE TOWN", "MICT"), t("DURBAN'S SUPER GIANTS", "DSG"), t("JOBURG SUPER KINGS", "JSK"), t("PAARL ROYALS", "PR"), t("PRETORIA CAPITALS", "PC"), t("SUNRISERS EASTERN CAPE", "SEC")] },
  { name: "ILT20", format: "T20", teams: [t("ABU DHABI KNIGHT RIDERS", "ADKR"), t("DESERT VIPERS", "DV"), t("DUBAI CAPITALS", "DC"), t("GULF GIANTS", "GG"), t("MI EMIRATES", "MIE"), t("SHARJAH WARRIORS", "SW")] },
  { name: "THE HUNDRED", format: "HUNDRED", teams: [t("BIRMINGHAM PHOENIX", "BPH"), t("LONDON SPIRIT", "LS"), t("MANCHESTER ORIGINALS", "MO"), t("NORTHERN SUPERCHARGERS", "NS"), t("OVAL INVINCIBLES", "OVI"), t("SOUTHERN BRAVE", "SB"), t("TRENT ROCKETS", "TR"), t("WELSH FIRE", "WF")] },
  { name: "PSL", format: "T20", teams: [t("ISLAMABAD UNITED", "IU"), t("KARACHI KINGS", "KK"), t("LAHORE QALANDARS", "LQ"), t("MULTAN SULTANS", "MS"), t("PESHAWAR ZALMI", "PZ"), t("QUETTA GLADIATORS", "QG")] },
  { name: "CPL", format: "T20", teams: [t("ANTIGUA & BARBUDA FALCONS", "ABF"), t("BARBADOS ROYALS", "BR"), t("GUYANA AMAZON WARRIORS", "GAW"), t("SAINT LUCIA KINGS", "SLK"), t("ST KITTS & NEVIS PATRIOTS", "SKN"), t("TRINBAGO KNIGHT RIDERS", "TKR")] },
  { name: "WPL", format: "T20", teams: [t("MUMBAI INDIANS", "MI"), t("DELHI CAPITALS", "DC"), t("ROYAL CHALLENGERS BENGALURU", "RCB"), t("UP WARRIORZ", "UPW"), t("GUJARAT GIANTS", "GG")] },
];

// Tournaments the person already saved, newest first, one per name, set up for the next year
export function earlierTournaments(series, thisYear = new Date().getFullYear()) {
  const latest = new Map();
  for (const s of series) {
    if (s.type !== "tournament" || s.sport !== "Cricket") continue;
    const key = String(s.name).trim().toUpperCase();
    const year = Number(s.year) || 0;
    if (!latest.has(key) || year > Number(latest.get(key).year)) latest.set(key, s);
  }
  return [...latest.values()]
    .sort((a, b) => Number(b.year) - Number(a.year))
    .map((s) => ({ name: s.name, format: s.format || "T20", year: String(Math.max(Number(s.year) + 1, thisYear)), teams: s.teams.map((x) => ({ name: x.name, short: x.short })), from: s.year }));
}
