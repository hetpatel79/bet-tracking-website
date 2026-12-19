import { useState, useMemo } from "react";
import { Activity, Flame, Share2, Download } from "lucide-react";
import { shareResultImage, canShareImage } from "./shareImage.js";
import { MatchInfoFields, cleanInfo, matchTeams, infoLine, oddsError } from "./MatchInfo.jsx";
import { S, withRange, DateInput } from "./ui.jsx";
import { SPORT_ICONS, fmt, fmtD, pl, RC, dayOf, buildMatchSummaries, investedOf, returnOf, returnOfMatches, pctText } from "./matchData.js";

export function StatsCards({ bets, statsFilters, onStatsFilterChange }) {
  const matchSummaries = useMemo(() => buildMatchSummaries(bets), [bets]);

  const filtered = matchSummaries.filter((m) => {
    if (statsFilters.tournament !== "all" && m.tournament !== statsFilters.tournament) return false;
    if (statsFilters.dateFrom && m.date < statsFilters.dateFrom) return false;
    if (statsFilters.dateTo && m.date > statsFilters.dateTo) return false;
    return true;
  });

  const total = filtered.length;
  const win = filtered.filter((m) => m.result === "Win").length;
  const loss = filtered.filter((m) => m.result === "Loss").length;
  const netPL = filtered.reduce((sum, m) => sum + Number(m.netPL || 0), 0);
  const totalReturn = returnOfMatches(filtered).pct;
  const winRate = total > 0 ? Math.round((win / total) * 100) : 0;

  const tournaments = [...new Set(matchSummaries.map((m) => m.tournament))];
  const hasActiveFilter = Object.values(statsFilters).some((v) => v && v !== "all");

  const cards = [
    { icon: <Activity size={16} />, label: "Total P/L", val: pl(netPL), sub: `${total} total matches${pctText(totalReturn) ? ` • ${pctText(totalReturn)} return` : ""}`, col: netPL >= 0 ? "#1F7A4D" : "#9B2C2C" },
    { icon: <Flame size={16} />, label: "Win Rate", val: `${winRate}%`, sub: `${win} profit • ${loss} loss`, col: "#B5720E" },

  ];

  return (
    <div>
      <div style={{ marginBottom: "14px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", background: "rgba(27, 23, 16, 0.04)", border: "1px solid rgba(184,134,11,0.25)", borderRadius: "12px", padding: "12px" }}>
        <label style={{ gridColumn: "1 / -1" }}>
          <span style={S.label}>TOURNAMENT / TOUR</span>
          <select value={statsFilters.tournament} onChange={(e) => onStatsFilterChange({ ...statsFilters, tournament: e.target.value })} style={S.input}>
            <option value="all">All Tournaments & Tours</option>
            {tournaments.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        {[["dateFrom", "FROM"], ["dateTo", "TO"]].map(([key, label]) => (
          <label key={key} style={{ minWidth: 0 }}>
            <span style={S.label}>{label}</span>
            <DateInput value={statsFilters[key]} min={key === "dateTo" ? statsFilters.dateFrom || undefined : undefined} max={key === "dateFrom" ? statsFilters.dateTo || undefined : undefined} onChange={(e) => onStatsFilterChange(withRange(statsFilters, key, e.target.value))} style={S.input} />
          </label>
        ))}
        {hasActiveFilter && (
          <button onClick={() => onStatsFilterChange({ tournament: "all", dateFrom: "", dateTo: "" })} style={{ gridColumn: "1 / -1", padding: "8px 12px", background: "rgba(155,44,44,0.1)", border: "1px solid rgba(155,44,44,0.25)", borderRadius: "8px", color: "#9B2C2C", fontSize: "12px", fontWeight: "600", cursor: "pointer" }}>
            Reset
          </button>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: "12px" }}>
        {cards.map((c, i) => (
          <div key={i} className="stat-card" style={{ ...S.card, padding: "18px 20px", cursor: "default" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
              <span style={{ fontSize: "12px", fontWeight: "600", color: "#A69C87" }}>{c.label}</span>
              <div style={{ width: "28px", height: "28px", borderRadius: "8px", background: `${c.col}18`, display: "flex", alignItems: "center", justifyContent: "center", color: c.col }}>{c.icon}</div>
            </div>
            <div style={{ fontSize: "22px", fontWeight: "800", color: c.col, fontFamily: "DM Mono,monospace", letterSpacing: "-0.5px" }}>{c.val}</div>
            <div style={{ fontSize: "11px", color: "#A69C87", marginTop: "4px" }}>{c.sub}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

const TODAY = () => new Date().toLocaleDateString("en-CA");
const small = { ...S.input, padding: "8px 10px", fontSize: "13px" };

export function MatchCard({ fullName = "", bets, onUpdateBet, onDeleteBet }) {
  const [editLearning, setEditLearning] = useState(false);
  const [learningRemark, setLearningRemark] = useState(bets[0]?.learningRemark || "");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({}); // match fields
  const [entries, setEntries] = useState({}); // entry id -> its fields
  if (!bets || bets.length === 0) return null;

  const bet0 = bets[0];
  const matchDate = bets.map((b) => dayOf(b.date)).filter(Boolean).sort().slice(-1)[0] || ""; // same day the summary uses
  const teams = bet0.matchName.split(" vs ").map((t) => t.trim()).filter(Boolean);
  const netPL = bets.reduce((sum, b) => sum + Number(b.profitLoss || 0), 0);
  const totalStake = bets.reduce((sum, b) => sum + Number(b.stake || 0), 0);
  const matchReturn = pctText(returnOf(bets).pct);
  const anyPending = bets.some((b) => b.result === "Pending");
  const matchResult = anyPending ? "Pending" : netPL > 0 ? "Win" : netPL < 0 ? "Loss" : "Void";
  const isSettled = !anyPending;
  const isManualMatch = bets.some((b) => b.isManual);
  const isTestMatch = /^TEST\b/i.test(String(bet0.matchNo || "")); // a Test can end in a draw
  const rc = RC[matchResult] || RC.Pending;
  const info = (bets.find((b) => b.matchInfo) || {}).matchInfo || null;
  const infoParts = infoLine(info, matchTeams(bet0.matchName));

  const actionIconBtn = (tone) => ({
    padding: "6px 10px",
    borderRadius: "6px",
    background: tone === "danger" ? "rgba(155,44,44,0.15)" : "rgba(184,134,11,0.15)",
    border: tone === "danger" ? "1px solid rgba(155,44,44,0.35)" : "1px solid rgba(184,134,11,0.35)",
    color: tone === "danger" ? "#9B2C2C" : "#D4AF37",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: "700",
    lineHeight: 1,
  });

  // Older entries still waiting for a result can be settled by tapping the winner
  const handleWinnerClick = (winner) => {
    if (isSettled) return;
    bets.forEach((bet) => {
      if (bet.result !== "Pending") return;
      const isLay = (bet.betType || bet.type || "Back") === "Lay";
      const selectionWon = bet.selection === winner;
      const odds = Number(bet.odds);
      const stake = Number(bet.stake);
      let result, profitLoss;
      if (isLay) {
        result = selectionWon ? "Loss" : "Win";
        profitLoss = selectionWon ? -((odds - 1) * stake) : stake;
      } else {
        result = selectionWon ? "Win" : "Loss";
        profitLoss = selectionWon ? (odds - 1) * stake : -stake;
      }
      onUpdateBet(bet.id, { result, profitLoss });
    });
  };

  const handleDeleteMatch = () => {
    if (!window.confirm(`Delete entire match "${bet0.matchName}" and all ${bets.length} entr${bets.length === 1 ? "y" : "ies"}?`)) return;
    bets.forEach((bet) => onDeleteBet(bet.id));
  };

  // A picture of the finished match: who won and the profit or loss
  const shareResult = () => {
    const picks = [...new Set(bets.map((b) => b.selection).filter(Boolean))];
    const when = matchDate ? new Date(`${matchDate}T00:00:00`) : new Date();
    shareResultImage({
      date: when.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
      fileDate: matchDate,
      details: [bet0.tournament, bet0.matchNo && bet0.matchNo !== "Manual" ? bet0.matchNo : ""].filter(Boolean).join("  ·  "),
      title: bet0.matchName,
      team: picks.join(", "),
      teamLabel: picks.length === 1 && picks[0] === "Draw" ? "Your pick" : picks.length > 1 ? "Your teams" : "Your team",
      result: { winner: info && info.winner, loss: netPL < 0, amount: `₹${Math.abs(Math.round(netPL)).toLocaleString("en-IN")}` },
    });
  };
  const ShareIcon = canShareImage() ? Share2 : Download;

  const startEdit = () => {
    setForm({
      sport: bet0.sport || "",
      tournament: bet0.tournament || "",
      matchName: bet0.matchName || "",
      matchNo: bet0.matchNo || "",
      matchRemark: bet0.matchRemark || (isManualMatch ? bet0.remark : "") || "", // one remark for a manual entry
      matchInfo: info || {},
      date: matchDate,
    });
    const next = {};
    bets.forEach((b) => {
      next[b.id] = {
        selection: b.selection || "",
        remark: b.remark || "",
        outcome: Number(b.profitLoss) < 0 ? "loss" : "profit",
        amount: b.isManual ? String(Math.abs(Number(b.profitLoss || 0)) || "") : "",
        odds: b.odds, stake: b.stake, result: b.result, betType: b.betType || b.type || "Back",
      };
    });
    setEntries(next);
    setEditing(true);
  };

  const save = () => {
    if (!form.matchName.trim()) return alert("Match name is required");
    if (form.date && form.date > TODAY()) return alert("The date cannot be in the future.");
    const oddsProblem = oddsError(form.matchInfo, matchTeams(form.matchName), /^TEST/i.test(form.matchNo));
    if (oddsProblem) return alert(oddsProblem);
    const patches = [];
    for (const b of bets) {
      const e = entries[b.id];
      if (b.isManual) {
        const amount = parseFloat(e.amount);
        if (!(amount > 0)) return alert("Enter the profit or loss amount.");
        patches.push({ selection: e.selection, profitLoss: e.outcome === "loss" ? -amount : amount, remark: "" });
      } else {
        const odds = parseFloat(e.odds);
        const stake = parseFloat(e.stake);
        if (isNaN(odds) || isNaN(stake) || odds < 1 || stake < 1) return alert("Enter valid odds (≥1) and stake (≥1)");
        patches.push({ selection: e.selection, odds, stake, result: e.result, betType: e.betType || "Back", remark: e.remark });
      }
    }
    const matchPatch = {
      sport: form.sport,
      tournament: form.tournament,
      matchName: form.matchName,
      matchNo: form.matchNo,
      matchRemark: form.matchRemark,
      // the details are only touched when the match name still names two teams
      ...(matchTeams(form.matchName).length === 2 ? { matchInfo: cleanInfo(form.matchInfo, matchTeams(form.matchName), { cricket: /^cricket$/i.test(form.sport.trim()), test: /^TEST/i.test(form.matchNo) }) || {} } : {}),
      ...(form.date && form.date !== matchDate ? { date: form.date } : {}),
    };
    bets.forEach((b, i) => onUpdateBet(b.id, { ...matchPatch, ...patches[i] }));
    setEditing(false);
  };

  const setE = (id, patch) => setEntries((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  const teamChoices = (isTestMatch ? [...teams, "Draw"] : teams);
  const field = (label, node) => (
    <div>
      <label style={{ ...S.label, fontSize: "10px" }}>{label}</label>
      {node}
    </div>
  );

  const editForm = (
    <div style={{ ...S.card, padding: "12px", marginBottom: "12px", background: "rgba(184,134,11,0.08)", display: "flex", flexDirection: "column", gap: "12px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
        {field("SPORT", <input value={form.sport} onChange={(e) => setForm({ ...form, sport: e.target.value })} style={small} />)}
        {field("TOURNAMENT / TOUR", <input value={form.tournament} onChange={(e) => setForm({ ...form, tournament: e.target.value })} style={small} />)}
      </div>
      {field("MATCH NAME", <input value={form.matchName} onChange={(e) => setForm({ ...form, matchName: e.target.value })} style={small} />)}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
        {field("DATE", <DateInput aria-label="Match date" value={form.date || ""} max={TODAY()} onChange={(e) => setForm({ ...form, date: e.target.value })} style={small} />)}
        {field("MATCH NO.", <input value={form.matchNo} onChange={(e) => setForm({ ...form, matchNo: e.target.value })} style={small} />)}
      </div>
      {bets.some((b) => b.isManual) && matchTeams(form.matchName).length === 2 && field("AMOUNT INVESTED (₹, optional)", <input type="number" inputMode="decimal" min="0" aria-label="Amount invested" placeholder="e.g. 2000, for the return %" value={(form.matchInfo && form.matchInfo.invested) || ""} onChange={(e) => setForm({ ...form, matchInfo: { ...(form.matchInfo || {}), invested: e.target.value } })} style={small} />)}

      {bets.map((b, i) => {
        const e = entries[b.id] || {};
        return (
          <div key={b.id} style={{ display: "flex", flexDirection: "column", gap: "10px", paddingTop: "10px", borderTop: "1px solid rgba(184,134,11,0.25)" }}>
            <p style={{ fontSize: "11px", fontWeight: "700", color: "#8A6508", margin: 0 }}>{bets.length > 1 ? `ENTRY ${i + 1}` : "YOUR ENTRY"}</p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              {field(b.isManual ? "YOUR TEAM" : "SELECTION", (
                <select value={e.selection || ""} onChange={(ev) => setE(b.id, { selection: ev.target.value })} style={small}>
                  {!teamChoices.includes(e.selection) && <option value={e.selection || ""}>{e.selection || "Select"}</option>}
                  {teamChoices.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              ))}
              {b.isManual ? field("RESULT", (
                <select value={e.outcome} onChange={(ev) => setE(b.id, { outcome: ev.target.value })} style={small}>
                  <option value="profit">Profit</option>
                  <option value="loss">Loss</option>
                </select>
              )) : field("TYPE", (
                <select value={e.betType} onChange={(ev) => setE(b.id, { betType: ev.target.value })} style={small}>
                  <option value="Back">Back</option>
                  <option value="Lay">Lay</option>
                </select>
              ))}
              {b.isManual ? field("AMOUNT (₹)", <input type="number" inputMode="decimal" min="0" aria-label="Amount" value={e.amount} onChange={(ev) => setE(b.id, { amount: ev.target.value })} style={small} />) : (
                <>
                  {field("ODDS", <input type="number" step="0.01" value={e.odds} onChange={(ev) => setE(b.id, { odds: ev.target.value })} style={small} />)}
                  {field("STAKE (₹)", <input type="number" value={e.stake} onChange={(ev) => setE(b.id, { stake: ev.target.value })} style={small} />)}
                  {field("RESULT", (
                    <select value={e.result} onChange={(ev) => setE(b.id, { result: ev.target.value })} style={small}>
                      {["Pending", "Win", "Loss", "Void"].map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  ))}
                </>
              )}
            </div>
            {!b.isManual && field("ENTRY REMARK", <input value={e.remark} onChange={(ev) => setE(b.id, { remark: ev.target.value })} placeholder="Optional remark" style={small} />)}
            {bets.length > 1 && (
              <button type="button" onClick={() => window.confirm("Delete this entry?") && onDeleteBet(b.id)} style={{ alignSelf: "flex-start", background: "none", border: "none", color: "#9B2C2C", fontSize: "12px", fontWeight: "600", cursor: "pointer", padding: 0 }}>Delete this entry</button>
            )}
          </div>
        );
      })}

      <div style={{ paddingTop: "10px", borderTop: "1px solid rgba(184,134,11,0.25)" }}>
        <MatchInfoFields teams={matchTeams(form.matchName)} value={form.matchInfo} onChange={(matchInfo) => setForm({ ...form, matchInfo })} cricket={/^cricket$/i.test(form.sport.trim())} test={/^TEST/i.test(form.matchNo)} remark={form.matchRemark} onRemark={(matchRemark) => setForm({ ...form, matchRemark })} />
      </div>

      <div style={{ display: "flex", gap: "8px" }}>
        <button type="button" onClick={save} style={{ flex: 1, padding: "10px", borderRadius: "8px", border: "none", background: "rgba(31,122,77,0.2)", color: "#1F7A4D", fontSize: "13px", fontWeight: "700", cursor: "pointer" }}>Save</button>
        <button type="button" onClick={() => setEditing(false)} style={{ flex: 1, padding: "10px", borderRadius: "8px", border: "1px solid rgba(27,23,16,0.1)", background: "transparent", color: "#8A8270", fontSize: "13px", fontWeight: "700", cursor: "pointer" }}>Cancel</button>
      </div>
    </div>
  );

  return (
    <div className="match-card" style={{ ...S.card, borderLeft: `4px solid ${rc.lbdr}`, padding: "18px", boxShadow: "0 2px 12px rgba(120, 90, 20, 0.08)" }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "14px", gap: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span style={{ fontSize: "22px" }}>{SPORT_ICONS[bet0.sport] || "🎯"}</span>
          <div>
            <p style={{ fontSize: "14px", fontWeight: "700", color: "#1B1710" }}>{bet0.sport}</p>
            <p style={{ fontSize: "12px", color: "#A69C87", marginTop: "2px" }}>{bet0.tournament}</p>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", justifyContent: "flex-end" }}>
          <span style={{ padding: "4px 11px", borderRadius: "6px", background: rc.badge, color: rc.cls, fontSize: "11px", fontWeight: "700", border: `1px solid ${rc.border}` }}>{matchResult}</span>
          {isSettled && <button title={canShareImage() ? "Share result as image" : "Download result image"} aria-label="Share result" onClick={shareResult} style={{ ...actionIconBtn("primary"), display: "flex", alignItems: "center" }}><ShareIcon size={14} aria-hidden="true" /></button>}
          <button title="Edit match" onClick={startEdit} style={actionIconBtn("primary")}>✏️</button>
          <button title="Delete match" onClick={handleDeleteMatch} style={actionIconBtn("danger")}>🗑️</button>
        </div>
      </div>

      {editing ? editForm : (
        <>
          <p style={{ fontSize: "14px", fontWeight: "600", color: "#3A3323", marginBottom: "10px" }}>{bet0.matchName}{bet0.matchNo && bet0.matchNo !== "Manual" && <span style={{ fontSize: "12px", color: "#8A8270" }}> · {bet0.matchNo}</span>}{fullName && fullName.toUpperCase() !== String(bet0.matchName).toUpperCase() && <span style={{ display: "block", fontSize: "11px", fontWeight: "500", color: "#8A8270", marginTop: "3px", overflowWrap: "anywhere" }}>{fullName}</span>}{matchDate && <span style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#8A8270", marginTop: "3px" }}>{fmtD(matchDate)}</span>}</p>

          {infoParts.length > 0 && <p style={{ fontSize: "12px", color: "#6B6252", marginTop: "-4px", marginBottom: "10px", lineHeight: 1.5 }}>{infoParts.join(" · ")}</p>}

          {bet0.matchRemark && (
            <div style={{ fontSize: "12px", color: "#D4AF37", marginBottom: "12px", padding: "8px 12px", background: "rgba(212,175,55,0.1)", borderRadius: "6px", borderLeft: "2px solid rgba(212,175,55,0.5)" }}>
              📝 <strong>Match Note:</strong> {bet0.matchRemark}
            </div>
          )}

          <div style={{ background: "rgba(27,23,16,0.02)", borderRadius: "8px", padding: "10px 0", marginBottom: "12px", overflow: "auto" }}>
            {bets.map((bet, i) => (
              <div key={bet.id} style={{ display: "flex", alignItems: "center", padding: "10px 12px", borderBottom: i < bets.length - 1 ? "1px solid rgba(27,23,16,0.05)" : "none", gap: "12px", fontSize: "12px" }}>
                <div style={{ flex: 1 }}>
                  <span style={{ color: "#6B6252" }}>
                    {bet.isManual ? (bet.selection ? "Your team" : "Entry") : `${bet.betType || bet.type || "Back"} on`} <strong style={{ color: "#3A3323" }}>{bet.selection || (bet.isManual ? "" : "N/A")}</strong>
                  </span>
                  {bet.remark && bet.remark !== bet0.matchRemark && <p style={{ fontSize: "11px", color: "#D4AF37", marginTop: "2px", fontStyle: "italic" }}>📝 {bet.remark}</p>}
                </div>
                {!bet.isManual && (
                  <div style={{ color: "#6B6252", textAlign: "right", minWidth: "80px" }}>
                    <div>Odds: <strong style={{ color: "#1B1710", fontFamily: "DM Mono" }}>{Number(bet.odds).toFixed(2)}</strong></div>
                    <div>Stake: <strong style={{ color: "#1B1710", fontFamily: "DM Mono" }}>{fmt(bet.stake)}</strong></div>
                  </div>
                )}
                <p style={{ color: Number(bet.profitLoss) > 0 ? "#1F7A4D" : Number(bet.profitLoss) < 0 ? "#9B2C2C" : "#8A8270", fontSize: "13px", fontWeight: "700", fontFamily: "DM Mono", textAlign: "right", minWidth: "60px", margin: 0 }}>{pl(bet.profitLoss || 0)}{investedOf(bet) > 0 && <span style={{ display: "block", fontSize: "11px", fontWeight: "600" }}>{pctText(((Number(bet.profitLoss) || 0) / investedOf(bet)) * 100)}</span>}</p>
              </div>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: isManualMatch ? "1fr" : "1fr 1fr", gap: "12px", marginBottom: "12px", padding: "10px 12px", background: "rgba(184,134,11,0.08)", borderRadius: "8px" }}>
            {isManualMatch ? (
              <div>
                <p style={{ fontSize: "10px", color: "#D4AF37", marginBottom: "2px", fontWeight: "700" }}>Result</p>
                <p style={{ fontSize: "16px", fontWeight: "800", color: netPL > 0 ? "#1F7A4D" : netPL < 0 ? "#9B2C2C" : "#8A8270", fontFamily: "DM Mono" }}>{netPL >= 0 ? "Profit " : "Loss "}{pl(netPL)}{matchReturn && <span style={{ fontSize: "13px", fontWeight: "700" }}> ({matchReturn})</span>}</p>
              </div>
            ) : (
              <>
                <div>
                  <p style={{ fontSize: "10px", color: "#A69C87", marginBottom: "2px" }}>Total Stake</p>
                  <p style={{ fontSize: "13px", fontWeight: "700", color: "#6B6252", fontFamily: "DM Mono" }}>{fmt(totalStake)}</p>
                </div>
                <div>
                  <p style={{ fontSize: "10px", color: "#A69C87", marginBottom: "2px" }}>Match P/L</p>
                  <p style={{ fontSize: "13px", fontWeight: "700", color: netPL > 0 ? "#1F7A4D" : netPL < 0 ? "#9B2C2C" : "#8A8270", fontFamily: "DM Mono" }}>{pl(netPL)}{matchReturn && <span style={{ fontSize: "11px", fontWeight: "600" }}> ({matchReturn})</span>}</p>
                </div>
              </>
            )}
          </div>

          {!isSettled && (
            <div style={{ display: "flex", gap: "8px", marginBottom: "12px", flexWrap: "wrap" }}>
              {[...teams.map((t) => [t, `${t} Won`]), ...(isTestMatch ? [["Draw", "Match Drawn"]] : [])].map(([key, label]) => (
                <button key={key} onClick={() => handleWinnerClick(key)} style={{ flex: 1, minWidth: "120px", padding: "10px 12px", borderRadius: "8px", border: "2px solid rgba(184,134,11,0.3)", background: "rgba(184,134,11,0.15)", color: "#D4AF37", fontSize: "12px", fontWeight: "600", cursor: "pointer" }}>{label}</button>
              ))}
            </div>
          )}

          {isSettled && (
            <div style={{ padding: "12px", background: "rgba(31,122,77,0.08)", border: "1px solid rgba(31,122,77,0.3)", borderRadius: "8px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
                <span style={{ fontSize: "12px", fontWeight: "700", color: "#1F7A4D" }}>💡 Learning Remark</span>
                <button onClick={() => setEditLearning(!editLearning)} style={{ background: "none", border: "none", color: "#1F7A4D", cursor: "pointer", fontSize: "12px", fontWeight: "600" }}>{editLearning ? "Done" : "Edit"}</button>
              </div>
              {editLearning ? (
                <textarea
                  value={learningRemark}
                  onChange={(e) => setLearningRemark(e.target.value)}
                  onBlur={() => {
                    bets.forEach((bet) => onUpdateBet(bet.id, { learningRemark }));
                    setEditLearning(false);
                  }}
                  placeholder="What did you learn from this match?"
                  style={{ ...S.input, resize: "vertical", minHeight: "60px", fontFamily: "'Inter', system-ui", width: "100%" }}
                />
              ) : (
                <p style={{ fontSize: "12px", color: learningRemark ? "#1F7A4D" : "#A69C87", margin: 0, fontStyle: "italic" }}>{learningRemark || "No learning notes added yet"}</p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
