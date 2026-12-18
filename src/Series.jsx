import { useEffect, useState } from "react";
import { PRESETS, earlierTournaments } from "./presets.js";
import { ImagePlus, Share2, Download } from "lucide-react";
import { S, CalcToggle, Sheet, primaryButton, withRange, DateInput } from "./ui.jsx";
import { returnOfMatches, pctText } from "./matchData.js";
import { downloadMatches, shareMatches, canShareFile } from "./exportMatches.js";
import { EMPTY_PICK, startingPick, capitals, shortFrom, seriesTitle, seriesError, emptySeries, backedTeam, teamLabel, fullMatchName, FORMATS } from "./seriesData.js";

const MAX_TEAMS = 30;
const upper = { ...S.input, textTransform: "uppercase" };
const linkButton = { background: "none", border: "none", padding: "4px 0", color: "#8A6508", fontSize: "12px", fontWeight: "700", cursor: "pointer", fontFamily: "inherit" };
const quietButton = { ...S.btn, width: "100%", background: "rgba(27,23,16,0.03)", color: "#6B6252", fontSize: "13px" };
const quickChip = (on) => ({ background: on ? "linear-gradient(135deg,#B8860B,#D4AF37)" : "rgba(184,134,11,0.1)", border: on ? "none" : "1px solid rgba(184,134,11,0.35)", borderRadius: "999px", padding: "6px 12px", fontSize: "12px", fontWeight: "800", color: on ? "#1B1710" : "#8A6508", cursor: "pointer", fontFamily: "inherit" });
const kinds = [{ key: "tournament", label: "Tournament" }, { key: "tour", label: "Tour" }];

function Text({ label, value, onChange, placeholder, ...rest }) {
  return (
    <label style={{ display: "block", flex: 1, minWidth: 0 }}>
      {label && <span style={S.label}>{label}</span>}
      <input type="text" maxLength={40} autoCapitalize="characters" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} style={upper} {...rest} />
    </label>
  );
}

