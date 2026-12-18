import { useState } from "react";
import { S, CalcToggle } from "./ui.jsx";

// Optional match details kept for analysis: odds before the match, the toss and the match winner.
// matchInfo = { odds: { MI: 1.85, KKR: 2.1 }, tossWinner: "MI", tossDecision: "Bat" | "Bowl", winner: "MI" | "Draw" | "No result" }

export const NO_RESULT = "No result";

export const matchTeams = (matchName) => String(matchName || "").split(/\s+vs\s+/i).map((t) => t.trim()).filter(Boolean).slice(0, 2);

// The odds of both teams must not add up to more than 100% (1/odds of each); returns a message or ""
// In a Test match the draw has odds too, and all three together must not be more than 100%.
export const DRAW = "Draw";
const outcomesOf = (teams, test) => (test ? [...teams, DRAW] : teams);

export function oddsError(info, teams, test = false) {
  const o = outcomesOf(teams, test).map((t) => Number((info?.odds || {})[t])).filter((n) => Number.isFinite(n) && n >= 1.01);
  if (o.length < 2) return "";
  const total = o.reduce((sum, x) => sum + 1 / x, 0);
  return total > 1 + 1e-9 ? `The odds ${test ? "of both teams and the draw" : "of both teams"} add up to ${(total * 100).toFixed(1)}%. They must not be more than 100%.` : "";
}

// Keeps only filled values that belong to the two teams; returns null when nothing is filled
export function cleanInfo(info, teams, { cricket = false, test = false } = {}) {
  if (!info || teams.length < 2) return null;
  const out = {};
  const odds = {};
  outcomesOf(teams, test).forEach((t) => {
    const v = Number((info.odds || {})[t]);
    if (Number.isFinite(v) && v >= 1.01 && v <= 1000) odds[t] = Math.round(v * 100) / 100;
  });
  if (Object.keys(odds).length) out.odds = odds;
  if (cricket && teams.includes(info.tossWinner)) {
    out.tossWinner = info.tossWinner;
    if (info.tossDecision === "Bat" || info.tossDecision === "Bowl") out.tossDecision = info.tossDecision;
  }
  if (teams.includes(info.winner) || info.winner === NO_RESULT || (test && info.winner === "Draw")) out.winner = info.winner;
  if (Number(info.invested) > 0) out.invested = Math.round(Number(info.invested) * 100) / 100; // money invested, for the return %
  return Object.keys(out).length ? out : null;
}

// "MI 1.85 / KKR 2.1"
export const oddsText = (info, teams) => [...teams, DRAW].filter((t) => info && info.odds && info.odds[t]).map((t) => `${t} ${info.odds[t]}`).join(" / ");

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

// hideWinner: the "match won by" choice is shown elsewhere (the form's Result section)
export function MatchInfoFields({ teams, value, onChange, cricket = false, test = false, remark, onRemark, hideWinner = false }) {
  const [auto, setAuto] = useState({}); // which odds were worked out rather than typed
  if (teams.length < 2) return null;
  const v = value || {};
  const set = (patch) => onChange({ ...v, ...patch });
  // Type one team's back odds and the other team's are worked out as you type (1/odds adds up to 1).
  // They can be changed; a number you typed yourself is never overwritten.
  const changeOdds = (team, text) => {
    // With a draw there are three outcomes, so nothing is worked out for you
    const other = test ? null : teams.find((t) => t !== team);
    const odds = { ...(v.odds || {}), [team]: text };
    const nextAuto = { ...auto, [team]: false };
    const a = Number(text);
    if (other && (!(v.odds || {})[other] || auto[other])) {
      if (a > 1) { odds[other] = String(Math.ceil((a / (a - 1)) * 100 - 1e-9) / 100); nextAuto[other] = true; }
      else { odds[other] = ""; nextAuto[other] = false; }
    }
    setAuto(nextAuto);
    set({ odds });
  };
  const teamOptions = teams.map((t) => ({ key: t, label: t }));
  const outcomes = outcomesOf(teams, test);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px", padding: "12px", border: "1px solid rgba(184,134,11,0.25)", borderRadius: "12px", background: "rgba(184,134,11,0.04)" }}>
      <span style={{ ...S.label, marginBottom: 0 }}>MATCH DETAILS (OPTIONAL)</span>
      <div>
        <span style={S.label}>ODDS BEFORE THE MATCH (BACK)</span>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          {outcomes.map((t) => (
            <label key={t} style={{ minWidth: 0 }}>
              <span style={{ ...S.label, fontSize: "10px" }}>{t}</span>
              <input type="number" inputMode="decimal" min="1" step="0.01" aria-label={`Odds of ${t}`} value={(v.odds || {})[t] ?? ""} onChange={(e) => changeOdds(t, e.target.value)} onWheel={(e) => e.currentTarget.blur()} placeholder="e.g. 1.85" style={S.input} />
            </label>
          ))}
        </div>
        {(() => {
          const filled = teams.filter((t) => Number((v.odds || {})[t]) > 1);
          const empty = teams.find((t) => !(v.odds || {})[t]);
          return !test && filled.length === 1 && empty ? (
            <button type="button" onClick={() => changeOdds(filled[0], String((v.odds || {})[filled[0]]))} style={{ marginTop: "8px", padding: "6px 10px", borderRadius: "8px", border: "1px solid rgba(184,134,11,0.35)", background: "rgba(184,134,11,0.1)", color: "#8A6508", fontSize: "12px", fontWeight: "700", cursor: "pointer", fontFamily: "inherit" }}>Work out {empty} odds</button>
          ) : null;
        })()}
        {oddsError(v, teams, test)
          ? <p role="alert" style={{ fontSize: "12px", color: "#9B2C2C", fontWeight: "600", margin: "6px 0 0" }}>{oddsError(v, teams, test)}</p>
          : <p style={{ fontSize: "11px", color: "#8A8270", margin: "6px 0 0" }}>{test ? "Enter the odds of both teams and the draw. Together they must not be more than 100%." : "Enter one team's odds and the other is worked out. You can change it. Both together must not be more than 100%."}</p>}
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
      {!hideWinner && (
        <div>
          <span style={S.label}>MATCH WON BY</span>
          <CalcToggle value={v.winner || ""} onChange={(winner) => set({ winner: winner === v.winner ? "" : winner })} options={[...teamOptions, ...(test ? [{ key: "Draw", label: "Draw" }] : []), { key: NO_RESULT, label: "No result" }]} />
        </div>
      )}
      {onRemark && (
        <label style={{ display: "block" }}>
          <span style={S.label}>REMARK</span>
          <textarea value={remark || ""} onChange={(e) => onRemark(e.target.value)} placeholder="What happened?" style={{ ...S.input, minHeight: "56px", resize: "vertical" }} />
        </label>
      )}
    </div>
  );
}
