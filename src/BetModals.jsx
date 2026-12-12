import { useState } from "react";
import { MatchInfoFields, cleanInfo, matchTeams, oddsError } from "./MatchInfo.jsx";
import { LIMITS } from "./tradingMath.js";
import { S, CalcToggle, Sheet, primaryButton } from "./ui.jsx";
import { MatchFields } from "./Series.jsx";
import { matchFromPick, startingPick } from "./seriesData.js";
import { today } from "./matchData.js";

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
    const oddsProblem = oddsError(info, matchTeams(match.matchName));
    if (oddsProblem) return setErr(oddsProblem);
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

        <MatchInfoFields teams={infoTeams} value={info} onChange={(next) => { setInfo(next); setErr(""); }} cricket={chosenSeries?.sport === "Cricket"} test={pick.format === "TEST"} />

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