// Add or edit one tournament or tour with its teams
export function SeriesForm({ initial, series, sports, onSave, onCancel }) {
  const [draft, setDraft] = useState(initial);
  const [count, setCount] = useState(String(initial.teams.length));
  const [otherSport, setOtherSport] = useState(false);
  const [err, setErr] = useState("");
  const tour = draft.type === "tour";
  const [fresh] = useState(() => !initial.id && !initial.name && initial.teams.every((x) => !x.name));
  const mine = earlierTournaments(series);
  const savedNames = new Set(series.filter((x) => x.type === "tournament").map((x) => String(x.name).trim().toUpperCase()));
  const [loaded, setLoaded] = useState("");
  const start = (p, year) => {
    setErr("");
    setCount(String(p.teams.length));
    setLoaded(p.name);
    setDraft((d) => ({ ...d, sport: "Cricket", name: p.name, format: p.format, year: year || String(new Date().getFullYear()), teams: p.teams.map((x) => ({ ...x })) }));
  };
  const set = (patch) => {
    setErr("");
    setDraft((d) => ({ ...d, ...patch }));
  };

  const resize = (value) => {
    setCount(value);
    const n = Number(value);
    if (!Number.isInteger(n) || n < 2 || n > MAX_TEAMS) return;
    set({ teams: Array.from({ length: n }, (_, i) => draft.teams[i] || { name: "", short: "" }) });
  };

  // The short name follows the full name until you type your own
  const setTeam = (index, field, value) =>
    set({
      teams: draft.teams.map((t, i) => {
        if (i !== index) return t;
        if (field === "short") return { ...t, short: value };
        const automatic = !t.short || t.short === shortFrom(t.name);
        return { name: value, short: automatic ? shortFrom(value) : t.short };
      }),
    });

  const changeType = (type) => {
    const teams = type === "tour" ? draft.teams.slice(0, 2) : draft.teams;
    setCount(String(teams.length));
    set({ type, teams });
  };

  const save = () => {
    const clean = {
      ...draft,
      sport: draft.sport.trim(),
      name: tour ? "" : capitals(draft.name),
      teams: draft.teams.map((t) => ({ name: capitals(t.name), short: capitals(t.short) })),
    };
    const problem = seriesError(clean, series);
    if (problem) return setErr(problem);
    onSave({ ...clean, id: clean.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` });
  };

  const complete = tour ? draft.teams[0].name.trim() && draft.teams[1].name.trim() : draft.name.trim();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <CalcToggle value={draft.type} onChange={changeType} options={kinds} />

      {fresh && !tour && (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {mine.length > 0 && (
            <div>
              <span style={S.label}>YOUR EARLIER TOURNAMENTS</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {mine.map((m) => <button key={m.name} type="button" aria-label={`Use ${m.name} ${m.from} for ${m.year}`} onClick={() => start(m, m.year)} style={quickChip(loaded === m.name)}>{m.name} {m.from} {"\u2192"} {m.year}</button>)}
              </div>
            </div>
          )}
          <div>
            <span style={S.label}>POPULAR TOURNAMENTS</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {PRESETS.filter((p) => !savedNames.has(p.name)).map((p) => <button key={p.name} type="button" aria-label={`Start with ${p.name}`} onClick={() => start(p)} style={quickChip(loaded === p.name)}>{p.name}</button>)}
            </div>
          </div>
          {loaded && <p style={{ margin: 0, fontSize: "12px", color: "#6B6252" }}>Teams filled in. Check them, and change the year if needed.</p>}
        </div>
      )}

      <div>
        <span style={S.label}>SPORT</span>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
          {!otherSport && (
            <select aria-label="Sport" value={draft.sport} onChange={(e) => set({ sport: e.target.value })} style={{ ...S.input, flex: 1, width: "auto" }}>
              {[...new Set([...sports, draft.sport])].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
          {otherSport && <input aria-label="Sport" value={draft.sport} maxLength={30} onChange={(e) => set({ sport: e.target.value })} placeholder="e.g. Football" style={{ ...S.input, flex: 1, width: "auto" }} />}
          {!otherSport && <button type="button" style={linkButton} onClick={() => { setOtherSport(true); set({ sport: "" }); }}>+ Other sport</button>}
        </div>
      </div>

      <div style={{ display: "flex", gap: "10px" }}>
        {!tour && <div style={{ flex: 3, display: "flex" }}><Text label="TOURNAMENT NAME" value={draft.name} onChange={(name) => set({ name })} placeholder="e.g. IPL" /></div>}
        <div style={{ flex: 1, display: "flex" }}><Text label="YEAR" value={draft.year} onChange={(v) => set({ year: v.replace(/\D/g, "").slice(0, 4) })} inputMode="numeric" /></div>
      </div>

      {!tour && draft.sport === "Cricket" && (
        <div>
          <span style={S.label}>MATCH FORMAT</span>
          <CalcToggle value={draft.format || ""} onChange={(format) => set({ format })} options={FORMATS.map((f) => ({ key: f, label: f }))} />
          <p style={{ fontSize: "12px", color: "#6B6252", marginTop: "6px" }}>All matches in this tournament use this format.</p>
        </div>
      )}

      {!tour && (
        <div>
          <span style={S.label}>NUMBER OF TEAMS</span>
          <div style={{ display: "flex", gap: "8px" }}>
            <button type="button" aria-label="One team less" onClick={() => resize(String(Math.max(2, draft.teams.length - 1)))} style={{ ...S.btn, width: "48px", padding: 0 }}>−</button>
            <input aria-label="Number of teams" inputMode="numeric" value={count} onChange={(e) => resize(e.target.value.replace(/\D/g, "").slice(0, 2))} onBlur={() => setCount(String(draft.teams.length))} style={{ ...S.input, textAlign: "center" }} />
            <button type="button" aria-label="One team more" onClick={() => resize(String(Math.min(MAX_TEAMS, draft.teams.length + 1)))} style={{ ...S.btn, width: "48px", padding: 0 }}>+</button>
          </div>
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <div style={{ display: "flex", gap: "8px" }}>
          <span style={{ ...S.label, flex: 3, marginBottom: 0 }}>{tour ? "NATION" : "TEAM NAME"}</span>
          <span style={{ ...S.label, flex: 1, marginBottom: 0 }}>SHORT</span>
        </div>
        {draft.teams.map((t, i) => {
          const label = tour ? (i ? "Touring nation" : "Host nation") : `Team ${i + 1}`;
          return (
            <div key={i}>
              {tour && <span style={{ ...S.label, color: "#8A6508", marginBottom: "4px" }}>{label.toUpperCase()}</span>}
              <div style={{ display: "flex", gap: "8px" }}>
                <div style={{ flex: 3, display: "flex" }}><Text value={t.name} onChange={(v) => setTeam(i, "name", v)} aria-label={`${label} name`} placeholder={tour ? (i ? "India" : "England") : i === 0 ? "Chennai Super Kings" : label} /></div>
                <div style={{ flex: 1, display: "flex" }}><Text value={t.short} onChange={(v) => setTeam(i, "short", v)} aria-label={`${label} short name`} maxLength={6} placeholder={tour ? (i ? "IND" : "ENG") : i === 0 ? "CSK" : "ABC"} /></div>
              </div>
            </div>
          );
        })}
      </div>

      {complete && <p style={{ fontSize: "12px", color: "#6B6252" }}>Will be saved as <strong>{seriesTitle(draft)}</strong></p>}
      {err && <p role="alert" style={{ fontSize: "13px", color: "#B23B3B" }}>{err}</p>}
      <button type="button" onClick={save} style={primaryButton}>Save {tour ? "tour" : "tournament"}</button>
      <button type="button" onClick={onCancel} style={quietButton}>Cancel</button>
    </div>
  );
}

export const sportsOf = (series) => [...new Set(["Cricket", ...series.map((s) => s.sport)])];

// The match part of both entry forms: pick a saved tournament or tour, then the teams
// "Your pick will win / lose", with a plain line saying when you profit
export function PickWill({ name, draw, lose, onChange }) {
  const who = draw ? "the match is drawn" : name;
  return (
    <div>
      <span style={S.label}>{draw ? "DRAW WILL" : `${name} WILL`}</span>
      <CalcToggle value={lose ? "lose" : "win"} onChange={(k) => onChange(k === "lose")} options={[{ key: "win", label: draw ? "Happen" : "Win" }, { key: "lose", label: draw ? "Not happen" : "Lose / not win" }]} />
      <p style={{ margin: "6px 0 0", fontSize: "11px", color: "#8A8270" }}>{lose ? (draw ? "You profit if the match is not drawn." : `You profit if ${name} does not win (a draw or the other team winning).`) : `You profit if ${who}${draw ? "" : " wins"}.`}</p>
    </div>
  );
}

export function MatchFields({ series, onSaveSeries, value, onChange, drawInPick = false }) {
  const [adding, setAdding] = useState(false);
  const tour = value.type === "tour";
  const word = tour ? "tour" : "tournament";
  const options = series.filter((s) => s.type === value.type);
  const chosen = options.find((s) => s.id === value.seriesId);
  const fixed = chosen && chosen.type === "tournament" && chosen.sport === "Cricket" ? chosen.format || "" : "";
  useEffect(() => { if (fixed && value.format !== fixed) onChange({ ...value, format: fixed }); });
  const canDraw = drawInPick && value.format === "TEST";
  const onDraw = canDraw && value.draw;
  const set = (patch) => onChange({ ...value, ...patch });
  const choose = (seriesId, type = value.type) => onChange({ ...EMPTY_PICK, type, seriesId });

  if (adding) {
    return (
      <div style={{ padding: "12px", borderRadius: "12px", border: "1px solid rgba(184,134,11,0.3)" }}>
        <SeriesForm
          initial={emptySeries(value.type)}
          series={series}
          sports={sportsOf(series)}
          onCancel={() => setAdding(false)}
          onSave={(saved) => {
            onSaveSeries([saved, ...series]);
            choose(saved.id, saved.type);
            setAdding(false);
          }}
        />
      </div>
    );
  }

  const teamSelect = (key, label, exclude) => (
    <label style={{ display: "block", minWidth: 0 }}>
      <span style={S.label}>{label}</span>
      <select aria-label={label} value={value[key]} onChange={(e) => set({ [key]: e.target.value })} style={S.input}>
        <option value="">Select</option>
        {chosen.teams.filter((t) => t.short !== exclude).map((t) => <option key={t.short} value={t.short}>{t.short} · {t.name}</option>)}
      </select>
    </label>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <CalcToggle value={value.type} onChange={(type) => onChange(startingPick(series.filter((s) => s.type === type).length ? series.filter((s) => s.type === type) : [{ type }]))} options={kinds} />

      <div>
        {options.length > 0 ? (
          <label>
            <span style={S.label}>{word.toUpperCase()}</span>
            <select aria-label={word.toUpperCase()} value={chosen ? value.seriesId : ""} onChange={(e) => choose(e.target.value)} style={S.input}>
              <option value="">Select {word}</option>
              {options.map((s) => <option key={s.id} value={s.id}>{seriesTitle(s)}</option>)}
            </select>
          </label>
        ) : (
          <p style={{ fontSize: "13px", color: "#8A8270" }}>No {word} added yet.{series.length > 0 && ` Your saved ${tour ? "tournaments" : "tours"} are under ${tour ? "Tournament" : "Tour"}.`}</p>
        )}
        <button type="button" style={linkButton} onClick={() => setAdding(true)}>+ New {word}</button>
      </div>

      {chosen && (
        <>
          {chosen.sport === "Cricket" && fixed && <p style={{ fontSize: "13px", color: "#6B6252" }}>Format: <strong>{fixed}</strong></p>}
          {chosen.sport === "Cricket" && !fixed && (
            <div>
              <span style={S.label}>MATCH FORMAT</span>
              <CalcToggle value={value.format} onChange={(format) => set({ format })} options={FORMATS.map((f) => ({ key: f, label: f }))} />
            </div>
          )}
          {/* Pick the format first; the pick (and Draw, for a Test) appears after it */}
          {(chosen.sport !== "Cricket" || value.format) && (
            <>
              {chosen.type === "tour" ? (
                <div>
                  <span style={S.label}>YOUR PICK</span>
                  <CalcToggle
                    value={onDraw ? "DRAW" : value.mine}
                    onChange={(k) => (k === "DRAW" ? set({ draw: true, mine: chosen.teams[0].short }) : set({ draw: false, mine: k }))}
                    options={[...chosen.teams.map((t) => ({ key: t.short, label: t.name })), ...(canDraw ? [{ key: "DRAW", label: "Draw" }] : [])]}
                  />
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                  {canDraw ? (
                    <label style={{ display: "block", minWidth: 0 }}>
                      <span style={S.label}>YOUR PICK</span>
                      <select aria-label="YOUR PICK" value={onDraw ? "DRAW" : value.mine} onChange={(e) => (e.target.value === "DRAW" ? set({ draw: true, mine: "", other: "" }) : set({ draw: false, mine: e.target.value }))} style={S.input}>
                        <option value="">Select</option>
                        {chosen.teams.filter((t) => t.short !== value.other).map((t) => <option key={t.short} value={t.short}>{t.short} · {t.name}</option>)}
                        <option value="DRAW">Draw</option>
                      </select>
                    </label>
                  ) : teamSelect("mine", "YOUR PICK", value.other)}
                  {onDraw ? teamSelect("mine", "MATCH BETWEEN", value.other) : null}
                  {teamSelect("other", onDraw ? "AND" : "OPPOSITE TEAM", value.mine)}
                </div>
              )}
              {drawInPick && (onDraw || value.mine) && <PickWill name={value.mine} draw={onDraw} lose={value.lose} onChange={(lose) => set({ lose })} />}
            </>
          )}
          <label>
            <span style={S.label}>MATCH NO. / STAGE</span>
            <input type="text" value={value.number} maxLength={30} onChange={(e) => set({ number: e.target.value })} placeholder="e.g. 3 or Qualifier 1" style={S.input} />
          </label>
        </>
      )}
    </div>
  );
}

// ---- Filters ----------------------------------------------------------------
// Top of the tab: filter and order whole tournaments by their overall result
const OVERALL = { search: "", result: "all", sort: "added", dir: "desc" };
const INSIDE = { result: "all", dateFrom: "", dateTo: "", sort: "date", dir: "desc" };

const chip = (on) => ({ padding: "6px 12px", borderRadius: "7px", border: `1px solid ${on ? "rgba(184,134,11,0.45)" : "rgba(27,23,16,0.07)"}`, background: on ? "rgba(184,134,11,0.16)" : "rgba(27,23,16,0.03)", color: on ? "#8A6508" : "#8A8270", fontSize: "12px", fontWeight: "600", cursor: "pointer", fontFamily: "inherit" });
const small = { ...S.input, padding: "8px 10px", fontSize: "13px" };

function visibleSeries(series, matchesFor, f) {
  const text = f.search.trim().toLowerCase();
  const rows = series
    .map((s) => {
      const found = matchesFor(seriesTitle(s));
      return { s, found, net: found.reduce((sum, m) => sum + Number(m.netPL || 0), 0) };
    })
    .filter(({ s, found, net }) => {
      if (text && !`${seriesTitle(s)} ${s.teams.map((t) => `${t.name} ${t.short}`).join(" ")}`.toLowerCase().includes(text)) return false;
      if (f.result === "profit") return found.length > 0 && net > 0;
      if (f.result === "loss") return found.length > 0 && net < 0;
      return true;
    });
  const rate = (r) => {
    const won = r.found.filter((m) => m.result === "Win").length;
    const decided = won + r.found.filter((m) => m.result === "Loss").length;
    return decided ? won / decided : -1;
  };
  const by = { pl: f.result === "loss" ? (a, b) => a.net - b.net : (a, b) => b.net - a.net, rate: (a, b) => rate(b) - rate(a), name: (a, b) => seriesTitle(a.s).localeCompare(seriesTitle(b.s)) };
  if (by[f.sort]) rows.sort(by[f.sort]);
  // "Descending" is the natural order: highest profit first, newest first, A to Z.
  // The list is already newest first, so only the reversal is needed.
  return f.dir === "asc" ? rows.reverse() : rows;
}

const plLabel = (result) => (result === "profit" || result === "Win" ? "Profit" : result === "loss" || result === "Loss" ? "Loss" : "Profit / loss");

function OverallFilters({ value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch });
  return (
    <div style={{ ...S.card, padding: "12px 14px", display: "flex", flexDirection: "column", gap: "10px" }}>
      <input aria-label="Search tournaments and tours" value={value.search} onChange={(e) => set({ search: e.target.value })} placeholder="Search tournament, tour or team..." style={small} />
      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
        {[["profit", "Profit tournaments / tours"], ["loss", "Loss tournaments / tours"]].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={value.result === key} onClick={() => set({ result: value.result === key ? "all" : key })} style={chip(value.result === key)}>{label}</button>
        ))}
      </div>
      <div style={{ display: "flex", gap: "8px" }}>
        <select aria-label="Sort tournaments and tours by" value={value.sort} onChange={(e) => set({ sort: e.target.value })} style={{ ...small, flex: 1, width: "auto" }}>
          <option value="added">Sort by: Date added</option>
          <option value="pl">Sort by: {plLabel(value.result)}</option>
          <option value="rate">Sort by: Win %</option>
          <option value="name">Sort by: Name</option>
        </select>
        <OrderButton value={value} onChange={onChange} />
      </div>
    </div>
  );
}

// Flips between highest-first and lowest-first, with wording that fits the chosen sort
function OrderButton({ value, onChange }) {
  const asc = value.dir === "asc";
  const kind = value.result === "profit" || value.result === "Win" ? "profit" : value.result === "loss" || value.result === "Loss" ? "loss" : "both";
  const plWords = { profit: ["Highest profit first", "Lowest profit first"], loss: ["Highest loss first", "Lowest loss first"], both: ["Highest profit first", "Highest loss first"] }[kind];
  const words = { pl: plWords, rate: ["Highest first", "Lowest first"], name: ["A to Z", "Z to A"], added: ["Newest first", "Oldest first"], date: ["Newest first", "Oldest first"] }[value.sort];
  return (
    <button type="button" aria-label={`Order: ${words[asc ? 1 : 0]}. Tap to reverse`} onClick={() => onChange({ ...value, dir: asc ? "desc" : "asc" })} style={{ ...chip(false), whiteSpace: "nowrap" }}>
      {asc ? "↑" : "↓"} {words[asc ? 1 : 0]}
    </button>
  );
}

function applyInside(list, f) {
  const rows = list.filter((m) => {
    if (f.result !== "all" && m.result !== f.result) return false;
    if (f.dateFrom && m.date < f.dateFrom) return false;
    if (f.dateTo && m.date > f.dateTo) return false;
    return true;
  });
  const by = { date: (a, b) => String(b.date).localeCompare(String(a.date)), pl: f.result === "Loss" ? (a, b) => a.netPL - b.netPL : (a, b) => b.netPL - a.netPL };
  rows.sort(by[f.sort] || by.date);
  return f.dir === "asc" ? rows.reverse() : rows;
}

// Inside one tournament: filter and order its matches
function InsideFilters({ value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const pickResult = (key) => set({ result: value.result === key ? "all" : key });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "12px" }}>
      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
        {[["Win", "Profit"], ["Loss", "Loss"]].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={value.result === key} onClick={() => pickResult(key)} style={chip(value.result === key)}>{label}</button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
        {[["dateFrom", "FROM"], ["dateTo", "TO"]].map(([key, label]) => (
          <label key={key} style={{ minWidth: 0 }}>
            <span style={S.label}>{label}</span>
            <DateInput aria-label={`Match date ${label.toLowerCase()}`} value={value[key]} min={key === "dateTo" ? value.dateFrom || undefined : undefined} max={key === "dateFrom" ? value.dateTo || undefined : undefined} onChange={(e) => onChange(withRange(value, key, e.target.value))} style={small} />
          </label>
        ))}
      </div>
      <div style={{ display: "flex", gap: "8px" }}>
        <select aria-label="Sort matches by" value={value.sort} onChange={(e) => set({ sort: e.target.value })} style={{ ...small, flex: 1, width: "auto" }}>
          <option value="date">Sort by: Date</option>
          <option value="pl">Sort by: {plLabel(value.result)}</option>
        </select>
        <OrderButton value={value} onChange={onChange} />
      </div>
    </div>
  );
}

// The "Tournaments & Tours" tab
export function SeriesTab({ onUsePicture, series, onSaveSeries, onRemoveSeries, onEditSeries, matchesFor, onViewMatches, totalMatches = 0, onViewAll, addSignal = 0 }) {
  const [editing, setEditing] = useState(null); // series being added or edited
  const [open, setOpen] = useState({}); // which cards show their matches
  useEffect(() => {
    if (addSignal) setEditing(emptySeries());
  }, [addSignal]);
  const [overall, setOverall] = useState(OVERALL);

  if (editing) {
    return (
      <div style={{ ...S.card, padding: "16px", width: "100%", maxWidth: "520px", margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", marginBottom: "14px" }}>
          <h2 style={{ fontSize: "16px", fontWeight: "800", margin: 0 }}>{editing.id ? "Edit" : "New"} tournament / tour</h2>
          {!editing.id && onUsePicture && <button type="button" onClick={() => { setEditing(null); onUsePicture(); }} style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(184,134,11,0.1)", border: "1px solid rgba(184,134,11,0.35)", borderRadius: "999px", padding: "6px 12px", fontSize: "12px", fontWeight: "800", color: "#8A6508", cursor: "pointer", fontFamily: "inherit" }}><ImagePlus size={14} />Add using picture</button>}
        </div>
        <SeriesForm
          key={editing.id || "new"}
          initial={editing}
          series={series}
          sports={sportsOf(series)}
          onCancel={() => setEditing(null)}
          onSave={async (saved) => {
            // Matches already entered follow a rename, so nothing is left pointing at the old names
            if (editing.id && !(await onEditSeries(series.find((s) => s.id === saved.id), saved))) return;
            onSaveSeries(editing.id ? series.map((s) => (s.id === saved.id ? saved : s)) : [saved, ...series]);
            setEditing(null);
          }}
        />
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      {series.length === 0 && (
        <p style={{ ...S.card, padding: "36px 20px", textAlign: "center", fontSize: "14px", color: "#8A8270" }}>
          No tournaments or tours yet. Use Add Tournament / Tour on the Home screen, then pick them when you enter a match.
        </p>
      )}

      {totalMatches > 0 && (
        <button type="button" onClick={onViewAll} className="nav-btn" style={{ ...S.card, display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", width: "100%", padding: "14px", cursor: "pointer", fontFamily: "inherit", textAlign: "left", color: "#1B1710", border: "1px solid rgba(184,134,11,0.35)" }}>
          <span>
            <span style={{ display: "block", fontSize: "14px", fontWeight: "800" }}>All matches</span>
            <span style={{ display: "block", fontSize: "12px", color: "#8A8270", marginTop: "2px" }}>See by date and download, across everything</span>
          </span>
          <span aria-hidden="true" style={{ color: "#8A6508", fontSize: "13px" }}>▸</span>
        </button>
      )}

      {series.length > 1 && <OverallFilters value={overall} onChange={setOverall} />}

      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {visibleSeries(series, matchesFor, overall).map(({ s, found, net }) => {
          const shown = open[s.id];
          const won = found.filter((m) => m.result === "Win").length;
          const lost = found.filter((m) => m.result === "Loss").length;
          const winRate = won + lost ? Math.round((won / (won + lost)) * 100) : null; // decided matches only
          return (
          <article key={s.id} style={{ ...S.card, padding: 0, boxShadow: "0 4px 16px rgba(120,90,20,0.08)" }}>
            <button type="button" aria-expanded={!!shown} onClick={() => setOpen({ ...open, [s.id]: !open[s.id] })} style={{ display: "flex", alignItems: "center", gap: "10px", width: "100%", padding: "14px", background: "none", border: "none", cursor: "pointer", textAlign: "left", fontFamily: "inherit", color: "inherit" }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ ...S.label, display: "block", marginBottom: "2px" }}>{s.type === "tour" ? "TOUR" : "TOURNAMENT"}</span>
                <span style={{ display: "block", fontSize: "16px", fontWeight: "800", overflowWrap: "anywhere" }}>{seriesTitle(s)}</span>
                <span style={{ display: "block", fontSize: "12px", color: "#8A8270", marginTop: "2px" }}>
                  {found.length ? `${found.length} ${found.length === 1 ? "match" : "matches"}${winRate === null ? "" : ` · ${winRate}% win`}${won + lost ? ` · ${won}W ${lost}L` : ""}` : "No matches yet"}
                </span>
              </span>
              {found.length > 0 && <span style={{ fontSize: "13px", fontWeight: "700", color: net > 0 ? "#1F7A4D" : net < 0 ? "#9B2C2C" : "#6B6252" }}>{net > 0 ? "+" : net < 0 ? "-" : ""}₹{Math.abs(Math.round(net)).toLocaleString("en-IN")}{pctText(returnOfMatches(found).pct) && <span style={{ display: "block", fontSize: "11px", fontWeight: "600", textAlign: "right" }}>{pctText(returnOfMatches(found).pct)}</span>}</span>}
              <span aria-hidden="true" style={{ color: "#8A6508", fontSize: "13px" }}>{shown ? "▾" : "▸"}</span>
            </button>
            {shown && (
              <div style={{ padding: "0 14px 14px" }}>
                <p style={{ fontSize: "12px", color: "#8A8270" }}>
                  {s.sport} · {s.teams.length} teams
                </p>
                <ul style={{ listStyle: "none", display: "flex", flexWrap: "wrap", gap: "6px", padding: 0, margin: "10px 0" }}>
                  {s.teams.map((t) => (
                    <li key={t.short} style={{ padding: "5px 9px", borderRadius: "8px", background: "rgba(184,134,11,0.1)", fontSize: "11px", color: "#4A4234" }}>
                      <strong>{t.short}</strong> {t.name}
                    </li>
                  ))}
                </ul>
                <div style={{ display: "flex", gap: "16px", borderTop: "1px solid rgba(27,23,16,0.07)", borderBottom: "1px solid rgba(27,23,16,0.07)", padding: "4px 0", marginBottom: "12px" }}>
                  <button type="button" style={linkButton} onClick={() => setEditing(s)}>Edit</button>
                  <button type="button" style={{ ...linkButton, color: "#9B2C2C" }} onClick={() => onRemoveSeries(s)}>Delete</button>
                </div>
                {found.length === 0 ? (
                  <p style={{ fontSize: "13px", color: "#8A8270" }}>No matches yet. Use Add Match.</p>
                ) : (
                  <button type="button" onClick={() => onViewMatches(seriesTitle(s))} style={{ ...primaryButton, width: "100%" }}>View {found.length} {found.length === 1 ? "match" : "matches"}</button>
                )}
              </div>
            )}
          </article>
          );
        })}
      </div>
    </div>
  );
}

// Pick dates, a team and the exact matches, then download them as CSV, Excel or PDF
function DownloadSheet({ title, kind, matches, teams, onClose }) {
  const [range, setRange] = useState({ dateFrom: "", dateTo: "" });
  const { dateFrom: from, dateTo: to } = range;
  const [team, setTeam] = useState("");
  const [format, setFormat] = useState("xlsx");
  const [skipped, setSkipped] = useState({}); // matches the user unticked
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inRange = matches.filter((m) => {
    if (from && m.date < from) return false;
    if (to && m.date > to) return false;
    if (team && !String(m.matchName).toUpperCase().split(/\s+VS\s+/).includes(team)) return false;
    return true;
  });
  const chosen = inRange.filter((m) => !skipped[m.key]);
  const sharing = canShareFile(format);
  const run = async (how) => {
    setBusy(true);
    setError("");
    try {
      const done = how === "share" ? await shareMatches({ matches: chosen, format, title, kind, teams }) : (await downloadMatches({ matches: chosen, format, title, kind, teams }), true);
      if (done) onClose();
    } catch (e) {
      console.error(e);
      const stale = /dynamically imported|Importing a module|Failed to fetch|Load failed|ChunkLoad/i.test(String(e && e.message));
      setError(stale ? "The app was just updated. Close the tab, open BetVault again and retry." : `Could not create the file. Please try again.${e && e.message ? ` (${String(e.message).slice(0, 120)})` : ""}`);
    }
    setBusy(false);
  };
  const count = `${chosen.length} ${chosen.length === 1 ? "match" : "matches"}`;
  return (
    <Sheet title={sharing ? "Share matches" : "Download matches"} subtitle={title} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
          {[["FROM", "dateFrom"], ["TO", "dateTo"]].map(([label, key]) => (
            <label key={label} style={{ minWidth: 0 }}>
              <span style={S.label}>{label}</span>
              <DateInput aria-label={`Download ${label.toLowerCase()} date`} value={range[key]} min={key === "dateTo" ? from || undefined : undefined} max={key === "dateFrom" ? to || undefined : undefined} onChange={(e) => setRange(withRange(range, key, e.target.value))} style={small} />
            </label>
          ))}
        </div>
        {teams.length > 0 && (
          <label>
            <span style={S.label}>TEAM</span>
            <select aria-label="Download team" value={team} onChange={(e) => setTeam(e.target.value)} style={small}>
              <option value="">All teams</option>
              {teams.map((t) => <option key={t.short} value={t.short}>{teamLabel(teams, t.short)}</option>)}
            </select>
          </label>
        )}
        <div>
          <span style={S.label}>MATCHES ({chosen.length} of {inRange.length} selected)</span>
          {inRange.length === 0 ? (
            <p style={{ fontSize: "13px", color: "#8A8270", margin: "6px 0 0" }}>No matches for these dates and team.</p>
          ) : (
            <>
              <button type="button" style={linkButton} onClick={() => setSkipped(chosen.length === inRange.length ? Object.fromEntries(inRange.map((m) => [m.key, true])) : {})}>
                {chosen.length === inRange.length ? "Untick all" : "Tick all"}
              </button>
              <ul style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: "190px", overflowY: "auto", border: "1px solid rgba(27,23,16,0.07)", borderRadius: "10px" }}>
                {inRange.map((m) => (
                  <li key={m.key} style={{ borderBottom: "1px solid rgba(27,23,16,0.05)" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: "10px", padding: "9px 10px", fontSize: "13px", cursor: "pointer" }}>
                      <input type="checkbox" checked={!skipped[m.key]} onChange={() => setSkipped({ ...skipped, [m.key]: !skipped[m.key] })} />
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <strong style={{ overflowWrap: "anywhere" }}>{fullMatchName(teams, m.matchName)}</strong> <span style={{ color: "#8A8270" }}>· {m.matchNo}</span>
                        <span style={{ display: "block", fontSize: "11px", color: "#8A8270" }}>{m.date}</span>
                      </span>
                      <span style={{ fontWeight: "700", color: m.netPL > 0 ? "#1F7A4D" : m.netPL < 0 ? "#9B2C2C" : "#6B6252" }}>{m.netPL > 0 ? "+" : m.netPL < 0 ? "-" : ""}₹{Math.abs(Math.round(m.netPL)).toLocaleString("en-IN")}{pctText(m.returnPct) && <span style={{ display: "block", fontSize: "11px", fontWeight: "600", textAlign: "right" }}>{pctText(m.returnPct)}</span>}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div>
          <span style={S.label}>FILE TYPE</span>
          <div style={{ display: "flex", gap: "6px" }}>
            {[["xlsx", "Excel"], ["csv", "CSV"], ["pdf", "PDF"]].map(([key, label]) => (
              <button key={key} type="button" aria-pressed={format === key} onClick={() => setFormat(key)} style={{ ...chip(format === key), flex: 1 }}>{label}</button>
            ))}
          </div>
        </div>
        {error && <p role="alert" style={{ fontSize: "12px", color: "#9B2C2C", margin: 0 }}>{error}</p>}
        {sharing ? (
          <>
            <button type="button" disabled={!chosen.length || busy} onClick={() => run("share")} style={{ ...primaryButton, opacity: !chosen.length || busy ? 0.5 : 1, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
              <Share2 size={18} />{busy ? "Preparing…" : `Share ${count}`}
            </button>
            <p style={{ margin: 0, fontSize: "12px", color: "#8A8270", textAlign: "center" }}>Opens your share menu, so you can send the file straight to an AI app, WhatsApp or mail.</p>
            <button type="button" disabled={!chosen.length || busy} onClick={() => run("download")} style={{ ...quietButton, opacity: !chosen.length || busy ? 0.5 : 1, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
              <Download size={16} />Download instead
            </button>
          </>
        ) : (
          <button type="button" disabled={!chosen.length || busy} onClick={() => run("download")} style={{ ...primaryButton, opacity: !chosen.length || busy ? 0.5 : 1 }}>
            {busy ? "Preparing…" : `Download ${count}`}
          </button>
        )}
      </div>
    </Sheet>
  );
}

// Profit/loss of the entries that backed a team, and of those against it, over the given matches
function teamStats(matches, teams) {
  const stats = {};
  const row = (t) => (stats[t] = stats[t] || { back: 0, against: 0, backKeys: new Set(), againstKeys: new Set() });
  for (const m of matches) {
    const sides = String(m.matchName || "").split(/\s+vs\s+/i).map((t) => t.trim().toUpperCase());
    for (const b of m.bets) {
      const backed = backedTeam(b, m.matchName, teams);
      if (!backed) continue;
      const opp = (() => {
        const hit = (x) => teams.find((t) => t.short.toUpperCase() === x || t.name.toUpperCase() === x);
        const shorts = sides.map((x) => (hit(x) ? hit(x).short.toUpperCase() : x));
        return shorts.find((x) => x !== backed);
      })();
      const pl = Number(b.profitLoss) || 0;
      const mine = row(backed);
      mine.back += pl;
      mine.backKeys.add(m.key);
      if (opp) {
        const theirs = row(opp);
        theirs.against += pl;
        theirs.againstKeys.add(m.key);
      }
    }
  }
  return stats;
}

const plColor = (n) => (n > 0 ? "#1F7A4D" : n < 0 ? "#9B2C2C" : "#6B6252");
const plText = (n) => `${n > 0 ? "+" : n < 0 ? "-" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;

// Small summary above the matches: every team (best to worst) or, once a team is picked, backed vs against
function TeamSummary({ teams, stats, team, onPick }) {
  if (team) {
    const x = stats[team] || { back: 0, against: 0, backKeys: new Set(), againstKeys: new Set() };
    const tiles = [
      [`Backed ${team}`, x.back, x.backKeys.size],
      [`Against ${team}`, x.against, x.againstKeys.size],
      ["Total", x.back + x.against, new Set([...x.backKeys, ...x.againstKeys]).size],
    ];
    return (
      <>
      <p style={{ fontSize: "13px", fontWeight: "700", margin: "0 0 8px", overflowWrap: "anywhere" }}>{teamLabel(teams, team)}</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px" }}>
        {tiles.map(([label, value, count]) => (
          <div key={label} style={{ padding: "10px", borderRadius: "10px", background: "rgba(27,23,16,0.03)", border: "1px solid rgba(27,23,16,0.06)", minWidth: 0 }}>
            <span style={{ ...S.label, display: "block", fontSize: "10px", overflowWrap: "anywhere" }}>{label.toUpperCase()}</span>
            <strong style={{ display: "block", fontSize: "15px", color: plColor(value), margin: "2px 0" }}>{plText(value)}</strong>
            <span style={{ fontSize: "11px", color: "#8A8270" }}>{count} {count === 1 ? "match" : "matches"}</span>
          </div>
        ))}
      </div>
      </>
    );
  }
  const rows = Object.entries(stats).sort((a, b) => b[1].back - a[1].back);
  if (!rows.length) return <p style={{ fontSize: "12px", color: "#8A8270", margin: 0 }}>No team details yet.</p>;
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {rows.map(([t, x]) => (
        <li key={t} style={{ borderTop: "1px solid rgba(27,23,16,0.05)" }}>
          <button type="button" onClick={() => onPick(t)} style={{ display: "block", width: "100%", padding: "8px 2px", background: "none", border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: "12px", textAlign: "left" }}>
            <strong style={{ color: "#4A4234", overflowWrap: "anywhere" }}>{teamLabel(teams, t)}</strong>
            <span style={{ display: "flex", gap: "14px", color: "#8A8270", marginTop: "2px" }}>
              <span>Backed <strong style={{ color: plColor(x.back) }}>{plText(x.back)}</strong> ({x.backKeys.size})</span>
              <span>Against <strong style={{ color: plColor(x.against) }}>{plText(x.against)}</strong> ({x.againstKeys.size})</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// A page with only one tournament's or tour's matches
export const ALL_TITLE = "All Tournaments & Tours";

export function SeriesMatchesPage({ title, kind = "", teams = [], downloadTeams, matchesFor, onBack, backLabel = "Back to Tournaments & Tours" }) {
  const [filter, setFilter] = useState(INSIDE);
  const [downloading, setDownloading] = useState(false);
  const [team, setTeam] = useState(""); // short name of the team being looked at
  const [side, setSide] = useState("back"); // "back" | "against" | "both"
  const all = matchesFor(title);
  const base = applyInside(all, filter);
  const stats = teamStats(base, teams);
  const listed = !team ? base : base.filter((m) => {
    const x = stats[team];
    if (!x) return false;
    const back = x.backKeys.has(m.key), against = x.againstKeys.has(m.key);
    return side === "back" ? back : side === "against" ? against : back || against;
  });
  const net = listed.reduce((sum, m) => sum + m.netPL, 0);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      <button type="button" onClick={onBack} style={{ ...linkButton, alignSelf: "flex-start", fontSize: "13px" }}>← {backLabel}</button>
      <article style={{ ...S.card, padding: "14px" }}>
        <span style={{ ...S.label, display: "block", marginBottom: "2px" }}>{teams.length || title !== ALL_TITLE ? "MATCHES" : "MATCHES PLAYED"}</span>
        <h2 style={{ fontSize: "18px", fontWeight: "800", overflowWrap: "anywhere", margin: "0 0 12px" }}>{title}</h2>
        {all.length > 0 && teams.length > 0 && (
          <div style={{ marginBottom: "12px" }}>
            <span style={S.label}>TEAM</span>
            <select aria-label="Team" value={team} onChange={(e) => setTeam(e.target.value)} style={small}>
              <option value="">All teams</option>
              {teams.map((t) => <option key={t.short} value={t.short.toUpperCase()}>{teamLabel(teams, t.short)}</option>)}
            </select>
            {team && (
              <div style={{ display: "flex", gap: "6px", marginTop: "8px" }}>
                {[["back", `Backed ${team}`], ["against", `Against ${team}`], ["both", "Both"]].map(([key, label]) => (
                  <button key={key} type="button" aria-pressed={side === key} onClick={() => setSide(key)} style={{ ...chip(side === key), flex: 1, padding: "6px 4px" }}>{label}</button>
                ))}
              </div>
            )}
          </div>
        )}
        {all.length > 0 && <InsideFilters value={filter} onChange={setFilter} />}
        {all.length > 0 && <button type="button" onClick={() => setDownloading(true)} style={{ ...chip(false), width: "100%", padding: "10px", marginBottom: "12px", fontWeight: "700", color: "#8A6508" }}>{canShareFile("xlsx") ? "Share (Excel, CSV or PDF)" : "Download (CSV, Excel or PDF)"}</button>}
        <p style={{ fontSize: "12px", color: "#8A8270", margin: 0 }}>
          {listed.length} {listed.length === 1 ? "match" : "matches"}
          {listed.length > 0 && <> · <strong style={{ color: plColor(net) }}>{plText(net)}{pctText(returnOfMatches(listed).pct) ? ` (${pctText(returnOfMatches(listed).pct)})` : ""}</strong></>}
        </p>
      </article>
      {all.length > 0 && teams.length > 0 && (
        <article style={{ ...S.card, padding: "12px 14px" }}>
          <span style={{ ...S.label, display: "block", marginBottom: "6px" }}>{team ? "TEAM SUMMARY" : "TEAM SUMMARY · BEST TO WORST"}</span>
          <TeamSummary teams={teams} stats={stats} team={team} onPick={setTeam} />
          <p style={{ fontSize: "11px", color: "#8A8270", margin: "8px 0 0" }}>Counts every entry. If you backed both teams in one match, that match appears under both.</p>
        </article>
      )}
      {listed.length ? matchesFor.render(listed) : <p style={{ fontSize: "13px", color: "#8A8270", textAlign: "center" }}>No matches for these filters.</p>}
      {downloading && <DownloadSheet title={title} kind={kind} matches={all} teams={downloadTeams || teams} onClose={() => setDownloading(false)} />}
    </div>
  );
}
