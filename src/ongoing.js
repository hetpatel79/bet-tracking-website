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

// A date and time for the card, e.g. "13 Dec, 7:30 pm"
export const startText = (startsAt) =>
  new Date(startsAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });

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
