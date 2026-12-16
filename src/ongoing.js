import { apiCall } from "./api.js";

// Matches the user is following but has not settled. Kept on the account (see routes/ongoing.js).
// A match is removed 2 hours after its usual length (Test: 5 days).
const HOURS = { T10: 1.5, T20: 3.5, HUNDRED: 3, ODI: 8, TEST: 120 };
const OTHER_HOURS = 3;
const GRACE_HOURS = 2;

export const expiryOf = (format, startsAt) => new Date(new Date(startsAt).getTime() + ((HOURS[format] ?? OTHER_HOURS) + GRACE_HOURS) * 3600 * 1000);

export const newId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const fetchOngoing = async () => (await apiCall("/ongoing")).matches || [];
export const saveOngoing = async (item) => {
  const data = { ...item };
  delete data.id;
  delete data.expiresAt; // worked out by the server
  return (await apiCall(`/ongoing/${item.id}`, { method: "PUT", body: JSON.stringify(data) })).match;
};
export const deleteOngoing = (id) => apiCall(`/ongoing/${id}`, { method: "DELETE" });

export function timeLeft(expiresAt) {
  const mins = Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 60000));
  const hours = Math.floor(mins / 60);
  if (hours >= 48) return `${Math.floor(hours / 24)}d ${hours % 24}h left`;
  if (hours) return `${hours}h ${mins % 60}m left`;
  return `${Math.max(1, mins)}m left`;
}

// A date and time for the card: "Today at 7:30 pm", "Tomorrow at 7:30 pm" or "17 Dec at 7:30 pm"
export const startText = (startsAt, now = new Date()) => {
  const d = new Date(startsAt);
  const clock = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
  const midnight = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((midnight(d) - midnight(now)) / 86400000);
  if (days === 0) return `Today at ${clock}`;
  if (days === 1) return `Tomorrow at ${clock}`;
  return `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} at ${clock}`;
};

// A calendar file with one reminder: an alert 30 minutes before the match starts.
// It has no end time, because nobody knows how long a match will last.
export function reminderFile(item) {
  const start = new Date(item.startsAt);
  const stamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const text = (v) => String(v || "").replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, " ");
  const nice = (v) => String(v || "").toLowerCase().replace(/(^|[\s(-])([a-z])/g, (_, a, b) => a + b.toUpperCase()); // "BIG BASH LEAGUE" -> "Big Bash League"
  const clock = start.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).toUpperCase();
  const details = [nice(item.tournament), item.matchNo, item.selection ? `Your team: ${item.selection}` : "", `Starts at ${clock} IST`].filter(Boolean).map(text).join("\\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//BetVault//Match reminder//EN",
    "BEGIN:VEVENT",
    `UID:${item.id}@betvault`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start)}`,
    `SUMMARY:${text(item.matchName)} starts`,
    `DESCRIPTION:${details}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT30M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${text(item.matchName)} starts in 30 minutes`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
}

// Value for <input type="datetime-local"> in the viewer's own time zone
export const toLocalInput = (value) => {
  const d = value ? new Date(value) : new Date();
  const two = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
};

// Money put into the entries of an ongoing match. It stays locked until the result is entered.
export function lockedInvestment(item) {
  const calc = item && item.calc;
  if (!calc) return 0;
  const count = Number(calc.entryCount) || 1;
  const stakes = count === 1 ? [calc.amount] : (calc.layers || []).slice(0, count).map((l) => l.stake);
  return stakes.reduce((sum, v) => sum + (Number(v) > 0 ? Number(v) : 0), 0);
}
