import { useState, useMemo, useEffect, useRef } from "react";
import { Plus, ImagePlus, Wallet, UserCircle2, Calculator, Trophy, ChevronDown, ChevronRight } from "lucide-react";
import { S, CalcToggle, useBackLayer } from "./ui.jsx";
import { SeriesTab, SeriesMatchesPage, ALL_TITLE } from "./Series.jsx";
import {
  loadSeries,
  saveSeries,
  seriesTitle,
  sampleSeries,
  sampleBets,
  fullMatchName,
} from "./seriesData.js";
import { fmt, getMatchKey, buildMatchSummaries } from "./matchData.js";
import { apiCall } from "./api.js";
import { AuthPage } from "./AuthPage.jsx";
import { TradingCalculatorModal, entriesWithout } from "./TradingCalculator.jsx";
import { OngoingSection, OngoingModal, ResultSheet, calcInfoFor } from "./OngoingMatches.jsx";
import { fetchOngoing, saveOngoing, deleteOngoing, lockedInvestment } from "./ongoing.js";
import { ImageMatchesModal } from "./ImageMatches.jsx";
import { ImageSeriesModal } from "./ImageSeries.jsx";
import { WalletModal } from "./WalletModal.jsx";
import { ProfileModal } from "./ProfileModal.jsx";
import { StatsCards, MatchCard } from "./Matches.jsx";

const tile = { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "8px", minHeight: "86px", padding: "14px 10px", borderRadius: "14px", border: "1px solid rgba(27,23,16,0.08)", background: "#FFFFFF", color: "#6B6252", cursor: "pointer", fontSize: "13px", fontWeight: "700", fontFamily: "inherit", textAlign: "center", width: "100%" };

const tileGold = { border: "none", background: "linear-gradient(135deg,#B8860B,#D4AF37)", color: "#1B1710", boxShadow: "0 3px 14px rgba(184,134,11,0.35)" };

const tileSoft = { border: "1px solid rgba(184,134,11,0.35)", background: "rgba(184,134,11,0.08)", color: "#8A6508" };

