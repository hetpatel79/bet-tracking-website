import { useEffect, useState } from "react";
import { S, CalcToggle, primaryButton } from "./ui.jsx";
import { EMPTY_PICK, startingPick, capitals, shortFrom, seriesTitle, seriesError, emptySeries } from "./seriesData.js";

const MAX_TEAMS = 30;
const upper = { ...S.input, textTransform: "uppercase" };
const linkButton = { background: "none", border: "none", padding: "4px 0", color: "#8A6508", fontSize: "12px", fontWeight: "700", cursor: "pointer", fontFamily: "inherit" };
const quietButton = { ...S.btn, width: "100%", background: "rgba(27,23,16,0.03)", color: "#6B6252", fontSize: "13px" };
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
function SeriesForm({ initial, series, sports, onSave, onCancel }) {
  const [draft, setDraft] = useState(initial);
  const [count, setCount] = useState(String(initial.teams.length));
  const [otherSport, setOtherSport] = useState(false);
  const [err, setErr] = useState("");
  const tour = draft.type === "tour";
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

const sportsOf = (series) => [...new Set(["Cricket", ...series.map((s) => s.sport)])];

// The match part of both entry forms: pick a saved tournament or tour, then the teams
export function MatchFields({ series, onSaveSeries, value, onChange }) {
  const [adding, setAdding] = useState(false);
  const tour = value.type === "tour";
  const word = tour ? "tour" : "tournament";
  const options = series.filter((s) => s.type === value.type);
  const chosen = options.find((s) => s.id === value.seriesId);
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
          {chosen.type === "tour" ? (
            <div>
              <span style={S.label}>YOUR TEAM</span>
              <CalcToggle value={value.mine} onChange={(mine) => set({ mine })} options={chosen.teams.map((t) => ({ key: t.short, label: t.name }))} />
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              {teamSelect("mine", "YOUR TEAM", value.other)}
              {teamSelect("other", "OPPOSITE TEAM", value.mine)}
            </div>
          )}
          {chosen.sport === "Cricket" && (
            <div>
              <span style={S.label}>MATCH FORMAT</span>
              <CalcToggle value={value.format} onChange={(format) => set({ format })} options={["T20", "ODI", "TEST", "T10"].map((f) => ({ key: f, label: f }))} />
            </div>
          )}
          <label>
            <span style={S.label}>MATCH NO.</span>
            <input type="text" inputMode="numeric" value={value.number} onChange={(e) => set({ number: e.target.value.replace(/\D/g, "").slice(0, 3) })} placeholder="e.g. 3" style={S.input} />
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
  const by = { pl: (a, b) => b.net - a.net, rate: (a, b) => rate(b) - rate(a), name: (a, b) => seriesTitle(a.s).localeCompare(seriesTitle(b.s)) };
  if (by[f.sort]) rows.sort(by[f.sort]);
  // "Descending" is the natural order: highest profit first, newest first, A to Z.
  // The list is already newest first, so only the reversal is needed.
  return f.dir === "asc" ? rows.reverse() : rows;
}

function OverallFilters({ value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch });
  return (
    <div style={{ ...S.card, padding: "12px 14px", display: "flex", flexDirection: "column", gap: "10px" }}>
      <input aria-label="Search tournaments" value={value.search} onChange={(e) => set({ search: e.target.value })} placeholder="Search tournament or team..." style={small} />
      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
        {[["profit", "Profit tournaments"], ["loss", "Loss tournaments"]].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={value.result === key} onClick={() => set({ result: value.result === key ? "all" : key })} style={chip(value.result === key)}>{label}</button>
        ))}
      </div>
      <div style={{ display: "flex", gap: "8px" }}>
        <select aria-label="Sort tournaments by" value={value.sort} onChange={(e) => set({ sort: e.target.value })} style={{ ...small, flex: 1, width: "auto" }}>
          <option value="added">Sort by: Date added</option>
          <option value="pl">Sort by: Profit / loss</option>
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
  const words = { pl: ["Highest profit first", "Highest loss first"], rate: ["Highest first", "Lowest first"], name: ["A to Z", "Z to A"], added: ["Newest first", "Oldest first"], date: ["Newest first", "Oldest first"] }[value.sort];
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
  const by = { date: (a, b) => String(b.date).localeCompare(String(a.date)), pl: (a, b) => b.netPL - a.netPL };
  rows.sort(by[f.sort] || by.date);
  return f.dir === "asc" ? rows.reverse() : rows;
}

