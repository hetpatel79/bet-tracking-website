import { useEffect, useRef, useState } from "react";
import { ClipboardPaste, ImagePlus, Search } from "lucide-react";
import { S, CalcToggle, Sheet, primaryButton } from "./ui.jsx";
import { readSchedule, findMatchesOnline } from "./imageScan.js";
import { rowsFromScan, rowStatus, buildItem } from "./scanMatch.js";
import { capitals } from "./seriesData.js";

const MAX_PICTURES = 5;

// Add several upcoming matches at once from a schedule picture (for example from a WhatsApp channel)
export function ImageMatchesModal({ series, ongoing, onSaveSeries, onSaveItem, onClose }) {
  const input = useRef(null);
  const [stage, setStage] = useState("pick"); // pick | reading | review | done
  const [progress, setProgress] = useState("");
  const [rows, setRows] = useState([]);
  const [off, setOff] = useState(() => new Set()); // keys of rows the person unticked
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(0);
  const [when, setWhen] = useState("today");
  const [query, setQuery] = useState("");

  const choose = async (files) => {
    const list = [...files].slice(0, MAX_PICTURES);
    if (!list.length) return;
    setErr("");
    setStage("reading");
    const found = [];
    let problem = "";
    for (let i = 0; i < list.length; i += 1) {
      setProgress(list.length > 1 ? `Reading picture ${i + 1} of ${list.length}...` : "Reading the picture...");
      try {
        found.push(...(await readSchedule(list[i])));
      } catch (e) {
        problem = e.message;
        if (e.status === 429 || e.status === 503) break; // the daily limit or a busy reader: the rest would fail too
      }
    }
    if (!found.length) {
      setStage("pick");
      setErr(problem || "No matches were found in the picture. Try a clearer screenshot or add the match by hand.");
      return;
    }
    if (problem) setErr(problem);
    setRows(rowsFromScan(found));
    setOff(new Set());
    setStage("review");
  };

  const search = async () => {
    setErr("");
    setStage("reading");
    setProgress(`Searching for ${when === "today" ? "today's" : "tomorrow's"} matches...`);
    try {
      const found = await findMatchesOnline({ when, query: query.trim() });
      if (!found.length) {
        setStage("pick");
        return setErr("No matches were found. Try another tournament name, or add the match by hand.");
      }
      setRows(rowsFromScan(found));
      setOff(new Set());
      setStage("review");
    } catch (e) {
      setStage("pick");
      setErr(e.message);
    }
  };

  // Copy a picture (a screenshot, or "Copy image" in WhatsApp Web) and press Ctrl+V or Cmd+V
  const choiceRef = useRef(choose);
  choiceRef.current = choose;
  useEffect(() => {
    if (stage !== "pick") return undefined;
    const onPaste = (e) => {
      const files = [...(e.clipboardData?.items || [])].filter((i) => i.kind === "file" && i.type.startsWith("image/")).map((i) => i.getAsFile()).filter(Boolean);
      if (!files.length) return;
      e.preventDefault();
      choiceRef.current(files);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [stage]);

  // The Paste button, for phones where there is no keyboard shortcut
  const pasteButton = async () => {
    setErr("");
    try {
      const items = await navigator.clipboard.read();
      const files = [];
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) files.push(new File([await item.getType(type)], "pasted", { type }));
      }
      if (!files.length) return setErr("There is no picture on the clipboard. Copy a picture first, then tap Paste picture.");
      choose(files);
    } catch {
      setErr("The picture could not be pasted. Allow pasting if asked, or use Choose picture.");
    }
  };

  const edit = (key, patch) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const status = (r) => rowStatus(series, r, ongoing);
  const chosen = rows.filter((r) => !off.has(r.key) && status(r).ok);

  const add = async () => {
    setErr("");
    setBusy(true);
    let list = series;
    const items = [];
    for (const row of chosen) {
      const built = buildItem(list, row);
      if (built.error) {
        setBusy(false);
        return setErr(`${row.teamA} vs ${row.teamB}: ${built.error}`);
      }
      list = built.list;
      items.push(built.item);
    }
    if (JSON.stringify(list) !== JSON.stringify(series)) await onSaveSeries(list); // new tournaments or teams
    let n = 0;
    for (const item of items) {
      if (!(await onSaveItem(item))) break;
      n += 1;
    }
    setBusy(false);
    setAdded(n);
    if (n === items.length) setStage("done");
    else setErr(`Added ${n} of ${items.length}. The rest were not saved.`);
  };

  return (
    <Sheet title="Add matches with AI" subtitle="From a schedule picture, or by searching" onClose={onClose} maxWidth={480}>
      <input ref={input} type="file" accept="image/*" multiple hidden aria-label="Choose schedule pictures" onChange={(e) => { choose(e.target.files); e.target.value = ""; }} />

      {stage === "pick" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {err && <p role="alert" style={{ margin: 0, fontSize: "13px", color: "#B23B3B" }}>{err}</p>}
          <p style={{ margin: 0, fontSize: "13px", color: "#6B6252", lineHeight: 1.5 }}>Choose a schedule picture from WhatsApp, Crex or Cricbuzz. The teams, tournament, match number and start time are read for you. You check them and add. Later you only enter the result.</p>
          <button type="button" onClick={() => input.current?.click()} className="action-btn" style={{ ...primaryButton, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}><ImagePlus size={18} />Choose picture</button>
          <button type="button" onClick={pasteButton} className="action-btn" style={{ ...primaryButton, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", background: "transparent", color: "#8A6508", border: "1px solid rgba(184,134,11,0.45)", boxShadow: "none" }}><ClipboardPaste size={18} />Paste picture</button>
          <p style={{ margin: 0, fontSize: "11px", color: "#8A8270" }}>You can choose up to {MAX_PICTURES} pictures at once, or copy a picture and press Ctrl+V here. Do not upload private pictures: they are sent to a free reading service.</p>
          <div style={{ borderTop: "1px solid rgba(27,23,16,0.1)", paddingTop: "14px", display: "flex", flexDirection: "column", gap: "12px" }}>
            <p style={{ margin: 0, fontSize: "13px", fontWeight: "800", color: "#1B1710" }}>No picture? Find matches online</p>
            <CalcToggle value={when} onChange={setWhen} options={[{ key: "today", label: "Today" }, { key: "tomorrow", label: "Tomorrow" }]} />
            <label>
              <span style={S.label}>TOURNAMENT OR TEAM (OPTIONAL)</span>
              <input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={60} placeholder="e.g. ILT20, BBL, India" style={S.input} />
            </label>
            <button type="button" onClick={search} className="action-btn" style={{ ...primaryButton, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", background: "transparent", color: "#8A6508", border: "1px solid rgba(184,134,11,0.45)", boxShadow: "none" }}><Search size={18} />Find matches</button>
            <p style={{ margin: 0, fontSize: "11px", color: "#8A8270" }}>Searched on the web. Check every match before adding, because the list can be incomplete or wrong. Times are in Indian time.</p>
          </div>
        </div>
      )}

      {stage === "reading" && <p role="status" style={{ margin: 0, fontSize: "14px", color: "#6B6252", textAlign: "center", padding: "24px 0" }}>{progress}</p>}

      {stage === "review" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <p style={{ margin: 0, fontSize: "12px", color: "#8A8270" }}>Found {rows.length} {rows.length === 1 ? "match" : "matches"}. Check each one. New tournaments and teams are saved for you.</p>
          {rows.map((r) => {
            const st = status(r);
            const on = !off.has(r.key) && st.ok;
            return (
              <div key={r.key} style={{ border: "1px solid rgba(27,23,16,0.1)", borderRadius: "12px", padding: "12px", display: "flex", flexDirection: "column", gap: "10px", opacity: on || !st.ok ? 1 : 0.55 }}>
                <label style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer" }}>
                  <input type="checkbox" checked={on} disabled={!st.ok} aria-label={`Add ${r.teamA} vs ${r.teamB}`} onChange={(e) => setOff((cur) => { const next = new Set(cur); if (e.target.checked) next.delete(r.key); else next.add(r.key); return next; })} style={{ width: "18px", height: "18px", accentColor: "#B8860B", flexShrink: 0 }} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: "15px", fontWeight: "800", color: "#1B1710" }}>{capitals(r.teamA)} vs {capitals(r.teamB)}</span>
                    <span style={{ display: "block", fontSize: "12px", color: "#8A8270" }}>{[r.tournament && capitals(r.tournament), r.format].filter(Boolean).join("  ·  ") || "Tournament not shown"}</span>
                  </span>
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "84px minmax(0, 1fr)", gap: "10px" }}>
                  <label>
                    <span style={S.label}>NO.</span>
                    <input type="number" inputMode="numeric" min="1" max="500" value={r.number} onChange={(e) => edit(r.key, { number: e.target.value })} aria-label={`Match number for ${r.teamA} vs ${r.teamB}`} style={S.input} />
                  </label>
                  <label>
                    <span style={S.label}>START TIME</span>
                    <input type="datetime-local" value={r.startsAt} onChange={(e) => edit(r.key, { startsAt: e.target.value })} aria-label={`Start time for ${r.teamA} vs ${r.teamB}`} style={{ ...S.input, minWidth: 0, width: "100%", boxSizing: "border-box" }} />
                  </label>
                </div>
                <div>
                  <span style={S.label}>YOUR TEAM</span>
                  <CalcToggle value={r.mine} onChange={(mine) => edit(r.key, { mine })} options={[{ key: "A", label: capitals(r.teamA).slice(0, 18) }, { key: "B", label: capitals(r.teamB).slice(0, 18) }]} />
                </div>
                {r.fromWeb && <p style={{ margin: 0, fontSize: "11px", color: "#8A6508" }}>Found on the web. Please check the details.</p>}
                {!st.ok && <p style={{ margin: 0, fontSize: "12px", color: "#B23B3B" }}>{st.reason}</p>}
              </div>
            );
          })}
          {err && <p role="alert" style={{ margin: 0, fontSize: "13px", color: "#B23B3B" }}>{err}</p>}
          <button type="button" onClick={add} disabled={busy || !chosen.length} className="action-btn" style={{ ...primaryButton, opacity: chosen.length ? 1 : 0.5 }}>{busy ? "Adding..." : chosen.length ? `Add ${chosen.length} ${chosen.length === 1 ? "match" : "matches"}` : "Nothing to add"}</button>
          <button type="button" onClick={() => { setStage("pick"); setErr(""); }} style={{ background: "none", border: "none", color: "#8A6508", fontSize: "13px", fontWeight: "700", cursor: "pointer", fontFamily: "inherit" }}>Choose different pictures</button>
        </div>
      )}

      {stage === "done" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <p role="status" style={{ margin: 0, fontSize: "14px", color: "#1B1710" }}>Added {added} {added === 1 ? "match" : "matches"} to Upcoming / Ongoing. Open a match to add entries, and enter the result when it ends.</p>
          <button type="button" onClick={onClose} className="action-btn" style={primaryButton}>Done</button>
        </div>
      )}
    </Sheet>
  );
}
