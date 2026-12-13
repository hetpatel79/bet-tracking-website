import { useState } from "react";
import { ChevronDown, ChevronRight, Share2, Download, Lock, Check } from "lucide-react";
import { MatchFields } from "./Series.jsx";
import { MatchInfoFields, cleanInfo, matchTeams, oddsError, infoLine } from "./MatchInfo.jsx";
import { S, CalcToggle, Sheet, primaryButton } from "./ui.jsx";
import { matchFromPick, startingPick, capitals } from "./seriesData.js";
import { today } from "./matchData.js";
import { LIMITS, amountError } from "./tradingMath.js";
import { shareResultImage, canShareImage } from "./shareImage.js";
import { expiryOf, newId, timeLeft, startText, toLocalInput } from "./ongoing.js";

const two = (n) => String(n).padStart(2, "0");
const stamp = () => {
  const now = new Date();
  return { date: now.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }), fileDate: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}` };
};

const tickRow = { display: "flex", alignItems: "center", gap: "8px", background: "none", border: "none", padding: "4px 0", cursor: "pointer", fontFamily: "inherit", fontSize: "13px", color: "#4A4234", textAlign: "left" };
const tickBox = (on) => ({ width: "18px", height: "18px", borderRadius: "5px", border: `1.5px solid ${on ? "#B8860B" : "rgba(27,23,16,0.3)"}`, background: on ? "#D4AF37" : "transparent", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 });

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
  const [outcome, setOutcome] = useState("profit");
  const [amount, setAmount] = useState("");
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
      const played = new Date(startsAt);
      if (Number.isNaN(played.getTime())) return setErr("Enter the match start date and time.");
      const resultDate = toLocalInput(played).slice(0, 10) > today() ? today() : toLocalInput(played).slice(0, 10); // the day the match started
      const done = match.sport === "Cricket" ? (chosen.type === "tournament" && chosen.format ? chosen.format : pick.format) : "";
      const problem = oddsError(info, matchTeams(match.matchName), done === "TEST");
      if (problem) return setErr(problem);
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
    const problem = oddsError(info, matchTeams(match.matchName), format === "TEST");
    if (problem) return setErr(problem);
    const matchInfo = cleanInfo(info, matchTeams(match.matchName), { cricket: match.sport === "Cricket", test: format === "TEST" });
    const selection = onDraw ? "Draw" : mine;
    // Entries were worked out for a particular match and team; changing those starts them again
    const same = initial && initial.matchName === match.matchName && initial.tournament === match.tournament && initial.selection === selection && initial.format === format;
    if (initial && initial.calc && !same && !window.confirm("You changed the match or your team, so the saved entries will be cleared. Continue?")) return;
    setBusy(true);
    const ok = await onSave({ ...(initial || {}), id: initial?.id || newId(), ...match, selection, format, startsAt: start.toISOString(), pick, matchInfo, remark: remark.trim(), calc: same ? initial.calc : null, summary: same ? initial.summary : null });
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Sheet title={initial ? "Edit match" : "Add match"} subtitle={initial ? "A match you are following" : "Follow a match, or record a finished one"} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <MatchFields series={series} onSaveSeries={onSaveSeries} value={pick} onChange={(next) => { setPick(next); setErr(""); }} drawInPick />
        {(
          <Fold title="START TIME" summary={startText(new Date(startsAt || Date.now()))}>
            <label>
              <span style={S.label}>MATCH START (DATE AND TIME)</span>
              <input type="datetime-local" value={startsAt} onChange={(e) => { setStartsAt(e.target.value); setErr(""); }} style={S.input} />
            </label>
            <p style={{ margin: 0, fontSize: "11px", color: "#8A8270" }}>{amount !== "" && !initial ? "A finished match is saved on this date." : "The match leaves your list by itself two hours after it should have finished."}</p>
          </Fold>
        )}
        <Fold title="ODDS AND TOSS (OPTIONAL)" summary={infoLine({ ...info, winner: "" }, infoTeams).length ? "Added" : ""}>
          <MatchInfoFields teams={infoTeams} value={info} onChange={(next) => { setInfo(next); setErr(""); }} hideWinner cricket={chosen?.sport === "Cricket"} test={pick.format === "TEST"} />
        </Fold>
        <Fold title={initial ? "WINNER AND REMARK" : "RESULT (IF THE MATCH IS OVER)"} summary={!initial && amount !== "" ? `${outcome === "loss" ? "Loss" : "Profit"} ₹${amount}` : info.winner || (remark ? "Remark added" : "")}>
          <div>
            <span style={S.label}>MATCH WON BY</span>
            <CalcToggle value={info.winner || ""} onChange={(w) => { setInfo({ ...info, winner: w === info.winner ? "" : w }); setErr(""); }} options={[...infoTeams.map((t) => ({ key: t, label: t })), ...(pick.format === "TEST" ? [{ key: "Draw", label: "Draw" }] : []), { key: "No result", label: "No result" }]} />
          </div>
          {!initial && (
            <>
              <CalcToggle value={outcome} onChange={setOutcome} options={[{ key: "profit", label: "Profit" }, { key: "loss", label: "Loss" }]} />
              <label>
                <span style={S.label}>AMOUNT (₹)</span>
                <input type="number" inputMode="decimal" min="0" value={amount} onChange={(e) => { setAmount(e.target.value); setErr(""); }} onWheel={(e) => e.currentTarget.blur()} placeholder="e.g. 500" style={S.input} />
              </label>
            </>
          )}
          <label style={{ display: "block" }}>
            <span style={S.label}>REMARK</span>
            <textarea value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="What happened?" style={{ ...S.input, minHeight: "56px", resize: "vertical" }} />
          </label>
          {!initial && <p style={{ margin: 0, fontSize: "11px", color: "#8A8270" }}>Enter the amount only for a finished match. It is saved to your matches straight away.</p>}
        </Fold>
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
  // The match date is the day it started (never later than today)
  const date = (() => { const d = toLocalInput(item.startsAt).slice(0, 10); return d > today() ? today() : d; })();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(null); // the saved result, so it can be shared
  const sharing = canShareImage();
  const Icon = sharing ? Share2 : Download;

  const save = async () => {
    const value = Number(amount);
    if (!(value > 0)) return setErr("Enter the profit or loss amount.");
    if (value > LIMITS.maxAmount) return setErr(`The amount cannot be more than ${LIMITS.maxAmount.toLocaleString("en-IN")}.`);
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
          <p style={{ margin: 0, fontSize: "14px", color: "#1B1710" }}>Saved to your matches: <b style={{ color: saved.loss ? "#B23B3B" : "#2E7D4F" }}>{saved.loss ? "Loss" : "Profit"} {saved.amount}</b>{saved.winner ? `, ${saved.winner} won` : ""}.</p>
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
        <p style={{ margin: 0, fontSize: "11px", color: "#8A8270" }}>Saving adds this to your matches and removes it from Upcoming / Ongoing. You can share the result image next.</p>
        {err && <p role="alert" style={{ fontSize: "13px", color: "#B23B3B" }}>{err}</p>}
        <button type="button" onClick={save} disabled={busy} className="action-btn" style={primaryButton}>{busy ? "Saving..." : "Save result"}</button>
      </div>
    </Sheet>
  );
}

// The money in each saved entry, as typed in the calculator
const stakesOf = (calc) => (Number(calc.entryCount) > 1 ? calc.layers.slice(0, Number(calc.entryCount)).map((l) => l.stake) : [calc.amount]);

function OngoingCard({ item, onEntries, onEdit, onResult, onDiscard, onRemoveEntry, onEditInvestment }) {
  const [stakes, setStakes] = useState(null); // investments being edited, or null while locked
  const [stakeErr, setStakeErr] = useState("");
  const [pickMenu, setPickMenu] = useState(false); // choosing which investments to unlock
  const [picked, setPicked] = useState([]);
  const [editIdx, setEditIdx] = useState([]); // the unlocked ones
  const [savingStakes, setSavingStakes] = useState(false);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false); // choosing which entry to delete
  const live = new Date(item.startsAt).getTime() <= Date.now();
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
          <div style={{ fontSize: "14px", fontWeight: "800", color: "#1B1710", overflowWrap: "anywhere" }}>{item.matchName}</div>
          <div style={{ fontSize: "11px", color: "#8A8270", marginTop: "2px" }}>{[item.tournament, item.matchNo].join("  ·  ")}</div>
        </div>
        <span style={{ fontSize: "11px", fontWeight: "700", flexShrink: 0, color: live ? "#2E7D4F" : "#8A6508", display: "flex", alignItems: "center", gap: "5px" }}>
          {live && <span aria-hidden="true" style={{ width: "7px", height: "7px", borderRadius: "50%", background: "#2E7D4F" }} />}
          {live ? "Live" : startText(item.startsAt)}
        </span>
        <Icon size={16} color="#8A6508" style={{ flexShrink: 0 }} />
      </button>
      {open && (
    <div style={{ padding: "0 14px 14px", display: "flex", flexDirection: "column", gap: "8px" }}>
      <p style={{ margin: 0, fontSize: "12px", color: "#6B6252" }}>{live ? "Started" : "Starts"} {startText(item.startsAt)}  ·  {draw ? "Your pick" : "Your team"}: <b style={{ color: "#1B1710" }}>{item.selection}</b></p>
      <p style={{ margin: 0, fontSize: "12px", color: "#8A6508", fontWeight: "600" }}>Result to be declared within {timeLeft(item.expiresAt).replace(" left", "")}</p>
      {lines.length > 0 && <p style={{ margin: 0, fontSize: "12px", color: "#6B6252" }}>{lines.join("  ·  ")}</p>}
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
          {!over && item.calc && (stakes ? (
            <div style={{ border: "1px solid rgba(184,134,11,0.3)", borderRadius: "10px", padding: "10px", display: "flex", flexDirection: "column", gap: "8px" }}>
              <p style={{ margin: 0, fontSize: "12px", fontWeight: "700", color: "#4A4234" }}>Edit investment</p>
              {stakes.map((v, i) => (!editIdx.includes(i) ? null : (
                <label key={i} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "#6B6252" }}>
                  <span style={{ width: "22px", fontWeight: "700" }}>L{i + 1}</span>
                  <input type="number" inputMode="decimal" min="0" aria-label={`Investment of L${i + 1}`} value={v} onChange={(e) => { setStakes(stakes.map((x, j) => (j === i ? e.target.value : x))); setStakeErr(""); }} onWheel={(e) => e.currentTarget.blur()} style={{ ...S.input, padding: "8px 10px", flex: 1, minWidth: 0 }} />
                </label>
              )))}
              {stakeErr && <p role="alert" style={{ margin: 0, fontSize: "12px", color: "#B23B3B" }}>{stakeErr}</p>}
              <div style={{ display: "flex", gap: "8px" }}>
                <button type="button" disabled={savingStakes} onClick={async () => {
                  const bad = stakes.map((v, i) => (!editIdx.includes(i) ? "" : v === "" || !(Number(v) > 0) ? `L${i + 1}: enter the investment.` : amountError(v, "Investment") ? `L${i + 1}: ${amountError(v, "Investment")}.` : "")).find(Boolean);
                  if (bad) return setStakeErr(bad.replace("..", "."));
                  setSavingStakes(true);
                  const ok = await onEditInvestment(stakes);
                  setSavingStakes(false);
                  if (ok) setStakes(null);
                }} style={{ ...small, border: "none", background: "linear-gradient(135deg,#B8860B,#D4AF37)", color: "#1B1710" }}>{savingStakes ? "Saving..." : "Save and lock"}</button>
                <button type="button" onClick={() => { setStakes(null); setStakeErr(""); }} style={{ ...small, border: "1px solid rgba(27,23,16,0.12)", background: "transparent", color: "#6B6252" }}>Cancel</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setPickMenu(!pickMenu)} aria-expanded={pickMenu} style={{ alignSelf: "flex-start", display: "flex", alignItems: "center", gap: "5px", background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", fontSize: "12px", fontWeight: "700", color: "#8A6508" }}>
              <Lock size={12} aria-hidden="true" />Investment locked · Unlock
            </button>
          ))}
          {!over && item.calc && !stakes && pickMenu && (
            <div style={{ border: "1px solid rgba(184,134,11,0.3)", borderRadius: "10px", padding: "10px", display: "flex", flexDirection: "column", gap: "6px" }}>
              <p style={{ margin: 0, fontSize: "12px", fontWeight: "700", color: "#4A4234" }}>Tick the investments to unlock</p>
              {sm.entries.map((e, i) => (
                <button key={i} type="button" role="checkbox" aria-checked={picked.includes(i)} onClick={() => setPicked(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i])} style={tickRow}>
                  <span style={tickBox(picked.includes(i))}>{picked.includes(i) && <Check size={12} color="#1B1710" aria-hidden="true" />}</span>{e.label}  {e.bet}
                </button>
              ))}
              {sm.entries.length > 1 && (
                <button type="button" role="checkbox" aria-checked={picked.length === sm.entries.length} onClick={() => setPicked(picked.length === sm.entries.length ? [] : sm.entries.map((_, i) => i))} style={tickRow}>
                  <span style={tickBox(picked.length === sm.entries.length)}>{picked.length === sm.entries.length && <Check size={12} color="#1B1710" aria-hidden="true" />}</span>All
                </button>
              )}
              <button type="button" disabled={!picked.length} onClick={() => { setEditIdx(picked); setStakes(stakesOf(item.calc)); setPickMenu(false); setPicked([]); }} style={{ ...small, flex: "none", border: "none", background: picked.length ? "linear-gradient(135deg,#B8860B,#D4AF37)" : "rgba(27,23,16,0.08)", color: "#1B1710", opacity: picked.length ? 1 : 0.6 }}>Unlock selected</button>
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            {sm.rows.map((r, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: "8px", fontSize: "13px" }}>
                <span style={{ color: "#4A4234" }}>{r.label}</span>
                <span style={{ fontWeight: "700", fontFamily: "DM Mono,monospace", color: r.loss ? "#B23B3B" : "#2E7D4F" }}>{r.amount}</span>
              </div>
            ))}
          </div>
          {sm.note && <p style={{ margin: 0, fontSize: "11px", color: "#8A8270" }}>{sm.note}</p>}
          {sm.fee > 0 && <p style={{ margin: 0, fontSize: "11px", color: "#8A8270" }}>Includes {sm.fee}% platform fee</p>}
        </>
      ) : (
        <p style={{ margin: 0, fontSize: "12px", color: "#8A8270" }}>{over ? "No entries." : "No entries yet."}</p>
      )}
      {item.remark && <p style={{ margin: 0, fontSize: "12px", color: "#6B6252" }}>Remark: {item.remark}</p>}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        {over
          ? <p style={{ margin: 0, flex: "1 1 100%", fontSize: "12px", color: "#8A6508" }}>{item.matchInfo.winner === "No result" || item.matchInfo.winner === "Draw" ? `Result: ${item.matchInfo.winner}.` : `${item.matchInfo.winner} won.`} Enter the profit or loss to finish.</p>
          : <button onClick={() => onEntries()} style={{ ...small, border: "1px solid rgba(184,134,11,0.35)", background: "rgba(184,134,11,0.14)", color: "#8A6508" }}>Add / Edit Entries</button>}
        <button onClick={onResult} style={{ ...small, border: "none", background: "linear-gradient(135deg,#B8860B,#D4AF37)", color: "#1B1710" }}>Enter result</button>
      </div>
      <div style={{ display: "flex", gap: "8px" }}>
        <button onClick={onEdit} style={{ ...small, border: "1px solid rgba(27,23,16,0.12)", background: "transparent", color: "#6B6252" }}>Edit match</button>
        {sm && <button onClick={() => (sm.entries.length > 1 ? setMenu(!menu) : onRemoveEntry(null))} style={{ ...small, border: "1px solid rgba(27,23,16,0.12)", background: "transparent", color: "#6B6252" }}>Delete entries</button>}
        <button onClick={onDiscard} style={{ ...small, border: "1px solid rgba(178,59,59,0.3)", background: "transparent", color: "#B23B3B" }}>Discard</button>
      </div>
      {menu && sm && (
        <div style={{ border: "1px solid rgba(178,59,59,0.25)", borderRadius: "10px", padding: "10px", display: "flex", flexDirection: "column", gap: "8px" }}>
          <p style={{ margin: 0, fontSize: "12px", fontWeight: "700", color: "#4A4234" }}>Delete which entry?</p>
          {sm.entries.map((e, i) => (
            <button key={i} onClick={() => { setMenu(false); onRemoveEntry(i); }} style={{ ...small, flex: "none", textAlign: "left", border: "1px solid rgba(27,23,16,0.12)", background: "transparent", color: "#4A4234" }}>{e.label}  {e.bet}</button>
          ))}
          <button onClick={() => { setMenu(false); onRemoveEntry(null); }} style={{ ...small, flex: "none", border: "1px solid rgba(178,59,59,0.3)", background: "transparent", color: "#B23B3B" }}>Delete all entries</button>
          <button onClick={() => setMenu(false)} style={{ ...small, flex: "none", border: "none", background: "transparent", color: "#8A8270" }}>Cancel</button>
        </div>
      )}
      {sm && (
        <button type="button" onClick={() => shareResultImage({ ...sm, ...stamp(), detailsBelow: item.pick?.type === "tour" })} style={{ ...small, flex: "none", width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", border: "1px solid rgba(184,134,11,0.35)", background: "transparent", color: "#8A6508" }}>
          <ShareIcon size={13} aria-hidden="true" />{sharing ? "Share match as image" : "Download match image"}
        </button>
      )}
    </div>
      )}
    </div>
  );
}

export function OngoingSection({ items, error, onEntries, onEdit, onResult, onDiscard, onRemoveEntry, onEditInvestment }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <p style={{ margin: 0, ...S.label, marginBottom: 0 }}>UPCOMING / ONGOING</p>
      </div>
      {error && <p style={{ margin: 0, fontSize: "12px", color: "#B23B3B" }}>{error}</p>}
      {items.length === 0 && !error && <p style={{ margin: 0, fontSize: "12px", color: "#8A8270" }}>Matches you are following appear here. Use Add Match to start one.</p>}
      {items.map((m) => (
        <OngoingCard key={m.id} item={m} onEntries={() => onEntries(m)} onEditInvestment={(stakes) => onEditInvestment(m, stakes)} onEdit={() => onEdit(m)} onResult={() => onResult(m)} onDiscard={() => onDiscard(m)} onRemoveEntry={(i) => onRemoveEntry(m, i)} />
      ))}
    </div>
  );
}