// Inside one tournament: filter and order its matches
function InsideFilters({ value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "12px" }}>
      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
        {[["Win", "Profit"], ["Loss", "Loss"], ["Pending", "Pending"], ["Void", "Void"]].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={value.result === key} onClick={() => set({ result: value.result === key ? "all" : key })} style={chip(value.result === key)}>{label}</button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
        {[["dateFrom", "FROM"], ["dateTo", "TO"]].map(([key, label]) => (
          <label key={key} style={{ minWidth: 0 }}>
            <span style={S.label}>{label}</span>
            <input type="date" aria-label={`Match date ${label.toLowerCase()}`} value={value[key]} onChange={(e) => set({ [key]: e.target.value })} style={small} />
          </label>
        ))}
      </div>
      <div style={{ display: "flex", gap: "8px" }}>
        <select aria-label="Sort matches by" value={value.sort} onChange={(e) => set({ sort: e.target.value })} style={{ ...small, flex: 1, width: "auto" }}>
          <option value="date">Sort by: Date</option>
          <option value="pl">Sort by: Profit / loss</option>
        </select>
        <OrderButton value={value} onChange={onChange} />
      </div>
    </div>
  );
}

// The "Tournaments & Tours" tab
export function SeriesTab({ series, onSaveSeries, onRemoveSeries, matchesFor, onViewMatches, addSignal = 0 }) {
  const [editing, setEditing] = useState(null); // series being added or edited
  const [open, setOpen] = useState({}); // which cards show their matches
  useEffect(() => {
    if (addSignal) setEditing(emptySeries());
  }, [addSignal]);
  const [overall, setOverall] = useState(OVERALL);

  if (editing) {
    return (
      <div style={{ ...S.card, padding: "16px", width: "100%", maxWidth: "520px", margin: "0 auto" }}>
        <h2 style={{ fontSize: "16px", fontWeight: "800", marginBottom: "14px" }}>{editing.id ? "Edit" : "New"} tournament / tour</h2>
        <SeriesForm
          key={editing.id || "new"}
          initial={editing}
          series={series}
          sports={sportsOf(series)}
          onCancel={() => setEditing(null)}
          onSave={(saved) => {
            onSaveSeries(editing.id ? series.map((s) => (s.id === saved.id ? saved : s)) : [saved, ...series]);
            setEditing(null);
          }}
        />
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      <button type="button" onClick={() => setEditing(emptySeries())} style={{ ...primaryButton, maxWidth: "360px", alignSelf: "center" }}>+ Add tournament / tour</button>

      {series.length === 0 && (
        <p style={{ ...S.card, padding: "36px 20px", textAlign: "center", fontSize: "14px", color: "#8A8270" }}>
          Add a tournament or tour with its teams. Then pick them when you enter a match.
        </p>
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
              {found.length > 0 && <span style={{ fontSize: "13px", fontWeight: "700", color: net > 0 ? "#1F7A4D" : net < 0 ? "#9B2C2C" : "#6B6252" }}>{net > 0 ? "+" : net < 0 ? "-" : ""}₹{Math.abs(Math.round(net)).toLocaleString("en-IN")}</span>}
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
                  <p style={{ fontSize: "13px", color: "#8A8270" }}>No matches yet. Use Add Profit/Loss or Paper Trading.</p>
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

// The "Matches" page: every match in one place, filtered by tournament or tour
export function MatchesTab({ series, matchesFor, allMatches, focus, onFocus }) {
  const [filter, setFilter] = useState(INSIDE);
  const [query, setQuery] = useState("");
  const saved = new Set(series.map(seriesTitle));
  const pool = focus === "" ? allMatches : focus === "__other" ? allMatches.filter((m) => !saved.has(m.tournament)) : matchesFor(focus);
  const q = query.trim().toLowerCase();
  const searched = q ? pool.filter((m) => `${m.tournament} ${m.matchName} ${m.matchNo}`.toLowerCase().includes(q)) : pool;
  const listed = applyInside(searched, filter);
  const net = listed.reduce((sum, m) => sum + m.netPL, 0);
  const hasOther = allMatches.some((m) => !saved.has(m.tournament));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      <article style={{ ...S.card, padding: "14px" }}>
        <label style={{ display: "block", marginBottom: "10px" }}>
          <span style={S.label}>TOURNAMENT / TOUR</span>
          <select aria-label="Tournament or tour" value={focus} onChange={(e) => onFocus(e.target.value)} style={small}>
            <option value="">All tournaments and tours</option>
            {series.map((s) => <option key={s.id} value={seriesTitle(s)}>{seriesTitle(s)}</option>)}
            {hasOther && <option value="__other">Not in a saved tournament or tour</option>}
          </select>
        </label>
        <input type="search" aria-label="Search matches" placeholder="Search matches" value={query} onChange={(e) => setQuery(e.target.value)} style={{ ...small, marginBottom: "10px" }} />
        <InsideFilters value={filter} onChange={setFilter} />
        <p style={{ fontSize: "12px", color: "#8A8270", margin: 0 }}>
          {listed.length} {listed.length === 1 ? "match" : "matches"}
          {listed.length > 0 && <> · <strong style={{ color: net > 0 ? "#1F7A4D" : net < 0 ? "#9B2C2C" : "#6B6252" }}>{net > 0 ? "+" : net < 0 ? "-" : ""}₹{Math.abs(Math.round(net)).toLocaleString("en-IN")}</strong></>}
        </p>
      </article>
      {listed.length ? matchesFor.render(listed) : <p style={{ fontSize: "13px", color: "#8A8270", textAlign: "center" }}>No matches found.</p>}
    </div>
  );
}
