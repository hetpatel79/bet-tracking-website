import { useState } from "react";
import { ChevronDown, ChevronRight, Share2, Download, ImagePlus, Bell, BellRing } from "lucide-react";
import { MatchFields } from "./Series.jsx";
import { MatchInfoFields, cleanInfo, matchTeams, oddsError, infoLine } from "./MatchInfo.jsx";
import { S, CalcToggle, Sheet, primaryButton } from "./ui.jsx";
import { matchFromPick, startingPick, capitals, pickSelection } from "./seriesData.js";
import { today, pctText } from "./matchData.js";
import { LIMITS } from "./tradingMath.js";
import { shareResultImage, canShareImage } from "./shareImage.js";
import { expiryOf, newId, timeLeft, startText, toLocalInput, reminderFile, lockedInvestment } from "./ongoing.js";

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
  const base = { type: "tournament", tournament: "", first: "", second: "", lose: Boolean(pk.lose), pick: draw ? "draw" : "", mine: "", other: "", format: item.format || "", number: String(pk.number || "") };
  if (s && s.type === "tour") {
    const [host, touring] = s.teams;
    return { ...base, type: "tour", first: capitals(host.name), second: capitals(touring.name), pick: draw ? "draw" : pk.mine === host.short ? "first" : "second" };
  }
  const [a, b] = matchTeams(item.matchName);
  const mine = pk.mine || (!/^Draw/.test(item.selection) ? item.selection.replace(/ to lose$/, "") : a);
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

