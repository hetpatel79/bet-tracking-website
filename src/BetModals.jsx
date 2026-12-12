import { useState } from "react";
import { MatchInfoFields, cleanInfo, matchTeams } from "./MatchInfo.jsx";
import { Plus, ChevronDown, Minus } from "lucide-react";
import { LIMITS } from "./tradingMath.js";
import { S, CalcToggle, Sheet, primaryButton } from "./ui.jsx";
import { MatchFields } from "./Series.jsx";
import { matchFromPick, startingPick } from "./seriesData.js";
import { fmt, today } from "./matchData.js";

export function AddBetModal({ onAdd, onClose, series, onSaveSeries, matches, availableBalance, lockedAmount, totalWalletBalance }) {
  const [pick, setPick] = useState(() => startingPick(series));
  const [matchRemark, setMatchRemark] = useState("");
  const [date, setDate] = useState(today);
  const [bets, setBets] = useState([{ type: "Back", selection: "", odds: "", stake: "", remark: "", learningRemark: "" }]);
  const [err, setErr] = useState("");

  const addBet = () => setBets((p) => [...p, { type: "Back", selection: "", odds: "", stake: "", remark: "", learningRemark: "" }]);
  const updateBet = (i, k, v) => setBets((p) => p.map((b, j) => (j === i ? { ...b, [k]: v } : b)));
  const removeBet = (i) => setBets((p) => p.filter((_, j) => j !== i));

  const chosen = series.find((s) => s.id === pick.seriesId);
  const shorts = chosen ? chosen.teams.map((t) => t.short) : [];
  const mine = shorts.includes(pick.mine) ? pick.mine : "";
  const other = chosen?.type === "tour" ? shorts.find((s) => mine && s !== mine) : shorts.includes(pick.other) ? pick.other : "";
  const teams = [mine, other].filter(Boolean);
  // In a Test match the game can end in a draw, so Draw can be picked as well
  const options = pick.format === "TEST" && teams.length === 2 ? [...teams, "Draw"] : teams;
  const selected = (bet) => (options.includes(bet.selection) ? bet.selection : mine); // your team unless changed

  const applyWalletPercentage = (i, percent) => {
    const currentWallet = Number(availableBalance || 0);
    const stake = Math.max(1, Math.floor((currentWallet * percent) / 100));
    updateBet(i, "stake", String(stake));
  };

  const handleStakeInput = (i, value) => {
    updateBet(i, "stake", value);
  };

  const handleSubmit = () => {
    const { match, error } = matchFromPick(pick, series, matches);
    if (error) {
      setErr(error);
      return;
    }

    for (let i = 0; i < bets.length; i += 1) {
      const b = bets[i];
      if (!b.odds || Number.isNaN(parseFloat(b.odds))) {
        setErr(`Bet #${i + 1}: Enter valid odds`);
        return;
      }
      if (!b.stake || Number.isNaN(parseFloat(b.stake))) {
        setErr(`Bet #${i + 1}: Enter valid stake`);
        return;
      }
    }

    onAdd({
      ...match,
      date: date || today(),
      matchRemark,
      bets: bets.map((b) => ({ ...b, selection: selected(b), odds: parseFloat(b.odds), stake: parseFloat(b.stake) })),
    });
    onClose();
  };

  const inputStyle = { ...S.input };
  const selStyle = {
    width: "100%",
    padding: "10px 12px",
    background: "#FFFDF6",
    border: "1.5px solid rgba(184,134,11,0.6)",
    borderRadius: "9px",
    color: "#1B1710",
    fontSize: "14px",
    fontWeight: "600",
    fontFamily: "inherit",
    cursor: "pointer",
    appearance: "none",
    outline: "none",
    boxSizing: "border-box",
  };

  return (
    <Sheet title="Paper Trading" subtitle="Add a match and your bets" onClose={onClose} maxWidth={600}>
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <MatchFields series={series} onSaveSeries={onSaveSeries} value={pick} onChange={(next) => { setPick(next); setErr(""); }} />
          <label>
            <span style={S.label}>MATCH DATE</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={S.input} />
          </label>
          <label>
            <span style={S.label}>MATCH REMARK (OPTIONAL)</span>
            <textarea value={matchRemark} onChange={(e) => setMatchRemark(e.target.value)} placeholder="e.g. Strong team form, check injuries..." style={{ ...S.input, resize: "vertical", minHeight: "50px" }} />
          </label>

          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
              <h3 style={{ fontSize: "14px", fontWeight: "700", color: "#6B6252" }}>Bets ({bets.length})</h3>
              <button
                onClick={addBet}
                disabled={teams.length < 2}
                title={teams.length < 2 ? "Select the teams first" : ""}
                style={{
                  ...S.btn,
                  padding: "6px 12px",
                  background: teams.length < 2 ? "rgba(184,134,11,0.1)" : "rgba(184,134,11,0.2)",
                  color: teams.length < 2 ? "#8A8270" : "#D4AF37",
                  border: `1px solid ${teams.length < 2 ? "rgba(184,134,11,0.15)" : "rgba(184,134,11,0.3)"}`,
                  fontSize: "12px",
                  cursor: teams.length < 2 ? "not-allowed" : "pointer",
                }}
              >
                <Plus size={12} /> Add Bet
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {bets.map((bet, i) => (
                <div key={i} style={{ ...S.card, padding: "16px", background: "rgba(27,23,16,0.02)" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
                    <span style={{ fontSize: "13px", fontWeight: "600", color: "#6B6252" }}>Bet #{i + 1}</span>
                    {bets.length > 1 && (
                      <button onClick={() => removeBet(i)} style={{ background: "rgba(155,44,44,0.2)", border: "1px solid rgba(155,44,44,0.3)", borderRadius: "6px", padding: "4px", cursor: "pointer", color: "#9B2C2C" }}>
                        <Minus size={12} />
                      </button>
                    )}
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: "10px" }}>
                    <div>
                      <label style={{ ...S.label, fontSize: "10px" }}>TYPE</label>
                      <div style={{ position: "relative" }}>
                        <select value={bet.type} onChange={(e) => updateBet(i, "type", e.target.value)} style={selStyle}>
                          <option value="Back">Back</option>
                          <option value="Lay">Lay</option>
                        </select>
                        <ChevronDown size={11} color="#8A8270" style={{ position: "absolute", right: "8px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
                      </div>
                    </div>

                    <div>
                      <label style={{ ...S.label, fontSize: "10px" }}>SELECTION</label>
                      <div style={{ position: "relative" }}>
                        <select value={selected(bet)} onChange={(e) => updateBet(i, "selection", e.target.value)} disabled={teams.length === 0} style={{ ...selStyle, opacity: teams.length === 0 ? 0.5 : 1, cursor: teams.length === 0 ? "not-allowed" : "pointer" }}>
                          <option value="">{teams.length === 0 ? "Select teams first" : "Select team"}</option>
                          {options.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        <ChevronDown size={11} color="#8A8270" style={{ position: "absolute", right: "8px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
                      </div>
                    </div>

                    <div>
                      <label style={{ ...S.label, fontSize: "10px" }}>ODDS</label>
                      <input type="number" step="0.01" min="1" value={bet.odds} onChange={(e) => updateBet(i, "odds", e.target.value)} placeholder="1.85" style={inputStyle} />
                    </div>

                    <div>
                      <label style={{ ...S.label, fontSize: "10px" }}>STAKE (₹)</label>
                      <input
                        type="number"
                        min="1"
                        max={Math.floor(Number(availableBalance || 0))}
                        value={bet.stake}
                        onChange={(e) => handleStakeInput(i, e.target.value)}
                        placeholder="1000"
                        style={inputStyle}
                      />

                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "6px" }}>
                        {[1, 2, 5, 10].map((percent) => (
                          <button
                            key={percent}
                            type="button"
                            onClick={() => applyWalletPercentage(i, percent)}
                            style={{
                              padding: "4px 8px",
                              borderRadius: "6px",
                              border: "1px solid rgba(184,134,11,0.25)",
                              background: "rgba(184,134,11,0.12)",
                              color: "#D4AF37",
                              fontSize: "11px",
                              fontWeight: "600",
                              cursor: "pointer",
                              fontFamily: "inherit",
                            }}
                          >
                            {percent}%
                          </button>
                        ))}
                      </div>

                      <div style={{ fontSize: "10px", color: "#8A8270", marginTop: "4px" }}>
                        Total wallet: {fmt(totalWalletBalance || 0)}
                      </div>
                      <div style={{ fontSize: "10px", color: "#B5720E", marginTop: "2px" }}>
                        Locked amount: {fmt(lockedAmount || 0)}
                      </div>
                      <div style={{ fontSize: "10px", color: "#1F7A4D", marginTop: "2px" }}>
                        Available balance: {fmt(availableBalance || 0)}
                      </div>
                    </div>
                  </div>

                  <div style={{ marginTop: "10px" }}>
                    <label style={{ ...S.label, fontSize: "10px" }}>REMARK (OPTIONAL)</label>
                    <textarea value={bet.remark} onChange={(e) => updateBet(i, "remark", e.target.value)} placeholder="e.g. Good odds, high confidence..." style={{ ...S.input, resize: "vertical", minHeight: "35px", fontSize: "12px", fontFamily: "'Inter', system-ui" }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {err && <p style={{ color: "#B23B3B", fontSize: "13px", marginBottom: "10px" }}>{err}</p>}
          <button onClick={handleSubmit} className="action-btn" style={{ ...S.btn, background: "linear-gradient(135deg,#B8860B,#D4AF37)", color: "#1B1710", boxShadow: "0 4px 16px rgba(184,134,11,0.35)", padding: "12px", fontSize: "14px" }}>
            + Save Match & Bets
          </button>
        </div>
    </Sheet>
  );
}

export function ManualBetModal({ onAdd, onClose, series, onSaveSeries, bets }) {
  const [pick, setPick] = useState(() => startingPick(series));
  const [outcome, setOutcome] = useState("profit");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [remark, setRemark] = useState("");
  const [info, setInfo] = useState({});
  const [err, setErr] = useState("");
  const chosenSeries = series.find((x) => x.id === pick.seriesId);
  const infoTeams = !chosenSeries ? [] : chosenSeries.type === "tour" ? chosenSeries.teams.map((t) => t.short) : [pick.mine, pick.other].filter(Boolean);
  const onDraw = pick.draw && pick.format === "TEST"; // Test match: the entry was on the Draw, not on a team

  const save = () => {
    const { match, mine, error } = matchFromPick(pick, series, bets);
    if (error) return setErr(error);
    const value = Number(amount);
    if (!(value > 0)) return setErr("Enter the profit or loss amount.");
    if (value > LIMITS.maxAmount) return setErr(`The amount cannot be more than ${LIMITS.maxAmount.toLocaleString("en-IN")}.`);
    if (date && date > today()) return setErr("The date cannot be in the future.");
    const matchInfo = cleanInfo(info, matchTeams(match.matchName), { cricket: match.sport === "Cricket", test: pick.format === "TEST" });
    onAdd({ ...match, ...(matchInfo ? { matchInfo } : {}), selection: onDraw ? "Draw" : mine, isManual: true, profitLoss: outcome === "loss" ? -value : value, remark: remark.trim(), date: date || today() });
    onClose();
  };

  return (
    <Sheet title="Add Profit or Loss" subtitle="Record the result of a match" onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <MatchFields
          series={series}
          onSaveSeries={onSaveSeries}
          value={pick}
          onChange={(next) => { setPick(next); setErr(""); }}
          drawInPick
        />

        <MatchInfoFields teams={infoTeams} value={info} onChange={setInfo} cricket={chosenSeries?.sport === "Cricket"} test={pick.format === "TEST"} />

        <div>
          <span style={S.label}>RESULT</span>
          <CalcToggle value={outcome} onChange={setOutcome} options={[{ key: "profit", label: "Profit" }, { key: "loss", label: "Loss" }]} />
        </div>
        <label>
          <span style={S.label}>AMOUNT (₹)</span>
          <input type="number" inputMode="decimal" min="0" value={amount} onChange={(e) => { setAmount(e.target.value); setErr(""); }} onWheel={(e) => e.currentTarget.blur()} placeholder="e.g. 500" style={S.input} />
        </label>
        <label>
          <span style={S.label}>DATE</span>
          <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} style={S.input} />
        </label>
        <label>
          <span style={S.label}>NOTES (OPTIONAL)</span>
          <textarea value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="What happened?" style={{ ...S.input, minHeight: "56px", resize: "vertical" }} />
        </label>

        {err && <p role="alert" style={{ fontSize: "13px", color: "#B23B3B" }}>{err}</p>}
        <button type="button" onClick={save} className="action-btn" style={primaryButton}>Save entry</button>
      </div>
    </Sheet>
  );
}
