import { useEffect, useRef, useState } from "react";
import { ImagePlus, Trophy, TriangleAlert, CheckCircle2 } from "lucide-react";
import { S, Sheet, primaryButton } from "./ui.jsx";
import { readSeries } from "./imageScan.js";
import { SeriesForm, sportsOf } from "./Series.jsx";
import { capitals, shortFrom, seriesTitle } from "./seriesData.js";
import { sameName } from "./scanMatch.js";

const MAX_PICTURES = 4;
const gold = "#8A6508";
const label = { margin: 0, fontSize: "12px", fontWeight: "800", letterSpacing: "0.6px", color: gold, textTransform: "uppercase" };

// What was read from the pictures, ready for the form. `notes` are the things the person has to check or fill in.
export function seriesDraft(read, list) {
  const notes = [];
  const tour = read.type === "tour";
  const year = read.year || String(new Date().getFullYear());
  const sport = read.sport || "Cricket";
  const sameTeam = (a, b) => capitals(a.name) === capitals(b.name) || capitals(a.short) === capitals(b.short) || sameName(a.name, b.name);

  // Already in the list? Then the new teams are added to it.
  const existing = list.find((s) => s.sport === sport && s.type === read.type && String(s.year) === year && (tour ? read.teams.length === 2 && read.teams.every((t) => s.teams.some((x) => sameTeam(x, t))) : read.name && sameName(s.name, read.name)));

  const teams = (existing ? existing.teams.map((t) => ({ ...t })) : []);
  for (const t of read.teams) {
    if (teams.some((x) => sameTeam(x, t))) continue;
    teams.push({ name: capitals(t.name), short: capitals(t.short) });
  }
  // Short names that were not shown are made from the team name
  const taken = new Set();
  let made = 0;
  for (const t of teams) {
    if (t.short && !taken.has(t.short)) { taken.add(t.short); continue; }
    let base = shortFrom(t.name) || "TM";
    let candidate = base;
    for (let i = 2; taken.has(candidate); i += 1) candidate = `${base.slice(0, 5 - String(i).length)}${i}`;
    t.short = candidate;
    taken.add(candidate);
    made += 1;
  }

  const draft = { id: existing?.id || "", type: read.type, sport, name: tour ? "" : capitals(read.name), year, format: existing?.format || read.format || "", teams: tour ? teams.slice(0, 2) : teams };
  while (draft.teams.length < 2) draft.teams.push({ name: "", short: "" });

  if (existing) notes.push({ ok: true, text: `${seriesTitle(existing)} is already in your list. I added the new teams to it.` });
  if (!tour && !draft.name) notes.push({ text: "I could not see the tournament name. Please type it." });
  if (!read.year) notes.push({ text: `I could not see the year, so I used ${year}. Please check it.` });
  if (!tour && sport === "Cricket" && !draft.format) notes.push({ text: "I could not see the match format (T20, ODI, Test...). Please choose it." });
  if (tour && read.teams.length < 2) notes.push({ text: "A tour needs the host nation and the touring nation. Please fill in the missing one." });
  if (!tour && read.teams.length < 2) notes.push({ text: "I found fewer than 2 teams. Add a picture of the points table or squads, or type the teams." });
  if (made) notes.push({ text: `${made === 1 ? "One short name was" : `${made} short names were`} not shown, so I made ${made === 1 ? "it" : "them"} from the team names. Please check ${made === 1 ? "it" : "them"}.` });
  return { draft, notes, existing: Boolean(existing) };
}

