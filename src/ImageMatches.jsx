import { useEffect, useRef, useState } from "react";
import { ClipboardPaste, ImagePlus, Send } from "lucide-react";
import { S, CalcToggle, Sheet, primaryButton } from "./ui.jsx";
import { readSchedule, askAssistant } from "./imageScan.js";
import { rowsFromScan, rowStatus, buildItem } from "./scanMatch.js";
import { capitals } from "./seriesData.js";

const MAX_PICTURES = 5;
const GREETING = "Hi! I'm your cricket schedule assistant. Ask me for matches, like \u201Cmatches today\u201D, \u201CIndia's next match\u201D, \u201CT20 matches next week\u201D or \u201Cwomen's matches this month\u201D, or send a schedule picture. I show men\u2019s matches unless you ask for women\u2019s, and I only handle schedules, not live scores. You pick the matches and I add them for you.";
const CHIPS = [["Today's matches", "Show me all cricket matches today"], ["Tomorrow", "Show me all cricket matches tomorrow"], ["Next 7 days", "Show me all cricket matches in the next 7 days"], ["India's next match", "When is India's next match?"]];

function Bubble({ me, error, children }) {
  return (
    <div style={{ alignSelf: me ? "flex-end" : "flex-start", maxWidth: "92%", background: me ? "linear-gradient(135deg,#B8860B,#D4AF37)" : "#FFFFFF", color: me ? "#1B1710" : error ? "#B23B3B" : "#1B1710", border: me ? "none" : "1px solid rgba(27,23,16,0.1)", borderRadius: me ? "16px 16px 4px 16px" : "16px 16px 16px 4px", padding: "10px 13px", fontSize: "14px", lineHeight: 1.45, boxShadow: "0 1px 3px rgba(27,23,16,0.06)", display: "flex", flexDirection: "column", gap: "10px", minWidth: 0 }}>
      {children}
    </div>
  );
}