function Dashboard({ user, onUpdateUser, onLogout, onPasswordChanged }) {
  const [bets, setBets] = useState((user && user.bets) ? user.bets : []);
  const [showWallet, setShowWallet] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const [ongoing, setOngoing] = useState([]);
  const [ongoingError, setOngoingError] = useState("");
  const [ongoingForm, setOngoingForm] = useState(null); // "new" or the match being edited
  const [resultFor, setResultFor] = useState(null);
  const [showSeriesScan, setShowSeriesScan] = useState(false); // adding a tournament or tour from pictures
  const [showScan, setShowScan] = useState(false); // adding matches from a schedule picture
  const [calcFor, setCalcFor] = useState(null); // the ongoing match whose entries are open in the calculator
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState("matches"); // "matches" (Home) | "series"
  const [matchFocus, setMatchFocus] = useState(null); // title of the tournament or tour whose matches page is open
  const [addSignal, setAddSignal] = useState(0); // asks the Tournaments tab to open its add form
  // Opening the site with ?sample shows made-up tournaments and matches. Nothing is saved or sent.
  const sample = useMemo(() => new URLSearchParams(window.location.search).has("sample"), []);
  const notSaved = () => alert("Sample mode: changes are not saved. Open the site without ?sample to use your own data.");
  const [showProfile, setShowProfile] = useState(false);
  useBackLayer(tab === "series", () => setTab("matches"));
  useBackLayer(Boolean(matchFocus), () => setMatchFocus(null));
  const [viewAll, setViewAll] = useState(false); // all matches played across every tournament and tour, 
  useBackLayer(viewAll, () => setViewAll(false));
  const [series, setSeries] = useState(() => (sample ? sampleSeries() : loadSeries(user.id || user.username)));
  const [statsFilters, setStatsFilters] = useState({ tournament: "all", dateFrom: "", dateTo: "" });

  useEffect(() => {
    if (!user) return;
    fetchBets();
  }, [user]);

  const fetchBets = async () => {
    if (sample) return setBets(sampleBets());
    try {
      const data = await apiCall("/bets");
      setBets(data);
    } catch (e) {
      console.error("Failed to fetch bets:", e);
    }
  };

  const owner = user.id || user.username;
  const [seriesEdited, setSeriesEdited] = useState(false);

  // The time the server last saved the list. Sent back with each save so a clash with another device is noticed.
  const stamp = useRef(undefined);

  const reloadSeries = async () => {
    const data = await apiCall("/series");
    stamp.current = data.saved ? data.updatedAt : null;
    if (data.saved) {
      setSeries(data.series);
      saveSeries(owner, data.series);
    }
    return data;
  };

  // Returns true when saved, "clash" when another device saved first (the list is then reloaded), false on any other failure
  const pushSeries = async (list) => {
    try {
      const res = await apiCall("/series", { method: "PUT", body: JSON.stringify({ series: list, baseUpdatedAt: stamp.current }) });
      if (res.updatedAt) stamp.current = res.updatedAt;
      return true;
    } catch (e) {
      console.error("Failed to save tournaments:", e);
      if (/another device/i.test(e.message)) {
        try { await reloadSeries(); } catch (err) { console.error(err); }
        return "clash";
      }
      return false;
    }
  };

  // Tournaments and teams live on the server. This browser keeps a copy so the app still opens quickly.
  useEffect(() => {
    if (sample || !user) return;
    (async () => {
      try {
        const data = await apiCall("/series");
        if (seriesEdited) return;
        stamp.current = data.saved ? data.updatedAt : null;
        if (data.saved) {
          setSeries(data.series);
          saveSeries(owner, data.series);
        } else {
          const local = loadSeries(owner);
          if (local.length) await pushSeries(local); // first time: move what this browser already has to the server
        }
      } catch (e) {
        console.error("Failed to load tournaments:", e);
      }
    })();
  }, [owner]);

  const updateSeries = async (list) => {
    setSeries(list);
    setSeriesEdited(true);
    if (sample) return;
    saveSeries(owner, list);
    const saved = await pushSeries(list);
    if (saved === "clash") {
      alert("Your tournaments and tours were changed on another device, so this change was not saved. The latest list has been loaded. Please make your change again.");
    } else if (!saved) {
      alert("Could not save your tournaments and tours to the server. They are kept on this device and will be saved the next time you change them.");
    }
  };

  // Matches belong to a tournament or tour, so one has to exist first
  const needSeries = () => {
    if (series.length) return false;
    alert("Add a tournament or tour first. Matches are saved under them.");
    setTab("series");
    setAddSignal((n) => n + 1);
    return true;
  };

  // Editing a tournament or tour: matches already entered under it are updated to the new title,
  // sport and short names in the same step. Returns true when the edit can be saved.
  const renameSeries = async (old, next) => {
    const oldTitle = seriesTitle(old);
    const linked = bets.filter((b) => b.tournament === oldTitle);
    if (!linked.length) return true;
    if (old.type !== next.type) {
      alert("A tournament cannot be changed into a tour (or the other way round) after matches are added. Delete the matches first, or add a new one.");
      return false;
    }
    if (old.type === "tournament" && old.format && next.format !== old.format) {
      alert("The match format cannot be changed after matches are added. Delete the matches first, or add a new tournament.");
      return false;
    }
    const map = {};
    old.teams.forEach((t, i) => { if (next.teams[i]) map[t.short] = next.teams[i].short; });
    const used = new Set(linked.flatMap((b) => [...String(b.matchName).split(/\s+vs\s+/i), b.selection]));
    const lost = old.teams.filter((t, i) => !next.teams[i] && used.has(t.short));
    if (lost.length) {
      alert(`${lost.map((t) => t.name).join(", ")} already ${lost.length === 1 ? "has" : "have"} matches, so ${lost.length === 1 ? "it" : "they"} cannot be removed. Delete those matches first.`);
      return false;
    }
    const newTitle = seriesTitle(next);
    const change = (b) => {
      const patch = {};
      if (newTitle !== b.tournament) patch.tournament = newTitle;
      if (next.sport !== b.sport) patch.sport = next.sport;
      const name = String(b.matchName).split(/\s+vs\s+/i).map((t) => map[t] || t).join(" vs ");
      if (name !== b.matchName) patch.matchName = name;
      if (map[b.selection] && map[b.selection] !== b.selection) patch.selection = map[b.selection];
      return patch;
    };
    const todo = linked.map((b) => ({ b, patch: change(b) })).filter((x) => Object.keys(x.patch).length);
    if (!todo.length) return true;
    const matches = new Set(todo.map((x) => getMatchKey(x.b))).size;
    if (!window.confirm(`This will also update ${todo.length} ${todo.length === 1 ? "entry" : "entries"} in ${matches} ${matches === 1 ? "match" : "matches"} to the new names. Continue?`)) return false;
    if (sample) { notSaved(); return false; }
    const done = [];
    try {
      for (const { b, patch } of todo) {
        const res = await apiCall(`/bets/${b.id}`, { method: "PUT", body: JSON.stringify(patch) });
        done.push({ b, res });
        setBets((prev) => prev.map((x) => (x.id === b.id ? res.bet : x)));
      }
      return true;
    } catch (e) {
      // put the entries that were already changed back, so names never end up half old and half new
      for (const { b } of done) {
        try {
          const back = await apiCall(`/bets/${b.id}`, { method: "PUT", body: JSON.stringify({ tournament: b.tournament, sport: b.sport, matchName: b.matchName, selection: b.selection }) });
          setBets((prev) => prev.map((x) => (x.id === b.id ? back.bet : x)));
        } catch (err) { console.error(err); }
      }
      alert(`Could not update the matches (${e.message}). Nothing was changed.`);
      return false;
    }
  };

  // Deleting a tour or tournament also deletes every match entered under it
  const removeSeries = async (s) => {
    const title = seriesTitle(s);
    const doomed = bets.filter((b) => b.tournament === title);
    const matches = new Set(doomed.map(getMatchKey)).size;
    const warning = doomed.length
      ? `Delete ${title}?\n\nThis will also permanently delete its ${matches} match${matches === 1 ? "" : "es"} (${doomed.length} ${doomed.length === 1 ? "entry" : "entries"}) and their profit/loss. This cannot be undone.`
      : `Delete ${title}? It has no matches.`;
    if (!window.confirm(warning)) return;
    if (sample) return notSaved();
    const gone = [];
    try {
      for (const b of doomed) {
        const res = await apiCall(`/bets/${b.id}`, { method: "DELETE" });
        gone.push(b.id);
        onUpdateUser({ walletBalance: res.walletBalance });
      }
    } catch (e) {
      setBets((prev) => prev.filter((b) => !gone.includes(b.id)));
      alert(`Could not delete all matches (${e.message}). The ${s.type} was kept; try again.`);
      return;
    }
    setBets((prev) => prev.filter((b) => !gone.includes(b.id)));
    updateSeries(series.filter((x) => x.id !== s.id));
  };

  const addBet = async (betData) => {
    if (sample) return notSaved();
    setLoading(true);
    try {
      const res = await apiCall("/bets", { method: "POST", body: JSON.stringify(betData) });
      if (res.bets) setBets((prev) => [...res.bets, ...prev]);
      else if (res.bet) setBets((prev) => [res.bet, ...prev]);
      onUpdateUser({ walletBalance: res.walletBalance });
      return true;
    } catch (e) {
      alert(`Failed to add bet: ${e.message}`);
      return false;
    } finally {
      setLoading(false);
    }
  };

  // Ongoing matches live on the account, so they show on every device
  useEffect(() => {
    if (sample) return;
    let alive = true;
    const load = () => fetchOngoing().then((list) => { if (alive) { setOngoing(list); setOngoingError(""); } }).catch(() => { if (alive) setOngoingError("Could not load ongoing matches. Check your connection."); });
    load();
    const id = setInterval(load, 5 * 60 * 1000);
    const tick = setInterval(() => setOngoing((list) => list.filter((m) => new Date(m.expiresAt).getTime() > Date.now())), 60000);
    return () => { alive = false; clearInterval(id); clearInterval(tick); };
  }, [sample]);

  const saveOngoingItem = async (item) => {
    if (sample) { notSaved(); return false; }
    try {
      const saved = await saveOngoing(item);
      setOngoing((list) => (list.some((m) => m.id === saved.id) ? list.map((m) => (m.id === saved.id ? saved : m)) : [saved, ...list]));
      return true;
    } catch (e) {
      alert(`Could not save the match: ${e.message}`);
      return false;
    }
  };

  // index = which entry to delete, or null for all of them
  const removeEntry = async (m, index) => {
    if (index === null) {
      if (window.confirm("Delete all entries of this match?")) await saveOngoingItem({ ...m, calc: null, summary: null });
      return;
    }
    if (!window.confirm(`Delete entry L${index + 1}?`)) return;
    const left = m.calc ? entriesWithout(calcInfoFor(m, series), m.calc, index) : null;
    await saveOngoingItem({ ...m, calc: left ? left.calc : null, summary: left ? left.summary : null });
  };

  const discardOngoing = async (m) => {
    if (sample) return notSaved();
    if (!window.confirm("Discard this match?")) return;
    try {
      await deleteOngoing(m.id);
      setOngoing((list) => list.filter((x) => x.id !== m.id));
    } catch (e) {
      alert(`Could not discard the match: ${e.message}`);
    }
  };

  const updateBet = async (betId, updates) => {
    if (sample) return notSaved();
    try {
      const res = await apiCall(`/bets/${betId}`, { method: "PUT", body: JSON.stringify(updates) });
      setBets((prev) => prev.map((b) => (b.id === betId ? res.bet : b)));
      onUpdateUser({ walletBalance: res.walletBalance });
    } catch (e) {
      alert(`Failed to update bet: ${e.message}`);
    }
  };

  const deleteBet = async (betId) => {
    if (sample) return notSaved();
    try {
      const res = await apiCall(`/bets/${betId}`, { method: "DELETE" });
      setBets((prev) => prev.filter((b) => b.id !== betId));
      onUpdateUser({ walletBalance: res.walletBalance });
    } catch (e) {
      alert(`Failed to delete bet: ${e.message}`);
    }
  };

  const handleDeposit = async (amount) => {
    if (sample) return notSaved();
    try {
      const res = await apiCall("/users/wallet", {
        method: "PUT",
        body: JSON.stringify({ action: "deposit", amount }),
      });
      onUpdateUser({ walletBalance: res.walletBalance });
    } catch (e) {
      alert(`Deposit failed: ${e.message}`);
    }
  };

  const handleWithdraw = async (amount) => {
    if (sample) return notSaved();
    try {
      const res = await apiCall("/users/wallet", {
        method: "PUT",
        body: JSON.stringify({ action: "withdraw", amount }),
      });
      onUpdateUser({ walletBalance: res.walletBalance });
    } catch (e) {
      alert(`Withdrawal failed: ${e.message}`);
    }
  };

  const matchSummaries = useMemo(() => buildMatchSummaries(bets), [bets]);

  const lockedAmount = useMemo(() => {
    return bets
      .filter((b) => b.result === "Pending")
      .reduce((sum, b) => {
        const type = b.betType || b.type || "Back";
        const stake = Number(b.stake || 0);
        const odds = Number(b.odds || 0);

        if (type === "Lay") {
          return sum + Math.max(0, (odds - 1) * stake);
        }

        return sum + stake;
      }, 0) + ongoing.reduce((sum, m) => sum + lockedInvestment(m), 0); // entries of upcoming / ongoing matches
  }, [bets, ongoing]);

  const availableBalance = useMemo(() => {
    return Math.max(0, Number(user.walletBalance || 0) - lockedAmount);
  }, [user.walletBalance, lockedAmount]);

  // Newest first; each tournament filters its own matches
  const filteredMatchSummaries = useMemo(() => [...matchSummaries].sort((x, y) => String(y.date || "").localeCompare(String(x.date || ""))), [matchSummaries]);

  // Matches shown under a tournament or tour card, in the grid or table view
  const matchesFor = (title) => filteredMatchSummaries.filter((m) => m.tournament === title);
  const fullNameOf = (m) => {
    const found = series.find((x) => seriesTitle(x) === m.tournament);
    return found ? fullMatchName(found.teams, m.matchName) : "";
  };

  // Every match across all tournaments and tours (the page has its own date filter)
  const homeMatches = filteredMatchSummaries;
  const allMatchesFor = Object.assign(() => homeMatches, { render: (list) => matchesFor.render(list) });
  const allTeams = series.flatMap((x) => x.teams).filter((t, i, list) => list.findIndex((u) => u.short === t.short) === i);
  const kindOf = (m) => { const found = series.find((x) => seriesTitle(x) === m.tournament); return found ? (found.type === "tour" ? "Tour" : "Tournament") : ""; };
  const homeTitle = ALL_TITLE;

  matchesFor.render = (list) => {
    return (
      <>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(320px,100%),1fr))", gap: "16px" }}>
          {list.map((summary) => (
            <MatchCard key={summary.key} fullName={fullNameOf(summary)} bets={summary.bets} onUpdateBet={updateBet} onDeleteBet={deleteBet} />
          ))}
        </div>
      </>
    );
  };


  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(160deg, #FFFFFF 0%, #FDF8EC 55%, #FAF2DC 100%)", fontFamily: "'Inter', system-ui, -apple-system, 'Segoe UI Emoji', sans-serif", color: "#1B1710" }}>
      <header style={{ borderBottom: "1px solid rgba(27,23,16,0.08)", background: "rgba(255,255,255,0.85)", backdropFilter: "blur(16px)", position: "sticky", top: 0, zIndex: 50 }}>
        <div style={{ maxWidth: "1400px", margin: "0 auto", padding: "14px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "11px" }}>
            <div style={{ width: "38px", height: "38px", borderRadius: "10px", background: "linear-gradient(135deg,#B8860B,#D4AF37)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 20px rgba(184,134,11,0.35)", flexShrink: 0 }}>
              <span style={{ fontFamily: "'Fraunces', serif", fontSize: "19px", fontWeight: "600", color: "#1B1710", lineHeight: 1 }}>V</span>
            </div>
            <div>
              <div style={{ fontFamily: "'Fraunces', serif", fontSize: "18px", fontWeight: "600", color: "#1B1710", letterSpacing: "-0.2px" }}>BetVault</div>
              <div className="hdr-sub" style={{ fontSize: "10px", color: "#B8860B", fontWeight: "700", letterSpacing: "2px" }}>PORTFOLIO TRACKER</div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <button onClick={() => setShowWallet(true)} aria-label="Wallet: manage funds" className="nav-btn" style={{ display: "flex", alignItems: "center", gap: "6px", padding: "9px 10px", borderRadius: "10px", border: "1px solid rgba(184,134,11,0.35)", background: "rgba(184,134,11,0.1)", color: "#8A6508", cursor: "pointer", fontFamily: "inherit" }}>
              <Wallet size={15} />
              <span style={{ fontFamily: "DM Mono,monospace", fontSize: "13px", fontWeight: "700", color: "#1B1710", whiteSpace: "nowrap" }}>{fmt(availableBalance)}</span>
            </button>
            {/* One button for the whole account: profile, password, security questions and log out */}
            <button onClick={() => setShowProfile(true)} aria-label="Account and profile" aria-haspopup="dialog" className="nav-btn" style={{ display: "flex", alignItems: "center", gap: "8px", padding: "6px 10px 6px 6px", borderRadius: "10px", border: "1px solid rgba(27,23,16,0.08)", background: "#FFFFFF", cursor: "pointer", fontFamily: "inherit" }}>
              <div className="hdr-av" style={{ width: "28px", height: "28px", borderRadius: "8px", background: "rgba(184,134,11,0.18)", display: "flex", alignItems: "center", justifyContent: "center", color: "#B8860B" }}>
                <UserCircle2 size={15} />
              </div>
              <span style={{ fontSize: "13px", fontWeight: "600", color: "#4A4234" }}>{user.username}</span>
              <ChevronDown size={14} color="#8A8270" />
            </button>
          </div>
        </div>
      </header>

      {sample && <p style={{ background: "#FFF6E9", borderBottom: "1px solid rgba(214,140,40,0.35)", color: "#8A5A0B", fontSize: "12px", fontWeight: "600", textAlign: "center", padding: "8px 12px" }}>Sample data for trying the app. Nothing here is saved.</p>}

      <main style={{ maxWidth: "1400px", margin: "0 auto", padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
        {viewAll && !matchFocus && (
          <div style={{ width: "100%", maxWidth: "640px", margin: "0 auto" }}>
            <SeriesMatchesPage key={homeTitle} title={homeTitle} kind={kindOf} teams={[]} downloadTeams={allTeams} matchesFor={allMatchesFor} onBack={() => setViewAll(false)} backLabel="Back to Tournaments & Tours" />
          </div>
        )}

        {matchFocus && (
          <div style={{ width: "100%", maxWidth: "640px", margin: "0 auto" }}>
            <SeriesMatchesPage title={matchFocus} kind={(series.find((x) => seriesTitle(x) === matchFocus) || {}).type === "tour" ? "Tour" : "Tournament"} teams={(series.find((x) => seriesTitle(x) === matchFocus) || { teams: [] }).teams} matchesFor={matchesFor} onBack={() => setMatchFocus(null)} />
          </div>
        )}

        {!matchFocus && !viewAll && <div style={{ width: "100%", maxWidth: "420px", margin: "0 auto" }}>
          <CalcToggle value={tab} onChange={setTab} options={[{ key: "matches", label: "Home" }, { key: "series", label: "Tournaments & Tours" }]} />
        </div>}

        {!matchFocus && !viewAll && tab === "series" && (
          <SeriesTab
            series={series}
            onSaveSeries={updateSeries}
            onRemoveSeries={removeSeries}
            onEditSeries={renameSeries}
            addSignal={addSignal}
            matchesFor={matchesFor}
            totalMatches={homeMatches.length}
            onViewAll={() => { setViewAll(true); window.scrollTo(0, 0); }}
            onViewMatches={(title) => { setMatchFocus(title); window.scrollTo(0, 0); }}
          />
        )}


        {!matchFocus && !viewAll && tab === "matches" && (
          <>
            <StatsCards bets={bets} statsFilters={statsFilters} onStatsFilterChange={setStatsFilters} />
            <OngoingSection
              items={ongoing}
              error={ongoingError}
              onEntries={setCalcFor}
              onEdit={setOngoingForm}
              onResult={setResultFor}
              onDiscard={discardOngoing}
              onRemoveEntry={removeEntry}
            />
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <p style={{ ...S.label, marginBottom: 0 }}>QUICK ACTIONS</p>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <button onClick={() => needSeries() || setOngoingForm("new")} className="action-btn" style={{ ...tile, ...tileGold }}><Plus size={18} />Add Match</button>
                <button onClick={() => { setTab("series"); setAddSignal((n) => n + 1); }} className="nav-btn" style={{ ...tile, ...tileSoft }}><Trophy size={18} />Add Tournament / Tour</button>
                <button onClick={() => (sample ? notSaved() : setShowScan(true))} className="nav-btn" style={{ ...tile, gridColumn: "1 / -1", flexDirection: "row", justifyContent: "flex-start", gap: "14px", minHeight: "64px", padding: "12px 16px", textAlign: "left", color: "#1B1710" }}>
                  <span style={{ width: "42px", height: "42px", borderRadius: "12px", background: "rgba(184,134,11,0.12)", color: "#8A6508", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ImagePlus size={22} /></span>
                  <span style={{ fontSize: "15px", fontWeight: "700" }}>Add Matches using Picture</span>
                  <ChevronRight size={18} style={{ marginLeft: "auto", color: "#B8860B", flexShrink: 0 }} />
                </button>
                <button onClick={() => (sample ? notSaved() : setShowSeriesScan(true))} className="nav-btn" style={{ ...tile, gridColumn: "1 / -1", flexDirection: "row", justifyContent: "flex-start", gap: "14px", minHeight: "64px", padding: "12px 16px", textAlign: "left", color: "#1B1710" }}>
                  <span style={{ width: "42px", height: "42px", borderRadius: "12px", background: "rgba(184,134,11,0.12)", color: "#8A6508", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Trophy size={22} /></span>
                  <span style={{ fontSize: "15px", fontWeight: "700" }}>Add Tour / Tournament using Picture</span>
                  <ChevronRight size={18} style={{ marginLeft: "auto", color: "#B8860B", flexShrink: 0 }} />
                </button>
                <button onClick={() => setShowCalculator(true)} className="nav-btn" style={{ ...tile, gridColumn: "1 / -1", flexDirection: "row", justifyContent: "flex-start", gap: "14px", minHeight: "64px", padding: "12px 16px", textAlign: "left", color: "#1B1710" }}>
                  <span style={{ width: "42px", height: "42px", borderRadius: "12px", background: "rgba(184,134,11,0.12)", color: "#8A6508", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Calculator size={22} /></span>
                  <span style={{ fontSize: "15px", fontWeight: "700" }}>Trading Calculator</span>
                  <ChevronRight size={18} style={{ marginLeft: "auto", color: "#B8860B", flexShrink: 0 }} />
                </button>
              </div>
              <p style={{ fontSize: "12px", color: "#8A8270", textAlign: "center", marginTop: "4px" }}>Open a tournament or tour in the Tournaments & Tours tab to view its matches.</p>
            </div>
          </>
        )}
      </main>

      {showProfile && <ProfileModal user={user} onClose={() => setShowProfile(false)} onLogout={onLogout} onPasswordChanged={onPasswordChanged} />}
      {showWallet && <WalletModal balance={user.walletBalance} lockedAmount={lockedAmount} onDeposit={handleDeposit} onWithdraw={handleWithdraw} onClose={() => setShowWallet(false)} />}
      {showCalculator && <TradingCalculatorModal onClose={() => setShowCalculator(false)} />}
      {calcFor && (
        <TradingCalculatorModal
          key={calcFor.id}
          onClose={() => setCalcFor(null)}
          ongoing={{ info: calcInfoFor(calcFor, series), init: calcFor.calc, onSave: (calc, summary) => saveOngoingItem({ ...calcFor, calc, summary }).then((ok) => { if (ok) setCalcFor((cur) => (cur ? { ...cur, calc, summary } : cur)); return ok; }) }}
        />
      )}
      {showSeriesScan && <ImageSeriesModal series={series} onSaveSeries={updateSeries} onClose={() => setShowSeriesScan(false)} />}
      {showScan && <ImageMatchesModal series={series} ongoing={ongoing} onSaveSeries={updateSeries} onSaveItem={saveOngoingItem} onClose={() => setShowScan(false)} />}
      {ongoingForm && (
        <OngoingModal initial={ongoingForm === "new" ? null : ongoingForm} series={series} onSaveSeries={updateSeries} bets={bets} onSave={saveOngoingItem} onAddBet={addBet} onClose={() => setOngoingForm(null)} />
      )}
      {resultFor && (
        <ResultSheet item={resultFor} onClose={() => setResultFor(null)} onSave={async (bet) => {
          const ok = await addBet(bet);
          if (!ok) return false;
          try { await deleteOngoing(resultFor.id); } catch { /* it leaves the list by itself when it expires */ }
          setOngoing((list) => list.filter((m) => m.id !== resultFor.id));
          return true;
        }} />
      )}
      {loading && <div style={{ position: "fixed", right: 20, bottom: 20, background: "rgba(27, 20, 10, 0.85)", color: "#1B1710", padding: "8px 12px", borderRadius: 8 }}>Saving...</div>}
    </div>
  );
}


export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState(""); // server unreachable at start: keep the login and offer a retry
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const onEnded = () => {
      setUser(null);
      setNotice("Your session ended. Please sign in again.");
    };
    window.addEventListener("betvault-session-ended", onEnded);
    return () => window.removeEventListener("betvault-session-ended", onEnded);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("betvault_token");
    if (token) {
      setLoading(true);
      setLoadError("");
      apiCall("/users/me")
        .then(setUser)
        .catch((e) => {
          // Only a refused token ends the login. A sleeping server or a bad connection must not sign people out.
          if (e.status === 401) localStorage.removeItem("betvault_token");
          else setLoadError(e.message);
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [attempt]);

  const handleLogin = (userData, token) => {
    localStorage.setItem("betvault_token", token);
    setNotice("");
    setUser(userData);
  };

  const handleLogout = () => {
    localStorage.removeItem("betvault_token");
    setUser(null);
  };

  // Password changed (or account locked): every device is signed out, so return to the sign-in screen
  const handlePasswordChanged = (message) => {
    localStorage.removeItem("betvault_token");
    setUser(null);
    setNotice(message);
  };

  const updateUser = (updates) => {
    setUser((prev) => ({ ...prev, ...updates }));
  };

  if (loading) {
    return <div style={{ minHeight: "100vh", background: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", color: "#1B1710" }}>Loading...</div>;
  }

  if (loadError) {
    return (
      <div style={{ minHeight: "100vh", background: "#FFFFFF", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "14px", padding: "24px", textAlign: "center", color: "#1B1710" }}>
        <div style={{ fontWeight: "700" }}>Could not load your account</div>
        <div style={{ fontSize: "13px", color: "#8A8270", maxWidth: "320px" }}>{loadError}</div>
        <button onClick={() => setAttempt((n) => n + 1)} style={{ padding: "11px 22px", borderRadius: "10px", border: "none", background: "linear-gradient(135deg,#B8860B,#D4AF37)", color: "#1B1710", fontWeight: "700", cursor: "pointer" }}>
          Try again
        </button>
      </div>
    );
  }

  if (!user) return <AuthPage onLogin={handleLogin} notice={notice} />;
  return <Dashboard user={user} onUpdateUser={updateUser} onLogout={handleLogout} onPasswordChanged={handlePasswordChanged} />;
}
