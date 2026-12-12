// "Ongoing matches": calculator results the user chose to keep on Home.
// Kept on this device only. Each one disappears after 24 hours (5 days 5 hours for a Test match).
const HOUR = 3600 * 1000;
const keyFor = (owner) => `bv-ongoing-${owner}`;

export const lifeFor = (format) => (format === "TEST" ? 125 : 24) * HOUR;

export function loadOngoing(owner) {
  try {
    const list = JSON.parse(localStorage.getItem(keyFor(owner)) || "[]");
    const now = Date.now();
    return Array.isArray(list) ? list.filter((m) => m && m.id && m.expiresAt > now && m.state && m.summary) : [];
  } catch {
    return [];
  }
}

export function storeOngoing(owner, list) {
  try {
    localStorage.setItem(keyFor(owner), JSON.stringify(list));
  } catch {
    /* storage unavailable: the list just lives until reload */
  }
}

// Adds a new item, or updates the one with the same id (its time is counted again from now).
export function upsertOngoing(owner, item) {
  const now = Date.now();
  const entry = { ...item, createdAt: now, expiresAt: now + lifeFor(item.state.matchInfo && item.state.matchInfo.format) };
  const list = loadOngoing(owner);
  const next = list.some((m) => m.id === entry.id) ? list.map((m) => (m.id === entry.id ? entry : m)) : [entry, ...list];
  storeOngoing(owner, next);
  return next;
}

export function removeOngoing(owner, id) {
  const next = loadOngoing(owner).filter((m) => m.id !== id);
  storeOngoing(owner, next);
  return next;
}

export function timeLeft(expiresAt) {
  const mins = Math.max(0, Math.round((expiresAt - Date.now()) / 60000));
  const hours = Math.floor(mins / 60);
  if (hours >= 48) return `${Math.floor(hours / 24)}d ${hours % 24}h left`;
  if (hours) return `${hours}h left`;
  return `${Math.max(1, mins)}m left`;
}
