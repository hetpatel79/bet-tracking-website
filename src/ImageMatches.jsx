import { useEffect, useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import { S, CalcToggle, Sheet, primaryButton } from "./ui.jsx";
import { readSchedule } from "./imageScan.js";
import { rowsFromScan, rowStatus, buildItem } from "./scanMatch.js";
import { capitals, seriesTitle } from "./seriesData.js";
import { startText } from "./ongoing.js";
import { SeriesForm, sportsOf } from "./Series.jsx";
import { resolveMatch } from "./scanMatch.js";

const MAX_PICTURES = 5;
const THOUGHTS = ["Patience wins Test matches, and so does a good line and length.", "A good captain reads the pitch before the toss.", "Every great innings starts with the next ball.", "Form is temporary, class is permanent.", "Catches win matches.", "Play the ball, not the scoreboard.", "Hard work beats talent when talent does not work hard.", "Stay calm: the last over is only six balls.", "Champions keep going when the pitch turns."];
const thought = () => THOUGHTS[Math.floor(Math.random() * THOUGHTS.length)];

function Bubble({ me, error, children }) {
  return (
    <div style={{ alignSelf: me ? "flex-end" : "flex-start", maxWidth: "92%", background: me ? "linear-gradient(135deg,#B8860B,#D4AF37)" : "#FFFFFF", color: me ? "#1B1710" : error ? "#B23B3B" : "#1B1710", border: me ? "none" : "1px solid rgba(27,23,16,0.1)", borderRadius: me ? "16px 16px 4px 16px" : "16px 16px 16px 4px", padding: "10px 13px", fontSize: "14px", lineHeight: 1.45, boxShadow: "0 1px 3px rgba(27,23,16,0.06)", display: "flex", flexDirection: "column", gap: "10px", minWidth: 0 }}>
      {children}
    </div>
  );
}

// Add several upcoming matches at once from a schedule picture
export function ImageMatchesModal({ series: saved, ongoing, onSaveSeries, onSaveItem, onClose, initialFiles, onSwitchToSeries }) {
  // Tournaments and tours the person adds or changes here are used straight away and saved with the matches
  const [custom, setCustom] = useState([]);
  const [editing, setEditing] = useState(null);
  const series = [...saved.map((s) => custom.find((c) => c.id === s.id) || s), ...custom.filter((c) => !saved.some((s) => s.id === c.id))];
  const fileInput = useRef(null);
  const endRef = useRef(null);
  const nextId = useRef(1);
  const [messages, setMessages] = useState([{ id: 0, role: "bot", text: "Hi! Send a picture of the match schedule and I will add the matches for you." }]);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState([]); // pictures chosen or pasted, not sent yet: { id, file, url }
  const [rows, setRows] = useState([]);
  const [picked, setPicked] = useState(() => new Set()); // keys of the matches the person selected
  const [current, setCurrent] = useState(null); // id of the message whose matches can still be added
  const [sections, setSections] = useState(null); // International, Leagues, Domestic, Women's (null for a picture)

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages, current]);

  const say = (message) => {
    const id = nextId.current++;
    setMessages((list) => [...list, { id, ...message }]);
    return id;
  };
  const change = (id, patch) => setMessages((list) => list.map((m) => (m.id === id ? { ...m, ...patch } : m)));

  const showMatches = (id, found) => {
    if (!found.length) return change(id, { text: "I could not find any matches. Try a clearer picture, another tournament name, or add the match by hand.", error: true });
    const list = rowsFromScan(found);
    setRows(list);
    setPicked(new Set());
    setSections(null);
    setCurrent(id);
    change(id, { text: `I found ${list.length} ${list.length === 1 ? "match" : "matches"}. Tap Select on the ones you want, check the details, then tap Add.`, results: true });
  };

  // Choosing or pasting only adds pictures to the list. Nothing is read until the person taps Read.
  const addPictures = (files) => {
    const fresh = [...files].filter((f) => f.type.startsWith("image/"));
    if (!fresh.length) return;
    setWaiting((cur) => [...cur, ...fresh.map((file) => ({ id: nextId.current++, file, url: URL.createObjectURL(file) }))].slice(0, MAX_PICTURES));
  };
  const removePicture = (id) => setWaiting((cur) => cur.filter((x) => x.id !== id));
  const sendWaiting = () => {
    const files = waiting.map((x) => x.file);
    setWaiting([]);
    sendPictures(files);
  };
  const sendPictures = async (files) => {
    const list = [...files].slice(0, MAX_PICTURES);
    if (!list.length || busy) return;
    setBusy(true);
    setCurrent(null);
    say({ role: "me", images: list.map((f) => URL.createObjectURL(f)) });
    const id = say({ role: "bot", text: thought() });
    const found = [];
    let problem = "";
    let tournamentPictures = 0;
    for (let i = 0; i < list.length; i += 1) {
      try {
        const out = await readSchedule(list[i]);
        found.push(...out.matches);
        if (out.kind === "tournament" && !out.matches.length) tournamentPictures += 1;
      } catch (e) {
        problem = e.message;
        if (e.status === 429 || e.status === 503) break; // the daily limit or a busy reader: the rest would fail too
      }
    }
    if (!found.length && problem) change(id, { text: problem, error: true });
    else if (!found.length && tournamentPictures && onSwitchToSeries && !initialFiles?.length) {
      // A points table or squads, not matches: this is about adding a tournament
      change(id, { text: "This looks like a tournament picture (a points table or squads). I will open Add tournament for you." });
      setBusy(false);
      onSwitchToSeries(list);
      return;
    } else showMatches(id, found);
    setBusy(false);
  };

  // Pictures handed over from the other picture screen are read straight away
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !initialFiles?.length) return;
    started.current = true;
    sendPictures(initialFiles);
  }, []);

  // Copy a picture (a screenshot, or "Copy image" in WhatsApp Web) and press Ctrl+V or Cmd+V
  const pictures = useRef(addPictures);
  pictures.current = addPictures;
  useEffect(() => {
    const onPaste = (e) => {
      const files = [...(e.clipboardData?.items || [])].filter((i) => i.kind === "file" && i.type.startsWith("image/")).map((i) => i.getAsFile()).filter(Boolean);
      if (!files.length) return;
      e.preventDefault();
      pictures.current(files);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);


  const edit = (key, patch) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const status = (r) => rowStatus(series, r, ongoing);
  const chosen = rows.filter((r) => picked.has(r.key) && status(r).ok);
  const toggle = (key) => setPicked((cur) => { const next = new Set(cur); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const selectable = rows.filter((r) => !status(r).blocked);
  const allPicked = selectable.length > 0 && selectable.every((r) => picked.has(r.key));
  const when = (r) => (r.startsAt ? startText(r.startsAt) : r.date ? `${new Date(`${r.date}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} \u00B7 time not found` : "");

  const add = async () => {
    setBusy(true);
    let list = series;
    const items = [];
    for (const row of chosen) {
      const built = buildItem(list, row);
      if (built.error) {
        setBusy(false);
        return say({ role: "bot", text: `${row.teamA} vs ${row.teamB}: ${built.error}`, error: true });
      }
      list = built.list;
      items.push(built.item);
    }
    if (JSON.stringify(list) !== JSON.stringify(saved)) await onSaveSeries(list); // new tournaments or teams
    let n = 0;
    for (const item of items) {
      if (!(await onSaveItem(item))) break;
      n += 1;
    }
    setBusy(false);
    if (n === items.length) {
      setCurrent(null);
      say({ role: "bot", text: `Done! I added ${n} ${n === 1 ? "match" : "matches"} to Upcoming / Ongoing. Open a match to add entries, and enter the result when it ends. Send another picture if you have more.`, done: true });
    } else {
      say({ role: "bot", text: `I added ${n} of ${items.length}. The rest were not saved.`, error: true });
    }
  };

  const pill = (on) => ({ background: on ? "linear-gradient(135deg,#B8860B,#D4AF37)" : "rgba(184,134,11,0.1)", border: on ? "none" : "1px solid rgba(184,134,11,0.35)", borderRadius: "999px", padding: "5px 12px", fontSize: "12px", fontWeight: "800", color: on ? "#1B1710" : "#8A6508", cursor: "pointer", fontFamily: "inherit", flexShrink: 0 });

  // The tournaments and tours the listed matches go into (saved ones, new ones, and any added here)
  const groups = (() => {
    const map = new Map();
    for (const r of rows) {
      const found = resolveMatch(series, r).series;
      const key = series.some((x) => x.id === found.id) ? found.id : `${found.type}|${found.name}|${found.year}`;
      if (!map.has(key)) map.set(key, { key, series: found, isNew: !saved.some((x) => x.id === found.id) });
    }
    return [...map.values()].filter((g) => g.isNew || custom.some((c) => c.id === g.series.id)); // only tournaments that are new here
  })();
  const saveCustom = (item) => {
    setCustom((cur) => [...cur.filter((c) => c.id !== item.id), item]);
    setEditing(null);
  };

  const renderRow = (r) => {
        const st = status(r);
        const on = picked.has(r.key) && !st.blocked;
        return (
          <div key={r.key} style={{ border: `1px solid ${on ? "rgba(184,134,11,0.55)" : "rgba(27,23,16,0.1)"}`, borderRadius: "12px", padding: "10px", display: "flex", flexDirection: "column", gap: "10px", background: "rgba(250,247,240,0.6)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", justifyContent: "space-between" }}>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: "14px", fontWeight: "800", color: "#1B1710" }}>{capitals(r.teamA)} vs {capitals(r.teamB)}</span>
                <span style={{ display: "block", fontSize: "12px", color: "#8A8270" }}>{[r.tournament && capitals(r.tournament), r.format, when(r)].filter(Boolean).join("  ·  ") || "Tournament not shown"}{r.status === "Live" && <span style={{ color: "#1E8F4E", fontWeight: "800" }}>{"  \u00B7  \u25CF Live"}</span>}</span>
              </span>
              {st.blocked ? (
                <span style={{ fontSize: "11px", fontWeight: "700", color: "#B23B3B", textAlign: "right", flexShrink: 0, maxWidth: "110px" }}>{st.reason.startsWith("Already") ? "Already added" : "Finished"}</span>
              ) : (
                <button type="button" aria-label={`${on ? "Unselect" : "Select"} ${r.teamA} vs ${r.teamB}`} aria-pressed={on} onClick={() => toggle(r.key)} style={pill(on)}>{on ? "Selected \u2713" : "Select"}</button>
              )}
            </div>
            {on && (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "84px minmax(0, 1fr)", gap: "10px" }}>
                  <label>
                    <span style={S.label}>NO.</span>
                    <input type="number" inputMode="numeric" min="1" max="500" value={r.number} onChange={(e) => edit(r.key, { number: e.target.value })} aria-label={`Match number for ${r.teamA} vs ${r.teamB}`} style={S.input} />
                  </label>
                  <label style={{ minWidth: 0, display: "block" }}>
                    <span style={S.label}>START TIME</span>
                    <input type="datetime-local" value={r.startsAt} onChange={(e) => edit(r.key, { startsAt: e.target.value })} aria-label={`Start time for ${r.teamA} vs ${r.teamB}`} style={{ ...S.input, minWidth: 0, maxWidth: "100%", width: "100%", boxSizing: "border-box", height: 44, appearance: "none", WebkitAppearance: "none", display: "block" }} />
                  </label>
                </div>
                <div>
                  <span style={S.label}>YOUR TEAM</span>
                  <CalcToggle value={r.mine} onChange={(mine) => edit(r.key, { mine })} options={[{ key: "A", label: capitals(r.teamA).slice(0, 18) }, { key: "B", label: capitals(r.teamB).slice(0, 18) }]} />
                </div>
                {r.fromWeb && <p style={{ margin: 0, fontSize: "11px", color: "#8A6508" }}>{r.unconfirmed ? "Not confirmed on the web. Please check the details." : "Please check the details."}</p>}
                {!st.ok && <p style={{ margin: 0, fontSize: "12px", color: "#B23B3B" }}>{st.reason}</p>}
              </>
            )}
          </div>
        );
  };

  const review = () => (
    <>
      {selectable.length > 1 && (
        <button type="button" onClick={() => setPicked(allPicked ? new Set() : new Set(selectable.map((r) => r.key)))} style={{ ...pill(false), alignSelf: "flex-end" }}>{allPicked ? "Clear all" : "Select all"}</button>
      )}
      {sections
        ? sections.map((name) => {
            const inSection = rows.filter((r) => r.category === name);
            return (
              <div key={name} style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <p style={{ margin: 0, fontSize: "12px", fontWeight: "800", letterSpacing: "0.6px", color: "#8A6508", textTransform: "uppercase" }}>{name} ({inSection.length})</p>
                {inSection.length ? inSection.map(renderRow) : <p style={{ margin: 0, fontSize: "13px", color: "#8A8270" }}>No matches scheduled</p>}
              </div>
            );
          })
        : rows.map(renderRow)}
      {rows.length > 0 && groups.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <p style={{ margin: 0, fontSize: "12px", fontWeight: "800", letterSpacing: "0.6px", color: "#8A6508", textTransform: "uppercase" }}>New tournament / tour</p>
          <p style={{ margin: 0, fontSize: "12px", color: "#8A8270" }}>This is not in your list yet. It is created when you add the matches. You can change its teams first.</p>
          {groups.map((g) => (
            <div key={g.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", border: "1px solid rgba(27,23,16,0.1)", borderRadius: "12px", padding: "8px 10px" }}>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: "13px", fontWeight: "800", color: "#1B1710", overflowWrap: "anywhere" }}>{seriesTitle(g.series)}</span>
                <span style={{ display: "block", fontSize: "12px", color: "#8A8270" }}>{g.series.type === "tour" ? "Tour" : "Tournament"} · {g.series.teams.length} teams</span>
              </span>
              <button type="button" aria-label={`Edit ${seriesTitle(g.series)}`} onClick={() => setEditing({ initial: g.series })} style={pill(false)}>Edit</button>
            </div>
          ))}
        </div>
      )}
      {rows.length > 0 && <button type="button" onClick={add} disabled={busy || !chosen.length} className="action-btn" style={{ ...primaryButton, opacity: chosen.length ? 1 : 0.5 }}>{busy ? "Adding..." : chosen.length ? `Add ${chosen.length} ${chosen.length === 1 ? "match" : "matches"}` : "Select matches to add"}</button>}
    </>
  );


  return (
    <Sheet title="Add matches from a picture" onClose={onClose} maxWidth={480}>
      <input ref={fileInput} type="file" accept="image/*" multiple hidden aria-label="Choose schedule pictures" onChange={(e) => { addPictures(e.target.files); e.target.value = ""; }} />
      <div style={{ display: "flex", flexDirection: "column", height: "min(68vh, 620px)" }}>
        <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: "10px", paddingBottom: "8px" }}>
          {messages.map((m) => (
            <Bubble key={m.id} me={m.role === "me"} error={m.error}>
              {m.images && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                  {m.images.map((src) => <img key={src} src={src} alt="Your schedule" style={{ width: "92px", height: "92px", objectFit: "cover", borderRadius: "10px" }} />)}
                </div>
              )}
              {m.text && <span>{m.text}</span>}
              {m.results && m.id === current && review()}
              {m.done && m.id === messages[messages.length - 1].id && <button type="button" onClick={onClose} className="action-btn" style={primaryButton}>Done</button>}
            </Bubble>
          ))}
          <div ref={endRef} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", paddingTop: "10px", borderTop: "1px solid rgba(27,23,16,0.08)" }}>
          {waiting.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
              {waiting.map((x) => (
                <span key={x.id} style={{ position: "relative", display: "inline-block" }}>
                  <img src={x.url} alt="Picture to read" style={{ width: "56px", height: "56px", objectFit: "cover", borderRadius: "10px", display: "block" }} />
                  <button type="button" aria-label="Remove picture" onClick={() => removePicture(x.id)} style={{ position: "absolute", top: "-6px", right: "-6px", width: "22px", height: "22px", borderRadius: "50%", border: "none", background: "#1B1710", color: "#fff", fontSize: "14px", lineHeight: "22px", padding: 0, cursor: "pointer" }}>{"\u00D7"}</button>
                </span>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <button type="button" aria-label="Choose picture" disabled={busy || waiting.length >= MAX_PICTURES} onClick={() => fileInput.current?.click()} style={{ ...S.input, width: "auto", flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", cursor: "pointer", fontWeight: "700", color: "#8A6508", whiteSpace: "nowrap", padding: "10px 8px", opacity: busy ? 0.5 : 1 }}><ImagePlus size={18} />{waiting.length ? "Add more" : "Choose picture"}</button>
            <input value="" onChange={() => {}} placeholder="or paste here" aria-label="Paste a picture" inputMode="none" style={{ ...S.input, flex: 1, minWidth: 0, borderRadius: "999px", padding: "10px 16px" }} />
          </div>
          <button type="button" disabled={busy || !waiting.length} onClick={sendWaiting} className="action-btn" style={{ ...primaryButton, opacity: busy || !waiting.length ? 0.5 : 1 }}>{waiting.length ? `Read ${waiting.length} ${waiting.length === 1 ? "picture" : "pictures"}` : "Read pictures"}</button>
        </div>
      </div>
      {editing && (
        <Sheet title={editing.initial.id ? "Edit tournament or tour" : "Add tournament or tour"} onClose={() => setEditing(null)} maxWidth={460}>
          <SeriesForm initial={editing.initial} series={series} sports={sportsOf(series)} onSave={saveCustom} onCancel={() => setEditing(null)} />
        </Sheet>
      )}
    </Sheet>
  );
}
