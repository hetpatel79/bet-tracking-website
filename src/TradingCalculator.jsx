import { useState, useId } from "react";
import { Target, RotateCcw, Calculator, Info, Share2, Download, X } from "lucide-react";
import {
  tradeFromInvestment,
  investmentForProfit,
  exitOddsForProfit,
  safeExitOdds,
  backOddsFromOpposite,
  averageBackOdds,
  layeredProfit,
  breakEvenOdds,
  LIMITS,
  oddsError,
  amountError,
  targetError,
  marginError,
  cashoutError,
  layeredLevels,
} from "./tradingMath.js";
import { shareResultImage, canShareImage } from "./shareImage.js";
import { S, CalcToggle, useBackLayer } from "./ui.jsx";
import { capitals, FORMATS } from "./seriesData.js";

const EMPTY_LAYER = { opp: "", back: "", stake: "", cashout: "", fromOpp: false };

// A tour is host nation vs touring nation, and "pick" is the side you backed
// ("first" or "second"). A tournament asks for your team and the opposite team.
const EMPTY_MATCH = { type: "tour", tournament: "", first: "", second: "", pick: "", mine: "", other: "", format: "", number: "" };

// Money is shown in whole rupees. Profit rounds down (a loss rounds up in size) and
// a required investment rounds up, so the screen never promises more than you get.
// The tiny offset stops 1362.9999999 from showing as 1362.
const rupees = (n) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);

const roundDown = (n) => Math.floor(n + 1e-6);

const roundUp = (n) => Math.ceil(n - 1e-6);

const signedMoney = (n) => {
  const v = roundDown(n);
  return `${v > 0 ? "+" : ""}${rupees(v)}`;
};

const signed = (n, format) => {
  const v = Math.abs(n) < 0.005 ? 0 : n;
  return `${v > 0 ? "+" : ""}${format(v)}`;
};

// Whole percent: up only when the part after the point is more than .5
const pct = (n) => `${Math.sign(n) * Math.ceil(Math.abs(n) - 0.5 - 1e-9)}%`;

