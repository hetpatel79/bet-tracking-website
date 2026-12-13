import { useState } from "react";
import { ChevronDown, ChevronRight, Share2, Download } from "lucide-react";
import { MatchFields } from "./Series.jsx";
import { MatchInfoFields, cleanInfo, matchTeams, oddsError, infoLine } from "./MatchInfo.jsx";
import { S, CalcToggle, Sheet, primaryButton } from "./ui.jsx";
import { matchFromPick, startingPick, capitals } from "./seriesData.js";
import { today } from "./matchData.js";
import { LIMITS, oddsError as backOddsError, cashoutError, amountError } from "./tradingMath.js";
import { entriesSummary } from "./TradingCalculator.jsx";
import { shareResultImage, canShareImage } from "./shareImage.js";
import { expiryOf, newId, timeLeft, startText, toLocalInput } from "./ongoing.js";

const two = (n) => String(n).padStart(2, "0");
const stamp = () => {
  const now = new Date();
  return { date: now.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }), fileDate: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}` };
};

const small = { padding: "9px 6px", borderRadius: "8px", fontSize: "12px", fontWeight: "700", cursor: "pointer", fontFamily: "inherit", flex: 1 };

// What the calculator needs to know about the match (its names, format and your team)
export function calcInfoFor(item, series) {
  const s = series.find((x) => x.id === item.pick?.seriesId);
  const pk = item.pick || {};
  const draw = item.format === "TEST" && pk.draw;
  const base = { type: "tournament", tournament: "", first: "", second: "", pick: draw ? "draw" : "", mine: "", other: "", format: item.format || "", number: String(pk.number || "") };
  if (s && s.type === "tour") {
    const [host, touring] = s.teams;
    return { ...base, type: "tour", first: capitals(host.name), second: capitals(touring.name), pick: draw ? "draw" : pk.mine === host.short ? "first" : "second" };
  }
  const [a, b] = matchTeams(item.matchName);
  const mine = pk.mine || (item.selection !== "Draw" ? item.selection : a);
  return { ...base, tournament: capitals(s ? s.name : item.tournament), mine, other: pk.other || (mine === a ? b : a) };
}

// A heading that opens and closes its content, so the form stays short
function Fold({ title, summary, children, open: start = false }) {
  const [open, setOpen] = useState(start);
  const Icon = open ? ChevronDown : ChevronRight;
  return (
    <div style={{ border: "1px solid rgba(27,23,16,0.1)", borderRadius: "12px", overflow: "hidden" }}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} style={{ width: "100%", display: "flex", alignItems: "center", gap: "8px", padding: "12px", background: "rgba(27,23,16,0.03)", border: "none", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
        <Icon size={16} color="#8A6508" />
        <span style={{ fontSize: "12px", fontWeight: "800", letterSpacing: "0.6px", color: "#4A4234" }}>{title}</span>
        {summary && !open && <span style={{ marginLeft: "auto", fontSize: "12px", color: "#8A8270", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{summary}</span>}
      </button>
      {open && <div style={{ padding: "12px", display: "flex", flexDirection: "column", gap: "14px" }}>{children}</div>}
    </div>
  );
}

export function OngoingModal({ initial, series, onSaveSeries, bets, onSave, onAddBet, onClose }) {
  const [pick, setPick] = useState(() => (initial ? initial.pick : startingPick(series)));
  const [info, setInfo] = useState(() => initial?.matchInfo || {});
  const [remark, setRemark] = useState(initial?.remark || "");
  const [startsAt, setStartsAt] = useState(() => toLocalInput(initial?.startsAt));
  const [count, setCount] = useState("1");
  const [typed, setTyped] = useState([{ back: "", stake: "", cashout: "" }, { back: "", stake: "", cashout: "" }, { back: "", stake: "", cashout: "" }]);
  const [typedTouched, setTypedTouched] = useState([true, false, false]);
  // Entry 2 and 3 copy the entry before them until you change them yourself
  const shownEntries = typed.reduce((acc, l, i) => [...acc, i === 0 || typedTouched[i] ? l : acc[i - 1]], []);
  const changeEntry = (i, field, value) => {
    setTyped(shownEntries.map((l, j) => (j === i ? { ...l, [field]: value } : l)));
    if (i > 0) setTypedTouched(typedTouched.map((t, j) => t || j === i));
    setErr("");
  };
  const removeEntry = (i) => {
    const rest = shownEntries.filter((_, j) => j !== i);
    setTyped([...rest, { back: "", stake: "", cashout: "" }]);
    setTypedTouched([true, true, true]);
    setCount(String(Number(count) - 1));
  };
  const [outcome, setOutcome] = useState("profit");
  const [amount, setAmount] = useState("");
  const [resultDate, setResultDate] = useState(today);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const chosen = series.find((x) => x.id === pick.seriesId);
  const infoTeams = !chosen ? [] : chosen.type === "tour" ? chosen.teams.map((t) => t.short) : [pick.mine, pick.other].filter(Boolean);
  const onDraw = pick.draw && pick.format === "TEST";

  const save = async () => {
    const { match, mine, error } = matchFromPick(pick, series, bets);
    if (error) return setErr(error);
    const value = Number(amount);
    if (!initial && amount !== "") {
      // The match is over: save it straight to your matches
      if (!(value > 0)) return setErr("Enter the profit or loss amount.");
      if (value > LIMITS.maxAmount) return setErr(`The amount cannot be more than ${LIMITS.maxAmount.toLocaleString("en-IN")}.`);
      if (resultDate > today()) return setErr("The date cannot be in the future.");
      const problem = oddsError(info, matchTeams(match.matchName));
      if (problem) return setErr(problem);
      const done = match.sport === "Cricket" ? (chosen.type === "tournament" && chosen.format ? chosen.format : pick.format) : "";
      const matchInfo = cleanInfo(info, matchTeams(match.matchName), { cricket: match.sport === "Cricket", test: done === "TEST" });
      setBusy(true);
      const ok = await onAddBet({ ...match, ...(matchInfo ? { matchInfo } : {}), selection: onDraw ? "Draw" : mine, isManual: true, profitLoss: outcome === "loss" ? -value : value, remark: "", matchRemark: remark.trim(), date: resultDate || today() });
      setBusy(false);
      if (ok) onClose();
      return;
    }
    const start = new Date(startsAt);
    if (Number.isNaN(start.getTime())) return setErr("Enter the match start date and time.");
    const format = match.sport === "Cricket" ? (chosen.type === "tournament" && chosen.format ? chosen.format : pick.format) : "";
    if (expiryOf(format, start).getTime() <= Date.now()) return setErr("That match has already finished. Enter its profit or loss under Result instead.");
    const problem = oddsError(info, matchTeams(match.matchName));
    if (problem) return setErr(problem);
    const matchInfo = cleanInfo(info, matchTeams(match.matchName), { cricket: match.sport === "Cricket", test: format === "TEST" });
    const selection = onDraw ? "Draw" : mine;
    // Entries were worked out for a particular match and team; changing those starts them again
    const same = initial && initial.matchName === match.matchName && initial.tournament === match.tournament && initial.selection === selection && initial.format === format;
    if (initial && initial.calc && !same && !window.confirm("You changed the match or your team, so the saved entries will be cleared. Continue?")) return;
    let calc = same ? initial.calc : null;
    let summary = same ? initial.summary : null;
    const entered = shownEntries.slice(0, Number(count));
    if (!initial && entered[0] && (entered[0].back || entered[0].stake || entered[0].cashout)) {
      for (let i = 0; i < entered.length; i += 1) {
        const e = entered[i];
        const found = !e.back || !e.stake || !e.cashout ? "fill the back odds, investment and cashout odds" : backOddsError(e.back, "Back odds") || amountError(e.stake, "Investment") || cashoutError(e.cashout, "Cashout odds");
        if (found) return setErr(`Entry ${i + 1}: ${found}.`.replace("..", "."));
      }
      ({ calc, summary } = entriesSummary(calcInfoFor({ pick, format, matchName: match.matchName, selection, tournament: match.tournament }, series), entered));
    }
    setBusy(true);
    const ok = await onSave({ ...(initial || {}), id: initial?.id || newId(), ...match, selection, format, startsAt: start.toISOString(), pick, matchInfo, remark: remark.trim(), calc, summary });
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Sheet title={initial ? "Edit match" : "Add match"} subtitle={initial ? "A match you are following" : "Follow a match, or record a finished one"} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <MatchFields series={series} onSaveSeries={onSaveSeries} value={pick} onChange={(next) => { setPick(next); setErr(""); }} drawInPick />
        {!(amount !== "" && !initial) && (
          <Fold title="START TIME" summary={startText(new Date(startsAt || Date.now()))}>
            <label>
              <span style={S.label}>MATCH START (DATE AND TIME)</span>
              <input type="datetime-local" value={startsAt} onChange={(e) => { setStartsAt(e.target.value); setErr(""); }} style={S.input} />
            </label>
            <p style={{ fontSize: "11px", color: "#8A8270" }}>The match leaves your list by itself two hours after it should have finished.</p>
          </Fold>
        )}
        <Fold title="ODDS, TOSS AND REMARK (OPTIONAL)" summary={infoLine(info, infoTeams).length || remark ? "Added" : ""}>
          <MatchInfoFields teams={infoTeams} value={info} onChange={(next) => { setInfo(next); setErr(""); }} remark={remark} onRemark={setRemark} cricket={chosen?.sport === "Cricket"} test={pick.format === "TEST"} />
        </Fold>
        {!initial && amount === "" && (
          <Fold title="ENTRIES (OPTIONAL)" summary={shownEntries[0].back || shownEntries[0].stake ? `${count} ${Number(count) > 1 ? "entries" : "entry"}` : ""}>
            <CalcToggle value={count} onChange={setCount} options={[{ key: "1", label: "1 entry" }, { key: "2", label: "2 entries" }, { key: "3", label: "3 entries" }]} />
            {shownEntries.slice(0, Number(count)).map((l, i) => (
              <div key={i} role="group" aria-label={`ENTRY ${i + 1}`} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ ...S.label, marginBottom: 0 }}>L{i + 1}</span>
                  {Number(count) > 1 && <button type="button" onClick={() => removeEntry(i)} style={{ background: "none", border: "none", color: "#B23B3B", fontSize: "12px", fontWeight: "700", cursor: "pointer", fontFamily: "inherit" }}>Remove</button>}
                </div>
                {[["back", "BACK ODDS", "e.g. 2.26"], ["stake", "INVESTMENT (₹)", "e.g. 1000"], ["cashout", "CASHOUT ODDS", "e.g. 1.30"]].map(([key, label, ph]) => (
                  <label key={key} style={{ minWidth: 0 }}>
                    <span style={{ ...S.label, fontSize: "10px" }}>{label}</span>
                    <input type="number" inputMode="decimal" min="0" aria-label={label} value={l[key]} onChange={(e) => changeEntry(i, key, e.target.value)} onWheel={(e) => e.currentTarget.blur()} placeholder={ph} style={S.input} />
                  </label>
                ))}
              </div>
            ))}
            <p style={{ fontSize: "11px", color: "#8A8270" }}>Add the entries you have taken. Entry 2 and 3 copy the one before until you change them. You can add the platform fee later with Edit entries.</p>
          </Fold>
        )}
        {!initial && (
          <Fold title="RESULT (IF THE MATCH IS OVER)" summary={amount !== "" ? `${outcome === "loss" ? "Loss" : "Profit"} ₹${amount}` : ""}>
            <CalcToggle value={outcome} onChange={setOutcome} options={[{ key: "profit", label: "Profit" }, { key: "loss", label: "Loss" }]} />
            <label>
              <span style={S.label}>AMOUNT (₹)</span>
              <input type="number" inputMode="decimal" min="0" value={amount} onChange={(e) => { setAmount(e.target.value); setErr(""); }} onWheel={(e) => e.currentTarget.blur()} placeholder="e.g. 500" style={S.input} />
            </label>
            <label>
              <span style={S.label}>DATE</span>
              <input type="date" value={resultDate} max={today()} onChange={(e) => setResultDate(e.target.value)} style={S.input} />
            </label>
            <p style={{ fontSize: "11px", color: "#8A8270" }}>Fill this only for a finished match. It is saved to your matches straight away.</p>
          </Fold>
        )}
        {err && <p role="alert" style={{ fontSize: "13px", color: "#B23B3B" }}>{err}</p>}
        <button type="button" onClick={save} disabled={busy} className="action-btn" style={primaryButton}>{busy ? "Saving..." : initial ? "Save changes" : amount !== "" ? "Save result" : "Add match"}</button>
      </div>
    </Sheet>
  );
}

// Profit or loss for an ongoing match: saves it as a normal match entry and takes it off Home
export function ResultSheet({ item, onSave, onClose }) {
  const teams = matchTeams(item.matchName);
  const [outcome, setOutcome] = useState("profit");
  const [amount, setAmount] = useState("");
  const [winner, setWinner] = useState(item.matchInfo?.winner || "");
  const [date, setDate] = useState(() => { const d = toLocalInput(item.startsAt).slice(0, 10); return d > today() ? today() : d; });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(null); // the saved result, so it can be shared
  const sharing = canShareImage();
  const Icon = sharing ? Share2 : Download;

  const save = async () => {
    const value = Number(amount);
    if (!(value > 0)) return setErr("Enter the profit or loss amount.");
    if (value > LIMITS.maxAmount) return setErr(`The amount cannot be more than ${LIMITS.maxAmount.toLocaleString("en-IN")}.`);
    if (date > today()) return setErr("The date cannot be in the future.");
    const matchInfo = winner ? { ...(item.matchInfo || {}), winner } : item.matchInfo;
    setBusy(true);
    const ok = await onSave({
      sport: item.sport, tournament: item.tournament, matchNo: item.matchNo, matchName: item.matchName,
      ...(matchInfo ? { matchInfo } : {}),
      selection: item.selection, isManual: true, profitLoss: outcome === "loss" ? -value : value, remark: "", matchRemark: item.remark || "", date: date || today(),
    });
    setBusy(false);
    if (ok) setSaved({ loss: outcome === "loss", amount: `₹${value.toLocaleString("en-IN")}`, winner });
  };

  const share = () => {
    shareResultImage({
      ...stamp(),
      details: [item.tournament, item.matchNo].join("  ·  "),
      title: item.summary?.title || item.matchName,
      detailsBelow: item.pick?.type === "tour",
      team: item.selection,
      teamLabel: item.selection === "Draw" ? "Your pick" : "Your team",
      result: saved,
    });
  };

  if (saved) {
    return (
      <Sheet title="Result saved" subtitle={`${item.matchName} · ${item.matchNo}`} onClose={onClose}>
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <p style={{ fontSize: "14px", color: "#1B1710" }}>Saved to your matches: <b style={{ color: saved.loss ? "#B23B3B" : "#2E7D4F" }}>{saved.loss ? "Loss" : "Profit"} {saved.amount}</b>{saved.winner ? `, ${saved.winner} won` : ""}.</p>
          <button type="button" onClick={share} style={{ ...small, flex: "none", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", padding: "12px", border: "1px solid rgba(184,134,11,0.35)", background: "rgba(184,134,11,0.14)", color: "#8A6508" }}>
            <Icon size={14} aria-hidden="true" />{sharing ? "Share result as image" : "Download result image"}
          </button>
          <button type="button" onClick={onClose} className="action-btn" style={primaryButton}>Done</button>
        </div>
      </Sheet>
    );
  }

  const options = [...teams.map((t) => ({ key: t, label: t })), ...(item.format === "TEST" ? [{ key: "Draw", label: "Draw" }] : []), { key: "No result", label: "No result" }];
  return (
    <Sheet title="Enter result" subtitle={`${item.matchName} · ${item.matchNo}`} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div>
          <span style={S.label}>MATCH WON BY</span>
          <CalcToggle value={winner} onChange={(w) => setWinner(w === winner ? "" : w)} options={options} />
        </div>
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
        <p style={{ fontSize: "11px", color: "#8A8270" }}>Saving adds this to your matches and removes it from Ongoing matches. You can share the result image next.</p>
        {err && <p role="alert" style={{ fontSize: "13px", color: "#B23B3B" }}>{err}</p>}
        <button type="button" onClick={save} disabled={busy} className="action-btn" style={primaryButton}>{busy ? "Saving..." : "Save result"}</button>
      </div>
    </Sheet>
  );
}

function OngoingCard({ item, onEntries, onEdit, onResult, onDiscard, onClearEntries }) {
  const [open, setOpen] = useState(false);
  const over = Boolean(item.matchInfo?.winner); // the result is already declared, so no new entries
  const sharing = canShareImage();
  const ShareIcon = sharing ? Share2 : Download;
  const sm = item.summary;
  const lines = infoLine(item.matchInfo, matchTeams(item.matchName));
  const draw = item.selection === "Draw";
  const Icon = open ? ChevronDown : ChevronRight;
  return (
    <div style={{ ...S.card, padding: "0", overflow: "hidden" }}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} style={{ width: "100%", display: "flex", alignItems: "center", gap: "8px", padding: "12px 14px", background: "none", border: "none", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: "14px", fontWeight: "800", color: "#1B1710", overflowWrap: "anywhere" }}>{sm?.title || item.matchName}</div>
          <div style={{ fontSize: "11px", color: "#8A8270", marginTop: "2px" }}>{[item.tournament, item.matchNo].join("  ·  ")}</div>
        </div>
        <span style={{ fontSize: "11px", color: "#8A8270", flexShrink: 0 }}>{timeLeft(item.expiresAt)}</span>
        <Icon size={16} color="#8A6508" style={{ flexShrink: 0 }} />
      </button>
      {open && (
    <div style={{ padding: "0 14px 14px", display: "flex", flexDirection: "column", gap: "8px" }}>
      <p style={{ fontSize: "12px", color: "#6B6252" }}>Starts {startText(item.startsAt)}  ·  {draw ? "Your pick" : "Your team"}: <b style={{ color: "#1B1710" }}>{item.selection}</b></p>
      {lines.length > 0 && <p style={{ fontSize: "12px", color: "#6B6252" }}>{lines.join("  ·  ")}</p>}
      {sm && (
        <button type="button" onClick={() => shareResultImage({ ...sm, ...stamp(), detailsBelow: item.pick?.type === "tour" })} style={{ ...small, flex: "none", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", border: "1px solid rgba(184,134,11,0.35)", background: "transparent", color: "#8A6508" }}>
          <ShareIcon size={13} aria-hidden="true" />{sharing ? "Share match as image" : "Download match image"}
        </button>
      )}
      {sm ? (
        <>
          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
            {sm.entries.map((e, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: "8px", fontSize: "12px", color: "#6B6252" }}>
                <span>{e.label}  {e.bet}</span><span>{e.cashout}</span>
              </div>
            ))}
            {sm.total && <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", fontWeight: "700", color: "#4A4234" }}><span>Total</span><span>{sm.total}</span></div>}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            {sm.rows.map((r, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: "8px", fontSize: "13px" }}>
                <span style={{ color: "#4A4234" }}>{r.label}</span>
                <span style={{ fontWeight: "700", fontFamily: "DM Mono,monospace", color: r.loss ? "#B23B3B" : "#2E7D4F" }}>{r.amount}</span>
              </div>
            ))}
          </div>
          {sm.note && <p style={{ fontSize: "11px", color: "#8A8270" }}>{sm.note}</p>}
          {sm.fee > 0 && <p style={{ fontSize: "11px", color: "#8A8270" }}>Includes {sm.fee}% platform fee</p>}
        </>
      ) : (
        <p style={{ fontSize: "12px", color: "#8A8270" }}>{over ? "No entries." : "No entries yet."}</p>
      )}
      {item.remark && <p style={{ fontSize: "12px", color: "#6B6252" }}>Remark: {item.remark}</p>}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        {over
          ? <p style={{ flex: "1 1 100%", fontSize: "12px", color: "#8A6508", margin: 0 }}>{item.matchInfo.winner === "No result" || item.matchInfo.winner === "Draw" ? `Result: ${item.matchInfo.winner}.` : `${item.matchInfo.winner} won.`} Enter the profit or loss to finish.</p>
          : <button onClick={onEntries} style={{ ...small, border: "1px solid rgba(184,134,11,0.35)", background: "rgba(184,134,11,0.14)", color: "#8A6508" }}>{sm ? "Edit entries" : "Add entries"}</button>}
        <button onClick={onResult} style={{ ...small, border: "none", background: "linear-gradient(135deg,#B8860B,#D4AF37)", color: "#1B1710" }}>Enter result</button>
      </div>
      <div style={{ display: "flex", gap: "8px" }}>
        <button onClick={onEdit} style={{ ...small, border: "1px solid rgba(27,23,16,0.12)", background: "transparent", color: "#6B6252" }}>Edit match</button>
        {sm && <button onClick={onClearEntries} style={{ ...small, border: "1px solid rgba(27,23,16,0.12)", background: "transparent", color: "#6B6252" }}>Delete entries</button>}
        <button onClick={onDiscard} style={{ ...small, border: "1px solid rgba(178,59,59,0.3)", background: "transparent", color: "#B23B3B" }}>Discard</button>
      </div>
    </div>
      )}
    </div>
  );
}

export function OngoingSection({ items, error, onEntries, onEdit, onResult, onDiscard, onClearEntries }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <p style={{ ...S.label, marginBottom: 0 }}>ONGOING MATCHES</p>
      </div>
      {error && <p style={{ fontSize: "12px", color: "#B23B3B" }}>{error}</p>}
      {items.length === 0 && !error && <p style={{ fontSize: "12px", color: "#8A8270" }}>Matches you are following appear here. Use Add Match to start one.</p>}
      {items.map((m) => (
        <OngoingCard key={m.id} item={m} onEntries={() => onEntries(m)} onEdit={() => onEdit(m)} onResult={() => onResult(m)} onDiscard={() => onDiscard(m)} onClearEntries={() => onClearEntries(m)} />
      ))}
    </div>
  );
}
