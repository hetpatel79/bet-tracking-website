import { useState, useMemo } from "react";
import { Activity, Flame } from "lucide-react";
import { MatchInfoFields, cleanInfo, matchTeams, infoLine } from "./MatchInfo.jsx";
import { S, withRange, DateInput } from "./ui.jsx";
import { SPORT_ICONS, fmt, fmtD, pl, RC, dayOf, buildMatchSummaries } from "./matchData.js";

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
  const pending = filtered.filter((m) => m.result === "Pending").length;
  const netPL = filtered.reduce((sum, m) => sum + Number(m.netPL || 0), 0);
  const winRate = total - pending > 0 ? Math.round((win / (total - pending)) * 100) : 0;

  const tournaments = [...new Set(matchSummaries.map((m) => m.tournament))];
  const hasActiveFilter = Object.values(statsFilters).some((v) => v && v !== "all");

  const cards = [
    { icon: <Activity size={16} />, label: "Total P/L", val: pl(netPL), sub: `${total} total matches`, col: netPL >= 0 ? "#1F7A4D" : "#9B2C2C" },
    { icon: <Flame size={16} />, label: "Win Rate", val: `${winRate}%`, sub: `${win}W • ${loss}L • ${pending} Pending`, col: "#B5720E" },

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

export function MatchCard({ fullName = "", bets, onUpdateBet, onAddBet, onDeleteBet, availableBalance, lockedAmount, totalWalletBalance }) {
  const [showAddBet, setShowAddBet] = useState(false);
  const [newBet, setNewBet] = useState({ type: "Back", selection: "", odds: "", stake: "" });
  const [editLearning, setEditLearning] = useState(false);
  const [learningRemark, setLearningRemark] = useState(bets[0]?.learningRemark || "");
  const [editingBetId, setEditingBetId] = useState(null);
  const [editBetData, setEditBetData] = useState({});
  const [editingMatch, setEditingMatch] = useState(false);
  const [matchEditData, setMatchEditData] = useState({ sport: "", tournament: "", matchName: "", matchNo: "", matchRemark: "" });
  const isManualMatch = bets.some((b) => b.isManual);
  if (!bets || bets.length === 0) return null;

  const bet0 = bets[0];
  const matchDate = bets.map((b) => dayOf(b.date)).filter(Boolean).sort().slice(-1)[0] || ""; // same day the summary uses
  const teams = bet0.matchName.split(" vs ").map((t) => t.trim()).filter(Boolean);
  const netPL = bets.reduce((sum, b) => sum + Number(b.profitLoss || 0), 0);
  const totalStake = bets.reduce((sum, b) => sum + Number(b.stake || 0), 0);
  const anyPending = bets.some((b) => b.result === "Pending");
  const matchResult = anyPending ? "Pending" : netPL > 0 ? "Win" : netPL < 0 ? "Loss" : "Void";
  const isSettled = !anyPending;
  const isTestMatch = /^TEST\b/i.test(String(bet0.matchNo || "")); // a Test can end in a draw
  const rc = RC[matchResult] || RC.Pending;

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

  const handleWinnerClick = (winner) => {
    if (isSettled) return;
    bets.forEach((bet) => {
      if (bet.result !== "Pending") return; // skip already settled bets
      const betType = bet.betType || bet.type || "Back";
      const isLay = betType === "Lay";
      const selectionWon = bet.selection === winner;
      const odds = Number(bet.odds);
      const stake = Number(bet.stake);
      let result, profitLoss;
      if (isLay) {
        // Lay: you WIN when your selection LOSES, you LOSE when your selection WINS
        // Lay win = stake (backer pays you), Lay loss = (odds - 1) * stake (liability)
        if (selectionWon) {
          result = "Loss";
          profitLoss = -((odds - 1) * stake);
        } else {
          result = "Win";
          profitLoss = stake;
        }
      } else {
        // Back: standard
        if (selectionWon) {
          result = "Win";
          profitLoss = (odds - 1) * stake;
        } else {
          result = "Loss";
          profitLoss = -stake;
        }
      }
      onUpdateBet(bet.id, { result, profitLoss });
    });
  };

  const handleDeleteMatch = () => {
    if (!window.confirm(`Delete entire match "${bet0.matchName}" and all ${bets.length} bet(s)?`)) return;
    bets.forEach((bet) => onDeleteBet(bet.id));
  };

  const startEditBet = (bet) => {
    setEditingBetId(bet.id);
    setEditBetData({
      odds: bet.odds,
      stake: bet.stake,
      result: bet.result,
      selection: bet.selection,
      betType: bet.betType || bet.type || "Back",
      remark: bet.remark || "",
      date: dayOf(bet.date) || "",
      amount: bet.isManual ? String(Math.abs(Number(bet.profitLoss || 0)) || "") : "",
      outcome: Number(bet.profitLoss) < 0 ? "loss" : "profit",
    });
  };

  const saveEditBet = (betId, manual) => {
    if (editBetData.date && editBetData.date > new Date().toLocaleDateString("en-CA")) {
      alert("The date cannot be in the future.");
      return;
    }
    if (manual) {
      const amount = parseFloat(editBetData.amount);
      if (!(amount > 0)) {
        alert("Enter the profit or loss amount.");
        return;
      }
      onUpdateBet(betId, {
        selection: editBetData.selection,
        profitLoss: editBetData.outcome === "loss" ? -amount : amount,
        remark: editBetData.remark,
        ...(editBetData.date ? { date: editBetData.date } : {}),
      });
      setEditingBetId(null);
      return;
    }
    const odds = parseFloat(editBetData.odds);
    const stake = parseFloat(editBetData.stake);
    if (isNaN(odds) || isNaN(stake) || odds < 1 || stake < 1) {
      alert("Enter valid odds (≥1) and stake (≥1)");
      return;
    }
    onUpdateBet(betId, {
      odds,
      stake,
      result: editBetData.result,
      selection: editBetData.selection,
      betType: editBetData.betType || "Back",
      remark: editBetData.remark,
      ...(editBetData.date ? { date: editBetData.date } : {}),
    });
    setEditingBetId(null);
  };

  const startEditMatch = () => {
    setMatchEditData({
      sport: bet0.sport || "",
      tournament: bet0.tournament || "",
      matchName: bet0.matchName || "",
      matchNo: bet0.matchNo || "",
      matchRemark: bet0.matchRemark || "",
      matchInfo: (bets.find((b) => b.matchInfo) || {}).matchInfo || {},
      date: matchDate,
    });
    setEditingMatch(true);
  };

  const saveEditMatch = () => {
    if (!matchEditData.matchName.trim()) {
      alert("Match name is required");
      return;
    }
    if (matchEditData.date && matchEditData.date > new Date().toLocaleDateString("en-CA")) {
      alert("The date cannot be in the future.");
      return;
    }
    const newDate = matchEditData.date && matchEditData.date !== matchDate ? { date: matchEditData.date } : {};
    bets.forEach((bet) =>
      onUpdateBet(bet.id, {
        ...newDate,
        sport: matchEditData.sport,
        tournament: matchEditData.tournament,
        matchName: matchEditData.matchName,
        matchNo: matchEditData.matchNo,
        matchRemark: matchEditData.matchRemark,
        matchInfo: cleanInfo(matchEditData.matchInfo, matchTeams(matchEditData.matchName), { cricket: matchEditData.sport === "Cricket", test: /^TEST/i.test(matchEditData.matchNo) }) || {},
      }),
    );
    setEditingMatch(false);
  };

  const addAnotherBet = () => {
    if (!newBet.selection || !newBet.odds || !newBet.stake) {
      alert("Fill selection, odds and stake");
      return;
    }

    onAddBet({
      sport: bet0.sport,
      tournament: bet0.tournament,
      matchName: bet0.matchName,
      matchNo: bet0.matchNo,
      ...((bets.find((b) => b.matchInfo) || {}).matchInfo ? { matchInfo: (bets.find((b) => b.matchInfo) || {}).matchInfo } : {}),
      bets: [
        {
          betType: newBet.type,
          type: newBet.type,
          selection: newBet.selection,
          odds: parseFloat(newBet.odds),
          stake: parseFloat(newBet.stake),
          remark: "",
          learningRemark: "",
        },
      ],
    });

    setNewBet({ type: "Back", selection: "", odds: "", stake: "" });
    setShowAddBet(false);
  };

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
          <span style={{ padding: "4px 11px", borderRadius: "6px", background: rc.badge, color: rc.cls, fontSize: "11px", fontWeight: "700", border: `1px solid ${rc.border}` }}>
            {matchResult}
          </span>

          <button title="Edit match" onClick={startEditMatch} style={actionIconBtn("primary")}>✏️</button>
          <button title="Delete match" onClick={handleDeleteMatch} style={actionIconBtn("danger")}>🗑️</button>
        </div>
      </div>

      {editingMatch ? (
        <div style={{ ...S.card, padding: "12px", marginBottom: "12px", background: "rgba(184,134,11,0.08)" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "10px" }}>
            <div>
              <label style={{ ...S.label, fontSize: "10px" }}>SPORT</label>
              <input value={matchEditData.sport} onChange={(e) => setMatchEditData({ ...matchEditData, sport: e.target.value })} style={S.input} />
            </div>
            <div>
              <label style={{ ...S.label, fontSize: "10px" }}>TOURNAMENT / TOUR</label>
              <input value={matchEditData.tournament} onChange={(e) => setMatchEditData({ ...matchEditData, tournament: e.target.value })} style={S.input} />
            </div>
          </div>
          <div style={{ marginBottom: "10px" }}>
            <label style={{ ...S.label, fontSize: "10px" }}>MATCH NAME</label>
            <input value={matchEditData.matchName} onChange={(e) => setMatchEditData({ ...matchEditData, matchName: e.target.value })} style={S.input} />
          </div>
          <div style={{ marginBottom: "10px" }}>
            <label style={{ ...S.label, fontSize: "10px" }}>DATE</label>
            <DateInput aria-label="Match date" value={matchEditData.date || ""} max={new Date().toLocaleDateString("en-CA")} onChange={(e) => setMatchEditData({ ...matchEditData, date: e.target.value })} style={S.input} />
          </div>
          <div style={{ marginBottom: "10px" }}>
            <label style={{ ...S.label, fontSize: "10px" }}>MATCH NO.</label>
            <input value={matchEditData.matchNo} onChange={(e) => setMatchEditData({ ...matchEditData, matchNo: e.target.value })} style={S.input} />
          </div>
          <div style={{ marginBottom: "10px" }}>
            <MatchInfoFields teams={matchTeams(matchEditData.matchName)} value={matchEditData.matchInfo} onChange={(matchInfo) => setMatchEditData({ ...matchEditData, matchInfo })} cricket={matchEditData.sport === "Cricket"} test={/^TEST/i.test(matchEditData.matchNo)} />
          </div>
          <div style={{ marginBottom: "10px" }}>
            <label style={{ ...S.label, fontSize: "10px" }}>MATCH REMARK</label>
            <textarea value={matchEditData.matchRemark} onChange={(e) => setMatchEditData({ ...matchEditData, matchRemark: e.target.value })} style={{ ...S.input, resize: "vertical", minHeight: "60px" }} />
          </div>
          <div style={{ display: "flex", gap: "6px" }}>
            <button onClick={saveEditMatch} style={{ flex: 1, padding: "8px", borderRadius: "6px", border: "none", background: "rgba(31,122,77,0.2)", color: "#1F7A4D", fontSize: "11px", fontWeight: "700", cursor: "pointer" }}>
              Save Match
            </button>
            <button onClick={() => setEditingMatch(false)} style={{ flex: 1, padding: "8px", borderRadius: "6px", border: "1px solid rgba(27,23,16,0.1)", background: "transparent", color: "#8A8270", fontSize: "11px", fontWeight: "700", cursor: "pointer" }}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <p style={{ fontSize: "14px", fontWeight: "600", color: "#3A3323", marginBottom: "10px" }}>{bet0.matchName}{bet0.matchNo && bet0.matchNo !== "Manual" && <span style={{ fontSize: "12px", color: "#8A8270" }}> · {bet0.matchNo}</span>}{fullName && fullName.toUpperCase() !== String(bet0.matchName).toUpperCase() && <span style={{ display: "block", fontSize: "11px", fontWeight: "500", color: "#8A8270", marginTop: "3px", overflowWrap: "anywhere" }}>{fullName}</span>}{matchDate && <span style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#8A8270", marginTop: "3px" }}>{fmtD(matchDate)}</span>}</p>

          {infoLine((bets.find((b) => b.matchInfo) || {}).matchInfo, matchTeams(bet0.matchName)).length > 0 && (
            <p style={{ fontSize: "12px", color: "#6B6252", marginTop: "-4px", marginBottom: "10px", lineHeight: 1.5 }}>
              {infoLine((bets.find((b) => b.matchInfo) || {}).matchInfo, matchTeams(bet0.matchName)).join(" · ")}
            </p>
          )}

          {bet0.matchRemark && (
            <div style={{ fontSize: "12px", color: "#D4AF37", marginBottom: "12px", padding: "8px 12px", background: "rgba(212,175,55,0.1)", borderRadius: "6px", borderLeft: "2px solid rgba(212,175,55,0.5)" }}>
              📝 <strong>Match Note:</strong> {bet0.matchRemark}
            </div>
          )}
        </>
      )}

      <div style={{ background: "rgba(27,23,16,0.02)", borderRadius: "8px", padding: "10px 0", marginBottom: "12px", overflow: "auto" }}>
        {bets.map((bet, i) => (
          <div key={bet.id}>
            {editingBetId === bet.id ? (
              <div style={{ padding: "12px", borderBottom: i < bets.length - 1 ? "1px solid rgba(27,23,16,0.05)" : "none", background: "rgba(184,134,11,0.08)" }}>
                <p style={{ fontSize: "11px", fontWeight: "700", color: "#D4AF37", marginBottom: "8px" }}>Edit Bet #{i + 1}</p>
                {bet.isManual ? (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginBottom: "8px" }}>
                      <div>
                        <label style={{ ...S.label, fontSize: "10px" }}>YOUR TEAM</label>
                        <select value={editBetData.selection} onChange={(e) => setEditBetData({ ...editBetData, selection: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }}>
                          {!(isTestMatch ? [...teams, "Draw"] : teams).includes(editBetData.selection) && <option value={editBetData.selection}>{editBetData.selection || "Select"}</option>}
                          {(isTestMatch ? [...teams, "Draw"] : teams).map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                      </div>
                      <div>
                        <label style={{ ...S.label, fontSize: "10px" }}>RESULT</label>
                        <select value={editBetData.outcome} onChange={(e) => setEditBetData({ ...editBetData, outcome: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }}>
                          <option value="profit">Profit</option>
                          <option value="loss">Loss</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ ...S.label, fontSize: "10px" }}>AMOUNT (₹)</label>
                        <input type="number" inputMode="decimal" min="0" aria-label="Amount" value={editBetData.amount} onChange={(e) => setEditBetData({ ...editBetData, amount: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }} />
                      </div>
                      <div>
                        <label style={{ ...S.label, fontSize: "10px" }}>DATE</label>
                        <DateInput aria-label="Entry date" value={editBetData.date} max={new Date().toLocaleDateString("en-CA")} onChange={(e) => setEditBetData({ ...editBetData, date: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }} />
                      </div>
                    </div>
                    <div style={{ marginBottom: "8px" }}>
                      <label style={{ ...S.label, fontSize: "10px" }}>REMARK</label>
                      <input value={editBetData.remark} onChange={(e) => setEditBetData({ ...editBetData, remark: e.target.value })} placeholder="Optional remark" style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }} />
                    </div>
                  </>
                ) : (
                  <>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "8px", marginBottom: "8px" }}>
                  <div>
                    <label style={{ ...S.label, fontSize: "10px" }}>SELECTION</label>
                    <select value={editBetData.selection} onChange={(e) => setEditBetData({ ...editBetData, selection: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }}>
                      {(isTestMatch ? [...teams, "Draw"] : teams).map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ ...S.label, fontSize: "10px" }}>ODDS</label>
                    <input type="number" step="0.01" value={editBetData.odds} onChange={(e) => setEditBetData({ ...editBetData, odds: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }} />
                  </div>
                  <div>
                    <label style={{ ...S.label, fontSize: "10px" }}>STAKE</label>
                    <input type="number" value={editBetData.stake} onChange={(e) => setEditBetData({ ...editBetData, stake: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }} />
                  </div>
                  <div>
                    <label style={{ ...S.label, fontSize: "10px" }}>RESULT</label>
                    <select value={editBetData.result} onChange={(e) => setEditBetData({ ...editBetData, result: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }}>
                      <option value="Pending">Pending</option>
                      <option value="Win">Win</option>
                      <option value="Loss">Loss</option>
                      <option value="Void">Void</option>
                    </select>
                  </div>
                </div>

                <div style={{ marginBottom: "8px" }}>
                  <label style={{ ...S.label, fontSize: "10px" }}>REMARK</label>
                  <input value={editBetData.remark} onChange={(e) => setEditBetData({ ...editBetData, remark: e.target.value })} placeholder="Optional remark" style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }} />
                </div>
                <div style={{ marginBottom: "8px" }}>
                  <label style={{ ...S.label, fontSize: "10px" }}>DATE</label>
                  <DateInput aria-label="Entry date" value={editBetData.date} max={new Date().toLocaleDateString("en-CA")} onChange={(e) => setEditBetData({ ...editBetData, date: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }} />
                </div>
                  </>
                )}

                <div style={{ display: "flex", gap: "6px" }}>
                  <button onClick={() => saveEditBet(bet.id, bet.isManual)} style={{ flex: 1, padding: "7px", borderRadius: "6px", border: "none", background: "rgba(31,122,77,0.2)", color: "#1F7A4D", fontSize: "11px", fontWeight: "600", cursor: "pointer" }}>
                    Save
                  </button>

                  <button onClick={() => setEditingBetId(null)} style={{ flex: 1, padding: "7px", borderRadius: "6px", border: "1px solid rgba(27,23,16,0.1)", background: "transparent", color: "#8A8270", fontSize: "11px", fontWeight: "600", cursor: "pointer" }}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", alignItems: "center", padding: "10px 12px", borderBottom: i < bets.length - 1 ? "1px solid rgba(27,23,16,0.05)" : "none", gap: "12px", fontSize: "12px" }}>
                <div style={{ flex: 1 }}>
                  <span style={{ color: "#6B6252" }}>
                    {bet.isManual ? (bet.selection ? "Your team" : "Manual entry") : `${bet.betType || bet.type || "Back"} on`} <strong style={{ color: "#3A3323" }}>{bet.selection || (bet.isManual ? "" : "N/A")}</strong>
                  </span>
                  {bet.remark && <p style={{ fontSize: "11px", color: "#D4AF37", marginTop: "2px", fontStyle: "italic" }}>📝 {bet.remark}</p>}
                </div>

                {/* A manual entry has no odds or stake, only its profit or loss */}
                <div style={{ color: "#6B6252", textAlign: "right", minWidth: "80px", display: bet.isManual ? "none" : "block" }}>
                  <div>
                    Odds: <strong style={{ color: "#1B1710", fontFamily: "DM Mono" }}>{Number(bet.odds).toFixed(2)}</strong>
                  </div>
                  <div>
                    Stake: <strong style={{ color: "#1B1710", fontFamily: "DM Mono" }}>{fmt(bet.stake)}</strong>
                  </div>
                </div>

                <div style={{ textAlign: "right", minWidth: "60px" }}>
                  <p style={{ color: Number(bet.profitLoss) > 0 ? "#1F7A4D" : Number(bet.profitLoss) < 0 ? "#9B2C2C" : "#8A8270", fontSize: "13px", fontWeight: "700", fontFamily: "DM Mono" }}>
                    {pl(bet.profitLoss || 0)}
                  </p>
                </div>

                <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
  <button
    title="Edit bet"
    onClick={() => startEditBet(bet)}
    style={actionIconBtn("primary")}
  >
    ✏️
  </button>
  {bet.result === "Pending" && (
    <button
      title="Delete bet"
      onClick={() =>
        window.confirm("Delete this bet?") && onDeleteBet(bet.id)
      }
      style={actionIconBtn("danger")}
    >
      🗑️
    </button>
  )}
</div>
              </div>
            )}
          </div>
        ))}
      </div>

<div style={{
  display: "grid",
  gridTemplateColumns: isManualMatch ? "1fr" : "1fr 1fr",
  gap: "12px",
  marginBottom: "12px",
  padding: "10px 12px",
  background: "rgba(184,134,11,0.08)",
  borderRadius: "8px"
}}>
  {isManualMatch ? (
    <div>
      <p style={{ fontSize: "10px", color: "#D4AF37", marginBottom: "2px", fontWeight: "700" }}>
        📌 Manual Entry
      </p>
      <p style={{
        fontSize: "16px",
        fontWeight: "800",
        color: netPL > 0 ? "#1F7A4D" : netPL < 0 ? "#9B2C2C" : "#8A8270",
        fontFamily: "DM Mono"
      }}>
        {netPL >= 0 ? "Profit " : "Loss "}
        {pl(netPL)}
      </p>
    </div>
  ) : (
    <>
      <div>
        <p style={{ fontSize: "10px", color: "#A69C87", marginBottom: "2px" }}>Total Stake</p>
        <p style={{ fontSize: "13px", fontWeight: "700", color: "#6B6252", fontFamily: "DM Mono" }}>{fmt(totalStake)}</p>
      </div>
      <div>
        <p style={{ fontSize: "10px", color: "#A69C87", marginBottom: "2px" }}>Match P/L</p>
        <p style={{ fontSize: "13px", fontWeight: "700", color: netPL > 0 ? "#1F7A4D" : netPL < 0 ? "#9B2C2C" : "#8A8270", fontFamily: "DM Mono" }}>{pl(netPL)}</p>
      </div>
    </>
  )}
</div>

      <div style={{ display: "flex", gap: "8px", marginBottom: "12px", flexWrap: "wrap" }}>
        {teams.map((team) => (
          <button key={team} onClick={() => handleWinnerClick(team)} disabled={isSettled} style={{ flex: 1, minWidth: "120px", padding: "10px 12px", borderRadius: "8px", border: `2px solid ${isSettled ? "rgba(27,23,16,0.1)" : "rgba(184,134,11,0.3)"}`, background: isSettled ? "rgba(27,23,16,0.03)" : "rgba(184,134,11,0.15)", color: isSettled ? "#8A8270" : "#D4AF37", fontSize: "12px", fontWeight: "600", cursor: isSettled ? "not-allowed" : "pointer", opacity: isSettled ? 0.5 : 1, transition: "all 0.2s" }}>
            {team} Won
          </button>
        ))}
        {isTestMatch && (
          <button onClick={() => handleWinnerClick("Draw")} disabled={isSettled} style={{ flex: 1, minWidth: "120px", padding: "10px 12px", borderRadius: "8px", border: `2px solid ${isSettled ? "rgba(27,23,16,0.1)" : "rgba(138,130,112,0.4)"}`, background: isSettled ? "rgba(27,23,16,0.03)" : "rgba(138,130,112,0.12)", color: isSettled ? "#8A8270" : "#6B6252", fontSize: "12px", fontWeight: "600", cursor: isSettled ? "not-allowed" : "pointer", opacity: isSettled ? 0.5 : 1, transition: "all 0.2s" }}>
            Match Drawn
          </button>
        )}
      </div>

      {isSettled && (
        <div style={{ marginBottom: "12px", padding: "12px", background: "rgba(31,122,77,0.08)", border: "1px solid rgba(31,122,77,0.3)", borderRadius: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
            <span style={{ fontSize: "12px", fontWeight: "700", color: "#1F7A4D" }}>💡 Learning Remark</span>
            <button onClick={() => setEditLearning(!editLearning)} style={{ background: "none", border: "none", color: "#1F7A4D", cursor: "pointer", fontSize: "12px", fontWeight: "600" }}>
              {editLearning ? "Done" : "Edit"}
            </button>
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

      {!isSettled && (
        <button onClick={() => setShowAddBet(!showAddBet)} style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid rgba(184,134,11,0.3)", background: "rgba(184,134,11,0.1)", color: "#D4AF37", fontSize: "12px", fontWeight: "600", cursor: "pointer", marginBottom: showAddBet ? "10px" : "0" }}>
          + Add Another Bet to This Match
        </button>
      )}

      {showAddBet && (
        <div style={{ ...S.card, padding: "12px", background: "rgba(184,134,11,0.08)", display: "flex", flexDirection: "column", gap: "8px" }}>
          <p style={{ fontSize: "11px", fontWeight: "600", color: "#D4AF37", margin: 0 }}>Add Another Bet</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "8px" }}>
            <div>
              <label style={{ ...S.label, fontSize: "10px" }}>TYPE</label>
              <select value={newBet.type} onChange={(e) => setNewBet({ ...newBet, type: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }}>
                <option value="Back">Back</option>
                <option value="Lay">Lay</option>
              </select>
            </div>
            <div>
              <label style={{ ...S.label, fontSize: "10px" }}>SELECTION</label>
              <select value={newBet.selection} onChange={(e) => setNewBet({ ...newBet, selection: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }}>
                <option value="">Pick team</option>
                {teams.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ ...S.label, fontSize: "10px" }}>ODDS</label>
              <input type="number" step="0.01" min="1" value={newBet.odds} onChange={(e) => setNewBet({ ...newBet, odds: e.target.value })} placeholder="1.85" style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }} />
            </div>
            <div>
              <label style={{ ...S.label, fontSize: "10px" }}>STAKE (₹)</label>
              <input type="number" min="1" value={newBet.stake} onChange={(e) => setNewBet({ ...newBet, stake: e.target.value })} placeholder="500" style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }} />
              <div style={{ display: "flex", gap: "4px", flexWrap: "wrap", marginTop: "5px" }}>
                {[1, 2, 5, 10].map((percent) => (
                  <button
                    key={percent}
                    type="button"
                    onClick={() => {
                      const stake = Math.max(1, Math.floor((Number(availableBalance || 0) * percent) / 100));
                      setNewBet((p) => ({ ...p, stake: String(stake) }));
                    }}
                    style={{ padding: "3px 7px", borderRadius: "5px", border: "1px solid rgba(184,134,11,0.25)", background: "rgba(184,134,11,0.12)", color: "#D4AF37", fontSize: "10px", fontWeight: "600", cursor: "pointer", fontFamily: "inherit" }}
                  >
                    {percent}%
                  </button>
                ))}
              </div>
              <div style={{ fontSize: "10px", color: "#8A8270", marginTop: "3px" }}>Wallet: {fmt(totalWalletBalance || 0)}</div>
              {Number(lockedAmount) > 0 && <div style={{ fontSize: "10px", color: "#B5720E", marginTop: "1px" }}>🔒 Locked: {fmt(lockedAmount)}</div>}
              <div style={{ fontSize: "10px", color: "#1F7A4D", marginTop: "1px" }}>Available: {fmt(availableBalance || 0)}</div>
            </div>
          </div>

          <div style={{ display: "flex", gap: "6px" }}>
            <button onClick={addAnotherBet} style={{ flex: 1, padding: "8px", borderRadius: "6px", border: "none", background: "rgba(184,134,11,0.3)", color: "#D4AF37", fontSize: "11px", fontWeight: "600", cursor: "pointer" }}>
              Place Bet
            </button>
            <button onClick={() => setShowAddBet(false)} style={{ flex: 1, padding: "8px", borderRadius: "6px", border: "1px solid rgba(27,23,16,0.1)", background: "transparent", color: "#8A8270", fontSize: "11px", fontWeight: "600", cursor: "pointer" }}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