// kind: "odds" | "cashout" | "opposite" | "amount" | "target" (may be negative) | "margin"
function CalcField({ label, value, onChange, placeholder, kind = "odds" }) {
  const signedValue = kind === "target";
  const limits = {
    odds: [LIMITS.minOdds, LIMITS.maxOdds],
    cashout: [LIMITS.minCashout, LIMITS.maxOdds],
    opposite: [LIMITS.minOdds, LIMITS.maxOpposite],
    amount: [0, LIMITS.maxAmount],
    target: [-LIMITS.maxAmount, LIMITS.maxAmount],
    margin: [0, LIMITS.maxMargin],
  }[kind];
  const blocked = signedValue ? ["e", "E", "+"] : ["e", "E", "+", "-"];
  const id = useId();

  return (
    <div style={{ display: "block", flex: 1, minWidth: 0 }}>
      <div style={{ ...S.label, display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px" }}>
        <label htmlFor={id}>{label}</label>
      </div>
      <input
        id={id}
        type="number"
        inputMode={signedValue ? "text" : "decimal"}
        step="any"
        min={limits[0]}
        max={limits[1]}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => blocked.includes(e.key) && e.preventDefault()}
        onWheel={(e) => e.currentTarget.blur()} // scrolling must not change a typed value
        placeholder={placeholder}
        style={S.input}
      />
    </div>
  );
}

// Back odds and the opposite team's lay odds fill in each other
const otherOdds = (value, max) => {
  const odds = parseFloat(value);
  if (!(odds > 1)) return "";
  const result = backOddsFromOpposite(odds).toFixed(2);
  return result >= LIMITS.minOdds && result <= max ? result : "";
};

// Odds used in the maths. Converted odds are kept exact, not the 2 decimals shown.
const exactBackOdds = (back, opp, fromOpp) =>
  fromOpp && back !== "" ? backOddsFromOpposite(parseFloat(opp)) : parseFloat(back);

// With a team name the odds rows read "SA Odds Reach 1.30"
const levelLabel = (level, team) =>
  level === null ? "No Level Reached" : level === "all" ? "All Cashed Out" : `${team ? `${team} Odds ` : ""}Reach ${level.toFixed(2)}`;

const matchSides = (info) =>
  info.type === "tour" ? [capitals(info.first), capitals(info.second)] : [capitals(info.mine), capitals(info.other)];

// In a Test match the pick can also be the Draw
const backingDraw = (info) => info.format === "TEST" && info.pick === "draw";

const pickedTeam = (info) =>
  backingDraw(info) ? "DRAW" : info.type !== "tour" ? capitals(info.mine) : info.pick ? capitals(info[info.pick]) : "";

// Everything the picture (and the saved Home card) shows.
function imageData(info, entries, margin, rows, note) {
    const tour = info.type === "tour";
    const now = new Date();
    const two = (n) => String(n).padStart(2, "0");
    const [first, second] = matchSides(info);
    // Tour: "INDIA TOUR OF ENGLAND" (touring side first). Tournament: "CSK vs MI".
    const title = first && second ? (tour ? `${second} TOUR OF ${first}` : `${first} vs ${second}`) : "";
    return {
      date: now.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
      fileDate: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`,
      details: [tour ? "" : capitals(info.tournament), info.format, info.number && (/^\d+$/.test(String(info.number).trim()) ? `MATCH ${info.number}` : String(info.number).toUpperCase())].filter(Boolean).join("  ·  "),
      title,
      detailsBelow: tour,
      team: pickedTeam(info),
      teamLabel: backingDraw(info) ? "Your pick" : "Your team",
      entries: entries.map((e, i) => ({
        label: `L${i + 1}`,
        bet: `${rupees(e.investment)} at ${e.entry.toFixed(2)}`,
        cashout: `Cashout ${e.exit.toFixed(2)}`,
      })),
      total: entries.length > 1 ? rupees(entries.reduce((sum, e) => sum + e.investment, 0)) : "",
      fee: margin,
      rows: rows.map((r) => ({ label: levelLabel(r.level, pickedTeam(info)), loss: r.profit < 0, percent: signed(r.returnPct, pct), amount: signedMoney(r.profit) })),
      note: note
        ? `${note.reached ? `If ${note.rate} was reached, then the layered profit will be` : `Compared with cashing out all at ${note.rate}, the layered profit is`} ${note.difference}.`
        : "",
    };
}

// Takes one entry (index) out of saved entries and works the picture data out again.
// Returns null when no entry is left, otherwise { calc, summary }.
export function entriesWithout(info, calc, index) {
  const kept = calc.layers.slice(0, Number(calc.entryCount)).filter((_, i) => i !== index);
  return kept.length ? rebuildEntries(info, calc, kept) : null;
}

function rebuildEntries(info, calc, kept) {
  const margin = calc.marginPct === "" || calc.marginPct === undefined ? 0 : parseFloat(calc.marginPct);
  const parsed = kept.map((l) => ({ entry: exactBackOdds(l.back, l.opp, l.fromOpp), investment: parseFloat(l.stake), exit: parseFloat(l.cashout) }));
  let rows;
  if (parsed.length === 1) {
    const [e] = parsed;
    const trade = tradeFromInvestment({ entry: e.entry, exit: e.exit, investment: e.investment, marginPct: margin });
    rows = [...(e.exit > e.entry ? [] : [{ level: null, profit: -trade.investment, returnPct: -100 }]), { level: e.exit, profit: trade.profit, returnPct: trade.returnPct }];
  } else {
    rows = layeredLevels(parsed, margin);
  }
  const data = imageData(info, parsed, margin, rows, null);
  const [first] = kept;
  const next = {
    ...calc,
    entryCount: String(kept.length),
    layers: [...kept, EMPTY_LAYER, EMPTY_LAYER].slice(0, 3),
    touched: [true, true, true],
    entryOdds: first.back, oppositeOdds: first.opp, fromOpposite: first.fromOpp, amount: first.stake, exitOdds: first.cashout,
  };
  const summary = { title: data.title, details: data.details, team: data.team, teamLabel: data.teamLabel, entries: data.entries, total: data.total, fee: data.fee, rows: data.rows, note: data.note };
  return { calc: next, summary };
}

// Small optional section under the result: name the match and share it as a PNG.
function ShareResult({ info, onChange, entries, margin, rows, note, onShared }) {
  const [open, setOpen] = useState(false);
  const sharing = canShareImage();
  const Icon = sharing ? Share2 : Download;
  const button = { display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", padding: "9px", borderRadius: "8px", border: "1px solid rgba(184,134,11,0.35)", cursor: "pointer", fontSize: "12px", fontWeight: "700", fontFamily: "inherit" };

  const set = (key) => (value) => onChange({ ...info, [key]: value });
  const tour = info.type === "tour";
  const field = (key, label, placeholder) => (
    <label style={{ display: "block", flex: 1, minWidth: 0 }}>
      <span style={S.label}>{label}</span>
      <input type="text" maxLength={40} autoCapitalize="characters" value={info[key]} onChange={(e) => onChange({ ...info, [key]: e.target.value })} placeholder={placeholder} style={{ ...S.input, textTransform: "uppercase" }} />
    </label>
  );

  const send = () => {
    shareResultImage(imageData(info, entries, margin, rows, note));
    if (onShared) onShared();
  };

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} style={{ ...button, background: "transparent", color: "#8A6508" }}>
        <Icon size={13} aria-hidden="true" />
        {sharing ? "Share as image" : "Download as image"}
      </button>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "10px", borderRadius: "10px", border: "1px solid rgba(184,134,11,0.25)" }}>
      <CalcToggle value={info.type} onChange={set("type")} options={[{ key: "tour", label: "Tour" }, { key: "tournament", label: "Tournament" }]} />
      {!tour && field("tournament", "TOURNAMENT NAME", "e.g. IPL")}
      <div style={{ display: "flex", gap: "10px" }}>
        {tour ? field("first", "HOST NATION", "e.g. India") : field("mine", "YOUR TEAM", "e.g. CSK")}
        {tour ? field("second", "TOURING NATION", "e.g. England") : field("other", "OPPOSITE TEAM", "e.g. MI")}
      </div>
      <div>
        <span style={S.label}>MATCH FORMAT</span>
        <CalcToggle value={info.format} onChange={set("format")} options={FORMATS.map((f) => ({ key: f, label: f }))} />
      </div>
      <label style={{ display: "block" }}>
        <span style={S.label}>MATCH NO. / STAGE</span>
        <input type="text" value={info.number} maxLength={30} onChange={(e) => set("number")(e.target.value)} placeholder="e.g. 3 or Qualifier 1" style={S.input} />
      </label>
      {tour && (
        <div>
          <span style={S.label}>YOUR TEAM</span>
          <CalcToggle value={info.pick} onChange={set("pick")} options={[{ key: "first", label: capitals(info.first) || "Host nation" }, { key: "second", label: capitals(info.second) || "Touring nation" }, ...(info.format === "TEST" ? [{ key: "draw", label: "Draw" }] : [])]} />
        </div>
      )}
      {!tour && info.format === "TEST" && (
        <div>
          <span style={S.label}>YOUR PICK</span>
          <CalcToggle value={info.pick === "draw" ? "draw" : "team"} onChange={(v) => set("pick")(v === "draw" ? "draw" : "")} options={[{ key: "team", label: capitals(info.mine) || "Your team" }, { key: "draw", label: "Draw" }]} />
        </div>
      )}
      <button onClick={send} style={{ ...button, background: "rgba(184,134,11,0.14)", color: "#8A6508" }}>
        <Icon size={13} aria-hidden="true" />
        {sharing ? "Share image" : "Download PNG"}
      </button>
    </div>
  );
}

// Result of a layered trade if the team loses, one line per odds level, with an
// optional note comparing against cashing out everything at once.
function LayeredResult({ rows, note, team }) {
  const pill = (value, text) => (
    <span style={{ padding: "8px 4px", borderRadius: "8px", textAlign: "center", fontSize: "clamp(12px, 3.6vw, 14px)", fontWeight: "800", whiteSpace: "nowrap", background: value < 0 ? "rgba(200,30,30,0.10)" : "rgba(31,122,77,0.12)", color: value < 0 ? "#B01212" : "#17603A" }}>{text}</span>
  );

  return (
    <div aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      <h3 style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontSize: "20px", fontWeight: "800", color: "#0B1530" }}>
        <Target size={20} color="#17603A" aria-hidden="true" />
        Result
      </h3>

      <ul style={{ listStyle: "none", border: "1px solid rgba(27,23,16,0.08)", borderRadius: "14px", background: "#FFFFFF", padding: "2px 10px", boxShadow: "0 6px 18px rgba(27,23,16,0.05)" }}>
        {rows.map((r, i) => (
          <li key={String(r.level)} style={{ display: "grid", gridTemplateColumns: "3px minmax(0,1fr) minmax(56px,auto) minmax(80px,auto)", alignItems: "center", gap: "8px", padding: "12px 0", borderTop: i ? "1px solid rgba(27,23,16,0.08)" : "none" }}>
            <span aria-hidden="true" style={{ alignSelf: "stretch", borderRadius: "3px", background: r.profit < 0 ? "#E01010" : "#17803D" }} />
            <span style={{ fontSize: "clamp(12px, 3.6vw, 14px)", fontWeight: "700", color: "#0B0F1A", overflowWrap: "anywhere" }}>
              {team && typeof r.level === "number" ? (
                // Wraps as "SA Odds" / "Reach 1.30", never splitting off the number
                <>
                  <span style={{ display: "inline-block" }}>{team} Odds</span>{" "}
                  <span style={{ display: "inline-block", whiteSpace: "nowrap" }}>Reach {r.level.toFixed(2)}</span>
                </>
              ) : levelLabel(r.level)}
            </span>
            {pill(r.profit, signed(r.returnPct, pct))}
            {pill(r.profit, signedMoney(r.profit))}
          </li>
        ))}
      </ul>

      {note && (
        <p style={{ display: "flex", alignItems: "center", gap: "10px", padding: "12px", borderRadius: "14px", border: "1px solid rgba(214,140,40,0.35)", background: "#FFF6E9", fontSize: "13px", lineHeight: 1.5, color: "#0B0F1A" }}>
          <Info size={20} color="#A86B00" aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>
            <strong style={{ color: "#A86B00" }}>Note: </strong>
            {note.reached ? <>If <strong>{note.rate}</strong> was reached, then the layered profit will be </> : <>Compared with cashing out all at <strong>{note.rate}</strong>, the layered profit is </>}
            <strong>{note.difference}</strong>.
          </span>
        </p>
      )}
    </div>
  );
}

// Saved entries reopened from Home: show one more entry (up to 3), already copying the last one
function nextEntryStart(init) {
  if ((init.mode ?? "profit") !== "profit") return init;
  const count = Number(init.entryCount ?? "1");
  if (count >= 3) return init;
  if (count === 1) {
    if (!(init.entryOdds || init.oppositeOdds) || !init.amount || !init.exitOdds) return init;
    const first = { back: init.entryOdds, opp: init.oppositeOdds ?? "", fromOpp: Boolean(init.fromOpposite), stake: init.amount, cashout: init.exitOdds };
    return { ...init, entryCount: "2", layers: [first, EMPTY_LAYER, EMPTY_LAYER], touched: [true, false, false] };
  }
  const layers = init.layers ?? [];
  if (layers.length < count) return init;
  const touched = [true, true, true].map((t, i) => (i < count ? true : false));
  return { ...init, entryCount: String(count + 1), touched };
}

// ongoing (optional): { info, init, onSave } when opened from an ongoing match on Home. The match details come
// from the match, and "Save entries" stores the entries and result with it.
export function TradingCalculatorModal({ onClose, ongoing }) {
  const init = ongoing ? { ...(ongoing.init || {}), matchInfo: ongoing.info } : {};
  const [savedSig, setSavedSig] = useState(ongoing && ongoing.init ? JSON.stringify(init) : "");
  const start = ongoing && ongoing.init ? nextEntryStart(init) : init; // reopening a match with entries: ready for the next one
  const [saving, setSaving] = useState(false);
  useBackLayer(true, onClose);
  const [mode, setMode] = useState(init.mode ?? "profit"); // "profit" | "investment" | "exit" | "breakeven" | "average"
  const [oppositeOdds, setOppositeOdds] = useState(init.oppositeOdds ?? "");
  const [fromOpposite, setFromOpposite] = useState(init.fromOpposite ?? false); // which odds box was typed in
  const [totalStake, setTotalStake] = useState(init.totalStake ?? "");
  const [totalProfit, setTotalProfit] = useState(init.totalProfit ?? "");
  const [entryCount, setEntryCount] = useState(start.entryCount ?? "1"); // profit tab: "1" | "2" | "3"
  const standalone = mode === "average" || mode === "breakeven"; // tabs with their own boxes and answer
  const [beRows, setBeRows] = useState(init.beRows ?? [{ back: "", opp: "", fromOpp: false, stake: "" }]); // break-even tab: up to 3 entries
  const [layers, setLayers] = useState(start.layers ?? [EMPTY_LAYER, EMPTY_LAYER, EMPTY_LAYER]);
  // Entry 2 and 3 copy the entry before them until you change them yourself
  const [touched, setTouched] = useState(start.touched ?? (start.layers ? [true, true, true] : [true, false, false]));
  const shown = layers.reduce((acc, l, i) => [...acc, i === 0 || touched[i] ? l : acc[i - 1]], []);
  const [rates, setRates] = useState(init.rates ?? ["", ""]); // optional common cashout rates S1, S2
  const [entryOdds, setEntryOdds] = useState(init.entryOdds ?? "");
  const [exitOdds, setExitOdds] = useState(init.exitOdds ?? "");
  const [amount, setAmount] = useState(init.amount ?? "");
  const [target, setTarget] = useState(init.target ?? "");
  const [marginPct, setMarginPct] = useState(init.marginPct ?? "");
  const [matchInfo, setMatchInfo] = useState(init.matchInfo ?? EMPTY_MATCH); // only used in the downloaded image


  const changeOpposite = (value) => {
    setFromOpposite(true);
    setOppositeOdds(value);
    setEntryOdds(otherOdds(value, LIMITS.maxOdds));
  };
  const changeEntry = (value) => {
    setFromOpposite(false);
    setEntryOdds(value);
    setOppositeOdds(otherOdds(value, LIMITS.maxOpposite));
  };
  // Going between 1 entry and 2 or 3 keeps the first entry: it moves between the single boxes and entry 1
  const changeCount = (next) => {
    const wasSingle = entryCount === "1";
    if (wasSingle && next !== "1" && (entryOdds || oppositeOdds || amount || exitOdds)) {
      setLayers((cur) => [{ ...cur[0], back: entryOdds, opp: oppositeOdds, fromOpp: fromOpposite, stake: amount, cashout: exitOdds }, ...cur.slice(1)]);
    } else if (!wasSingle && next === "1") {
      const first = shown[0];
      if (first.back || first.opp || first.stake || first.cashout) {
        setEntryOdds(first.back);
        setOppositeOdds(first.opp);
        setFromOpposite(first.fromOpp);
        setAmount(first.stake);
        setExitOdds(first.cashout);
      }
    }
    setEntryCount(next);
  };
  const removeLayer = (index) => {
    setLayers([...shown.filter((_, i) => i !== index), EMPTY_LAYER]);
    setTouched([true, true, true]);
    setEntryCount(String(Number(entryCount) - 1));
  };
  const changeLayer = (index, field, value) => {
    const patch = { [field]: value };
    if (field === "opp") Object.assign(patch, { back: otherOdds(value, LIMITS.maxOdds), fromOpp: true });
    if (field === "back") Object.assign(patch, { opp: otherOdds(value, LIMITS.maxOpposite), fromOpp: false });
    setLayers(shown.map((l, i) => (i === index ? { ...l, ...patch } : l)));
    if (index > 0) setTouched(touched.map((t, i) => t || i === index));
  };

  const entry = exactBackOdds(entryOdds, oppositeOdds, fromOpposite);
  const exit = parseFloat(exitOdds);
  const amt = parseFloat(amount);
  const goal = parseFloat(target);
  const margin = marginPct === "" ? 0 : parseFloat(marginPct);

  const needsExit = mode !== "exit";
  const needsAmount = mode !== "investment";
  const needsTarget = mode !== "profit";

  let error =
    oddsError(oppositeOdds, "Opposite team lay odds", LIMITS.maxOpposite) ||
    oddsError(entryOdds, "Back odds") ||
    (needsExit ? cashoutError(exitOdds, "Cashout odds") : "") ||
    (needsAmount ? amountError(amount, "Investment") : "") ||
    (mode === "investment" ? amountError(target, "Target profit") : "") ||
    (mode === "exit" ? targetError(target) : "") ||
    marginError(marginPct);

  const ready =
    !standalone &&
    !error &&
    entryOdds !== "" &&
    (!needsExit || exitOdds !== "") &&
    (!needsAmount || amount !== "") &&
    (!needsTarget || target !== "");

  let trade = null;
  let neededOdds = null;
  let capped = false; // target is beyond what any price can give

  if (ready) {
    const investment = amt;
    const base = { entry, marginPct: margin };

    if (mode === "profit") {
      trade = tradeFromInvestment({ ...base, exit, investment });
    } else if (mode === "investment") {
      trade = investmentForProfit({ ...base, exit, profit: goal });
      if (!trade) {
        error = "No profit at these odds. Cashout odds must be lower than back odds.";
      }
    } else {
      const odds = exitOddsForProfit({ ...base, investment, profit: goal });
      const rounded = odds === null ? null : safeExitOdds(odds); // cash out at this or lower
      if (rounded > LIMITS.maxOdds) {
        error = `That loss needs cashout odds above ${LIMITS.maxOdds}. Enter a smaller loss.`;
      } else if (rounded >= LIMITS.minCashout) {
        neededOdds = rounded;
        trade = tradeFromInvestment({ ...base, exit: rounded, investment });
      } else if (goal > 0) {
        // Best case: cashout at 1.00, the full win
        capped = true;
        neededOdds = LIMITS.minCashout;
        trade = tradeFromInvestment({ ...base, exit: neededOdds, investment });
      } else {
        error = `The most you can lose is ${rupees(investment)}.`;
      }
    }
  }

  const flat = !trade || Math.abs(trade.profit) < 0.005;
  const tone = flat ? "#1B1710" : trade.profit > 0 ? "#1F7A4D" : "#9B2C2C";
  const outcome = !trade ? "PROFIT" : flat ? "BREAK-EVEN" : trade.profit > 0 ? "PROFIT" : "LOSS";

  const headingLabel = capped
    ? `MAXIMUM PROFIT AT CASHOUT ODDS ${neededOdds.toFixed(2)}`
    : mode === "profit"
      ? `GUARANTEED ${outcome}`
      : mode === "investment"
        ? "INVESTMENT NEEDED"
        : "CASHOUT ODDS NEEDED (OR LOWER)";
  const headingValue = !trade ? "—" : mode === "profit" || capped ? signedMoney(trade.profit) : mode === "investment" ? rupees(roundUp(trade.investment)) : neededOdds.toFixed(2);

  // Only the answer and its return; the exit-odds mode also needs the money amount
  const summary = !trade
    ? ""
    : `${mode === "exit" && !capped ? `${signedMoney(trade.profit)} · ` : ""}${signed(trade.returnPct, pct)} return`;

  // Result rows for a single entry. A cashout above the back odds is a stop-loss,
  // so there is no full-loss row to show.
  const singleRows = mode === "profit" && trade
    ? [
        ...(exit > entry ? [] : [{ level: null, profit: -trade.investment, returnPct: -100 }]),
        { level: exit, profit: trade.profit, returnPct: trade.returnPct },
      ]
    : null;

  // Layered entries (profit tab with 2 or 3 entries)
  const layered = mode === "profit" && entryCount !== "1";
  const count = Number(entryCount);
  const parsed = shown.slice(0, count).map((l) => ({
    entry: exactBackOdds(l.back, l.opp, l.fromOpp),
    investment: parseFloat(l.stake),
    exit: parseFloat(l.cashout),
  }));
  const hasBet = (e) => e.entry >= LIMITS.minOdds && e.investment > 0;

  const layerError =
    shown
      .slice(0, count)
      .map((l, i) => {
        const found =
          oddsError(l.opp, "opposite lay odds", LIMITS.maxOpposite) ||
          oddsError(l.back, "back odds") ||
          amountError(l.stake, "investment") ||
          cashoutError(l.cashout, "cashout odds");
        return found && `Entry ${i + 1}: ${found}`;
      })
      .find(Boolean) ||
    rates.slice(0, count - 1).map((v, i) => cashoutError(v, count === 2 ? "Cashout both at" : `Cashout all at ${i + 1}`)).find(Boolean) ||
    marginError(marginPct);

  const complete = !layerError && parsed.every((e) => hasBet(e) && e.exit >= LIMITS.minCashout);
  const levelRows = complete ? layeredLevels(parsed, margin) : null;

  // Save the entries and the result with the ongoing match
  const ready_rows = layered ? levelRows : singleRows;
  const state = { mode, oppositeOdds, fromOpposite, totalStake, totalProfit, entryCount, layers: shown, touched, rates, entryOdds, exitOdds, amount, target, marginPct, matchInfo };
  const justSaved = savedSig === JSON.stringify(state);
  const canKeep = Boolean(ongoing) && mode === "profit" && Boolean(ready_rows);
  const keep = async (closeAfter) => {
    if (!canKeep || saving) return;
    const entries = layered ? parsed : [{ entry, exit, investment: amt }];
    const data = imageData(matchInfo, entries, margin, ready_rows, layered ? note : null);
    setSaving(true);
    const ok = await ongoing.onSave(state, { title: data.title, details: data.details, team: data.team, teamLabel: data.teamLabel, entries: data.entries, total: data.total, fee: data.fee, rows: data.rows, note: data.note });
    setSaving(false);
    if (ok) {
      setSavedSig(JSON.stringify(state));
      if (closeAfter === true) onClose(); // saved from the button: back to Home
    }
  };
  const keepButton = canKeep && (
    <button onClick={() => keep(true)} disabled={saving} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", padding: "9px", borderRadius: "8px", border: "1px solid rgba(184,134,11,0.35)", background: justSaved ? "rgba(46,125,79,0.12)" : "rgba(184,134,11,0.14)", color: justSaved ? "#2E7D4F" : "#8A6508", cursor: "pointer", fontSize: "12px", fontWeight: "700", fontFamily: "inherit", width: "100%" }}>
      {saving ? "Saving..." : justSaved ? "Entries saved on Home" : "Save entries to this match"}
    </button>
  );

  // Note: layered against cashing out everything at the lowest of S1 / S2
  const commonRates = rates.slice(0, count - 1).map(parseFloat).filter((r) => r >= LIMITS.minCashout);
  let note = null;
  if (complete && commonRates.length) {
    const rate = Math.min(...commonRates);
    const layeredTotal = layeredProfit(parsed, margin);
    const atOnce = layeredProfit(parsed.map((e) => ({ ...e, exit: rate })), margin);
    // Differences of the rounded figures, so they match what is on screen
    const points = parseInt(pct(layeredTotal.returnPct), 10) - parseInt(pct(atOnce.returnPct), 10);
    const amountGap = roundDown(layeredTotal.profit) - roundDown(atOnce.profit);
    note = {
      rate: rate.toFixed(2),
      reached: parsed.every((e) => e.exit >= rate),
      difference: amountGap === 0 ? "the same" : `${Math.abs(points)}% ${amountGap < 0 ? "less" : "more"} (${rupees(Math.abs(amountGap))})`,
    };
  }

  // Know your average odds: from total investment and total profit
  const stakeSum = parseFloat(totalStake);
  const winSum = parseFloat(totalProfit);
  let averageError = amountError(totalStake, "Total investment") || amountError(totalProfit, "Total profit if team wins");
  let average = !averageError && stakeSum > 0 && winSum > 0 ? averageBackOdds(stakeSum, winSum) : null;
  if (average !== null && !(average >= LIMITS.minOdds && average <= LIMITS.maxOdds)) {
    averageError = `These amounts give odds outside ${LIMITS.minOdds} to ${LIMITS.maxOdds}. Check them.`;
    average = null;
  }

  const changeBe = (i, field, value) => {
    const patch = { [field]: value };
    if (field === "opp") Object.assign(patch, { back: otherOdds(value, LIMITS.maxOdds), fromOpp: true });
    if (field === "back") Object.assign(patch, { opp: otherOdds(value, LIMITS.maxOpposite), fromOpp: false });
    setBeRows(beRows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  };
  const beError = beRows.map((r) => oddsError(r.opp, "Opposite team lay odds", LIMITS.maxOpposite) || oddsError(r.back, "Back odds") || amountError(r.stake, "Investment")).find(Boolean) || marginError(marginPct);
  const beFilled = beRows.every((r) => r.back !== "" && r.stake !== "");
  const beOdds = mode === "breakeven" && beFilled && !beError ? breakEvenOdds(beRows.map((r) => ({ entry: exactBackOdds(r.back, r.opp, r.fromOpp), exit: 1, investment: parseFloat(r.stake) })), margin) : null;
  const beShown = beOdds === null ? null : safeExitOdds(beOdds);
  const beLay = beShown && beShown > 1 ? Math.ceil((beShown / (beShown - 1)) * 100 - 1e-7) / 100 : null; // same cashout, as the opposite team's lay odds

  const reset = () => {
    setBeRows([{ back: "", opp: "", fromOpp: false, stake: "" }]);
    setLayers([EMPTY_LAYER, EMPTY_LAYER, EMPTY_LAYER]);
    setRates(["", ""]);
    setTotalStake("");
    setTotalProfit("");
    setOppositeOdds("");
    setEntryOdds("");
    setExitOdds("");
    setAmount("");
    setTarget("");
    setMarginPct("");
    setMatchInfo(EMPTY_MATCH);
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(27, 20, 10, 0.55)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "16px" }}>
      <div style={{ ...S.card, width: "100%", maxWidth: "420px", maxHeight: "100%", overflowY: "auto", padding: "clamp(14px, 4.5vw, 24px)", boxShadow: "0 30px 60px rgba(120, 90, 20, 0.14)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" }}>
          <h2 style={{ fontSize: "17px", fontWeight: "800", color: "#1B1710", display: "flex", alignItems: "center", gap: "8px" }}>
            <Calculator size={17} />
            Trading Calculator
          </h2>
          <button onClick={onClose} aria-label="Close calculator" style={{ background: "rgba(27,23,16,0.05)", border: "1px solid rgba(27,23,16,0.07)", borderRadius: "8px", padding: "7px", cursor: "pointer", color: "#6B6252", display: "flex" }}>
            <X size={15} />
          </button>
        </div>
        <p style={{ fontSize: "11px", color: "#8A8270", marginBottom: "14px" }}>
          {ongoing ? "Saved with this match on Home when you press Save entries." : "Not saved — this closes when you close the calculator."}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <CalcToggle value={mode} onChange={setMode} options={[{ key: "profit", label: "Find profit" }, { key: "investment", label: "Find investment" }, { key: "exit", label: "Find cashout odds" }]} />
          <CalcToggle value={mode} onChange={setMode} options={[{ key: "breakeven", label: "Break-even odds" }, { key: "average", label: "Find average odds" }]} />


          {mode === "profit" && (
            <CalcToggle value={entryCount} onChange={changeCount} options={[{ key: "1", label: "1 entry" }, { key: "2", label: "2 entries" }, { key: "3", label: "3 entries" }]} />
          )}

          {layered && (
            <>
              {shown.slice(0, count).map((l, i) => (
                <fieldset key={i} style={{ border: "1px solid rgba(184,134,11,0.25)", borderRadius: "10px", padding: "10px", display: "flex", flexDirection: "column", gap: "10px", minWidth: 0 }}>
                  <legend style={{ padding: "0 6px", fontSize: "11px", fontWeight: "800", color: "#8A6508" }}>ENTRY {i + 1}</legend>
                  {count > 1 && <button type="button" onClick={() => removeLayer(i)} aria-label={`Remove entry ${i + 1}`} style={{ alignSelf: "flex-end", background: "none", border: "none", color: "#B23B3B", fontSize: "12px", fontWeight: "700", cursor: "pointer", fontFamily: "inherit", padding: 0 }}>Remove entry</button>}
                  <div style={{ display: "flex", alignItems: "flex-end", gap: "8px" }}>
                    <CalcField kind="opposite" label="OPPOSITE LAY ODDS" value={l.opp} onChange={(v) => changeLayer(i, "opp", v)} placeholder="e.g. 1.30" />
                    <span style={{ fontSize: "11px", fontWeight: "800", color: "#8A6508", paddingBottom: "14px" }}>OR</span>
                    <CalcField label="BACK ODDS" value={l.back} onChange={(v) => changeLayer(i, "back", v)} placeholder="e.g. 2.26" />
                  </div>
                  <div style={{ display: "flex", gap: "10px" }}>
                    <CalcField label="INVESTMENT (₹)" value={l.stake} onChange={(v) => changeLayer(i, "stake", v)} placeholder="e.g. 1000" kind="amount" />
                    <CalcField kind="cashout" label="CASHOUT ODDS" value={l.cashout} onChange={(v) => changeLayer(i, "cashout", v)} placeholder="e.g. 1.30" />
                  </div>
                </fieldset>
              ))}
              <div style={{ display: "flex", gap: "10px" }}>
                {rates.slice(0, count - 1).map((_, i) => (
                  <CalcField kind="cashout" key={i} label={count === 2 ? "CASHOUT BOTH AT (optional)" : `CASHOUT ALL AT · ${i + 1} (optional)`} value={rates[i]} onChange={(v) => setRates(rates.map((r, j) => (j === i ? v : r)))} placeholder="e.g. 1.30" />
                ))}
              </div>
            </>
          )}

          {!layered && !standalone && (
            <>
          <CalcField kind="opposite" label="OPPOSITE TEAM LAY ODDS" value={oppositeOdds} onChange={changeOpposite} placeholder="e.g. 1.30" />
          <div style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "11px", fontWeight: "800", color: "#8A6508" }}>
            <span style={{ flex: 1, height: "1px", background: "rgba(184,134,11,0.25)" }} />
            OR
            <span style={{ flex: 1, height: "1px", background: "rgba(184,134,11,0.25)" }} />
          </div>
          <CalcField label="BACK ODDS" value={entryOdds} onChange={changeEntry} placeholder="e.g. 2.26" />
          {needsExit && <CalcField kind="cashout" label="CASHOUT ODDS" value={exitOdds} onChange={setExitOdds} placeholder="e.g. 1.30" />}

          {needsAmount && (
            <CalcField label="INVESTMENT (₹)" value={amount} onChange={setAmount} placeholder="e.g. 1000" kind="amount" />
          )}
          {needsTarget && (
            <CalcField label={mode === "exit" ? "TARGET PROFIT (₹, minus for loss)" : "TARGET PROFIT (₹)"} value={target} onChange={setTarget} placeholder="e.g. 500" kind={mode === "exit" ? "target" : "amount"} />
          )}
            </>
          )}
          {!standalone && (
            <CalcField kind="margin" label="PLATFORM MARGIN % (optional)" value={marginPct} onChange={setMarginPct} placeholder="e.g. 0.55" />
          )}

          {!layered && mode === "profit" && (
            <>
              {error && <p role="alert" style={{ fontSize: "12px", color: "#B23B3B" }}>{error}</p>}
              {singleRows ? (
                <>
                  <LayeredResult rows={singleRows} note={null} team={pickedTeam(matchInfo)} />
                  <ShareResult info={matchInfo} onChange={setMatchInfo} entries={[{ entry, exit, investment: amt }]} margin={margin} rows={singleRows} note={null} onShared={keep} />
                  {keepButton}
                </>
              ) : !error && (
                <p style={{ fontSize: "12px", color: "#8A8270", textAlign: "center" }}>Fill odds, investment and cashout odds to see the result.</p>
              )}
            </>
          )}

          {!layered && !standalone && mode !== "profit" && (
            <>
            {error && <p role="alert" style={{ fontSize: "12px", color: "#B23B3B" }}>{error}</p>}

            <div aria-live="polite" style={{ padding: "16px", borderRadius: "10px", border: "1px solid rgba(27,23,16,0.06)", background: "rgba(27,23,16,0.03)" }}>
              <p style={{ fontSize: "11px", color: "#8A8270", marginBottom: "4px", fontWeight: "700", letterSpacing: "1px", textAlign: "center" }}>{headingLabel}</p>
              <p style={{ fontSize: "26px", fontWeight: "800", color: !trade ? "#A69C87" : mode === "profit" || capped ? tone : "#1B1710", fontFamily: "DM Mono,monospace", textAlign: "center", overflowWrap: "anywhere" }}>{headingValue}</p>
              {summary && (
                <p style={{ marginTop: "4px", fontSize: "13px", fontWeight: "700", color: tone, textAlign: "center" }}>{summary}</p>
              )}
            </div>
            </>
          )}

          {layered && (
            <>
              {layerError && <p role="alert" style={{ fontSize: "12px", color: "#B23B3B" }}>{layerError}</p>}
              {levelRows ? (
                <>
                  <LayeredResult rows={levelRows} note={note} team={pickedTeam(matchInfo)} />
                  <ShareResult info={matchInfo} onChange={setMatchInfo} entries={parsed} margin={margin} rows={levelRows} note={note} onShared={keep} />
                  {keepButton}
                </>
              ) : (
                !layerError && <p style={{ fontSize: "12px", color: "#8A8270", textAlign: "center" }}>Fill odds, investment and cashout odds for every entry to see the result.</p>
              )}
            </>
          )}

          {mode === "breakeven" && (
            <>
              {beRows.map((r, i) => (
                <div key={i} role="group" aria-label={`BREAK-EVEN ENTRY ${i + 1}`} style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "12px", borderRadius: "10px", border: "1px solid rgba(27,23,16,0.08)" }}>
                  <p style={{ margin: 0, fontSize: "11px", fontWeight: "800", letterSpacing: "1px", color: "#8A6508" }}>ENTRY {i + 1}</p>
                  <CalcField kind="opposite" label="OPPOSITE LAY ODDS" value={r.opp} onChange={(v) => changeBe(i, "opp", v)} placeholder="e.g. 1.30" />
                  <CalcField label="BACK ODDS" value={r.back} onChange={(v) => changeBe(i, "back", v)} placeholder="e.g. 2.26" />
                  <CalcField label="INVESTMENT (₹)" value={r.stake} onChange={(v) => changeBe(i, "stake", v)} placeholder="e.g. 1000" kind="amount" />
                  {beRows.length > 1 && <button type="button" onClick={() => setBeRows(beRows.filter((_, j) => j !== i))} aria-label={`Remove break-even entry ${i + 1}`} style={{ alignSelf: "flex-end", background: "none", border: "none", color: "#B23B3B", fontSize: "12px", fontWeight: "700", cursor: "pointer", fontFamily: "inherit", padding: 0 }}>Remove entry</button>}
                </div>
              ))}
              {beRows.length < 3 && <button type="button" onClick={() => setBeRows([...beRows, { back: "", opp: "", fromOpp: false, stake: "" }])} className="nav-btn" style={{ padding: "9px", borderRadius: "8px", border: "1px dashed rgba(184,134,11,0.5)", background: "transparent", color: "#8A6508", fontSize: "12px", fontWeight: "700", cursor: "pointer", fontFamily: "inherit" }}>+ Add another entry</button>}
              <CalcField kind="margin" label="PLATFORM MARGIN % (optional)" value={marginPct} onChange={setMarginPct} placeholder="e.g. 0.55" />
              {beError && <p role="alert" style={{ fontSize: "12px", color: "#B23B3B" }}>{beError}</p>}
              <div aria-live="polite" style={{ padding: "16px", borderRadius: "10px", border: "1px solid rgba(27,23,16,0.06)", background: "rgba(27,23,16,0.03)", textAlign: "center" }}>
                <p style={{ fontSize: "11px", color: "#8A8270", marginBottom: "4px", fontWeight: "700", letterSpacing: "1px" }}>BREAK-EVEN CASHOUT ODDS</p>
                <div style={{ display: "flex", justifyContent: "center", gap: "22px" }}>
                  <div>
                    <p style={{ fontSize: "26px", fontWeight: "800", color: beShown ? "#1B1710" : "#A69C87", fontFamily: "DM Mono,monospace", margin: 0 }}>{beShown ? beShown.toFixed(2) : "\u2014"}</p>
                    <p style={{ margin: "2px 0 0", fontSize: "11px", fontWeight: "700", color: "#6B6252" }}>YOUR TEAM BACK (OR LOWER)</p>
                  </div>
                  <div>
                    <p style={{ fontSize: "26px", fontWeight: "800", color: beLay ? "#1B1710" : "#A69C87", fontFamily: "DM Mono,monospace", margin: 0 }}>{beLay ? beLay.toFixed(2) : "\u2014"}</p>
                    <p style={{ margin: "2px 0 0", fontSize: "11px", fontWeight: "700", color: "#6B6252" }}>OPPOSITE LAY (OR HIGHER)</p>
                  </div>
                </div>
                {beShown && <p style={{ marginTop: "8px", fontSize: "13px", fontWeight: "700", color: "#6B6252" }}>Cash out all entries at these odds and you do not lose.</p>}
              </div>
            </>
          )}

          {mode === "average" && (
            <>
              <CalcField label="TOTAL INVESTMENT (₹)" value={totalStake} onChange={setTotalStake} placeholder="e.g. 1000" kind="amount" />
              <CalcField label="TOTAL PROFIT IF TEAM WINS (₹)" value={totalProfit} onChange={setTotalProfit} placeholder="e.g. 1500" kind="amount" />
              {averageError && <p role="alert" style={{ fontSize: "12px", color: "#B23B3B" }}>{averageError}</p>}
              <div aria-live="polite" style={{ padding: "16px", borderRadius: "10px", border: "1px solid rgba(27,23,16,0.06)", background: "rgba(27,23,16,0.03)", textAlign: "center" }}>
                <p style={{ fontSize: "11px", color: "#8A8270", marginBottom: "4px", fontWeight: "700", letterSpacing: "1px" }}>AVERAGE BACK ODDS</p>
                <p style={{ fontSize: "26px", fontWeight: "800", color: average ? "#1B1710" : "#A69C87", fontFamily: "DM Mono,monospace" }}>{average ? average.toFixed(2) : "—"}</p>
              </div>
            </>
          )}

          {!layered && !standalone && mode !== "profit" && (
            <p style={{ fontSize: "11px", lineHeight: 1.5, color: "#8A8270", textAlign: "center", textWrap: "balance" }}>
              Figures are rounded and may differ slightly from your platform.
            </p>
          )}

          <button onClick={reset} className="nav-btn" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", padding: "9px", borderRadius: "8px", border: "1px solid rgba(27,23,16,0.07)", background: "rgba(27,23,16,0.03)", color: "#6B6252", cursor: "pointer", fontSize: "12px", fontWeight: "600", fontFamily: "inherit" }}>
            <RotateCcw size={12} />
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
