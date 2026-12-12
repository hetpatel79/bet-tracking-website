import { S, CalcToggle } from "./ui.jsx";

// Optional match details kept for analysis: odds before the match, the toss and the match winner.
// matchInfo = { odds: { MI: 1.85, KKR: 2.1 }, tossWinner: "MI", tossDecision: "Bat" | "Bowl", winner: "MI" | "Draw" | "No result" }

export const NO_RESULT = "No result";

export const matchTeams = (matchName) => String(matchName || "").split(/\s+vs\s+/i).map((t) => t.trim()).filter(Boolean).slice(0, 2);

// The odds of both teams must not add up to more than 100% (1/odds of each); returns a message or ""
export function oddsError(info, teams) {
  const o = teams.map((t) => Number((info?.odds || {})[t])).filter((n) => Number.isFinite(n) && n >= 1.01);
  if (o.length < 2) return "";
  const total = o.reduce((sum, x) => sum + 1 / x, 0);
  return total > 1 + 1e-9 ? `The odds of both teams add up to ${(total * 100).toFixed(1)}%. They must not be more than 100%.` : "";
}

// Keeps only filled values that belong to the two teams; returns null when nothing is filled
export function cleanInfo(info, teams, { cricket = false, test = false } = {}) {
  if (!info || teams.length < 2) return null;
  const out = {};
  const odds = {};
  teams.forEach((t) => {
    const v = Number((info.odds || {})[t]);
    if (Number.isFinite(v) && v >= 1.01 && v <= 1000) odds[t] = Math.round(v * 100) / 100;
  });
  if (Object.keys(odds).length) out.odds = odds;
  if (cricket && teams.includes(info.tossWinner)) {
    out.tossWinner = info.tossWinner;
    if (info.tossDecision === "Bat" || info.tossDecision === "Bowl") out.tossDecision = info.tossDecision;
  }
  if (teams.includes(info.winner) || info.winner === NO_RESULT || (test && info.winner === "Draw")) out.winner = info.winner;
  return Object.keys(out).length ? out : null;
}

// "MI 1.85 / KKR 2.1"
export const oddsText = (info, teams) => teams.filter((t) => info && info.odds && info.odds[t]).map((t) => `${t} ${info.odds[t]}`).join(" / ");

// One readable line for the match card
export function infoLine(info, teams) {
  if (!info) return [];
  const parts = [];
  const o = oddsText(info, teams);
  if (o) parts.push(`Odds ${o}`);
  if (info.tossWinner) parts.push(`Toss: ${info.tossWinner}${info.tossDecision ? ` chose to ${info.tossDecision === "Bat" ? "bat" : "bowl"}` : ""}`);
  if (info.winner) parts.push(info.winner === NO_RESULT || info.winner === "Draw" ? `Result: ${info.winner}` : `Won: ${info.winner}`);
  return parts;
}

export function MatchInfoFields({ teams, value, onChange, cricket = false, test = false }) {
  if (teams.length < 2) return null;
  const v = value || {};
  const set = (patch) => onChange({ ...v, ...patch });
  // Type one team's back odds and the other team's are worked out (1/odds adds up to 1); they can still be changed
  const fillOther = (team) => {
    const other = teams.find((t) => t !== team);
    const a = Number((v.odds || {})[team]);
    if (!other || !(a > 1) || (v.odds || {})[other]) return;
    set({ odds: { ...(v.odds || {}), [other]: String(Math.ceil((a / (a - 1)) * 100 - 1e-9) / 100) } }); // rounded up so the total stays within 100%
  };
  const teamOptions = teams.map((t) => ({ key: t, label: t }));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px", padding: "12px", border: "1px solid rgba(184,134,11,0.25)", borderRadius: "12px", background: "rgba(184,134,11,0.04)" }}>
      <span style={{ ...S.label, marginBottom: 0 }}>MATCH DETAILS (OPTIONAL)</span>
      <div>
        <span style={S.label}>ODDS BEFORE THE MATCH (BACK)</span>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          {teams.map((t) => (
            <label key={t} style={{ minWidth: 0 }}>
              <span style={{ ...S.label, fontSize: "10px" }}>{t}</span>
              <input type="number" inputMode="decimal" min="1" step="0.01" aria-label={`Odds of ${t}`} value={(v.odds || {})[t] ?? ""} onChange={(e) => set({ odds: { ...(v.odds || {}), [t]: e.target.value } })} onBlur={() => fillOther(t)} onWheel={(e) => e.currentTarget.blur()} placeholder="e.g. 1.85" style={S.input} />
            </label>
          ))}
        </div>
        {oddsError(v, teams)
          ? <p role="alert" style={{ fontSize: "12px", color: "#9B2C2C", fontWeight: "600", margin: "6px 0 0" }}>{oddsError(v, teams)}</p>
          : <p style={{ fontSize: "11px", color: "#8A8270", margin: "6px 0 0" }}>Enter one team's odds and the other is worked out. You can change it. Both together must not be more than 100%.</p>}
      </div>
      {cricket && (
        <>
          <div>
            <span style={S.label}>TOSS WON BY</span>
            <CalcToggle value={v.tossWinner || ""} onChange={(tossWinner) => set({ tossWinner: tossWinner === v.tossWinner ? "" : tossWinner })} options={teamOptions} />
          </div>
          {v.tossWinner && (
            <div>
              <span style={S.label}>{v.tossWinner} CHOSE TO</span>
              <CalcToggle value={v.tossDecision || ""} onChange={(tossDecision) => set({ tossDecision })} options={[{ key: "Bat", label: "Bat first" }, { key: "Bowl", label: "Bowl first" }]} />
            </div>
          )}
        </>
      )}
      <div>
        <span style={S.label}>MATCH WON BY</span>
        <CalcToggle value={v.winner || ""} onChange={(winner) => set({ winner: winner === v.winner ? "" : winner })} options={[...teamOptions, ...(test ? [{ key: "Draw", label: "Draw" }] : []), { key: NO_RESULT, label: "No result" }]} />
      </div>
    </div>
  );
}