export function OngoingModal({ initial, onUsePicture, series, onSaveSeries, bets, onSave, onAddBet, onClose }) {
  const [pick, setPick] = useState(() => (initial ? initial.pick : startingPick(series)));
  const [info, setInfo] = useState(() => initial?.matchInfo || {});
  const [remark, setRemark] = useState(initial?.remark || "");
  const [startsAt, setStartsAt] = useState(() => toLocalInput(initial?.startsAt));
  const [outcome, setOutcome] = useState("profit");
  const [amount, setAmount] = useState("");
  const [invested, setInvested] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const chosen = series.find((x) => x.id === pick.seriesId);
  const infoTeams = !chosen ? [] : chosen.type === "tour" ? chosen.teams.map((t) => t.short) : [pick.mine, pick.other].filter(Boolean);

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
      const money = Number(invested);
      if (invested !== "" && !(money > 0)) return setErr("Enter the amount invested, or leave it empty.");
      const cleaned = cleanInfo(info, matchTeams(match.matchName), { cricket: match.sport === "Cricket", test: done === "TEST" });
      const matchInfo = money > 0 ? { ...(cleaned || {}), invested: money } : cleaned;
      setBusy(true);
      const ok = await onAddBet({ ...match, ...(matchInfo ? { matchInfo } : {}), selection: pickSelection(pick, mine), isManual: true, profitLoss: outcome === "loss" ? -value : value, remark: "", matchRemark: remark.trim(), date: resultDate || today() });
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
    const selection = pickSelection(pick, mine);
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
        {!initial && onUsePicture && <div style={{ display: "flex", justifyContent: "flex-end" }}><button type="button" onClick={onUsePicture} style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(184,134,11,0.1)", border: "1px solid rgba(184,134,11,0.35)", borderRadius: "999px", padding: "6px 12px", fontSize: "12px", fontWeight: "800", color: "#8A6508", cursor: "pointer", fontFamily: "inherit" }}><ImagePlus size={14} />Add using picture</button></div>}
        <MatchFields series={series} onSaveSeries={onSaveSeries} value={pick} onChange={(next) => { setPick(next); setErr(""); }} drawInPick />
        <Fold title="START TIME" summary={startText(new Date(startsAt || Date.now()))}>
          <label>
            <span style={S.label}>MATCH START (DATE AND TIME)</span>
            <input type="datetime-local" value={startsAt} onChange={(e) => { setStartsAt(e.target.value); setErr(""); }} style={S.input} />
          </label>
          <p style={{ margin: 0, fontSize: "11px", color: "#8A8270" }}>{amount !== "" && !initial ? "A finished match is saved on this date." : "The match leaves your list by itself two hours after it should have finished."}</p>
        </Fold>
        <Fold title="ODDS AND TOSS (OPTIONAL)" summary={infoLine({ ...info, winner: "" }, infoTeams).length ? "Added" : ""}>
          <MatchInfoFields teams={infoTeams} value={info} onChange={(next) => { setInfo(next); setErr(""); }} hideWinner cricket={chosen?.sport === "Cricket"} test={pick.format === "TEST"} />
        </Fold>
        <Fold title={initial ? "REMARK" : "RESULT (IF THE MATCH IS OVER)"} summary={!initial && amount !== "" ? `${outcome === "loss" ? "Loss" : "Profit"} ₹${amount}` : info.winner && !initial ? info.winner : (remark ? "Remark added" : "")}>
          {!initial && <div>
            <span style={S.label}>MATCH WON BY</span>
            <CalcToggle value={info.winner || ""} onChange={(w) => { setInfo({ ...info, winner: w === info.winner ? "" : w }); setErr(""); }} options={[...infoTeams.map((t) => ({ key: t, label: t })), ...(pick.format === "TEST" ? [{ key: "Draw", label: "Draw" }] : []), { key: "No result", label: "No result" }]} />
          </div>}
          {!initial && (
            <>
              <CalcToggle value={outcome} onChange={setOutcome} options={[{ key: "profit", label: "Profit" }, { key: "loss", label: "Loss" }]} />
              <label>
                <span style={S.label}>AMOUNT (₹)</span>
                <input type="number" inputMode="decimal" min="0" value={amount} onChange={(e) => { setAmount(e.target.value); setErr(""); }} onWheel={(e) => e.currentTarget.blur()} placeholder="e.g. 500" style={S.input} />
              </label>
              <label>
                <span style={S.label}>AMOUNT INVESTED (₹, optional)</span>
                <input type="number" inputMode="decimal" min="0" value={invested} onChange={(e) => { setInvested(e.target.value); setErr(""); }} onWheel={(e) => e.currentTarget.blur()} placeholder="e.g. 2000, to see the return %" style={S.input} />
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
  const [invested, setInvested] = useState(() => (lockedInvestment(item) > 0 ? String(lockedInvestment(item)) : "")); // from the calculator entries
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
    const money = Number(invested);
    if (invested !== "" && !(money > 0)) return setErr("Enter the amount invested, or leave it empty.");
    const base = { ...(item.matchInfo || {}), ...(winner ? { winner } : {}), ...(money > 0 ? { invested: money } : {}) };
    const matchInfo = Object.keys(base).length ? base : undefined;
    setBusy(true);
    const ok = await onSave({
      sport: item.sport, tournament: item.tournament, matchNo: item.matchNo, matchName: item.matchName,
      ...(matchInfo ? { matchInfo } : {}),
      selection: item.selection, isManual: true, profitLoss: outcome === "loss" ? -value : value, remark: "", matchRemark: item.remark || "", date: date || today(),
    });
    setBusy(false);
    if (ok) setSaved({ loss: outcome === "loss", amount: `₹${value.toLocaleString("en-IN")}`, winner, pct: money > 0 ? pctText(((outcome === "loss" ? -value : value) / money) * 100) : "" });
  };

  const share = () => {
    shareResultImage({
      ...stamp(),
      details: [item.tournament, item.matchNo].join("  ·  "),
      title: item.summary?.title || item.matchName,
      detailsBelow: item.pick?.type === "tour",
      team: item.selection,
      teamLabel: /^Draw/.test(item.selection) || / to lose$/.test(item.selection) ? "Your pick" : "Your team",
      result: saved,
    });
  };

  if (saved) {
    return (
      <Sheet title="Result saved" subtitle={`${item.matchName} · ${item.matchNo}`} onClose={onClose}>
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <p style={{ margin: 0, fontSize: "14px", color: "#1B1710" }}>Saved to your matches: <b style={{ color: saved.loss ? "#B23B3B" : "#2E7D4F" }}>{saved.loss ? "Loss" : "Profit"} {saved.amount}{saved.pct ? ` (${saved.pct})` : ""}</b>{saved.winner ? `, ${saved.winner} won` : ""}.</p>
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
          <span style={S.label}>AMOUNT INVESTED (₹, optional)</span>
          <input type="number" inputMode="decimal" min="0" value={invested} onChange={(e) => { setInvested(e.target.value); setErr(""); }} onWheel={(e) => e.currentTarget.blur()} placeholder="e.g. 2000, to see the return %" style={S.input} />
        </label>
        <p style={{ margin: 0, fontSize: "11px", color: "#8A8270" }}>Saving adds this to your matches and removes it from Upcoming / Ongoing. You can share the result image next.</p>
        {err && <p role="alert" style={{ fontSize: "13px", color: "#B23B3B" }}>{err}</p>}
        <button type="button" onClick={save} disabled={busy} className="action-btn" style={primaryButton}>{busy ? "Saving..." : "Save result"}</button>
      </div>
    </Sheet>
  );
}

// The money in each saved entry, as typed in the calculator

function OngoingCard({ item, onEntries, onEdit, onResult, onDiscard, onRemoveEntry }) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false); // choosing which entry to delete
  const [reminded, setReminded] = useState(() => { try { return (JSON.parse(localStorage.getItem("betvault_reminders") || "[]")).includes(item.id); } catch { return false; } });
  const remind = () => {
    // A calendar file with an alert 30 minutes before the match: the phone opens it and asks to add it
    const url = URL.createObjectURL(reminderFile(item));
    const a = document.createElement("a");
    a.href = url;
    a.download = "match-reminder.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setReminded(true);
    try {
      const all = JSON.parse(localStorage.getItem("betvault_reminders") || "[]");
      if (!all.includes(item.id)) localStorage.setItem("betvault_reminders", JSON.stringify([...all, item.id].slice(-200)));
    } catch { /* the mark is only a convenience */ }
  };
  const live = new Date(item.startsAt).getTime() <= Date.now();
  const over = Boolean(item.matchInfo?.winner); // the result is already declared, so no new entries
  const sharing = canShareImage();
  const ShareIcon = sharing ? Share2 : Download;
  const sm = item.summary;
  const lines = infoLine(item.matchInfo, matchTeams(item.matchName));
  const draw = /^Draw/.test(item.selection) || / to lose$/.test(item.selection);
  const Icon = open ? ChevronDown : ChevronRight;
  return (
    <div style={{ ...S.card, padding: "0", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center" }}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: "8px", padding: "12px 14px", background: "none", border: "none", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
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
      {!live && !over && (
        <button type="button" onClick={remind} aria-label={reminded ? "Reminder added. Tap to add it again" : "Remind me 30 minutes before this match"} title="Remind me 30 minutes before" style={{ background: "none", border: "none", padding: "8px 12px 8px 0", cursor: "pointer", color: reminded ? "#2E7D4F" : "#8A6508", display: "flex", alignItems: "center", flexShrink: 0 }}>
          {reminded ? <BellRing size={17} /> : <Bell size={17} />}
        </button>
      )}
      </div>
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

export function OngoingSection({ items, error, onEntries, onEdit, onResult, onDiscard, onRemoveEntry }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <p style={{ margin: 0, ...S.label, marginBottom: 0 }}>UPCOMING / ONGOING</p>
      </div>
      {error && <p style={{ margin: 0, fontSize: "12px", color: "#B23B3B" }}>{error}</p>}
      {items.length === 0 && !error && <p style={{ margin: 0, fontSize: "12px", color: "#8A8270" }}>Matches you are following appear here. Use Add Match to start one.</p>}
      {[...items].sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt)).map((m) => (
        <OngoingCard key={m.id} item={m} onEntries={() => onEntries(m)} onEdit={() => onEdit(m)} onResult={() => onResult(m)} onDiscard={() => onDiscard(m)} onRemoveEntry={(i) => onRemoveEntry(m, i)} />
      ))}
    </div>
  );
}