// Add several upcoming matches at once: send a schedule picture or ask for matches, like a chat
export function ImageMatchesModal({ series, ongoing, onSaveSeries, onSaveItem, onClose }) {
  const fileInput = useRef(null);
  const endRef = useRef(null);
  const nextId = useRef(1);
  const [messages, setMessages] = useState([{ id: 0, role: "bot", text: GREETING, chips: true }]);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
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

  const sendPictures = async (files) => {
    const list = [...files].slice(0, MAX_PICTURES);
    if (!list.length || busy) return;
    setBusy(true);
    setCurrent(null);
    say({ role: "me", images: list.map((f) => URL.createObjectURL(f)) });
    const id = say({ role: "bot", text: list.length > 1 ? "Reading your pictures..." : "Reading your picture..." });
    const found = [];
    let problem = "";
    for (let i = 0; i < list.length; i += 1) {
      if (list.length > 1) change(id, { text: `Reading picture ${i + 1} of ${list.length}...` });
      try {
        found.push(...(await readSchedule(list[i])));
      } catch (e) {
        problem = e.message;
        if (e.status === 429 || e.status === 503) break; // the daily limit or a busy reader: the rest would fail too
      }
    }
    if (!found.length && problem) change(id, { text: problem, error: true });
    else showMatches(id, found);
    setBusy(false);
  };

  const ask = async (question) => {
    const t = question.trim();
    if (!t || busy) return;
    // The last few messages, so follow-ups like "only T20" make sense
    const history = messages.filter((m) => m.text && !m.error && !m.chips && m.id !== 0).slice(-6).map((m) => ({ role: m.role === "me" ? "user" : "assistant", text: m.text }));
    setBusy(true);
    setCurrent(null);
    setText("");
    say({ role: "me", text: t });
    const id = say({ role: "bot", text: "Searching CREX, Cricbuzz and ESPNcricinfo..." });
    try {
      const answer = await askAssistant({ text: t, history });
      if (answer.type === "matches") {
        // Matches that are already over are not shown
        const list = rowsFromScan(answer.matches || []).filter((r) => rowStatus(series, r, ongoing).reason !== "This match has already finished.");
        setRows(list);
        setPicked(new Set());
        setSections(answer.sections || null);
        setCurrent(id);
        change(id, { text: answer.intro, results: true, sources: answer.sources || [] });
      } else {
        change(id, { text: answer.message });
      }
    } catch (e) {
      change(id, { text: e.message, error: true });
    }
    setBusy(false);
  };

  // Copy a picture (a screenshot, or "Copy image" in WhatsApp Web) and press Ctrl+V or Cmd+V
  const pictures = useRef(sendPictures);
  pictures.current = sendPictures;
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

  // The Paste button, for phones where there is no keyboard shortcut
  const pasteButton = async () => {
    try {
      const items = await navigator.clipboard.read();
      const files = [];
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) files.push(new File([await item.getType(type)], "pasted", { type }));
      }
      if (!files.length) return say({ role: "bot", text: "There is no picture on the clipboard. Copy a picture first, then tap Paste.", error: true });
      sendPictures(files);
    } catch {
      say({ role: "bot", text: "The picture could not be pasted. Allow pasting if asked, or use the attach button.", error: true });
    }
  };

  const edit = (key, patch) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const status = (r) => rowStatus(series, r, ongoing);
  const chosen = rows.filter((r) => picked.has(r.key) && status(r).ok);
  const toggle = (key) => setPicked((cur) => { const next = new Set(cur); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const selectable = rows.filter((r) => !status(r).blocked);
  const allPicked = selectable.length > 0 && selectable.every((r) => picked.has(r.key));
  const when = (r) => (r.startsAt ? new Date(r.startsAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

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
    if (JSON.stringify(list) !== JSON.stringify(series)) await onSaveSeries(list); // new tournaments or teams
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
                {r.fromWeb && <p style={{ margin: 0, fontSize: "11px", color: "#8A6508" }}>Found on the web. Please check the details.</p>}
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
      {rows.length > 0 && <button type="button" onClick={add} disabled={busy || !chosen.length} className="action-btn" style={{ ...primaryButton, opacity: chosen.length ? 1 : 0.5 }}>{busy ? "Adding..." : chosen.length ? `Add ${chosen.length} ${chosen.length === 1 ? "match" : "matches"}` : "Select matches to add"}</button>}
    </>
  );

  const iconButton = { background: "rgba(184,134,11,0.1)", border: "1px solid rgba(184,134,11,0.3)", borderRadius: "10px", width: "40px", height: "40px", display: "flex", alignItems: "center", justifyContent: "center", color: "#8A6508", cursor: "pointer", flexShrink: 0 };

  return (
    <Sheet title="Match assistant" subtitle="Cricket schedules from CREX, Cricbuzz and ESPNcricinfo" onClose={onClose} maxWidth={480}>
      <input ref={fileInput} type="file" accept="image/*" multiple hidden aria-label="Choose schedule pictures" onChange={(e) => { sendPictures(e.target.files); e.target.value = ""; }} />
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
              {m.chips && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  {CHIPS.map(([c, question]) => (
                    <button key={c} type="button" disabled={busy} onClick={() => ask(question)} style={{ background: "rgba(184,134,11,0.1)", border: "1px solid rgba(184,134,11,0.35)", borderRadius: "999px", padding: "6px 12px", fontSize: "13px", fontWeight: "700", color: "#8A6508", cursor: "pointer", fontFamily: "inherit" }}>{c}</button>
                  ))}
                </div>
              )}
              {m.results && m.id === current && review()}
              {m.sources?.length > 0 && (
                <p style={{ margin: 0, fontSize: "11px", color: "#8A8270" }}>
                  Sources:{" "}
                  {m.sources.map((src, i) => (
                    <span key={src.url}>{i ? " \u00B7 " : ""}<a href={src.url} target="_blank" rel="noopener noreferrer" style={{ color: "#8A6508" }}>{new URL(src.url).hostname.replace(/^www\./, "")}</a></span>
                  ))}
                </p>
              )}
              {m.done && m.id === messages[messages.length - 1].id && <button type="button" onClick={onClose} className="action-btn" style={primaryButton}>Done</button>}
            </Bubble>
          ))}
          <div ref={endRef} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); ask(text); }} style={{ display: "flex", gap: "8px", alignItems: "center", paddingTop: "10px", borderTop: "1px solid rgba(27,23,16,0.08)" }}>
          <button type="button" aria-label="Choose picture" disabled={busy} onClick={() => fileInput.current?.click()} style={iconButton}><ImagePlus size={19} /></button>
          <button type="button" aria-label="Paste picture" disabled={busy} onClick={pasteButton} style={iconButton}><ClipboardPaste size={19} /></button>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={120} placeholder="Ask about match schedules..." aria-label="Message" style={{ ...S.input, flex: 1, minWidth: 0, borderRadius: "999px", padding: "10px 16px" }} />
          <button type="submit" aria-label="Send" disabled={busy || !text.trim()} style={{ ...iconButton, background: "linear-gradient(135deg,#B8860B,#D4AF37)", color: "#1B1710", border: "none", opacity: busy || !text.trim() ? 0.5 : 1 }}><Send size={18} /></button>
        </form>
      </div>
    </Sheet>
  );
}