// Add a tournament or tour from pictures of its points table, squads or fixtures
export function ImageSeriesModal({ series, onSaveSeries, onClose, onSaved, initialFiles, onSwitchToMatches }) {
  const fileInput = useRef(null);
  const nextId = useRef(1);
  const [waiting, setWaiting] = useState([]); // { id, file, url }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [found, setFound] = useState(null); // { draft, notes, existing }
  const [done, setDone] = useState(null);

  const add = (files) => {
    const fresh = [...files].filter((f) => f.type.startsWith("image/"));
    if (!fresh.length) return;
    setError("");
    setWaiting((cur) => [...cur, ...fresh.map((file) => ({ id: nextId.current++, file, url: URL.createObjectURL(file) }))].slice(0, MAX_PICTURES));
  };
  const addRef = useRef(add);
  addRef.current = add;
  useEffect(() => {
    const onPaste = (e) => {
      const files = [...(e.clipboardData?.items || [])].filter((i) => i.kind === "file" && i.type.startsWith("image/")).map((i) => i.getAsFile()).filter(Boolean);
      if (!files.length) return;
      e.preventDefault();
      addRef.current(files);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

  const read = async (given) => {
    const files = Array.isArray(given) ? given : waiting.map((x) => x.file);
    if (!files.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const out = await readSeries(files);
      const result = out.series;
      if (out.kind === "schedule" && onSwitchToMatches && !initialFiles?.length) {
        // A list of matches, not tournament details: this is about adding matches
        setBusy(false);
        onSwitchToMatches(files);
        return;
      }
      if (!result || !result.teams?.length) throw new Error("I could not find a tournament or tour in these pictures. Try the points table or the squads list, or add it by hand.");
      setFound(seriesDraft(result, series));
    } catch (e) {
      setError(e.message || "I could not read those pictures. Please try again.");
    }
    setBusy(false);
  };

  // Pictures handed over from the other picture screen are read straight away
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !initialFiles?.length) return;
    started.current = true;
    setWaiting(initialFiles.map((file) => ({ id: nextId.current++, file, url: URL.createObjectURL(file) })));
    read(initialFiles);
  }, []);

  const save = async (saved) => {
    const list = saved.id && series.some((s) => s.id === saved.id) ? series.map((s) => (s.id === saved.id ? saved : s)) : [saved, ...series];
    await onSaveSeries(list, saved);
    onSaved?.(saved);
    setDone(saved);
  };

  const again = () => {
    setWaiting([]);
    setFound(null);
    setDone(null);
    setError("");
  };

  return (
    <Sheet title="Add tour / tournament using picture" onClose={onClose} maxWidth={480}>
      <input ref={fileInput} type="file" accept="image/*" multiple hidden aria-label="Choose tournament pictures" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />

      {done ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px", alignItems: "center", textAlign: "center", padding: "8px 0" }}>
          <CheckCircle2 size={44} color="#3F8F4E" />
          <p style={{ margin: 0, fontSize: "17px", fontWeight: "800" }}>{seriesTitle(done)} is ready</p>
          <p style={{ margin: 0, fontSize: "13px", color: "#6B6252" }}>{done.type === "tour" ? "Tour" : "Tournament"} · {done.teams.length} teams{done.format ? ` · ${done.format}` : ""}</p>
          <button type="button" onClick={onClose} style={primaryButton}>Done</button>
          <button type="button" onClick={again} style={{ ...S.btn, width: "100%", background: "rgba(27,23,16,0.03)", color: "#6B6252", fontSize: "13px" }}>Add another using a picture</button>
        </div>
      ) : found ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", background: "rgba(184,134,11,0.08)", border: "1px solid rgba(184,134,11,0.3)", borderRadius: "14px", padding: "12px" }}>
            <span style={{ width: "40px", height: "40px", borderRadius: "12px", background: "rgba(184,134,11,0.15)", color: gold, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Trophy size={20} /></span>
            <span style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontSize: "15px", fontWeight: "800", overflowWrap: "anywhere" }}>{found.draft.name || found.draft.teams.map((t) => t.name).filter(Boolean).join(" vs ") || "Tournament"}</span>
              <span style={{ display: "block", fontSize: "12px", color: "#6B6252" }}>{[found.draft.type === "tour" ? "Tour" : "Tournament", found.draft.year, found.draft.format, `${found.draft.teams.filter((t) => t.name).length} teams`].filter(Boolean).join(" · ")}</span>
            </span>
          </div>
          {found.notes.length > 0 && (
            <div role="status" style={{ background: "#FFF8E6", border: "1px solid rgba(184,134,11,0.35)", borderRadius: "14px", padding: "12px", display: "flex", flexDirection: "column", gap: "8px" }}>
              <p style={{ ...label, display: "flex", alignItems: "center", gap: "6px" }}><TriangleAlert size={14} />Please check</p>
              {found.notes.map((n) => <p key={n.text} style={{ margin: 0, fontSize: "13px", color: n.ok ? "#3F6B48" : "#5B4A12", lineHeight: 1.4 }}>{n.ok ? "✓ " : "• "}{n.text}</p>)}
            </div>
          )}
          <SeriesForm initial={found.draft} series={series} sports={sportsOf(series)} onSave={save} onCancel={again} />
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <p style={{ margin: 0, fontSize: "14px", color: "#4A4233", lineHeight: 1.5 }}>Send pictures of a tournament or tour, like the <strong>points table</strong>, the <strong>squads</strong> or the <strong>fixtures</strong>. I read the name, year, format and teams. If something is missing, I will ask you.</p>
          <p style={{ margin: 0, fontSize: "12px", color: "#8A8270" }}>Tip: a points table gives the short names (PRS, ADS...) and a squads list gives the full team names. Use both for the best result.</p>
          {waiting.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
              {waiting.map((x) => (
                <span key={x.id} style={{ position: "relative", display: "inline-block" }}>
                  <img src={x.url} alt="Picture to read" style={{ width: "72px", height: "72px", objectFit: "cover", borderRadius: "12px", display: "block", border: "1px solid rgba(27,23,16,0.12)" }} />
                  <button type="button" aria-label="Remove picture" onClick={() => setWaiting((cur) => cur.filter((y) => y.id !== x.id))} style={{ position: "absolute", top: "-6px", right: "-6px", width: "22px", height: "22px", borderRadius: "50%", border: "none", background: "#1B1710", color: "#fff", fontSize: "14px", lineHeight: "22px", padding: 0, cursor: "pointer" }}>{"×"}</button>
                </span>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <button type="button" aria-label="Choose picture" disabled={busy || waiting.length >= MAX_PICTURES} onClick={() => fileInput.current?.click()} style={{ ...S.input, width: "auto", flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", cursor: "pointer", fontWeight: "700", color: gold, whiteSpace: "nowrap", padding: "10px 8px" }}><ImagePlus size={18} />{waiting.length ? "Add more" : "Choose picture"}</button>
            <input value="" onChange={() => {}} placeholder="or paste here" aria-label="Paste a picture" inputMode="none" style={{ ...S.input, flex: 1, minWidth: 0, borderRadius: "999px", padding: "10px 16px" }} />
          </div>
          {error && <p role="alert" style={{ margin: 0, fontSize: "13px", color: "#B23B3B" }}>{error}</p>}
          <button type="button" disabled={busy || !waiting.length} onClick={() => read()} className="action-btn" style={{ ...primaryButton, opacity: busy || !waiting.length ? 0.5 : 1 }}>{busy ? "Reading your pictures..." : waiting.length ? `Read ${waiting.length} ${waiting.length === 1 ? "picture" : "pictures"}` : "Read pictures"}</button>
          <p style={{ margin: 0, fontSize: "12px", color: "#8A8270" }}>Up to {MAX_PICTURES} pictures of the same tournament.</p>
        </div>
      )}
    </Sheet>
  );
}
