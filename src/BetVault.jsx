import { useState, useMemo, useEffect } from "react";
import {
  Plus,
  LogOut,
  Eye,
  EyeOff,
  Search,
  Target,
  X,
  LayoutGrid,
  AlignJustify,
  Activity,
  Wallet,
  SlidersHorizontal,
  Mail,
  Lock,
  BarChart2,
  AtSign,
  AlertCircle,
  ChevronDown,
  RotateCcw,
  Minus,
  UserCircle2,
  Flame,
  Calculator,
  Info,
  Share2,
  Download,
  LogIn,
  UserPlus,
} from "lucide-react";
import { tradeFromInvestment, investmentForProfit, exitOddsForProfit, safeExitOdds, backOddsFromOpposite, averageBackOdds, layeredProfit, LIMITS, oddsError, amountError, targetError, marginError, cashoutError, layeredLevels } from "./tradingMath.js";
import { shareResultImage, canShareImage } from "./shareImage.js";

const SPORT_ICONS = {
  Cricket: "🏏",
};

const fmt = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(n || 0));

const fmtD = (d) => {
  if (!d) return "—";
  const dt = new Date(`${d}T00:00:00`);
  return Number.isNaN(dt.getTime())
    ? "—"
    : dt.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
};

const pl = (n) => `${Number(n) > 0 ? "+" : ""}${fmt(Number(n || 0))}`;

const RC = {
  Win: {
    cls: "#1F7A4D",
    bg: "rgba(31,122,77,0.08)",
    border: "rgba(31,122,77,0.25)",
    badge: "rgba(31,122,77,0.15)",
    lbdr: "#1F7A4D",
  },
  Loss: {
    cls: "#9B2C2C",
    bg: "rgba(155,44,44,0.08)",
    border: "rgba(155,44,44,0.25)",
    badge: "rgba(155,44,44,0.15)",
    lbdr: "#9B2C2C",
  },
  Void: {
    cls: "#8A8270",
    bg: "rgba(138,130,112,0.06)",
    border: "rgba(138,130,112,0.2)",
    badge: "rgba(138,130,112,0.12)",
    lbdr: "#8A8270",
  },
  Pending: {
    cls: "#B5720E",
    bg: "rgba(181,114,14,0.08)",
    border: "rgba(181,114,14,0.25)",
    badge: "rgba(181,114,14,0.15)",
    lbdr: "#B5720E",
  },
};

const S = {
  card: {
    background: "linear-gradient(120deg, #FFFFFF, #FFFCF3)",
    border: "1px solid rgba(184, 134, 11, 0.28)",
    borderRadius: "14px",
    boxShadow: "0 20px 40px rgba(120, 90, 20, 0.12)",
  },
  input: {
    width: "100%",
    padding: "10px 14px",
    background: "rgba(250, 247, 240, 0.92)",
    border: "1px solid rgba(184, 134, 11, 0.35)",
    borderRadius: "9px",
    color: "#1B1710",
    fontSize: "14px",
    outline: "none",
    boxSizing: "border-box",
    fontFamily: "inherit",
    transition: "border-color 0.2s ease, box-shadow 0.2s ease",
  },
  label: {
    fontSize: "11px",
    fontWeight: "700",
    color: "#8A7F63",
    letterSpacing: "0.8px",
    marginBottom: "6px",
    display: "block",
  },
  btn: {
    padding: "10px 18px",
    borderRadius: "8px",
    border: "1px solid rgba(27, 23, 16, 0.14)",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: "700",
    transition: "all 0.2s ease",
    fontFamily: "inherit",
    background: "rgba(184, 134, 11, 0.08)",
    color: "#1B1710",
  },
};

const getMatchKey = (bet) => [bet?.sport || "", bet?.tournament || "", bet?.matchNo || "", bet?.matchName || ""].join("||");

const buildMatchSummaries = (bets = []) => {
  const groups = {};

  bets.forEach((bet) => {
    const key = getMatchKey(bet);
    if (!groups[key]) groups[key] = [];
    groups[key].push(bet);
  });

  return Object.entries(groups).map(([key, matchBets]) => {
    const bet0 = matchBets[0] || {};
    const totalStake = matchBets.reduce((sum, b) => sum + Number(b.stake || 0), 0);
    const netPL = matchBets.reduce((sum, b) => sum + Number(b.profitLoss || 0), 0);
    const anyPending = matchBets.some((b) => b.result === "Pending");
    const result = anyPending ? "Pending" : netPL > 0 ? "Win" : netPL < 0 ? "Loss" : "Void";
    const latestDate = matchBets
      .map((b) => b.date || "")
      .sort()
      .slice(-1)[0] || "";

    return {
      key,
      bets: matchBets,
      sport: bet0.sport || "",
      tournament: bet0.tournament || "",
      matchNo: bet0.matchNo || "",
      matchName: bet0.matchName || "",
      date: latestDate,
      result,
      totalStake,
      netPL,
      betCount: matchBets.length,
    };
  });
};

const DEFAULT_FILTERS = {
  search: "",
  sport: "all",
  tournament: "all",
  result: "all",
  dateFrom: "",
  dateTo: "",
  oddsMin: "",
  oddsMax: "",
  stakeMin: "",
  stakeMax: "",
  betType: "all",
  sortBy: "date",
  sortDir: "desc",
};
function AuthPage({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [f, setF] = useState({ username: "", email: "", password: "", confirm: "" });
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);

  const field = (key, val) => setF((p) => ({ ...p, [key]: val }));

  const handleLogin = async () => {
    if (!f.username || !f.password) {
      setErr("Username and password required");
      return;
    }
    setLoading(true);
    setErr("");
    try {
      const res = await apiCall("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: f.username, password: f.password }),
      });
      onLogin(res.user, res.token);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async () => {
    if (!f.username || !f.email || !f.password) {
      setErr("All fields are required");
      return;
    }
    if (f.password !== f.confirm) {
      setErr("Passwords don't match");
      return;
    }
    if (f.password.length < 4) {
      setErr("Password must be at least 4 characters");
      return;
    }
    setLoading(true);
    setErr("");
    try {
      const res = await apiCall("/auth/signup", {
        method: "POST",
        body: JSON.stringify({
          username: f.username,
          email: f.email,
          password: f.password,
        }),
      });
      onLogin(res.user, res.token);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  const sw = (m) => {
    setMode(m);
    setErr("");
    setF({ username: "", email: "", password: "", confirm: "" });
  };

  const onKey = (e) => {
    if (e.key === "Enter" && !loading) {
      mode === "login" ? handleLogin() : handleSignup();
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#FFFFFF",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "'Inter', system-ui, -apple-system, 'Segoe UI Emoji', sans-serif",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600;700;800&family=DM+Mono:wght@400;500&display=swap');
        *{box-sizing:border-box;margin:0;padding:0;}
        input::placeholder{color:#A69C87;}
        input[type=number]::-webkit-inner-spin-button,input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;}
        ::-webkit-scrollbar{width:6px;height:6px;}
        ::-webkit-scrollbar-track{background:transparent;}
        ::-webkit-scrollbar-thumb{background:rgba(184,134,11,0.3);border-radius:3px;}
        .bet-card:hover{transform:translateY(-2px);box-shadow:0 8px 30px rgba(120, 90, 20, 0.10)!important;}
        .bet-card{transition:all 0.2s ease;}
        .stat-card{transition:all 0.2s ease;}
        .stat-card:hover{border-color:rgba(184,134,11,0.35)!important;}
        .fil-tag:hover{background:rgba(184,134,11,0.2)!important;}
        .nav-btn:hover{background:rgba(27,23,16,0.06)!important;}
        .action-btn:hover{opacity:0.85!important;}
        input[type=date]::-webkit-calendar-picker-indicator{filter:invert(0.5);}
        select{background-color:#FFFDF6!important;color:#1B1710!important;appearance:none!important;}
        select:focus{border-color:rgba(184,134,11,0.8)!important;outline:none!important;}
        select option{background:#FFFDF6;color:#1B1710;padding:10px 12px;font-size:14px;font-weight:500;}
        select option:checked{background:rgba(184,134,11,0.7)!important;color:#1B1710!important;font-weight:600!important;}
      `}</style>

      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage:
            "linear-gradient(rgba(184,134,11,0.04) 1px,transparent 1px),linear-gradient(90deg,rgba(184,134,11,0.04) 1px,transparent 1px)",
          backgroundSize: "44px 44px",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: "15%",
          left: "50%",
          transform: "translateX(-50%)",
          width: "700px",
          height: "500px",
          background: "radial-gradient(ellipse,rgba(184,134,11,0.1) 0%,transparent 65%)",
          pointerEvents: "none",
        }}
      />

      <div style={{ width: "100%", maxWidth: "420px", position: "relative", zIndex: 1, padding: "20px" }}>
        <div style={{ textAlign: "center", marginBottom: "28px" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: "12px", marginBottom: "6px" }}>
            <div
              style={{
                width: "46px",
                height: "46px",
                borderRadius: "13px",
                background: "linear-gradient(135deg,#B8860B,#D4AF37)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 0 28px rgba(184,134,11,0.45)",
              }}
            >
              <span style={{ fontFamily: "'Fraunces', serif", fontSize: "23px", fontWeight: "600", color: "#1B1710", lineHeight: 1 }}>V</span>
            </div>
            <div style={{ textAlign: "left" }}>
              <div style={{ fontFamily: "'Fraunces', serif", fontSize: "23px", fontWeight: "600", color: "#1B1710", letterSpacing: "-0.3px" }}>BetVault</div>
              <div style={{ fontSize: "10px", color: "#B8860B", fontWeight: "700", letterSpacing: "2.5px" }}>
                PORTFOLIO TRACKER
              </div>
            </div>
          </div>
        </div>

        <div
          style={{
            ...S.card,
            padding: "28px",
            boxShadow: "0 30px 60px rgba(120, 90, 20, 0.14),inset 0 1px 0 rgba(27,23,16,0.04)",
          }}
        >
          <div
            style={{
              display: "flex",
              background: "rgba(27,23,16,0.03)",
              borderRadius: "10px",
              padding: "4px",
              marginBottom: "24px",
              border: "1px solid rgba(27,23,16,0.05)",
            }}
          >
            {["login", "signup"].map((m) => (
              <button
                key={m}
                onClick={() => sw(m)}
                style={{
                  flex: 1,
                  padding: "9px",
                  borderRadius: "7px",
                  border: "none",
                  cursor: "pointer",
                  fontSize: "13px",
                  fontWeight: "700",
                  transition: "all 0.2s",
                  fontFamily: "inherit",
                  background: mode === m ? "linear-gradient(135deg,#B8860B,#D4AF37)" : "transparent",
                  color: mode === m ? "#1B1710" : "#8A8270",
                  boxShadow: mode === m ? "0 2px 12px rgba(184,134,11,0.4)" : "none",
                }}
              >
                {m === "login" ? "Sign In" : "Sign Up"}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div>
              <label style={S.label}>USERNAME</label>
              <div style={{ position: "relative" }}>
                <AtSign size={14} color="#B8860B" style={{ position: "absolute", left: "11px", top: "50%", transform: "translateY(-50%)" }} />
                <input
                  value={f.username}
                  onChange={(e) => field("username", e.target.value)}
                  placeholder="your_username"
                  style={{ ...S.input, paddingLeft: "34px" }}
                  onKeyDown={onKey}
                />
              </div>
            </div>

            {mode === "signup" && (
              <div>
                <label style={S.label}>EMAIL</label>
                <div style={{ position: "relative" }}>
                  <Mail size={14} color="#B8860B" style={{ position: "absolute", left: "11px", top: "50%", transform: "translateY(-50%)" }} />
                  <input
                    type="email"
                    value={f.email}
                    onChange={(e) => field("email", e.target.value)}
                    placeholder="you@example.com"
                    style={{ ...S.input, paddingLeft: "34px" }}
                  />
                </div>
              </div>
            )}

            <div>
              <label style={S.label}>PASSWORD</label>
              <div style={{ position: "relative" }}>
                <Lock size={14} color="#B8860B" style={{ position: "absolute", left: "11px", top: "50%", transform: "translateY(-50%)" }} />
                <input
                  type={showPw ? "text" : "password"}
                  value={f.password}
                  onChange={(e) => field("password", e.target.value)}
                  placeholder="••••••••"
                  style={{ ...S.input, paddingLeft: "34px", paddingRight: "38px" }}
                  onKeyDown={onKey}
                />
                <button
                  onClick={() => setShowPw(!showPw)}
                  style={{
                    position: "absolute",
                    right: "11px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    color: "#8A8270",
                    padding: 0,
                  }}
                >
                  {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            {mode === "signup" && (
              <div>
                <label style={S.label}>CONFIRM PASSWORD</label>
                <div style={{ position: "relative" }}>
                  <Lock size={14} color="#B8860B" style={{ position: "absolute", left: "11px", top: "50%", transform: "translateY(-50%)" }} />
                  <input
                    type={showPw ? "text" : "password"}
                    value={f.confirm}
                    onChange={(e) => field("confirm", e.target.value)}
                    placeholder="••••••••"
                    style={{ ...S.input, paddingLeft: "34px" }}
                    onKeyDown={onKey}
                  />
                </div>
              </div>
            )}

            {err && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "9px 12px",
                  background: "rgba(155,44,44,0.09)",
                  border: "1px solid rgba(155,44,44,0.25)",
                  borderRadius: "8px",
                }}
              >
                <AlertCircle size={13} color="#B23B3B" style={{ flexShrink: 0 }} />
                <span style={{ fontSize: "13px", color: "#B23B3B" }}>{err}</span>
              </div>
            )}

            <button
              onClick={mode === "login" ? handleLogin : handleSignup}
              className="action-btn"
              disabled={loading}
              style={{
                ...S.btn,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                padding: "13px",
                background: "linear-gradient(135deg,#B8860B,#D4AF37)",
                color: "#1B1710",
                boxShadow: "0 4px 20px rgba(184,134,11,0.4)",
                fontSize: "15px",
                fontWeight: "700",
                width: "100%",
                marginTop: "4px",
                opacity: loading ? 0.7 : 1,
                cursor: loading ? "not-allowed" : "pointer",
              }}
            >
              {loading ? (
                "Please wait..."
              ) : mode === "login" ? (
                <>
                  <LogIn size={16} />
                  Sign In
                </>
              ) : (
                <>
                  <UserPlus size={16} />
                  Create Account
                </>
              )}
            </button>

            {mode === "login" && (
              <div style={{ textAlign: "center", fontSize: "12px", color: "#A69C87", paddingTop: "4px" }}>
                Try demo accounts:{" "}
                <span style={{ color: "#D4AF37", cursor: "pointer" }} onClick={() => setF({ username: "het", email: "", password: "het123", confirm: "" })}>
                  het
                </span>
                {" • "}
                <span style={{ color: "#D4AF37", cursor: "pointer" }} onClick={() => setF({ username: "demo", email: "", password: "demo123", confirm: "" })}>
                  demo
                </span>
              </div>
            )}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "center", marginTop: "18px" }}>
          <button
            type="button"
            onClick={() => setShowCalculator(true)}
            className="action-btn"
            style={{ display: "inline-flex", alignItems: "center", gap: "10px", padding: "6px 18px 6px 6px", borderRadius: "999px", border: "1px solid rgba(184,134,11,0.28)", background: "#FFFFFF", boxShadow: "0 6px 18px rgba(120,90,20,0.10)", color: "#3A3323", cursor: "pointer", fontSize: "13px", fontWeight: "600", fontFamily: "inherit" }}
          >
            <span style={{ width: "28px", height: "28px", borderRadius: "50%", background: "linear-gradient(135deg,#B8860B,#D4AF37)", color: "#1B1710", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Calculator size={14} />
            </span>
            Trading Calculator
          </button>
        </div>
      </div>

      {showCalculator && <TradingCalculatorModal onClose={() => setShowCalculator(false)} />}
    </div>
  );
}

function AddBetModal({ onAdd, onClose, tournaments, onAddTournament, customSports, onAddSport, availableBalance, lockedAmount, totalWalletBalance }) {
  const [match, setMatch] = useState({ sport: "", tournament: "", teamA: "", teamB: "", matchNo: "", remark: "" });
  const [bets, setBets] = useState([{ type: "Back", selection: "", odds: "", stake: "", remark: "", learningRemark: "" }]);
  const [showAddTournament, setShowAddTournament] = useState(false);
  const [showAddSportModal, setShowAddSportModal] = useState(false);
  const [newTournament, setNewTournament] = useState("");
  const [newSport, setNewSport] = useState({ name: "", emoji: "" });
  const [err, setErr] = useState("");

  const getAllSports = useMemo(() => ({ ...SPORT_ICONS, ...customSports }), [customSports]);
  const sportsList = Object.keys(getAllSports);

  const fieldMatch = (k, v) => setMatch((p) => ({ ...p, [k]: v }));
  const addBet = () => setBets((p) => [...p, { type: "Back", selection: "", odds: "", stake: "", remark: "", learningRemark: "" }]);
  const updateBet = (i, k, v) => setBets((p) => p.map((b, j) => (j === i ? { ...b, [k]: v } : b)));
  const removeBet = (i) => setBets((p) => p.filter((_, j) => j !== i));

  const teams = [match.teamA, match.teamB].filter(Boolean);

  const applyWalletPercentage = (i, percent) => {
    const currentWallet = Number(availableBalance || 0);
    const stake = Math.max(1, Math.floor((currentWallet * percent) / 100));
    updateBet(i, "stake", String(stake));
  };

  const handleStakeInput = (i, value) => {
    updateBet(i, "stake", value);
  };

  const handleAddTournament = () => {
    if (newTournament && !tournaments.includes(newTournament)) {
      // Don't mutate the prop array — save to localStorage and notify parent
      const updated = [...tournaments, newTournament];
      localStorage.setItem("customTournaments", JSON.stringify(updated));
      onAddTournament(updated);
      fieldMatch("tournament", newTournament);
      setNewTournament("");
      setShowAddTournament(false);
    }
  };

  const handleAddSport = () => {
    if (newSport.name && newSport.emoji && !getAllSports[newSport.name]) {
      const updated = { ...customSports, [newSport.name]: newSport.emoji };
      localStorage.setItem("customSports", JSON.stringify(updated));
      onAddSport(updated);
      fieldMatch("sport", newSport.name);
      setNewSport({ name: "", emoji: "" });
      setShowAddSportModal(false);
    }
  };

  const handleSubmit = () => {
    if (!match.sport || !match.tournament || !match.teamA || !match.teamB || !match.matchNo) {
      setErr("Fill all match details first.");
      return;
    }
    if (bets.length === 0) {
      setErr("Add at least one bet.");
      return;
    }

    for (let i = 0; i < bets.length; i += 1) {
      const b = bets[i];
      if (!b.selection) {
        setErr(`Bet #${i + 1}: Select a team`);
        return;
      }
      if (!b.odds || Number.isNaN(parseFloat(b.odds))) {
        setErr(`Bet #${i + 1}: Enter valid odds`);
        return;
      }
      if (!b.stake || Number.isNaN(parseFloat(b.stake))) {
        setErr(`Bet #${i + 1}: Enter valid stake`);
        return;
      }
    }

    onAdd({
      sport: match.sport,
      tournament: match.tournament,
      matchName: `${match.teamA} vs ${match.teamB}`,
      matchNo: match.matchNo,
      matchRemark: match.remark || "",
      bets: bets.map((b) => ({ ...b, odds: parseFloat(b.odds), stake: parseFloat(b.stake) })),
    });
    onClose();
  };

  const inputStyle = { ...S.input };
  const selStyle = {
    width: "100%",
    padding: "10px 12px",
    background: "#FFFDF6",
    border: "1.5px solid rgba(184,134,11,0.6)",
    borderRadius: "9px",
    color: "#1B1710",
    fontSize: "14px",
    fontWeight: "600",
    fontFamily: "inherit",
    cursor: "pointer",
    appearance: "none",
    outline: "none",
    boxSizing: "border-box",
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(27, 20, 10, 0.55)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "20px" }}>
      <div style={{ ...S.card, width: "100%", maxWidth: "600px", padding: "28px", boxShadow: "0 30px 60px rgba(120, 90, 20, 0.14)", maxHeight: "80vh", overflow: "auto" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "24px" }}>
          <div>
            <h2 style={{ fontSize: "18px", fontWeight: "800", color: "#1B1710", letterSpacing: "-0.3px" }}>Add Match & Bets</h2>
            <p style={{ fontSize: "12px", color: "#A69C87", marginTop: "2px" }}>Enter match details and place multiple bets</p>
          </div>
          <button onClick={onClose} style={{ background: "rgba(27,23,16,0.05)", border: "1px solid rgba(27,23,16,0.07)", borderRadius: "8px", padding: "7px", cursor: "pointer", color: "#6B6252", display: "flex" }}>
            <X size={15} />
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ ...S.card, padding: "16px", background: "rgba(27,23,16,0.02)" }}>
            <h3 style={{ fontSize: "14px", fontWeight: "700", color: "#6B6252", marginBottom: "12px" }}>Match Details</h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
              <div>
                <label style={S.label}>SPORT</label>
                <div style={{ display: "flex", gap: "8px" }}>
                  <div style={{ position: "relative", flex: 1 }}>
                    <select value={match.sport} onChange={(e) => fieldMatch("sport", e.target.value)} style={selStyle}>
                      <option value="">Select sport</option>
                      {sportsList.map((s) => (
                        <option key={s} value={s}>
                          {getAllSports[s]} {s}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={13} color="#8A8270" style={{ position: "absolute", right: "11px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
                  </div>
                  <button onClick={() => setShowAddSportModal(true)} style={{ ...S.btn, padding: "10px", background: "rgba(184,134,11,0.2)", color: "#D4AF37", border: "1px solid rgba(184,134,11,0.3)" }}>
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              <div>
                <label style={S.label}>TOURNAMENT</label>
                <div style={{ display: "flex", gap: "8px" }}>
                  <div style={{ position: "relative", flex: 1 }}>
                    <select value={match.tournament} onChange={(e) => fieldMatch("tournament", e.target.value)} style={selStyle}>
                      <option value="">Select tournament</option>
                      {tournaments.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={13} color="#8A8270" style={{ position: "absolute", right: "11px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
                  </div>
                  <button onClick={() => setShowAddTournament(true)} style={{ ...S.btn, padding: "10px", background: "rgba(184,134,11,0.2)", color: "#D4AF37", border: "1px solid rgba(184,134,11,0.3)" }}>
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              <div>
                <label style={S.label}>TEAM A</label>
                <input value={match.teamA} onChange={(e) => fieldMatch("teamA", e.target.value)} placeholder="Team A" style={inputStyle} />
              </div>

              <div>
                <label style={S.label}>TEAM B</label>
                <input value={match.teamB} onChange={(e) => fieldMatch("teamB", e.target.value)} placeholder="Team B" style={inputStyle} />
              </div>

              <div style={{ gridColumn: "1/-1" }}>
                <label style={S.label}>MATCH NAME</label>
                <input value={match.teamA && match.teamB ? `${match.teamA} vs ${match.teamB}` : ""} readOnly placeholder="Team A vs Team B" style={{ ...S.input, background: "rgba(27,23,16,0.05)" }} />
              </div>

              <div>
                <label style={S.label}>MATCH NO.</label>
                <input value={match.matchNo} onChange={(e) => fieldMatch("matchNo", e.target.value)} placeholder="M1, GW22..." style={inputStyle} />
              </div>

              <div style={{ gridColumn: "1/-1" }}>
                <label style={S.label}>MATCH REMARK (OPTIONAL)</label>
                <textarea value={match.remark} onChange={(e) => fieldMatch("remark", e.target.value)} placeholder="e.g. Strong team form, consider injury status..." style={{ ...S.input, resize: "vertical", minHeight: "50px", fontFamily: "'Inter', system-ui" }} />
              </div>
            </div>
          </div>

          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
              <h3 style={{ fontSize: "14px", fontWeight: "700", color: "#6B6252" }}>Bets ({bets.length})</h3>
              <button
                onClick={addBet}
                disabled={!match.teamA || !match.teamB}
                title={!match.teamA || !match.teamB ? "Fill team names first" : ""}
                style={{
                  ...S.btn,
                  padding: "6px 12px",
                  background: !match.teamA || !match.teamB ? "rgba(184,134,11,0.1)" : "rgba(184,134,11,0.2)",
                  color: !match.teamA || !match.teamB ? "#8A8270" : "#D4AF37",
                  border: `1px solid ${!match.teamA || !match.teamB ? "rgba(184,134,11,0.15)" : "rgba(184,134,11,0.3)"}`,
                  fontSize: "12px",
                  cursor: !match.teamA || !match.teamB ? "not-allowed" : "pointer",
                }}
              >
                <Plus size={12} /> Add Bet
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {bets.map((bet, i) => (
                <div key={i} style={{ ...S.card, padding: "16px", background: "rgba(27,23,16,0.02)" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
                    <span style={{ fontSize: "13px", fontWeight: "600", color: "#6B6252" }}>Bet #{i + 1}</span>
                    {bets.length > 1 && (
                      <button onClick={() => removeBet(i)} style={{ background: "rgba(155,44,44,0.2)", border: "1px solid rgba(155,44,44,0.3)", borderRadius: "6px", padding: "4px", cursor: "pointer", color: "#9B2C2C" }}>
                        <Minus size={12} />
                      </button>
                    )}
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "10px" }}>
                    <div>
                      <label style={{ ...S.label, fontSize: "10px" }}>TYPE</label>
                      <div style={{ position: "relative" }}>
                        <select value={bet.type} onChange={(e) => updateBet(i, "type", e.target.value)} style={selStyle}>
                          <option value="Back">Back</option>
                          <option value="Lay">Lay</option>
                        </select>
                        <ChevronDown size={11} color="#8A8270" style={{ position: "absolute", right: "8px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
                      </div>
                    </div>

                    <div>
                      <label style={{ ...S.label, fontSize: "10px" }}>SELECTION</label>
                      <div style={{ position: "relative" }}>
                        <select value={bet.selection} onChange={(e) => updateBet(i, "selection", e.target.value)} disabled={teams.length === 0} style={{ ...selStyle, opacity: teams.length === 0 ? 0.5 : 1, cursor: teams.length === 0 ? "not-allowed" : "pointer" }}>
                          <option value="">{teams.length === 0 ? "Enter team names first" : "Select team"}</option>
                          {teams.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        <ChevronDown size={11} color="#8A8270" style={{ position: "absolute", right: "8px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
                      </div>
                    </div>

                    <div>
                      <label style={{ ...S.label, fontSize: "10px" }}>ODDS</label>
                      <input type="number" step="0.01" min="1" value={bet.odds} onChange={(e) => updateBet(i, "odds", e.target.value)} placeholder="1.85" style={inputStyle} />
                    </div>

                    <div>
                      <label style={{ ...S.label, fontSize: "10px" }}>STAKE (₹)</label>
                      <input
                        type="number"
                        min="1"
                        max={Math.floor(Number(availableBalance || 0))}
                        value={bet.stake}
                        onChange={(e) => handleStakeInput(i, e.target.value)}
                        placeholder="1000"
                        style={inputStyle}
                      />

                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "6px" }}>
                        {[1, 2, 5, 10].map((percent) => (
                          <button
                            key={percent}
                            type="button"
                            onClick={() => applyWalletPercentage(i, percent)}
                            style={{
                              padding: "4px 8px",
                              borderRadius: "6px",
                              border: "1px solid rgba(184,134,11,0.25)",
                              background: "rgba(184,134,11,0.12)",
                              color: "#D4AF37",
                              fontSize: "11px",
                              fontWeight: "600",
                              cursor: "pointer",
                              fontFamily: "inherit",
                            }}
                          >
                            {percent}%
                          </button>
                        ))}
                      </div>

                      <div style={{ fontSize: "10px", color: "#8A8270", marginTop: "4px" }}>
                        Total wallet: {fmt(totalWalletBalance || 0)}
                      </div>
                      <div style={{ fontSize: "10px", color: "#B5720E", marginTop: "2px" }}>
                        Locked amount: {fmt(lockedAmount || 0)}
                      </div>
                      <div style={{ fontSize: "10px", color: "#1F7A4D", marginTop: "2px" }}>
                        Available balance: {fmt(availableBalance || 0)}
                      </div>
                    </div>
                  </div>

                  <div style={{ marginTop: "10px" }}>
                    <label style={{ ...S.label, fontSize: "10px" }}>REMARK (OPTIONAL)</label>
                    <textarea value={bet.remark} onChange={(e) => updateBet(i, "remark", e.target.value)} placeholder="e.g. Good odds, high confidence..." style={{ ...S.input, resize: "vertical", minHeight: "35px", fontSize: "12px", fontFamily: "'Inter', system-ui" }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {err && <p style={{ color: "#B23B3B", fontSize: "13px", marginBottom: "10px" }}>{err}</p>}
          <button onClick={handleSubmit} className="action-btn" style={{ ...S.btn, background: "linear-gradient(135deg,#B8860B,#D4AF37)", color: "#1B1710", boxShadow: "0 4px 16px rgba(184,134,11,0.35)", padding: "12px", fontSize: "14px" }}>
            + Save Match & Bets
          </button>
        </div>

        {showAddSportModal && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(27, 20, 10, 0.55)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1100, padding: "20px" }}>
            <div style={{ ...S.card, width: "100%", maxWidth: "350px", padding: "20px", boxShadow: "0 20px 40px rgba(120, 90, 20, 0.14)" }}>
              <h3 style={{ fontSize: "16px", fontWeight: "700", color: "#1B1710", marginBottom: "16px" }}>Add New Sport</h3>
              <div style={{ marginBottom: "12px" }}>
                <label style={S.label}>SPORT NAME</label>
                <input value={newSport.name} onChange={(e) => setNewSport((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. Badminton" style={inputStyle} />
              </div>
              <div style={{ marginBottom: "16px" }}>
                <label style={S.label}>EMOJI</label>
                <input value={newSport.emoji} onChange={(e) => setNewSport((p) => ({ ...p, emoji: e.target.value }))} placeholder="e.g. 🏸" style={inputStyle} />
              </div>
              <div style={{ display: "flex", gap: "8px" }}>
                <button onClick={handleAddSport} style={{ ...S.btn, flex: 1, background: "linear-gradient(135deg,#B8860B,#D4AF37)", color: "#1B1710" }}>
                  Add
                </button>
                <button onClick={() => setShowAddSportModal(false)} style={{ ...S.btn, flex: 1, background: "rgba(27,23,16,0.05)", color: "#6B6252" }}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {showAddTournament && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(27, 20, 10, 0.55)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1100, padding: "20px" }}>
            <div style={{ ...S.card, width: "100%", maxWidth: "300px", padding: "20px", boxShadow: "0 20px 40px rgba(120, 90, 20, 0.14)" }}>
              <h3 style={{ fontSize: "16px", fontWeight: "700", color: "#1B1710", marginBottom: "16px" }}>Add Tournament</h3>
              <input value={newTournament} onChange={(e) => setNewTournament(e.target.value)} placeholder="Tournament name" style={inputStyle} />
              <div style={{ display: "flex", gap: "8px", marginTop: "16px" }}>
                <button onClick={handleAddTournament} style={{ ...S.btn, flex: 1, background: "linear-gradient(135deg,#B8860B,#D4AF37)", color: "#1B1710" }}>
                  Add
                </button>
                <button onClick={() => setShowAddTournament(false)} style={{ ...S.btn, flex: 1, background: "rgba(27,23,16,0.05)", color: "#6B6252" }}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ManualBetModal({ onAdd, onClose, tournaments, onAddTournament, customSports, onAddSport }) {
  const [form, setForm] = useState({
    sport: "",
    tournament: "",
    matchName: "",
    matchNo: "",
    profitLoss: "",
    remark: "",
    date: "",
  });
  const [showAddTournament, setShowAddTournament] = useState(false);
  const [showAddSportModal, setShowAddSportModal] = useState(false);
  const [newTournament, setNewTournament] = useState("");
  const [newSport, setNewSport] = useState({ name: "", emoji: "" });
  const [err, setErr] = useState("");

  const getAllSports = useMemo(() => ({ ...SPORT_ICONS, ...customSports }), [customSports]);
  const sportsList = Object.keys(getAllSports);

  const field = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  const handleAddTournament = () => {
    if (newTournament && !tournaments.includes(newTournament)) {
      const updated = [...tournaments, newTournament];
      localStorage.setItem("customTournaments", JSON.stringify(updated));
      onAddTournament(updated);
      field("tournament", newTournament);
      setNewTournament("");
      setShowAddTournament(false);
    }
  };

  const handleAddSport = () => {
    if (newSport.name && newSport.emoji && !getAllSports[newSport.name]) {
      const updated = { ...customSports, [newSport.name]: newSport.emoji };
      localStorage.setItem("customSports", JSON.stringify(updated));
      onAddSport(updated);
      field("sport", newSport.name);
      setNewSport({ name: "", emoji: "" });
      setShowAddSportModal(false);
    }
  };

  const handleSubmit = () => {
    if (!form.sport || !form.tournament || !form.matchName || !form.matchNo || form.profitLoss === "") {
      setErr("Fill all required fields.");
      return;
    }
    if (isNaN(parseFloat(form.profitLoss))) {
      setErr("Profit/Loss must be a valid number.");
      return;
    }

    onAdd({
      sport: form.sport,
      tournament: form.tournament,
      matchName: form.matchName,
      matchNo: form.matchNo,
      isManual: true,
      profitLoss: parseFloat(form.profitLoss),
      remark: form.remark,
      date: form.date || new Date().toISOString().split('T')[0],
    });
    onClose();
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(27, 20, 10, 0.55)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "20px" }}>
      <div style={{ ...S.card, width: "100%", maxWidth: "500px", padding: "24px", position: "relative" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px" }}>
          <h3 style={{ fontSize: "18px", fontWeight: "700", color: "#1B1710" }}>Add Profit or Loss Manually</h3>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "#8A8270", cursor: "pointer", padding: "4px" }}>
            <X size={18} />
          </button>
        </div>

        {err && <div style={{ background: "rgba(155,44,44,0.1)", border: "1px solid rgba(155,44,44,0.3)", color: "#9B2C2C", padding: "8px 12px", borderRadius: "6px", marginBottom: "16px", fontSize: "13px" }}>{err}</div>}

        <div style={{ display: "grid", gap: "16px" }}>
          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "600", color: "#6B6252", marginBottom: "4px" }}>Sport *</label>
            <select value={form.sport} onChange={(e) => field("sport", e.target.value)} style={{ ...S.input, width: "100%" }}>
              <option value="">Select Sport</option>
              {sportsList.map((s) => (
                <option key={s} value={s}>{getAllSports[s]} {s}</option>
              ))}
            </select>
            <button onClick={() => setShowAddSportModal(true)} style={{ marginTop: "4px", background: "none", border: "none", color: "#B8860B", fontSize: "11px", cursor: "pointer" }}>+ Add Sport</button>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "600", color: "#6B6252", marginBottom: "4px" }}>Tournament *</label>
            <select value={form.tournament} onChange={(e) => field("tournament", e.target.value)} style={{ ...S.input, width: "100%" }}>
              <option value="">Select Tournament</option>
              {tournaments.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <button onClick={() => setShowAddTournament(true)} style={{ marginTop: "4px", background: "none", border: "none", color: "#B8860B", fontSize: "11px", cursor: "pointer" }}>+ Add Tournament</button>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "600", color: "#6B6252", marginBottom: "4px" }}>Match Name *</label>
            <input type="text" value={form.matchName} onChange={(e) => field("matchName", e.target.value)} style={S.input} placeholder="e.g. India vs Australia" />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "600", color: "#6B6252", marginBottom: "4px" }}>Match Number *</label>
            <input type="text" value={form.matchNo} onChange={(e) => field("matchNo", e.target.value)} style={S.input} placeholder="e.g. Match 1" />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "600", color: "#6B6252", marginBottom: "4px" }}>Profit/Loss (₹) *</label>
            <input type="number" value={form.profitLoss} onChange={(e) => field("profitLoss", e.target.value)} style={S.input} placeholder="e.g. 500 or -200" />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "600", color: "#6B6252", marginBottom: "4px" }}>Date</label>
            <input type="date" value={form.date} onChange={(e) => field("date", e.target.value)} style={S.input} />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "600", color: "#6B6252", marginBottom: "4px" }}>Notes</label>
            <textarea value={form.remark} onChange={(e) => field("remark", e.target.value)} style={{ ...S.input, minHeight: "60px", resize: "vertical" }} placeholder="Optional notes..." />
          </div>
        </div>

        <div style={{ display: "flex", gap: "8px", marginTop: "24px" }}>
          <button onClick={handleSubmit} style={{ flex: 1, padding: "10px", borderRadius: "8px", border: "none", background: "linear-gradient(135deg,#B8860B,#D4AF37)", color: "#1B1710", fontSize: "14px", fontWeight: "600", cursor: "pointer" }}>
            Add Profit or Loss Manually
          </button>
          <button onClick={onClose} style={{ flex: 1, padding: "10px", borderRadius: "8px", border: "1px solid rgba(27,23,16,0.1)", background: "transparent", color: "#8A8270", fontSize: "14px", fontWeight: "600", cursor: "pointer" }}>
            Cancel
          </button>
        </div>

        {showAddTournament && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(27, 20, 10, 0.55)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1100, padding: "20px" }}>
            <div style={{ ...S.card, width: "100%", maxWidth: "300px", padding: "20px" }}>
              <h4 style={{ fontSize: "16px", fontWeight: "700", color: "#1B1710", marginBottom: "12px" }}>Add Tournament</h4>
              <input type="text" value={newTournament} onChange={(e) => setNewTournament(e.target.value)} style={S.input} placeholder="Tournament name" />
              <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
                <button onClick={handleAddTournament} style={{ flex: 1, padding: "8px", borderRadius: "6px", border: "none", background: "#B8860B", color: "#1B1710", fontSize: "12px", fontWeight: "600", cursor: "pointer" }}>Add</button>
                <button onClick={() => setShowAddTournament(false)} style={{ flex: 1, padding: "8px", borderRadius: "6px", border: "1px solid rgba(27,23,16,0.1)", background: "transparent", color: "#8A8270", fontSize: "12px", fontWeight: "600", cursor: "pointer" }}>Cancel</button>
              </div>
            </div>
          </div>
        )}

        {showAddSportModal && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(27, 20, 10, 0.55)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1100, padding: "20px" }}>
            <div style={{ ...S.card, width: "100%", maxWidth: "300px", padding: "20px" }}>
              <h4 style={{ fontSize: "16px", fontWeight: "700", color: "#1B1710", marginBottom: "12px" }}>Add Sport</h4>
              <input type="text" value={newSport.name} onChange={(e) => setNewSport((p) => ({ ...p, name: e.target.value }))} style={S.input} placeholder="Sport name" />
              <input type="text" value={newSport.emoji} onChange={(e) => setNewSport((p) => ({ ...p, emoji: e.target.value }))} style={S.input} placeholder="Emoji" />
              <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
                <button onClick={handleAddSport} style={{ flex: 1, padding: "8px", borderRadius: "6px", border: "none", background: "#B8860B", color: "#1B1710", fontSize: "12px", fontWeight: "600", cursor: "pointer" }}>Add</button>
                <button onClick={() => setShowAddSportModal(false)} style={{ flex: 1, padding: "8px", borderRadius: "6px", border: "1px solid rgba(27,23,16,0.1)", background: "transparent", color: "#8A8270", fontSize: "12px", fontWeight: "600", cursor: "pointer" }}>Cancel</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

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

function CalcToggle({ options, value, onChange }) {
  return (
    <div style={{ display: "flex", gap: "8px" }}>
      {options.map((o) => {
        const active = value === o.key;
        return (
          <button
            key={o.key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.key)}
            style={{
              flex: 1,
              padding: "9px 6px",
              borderRadius: "8px",
              border: "1px solid",
              cursor: "pointer",
              fontSize: "12px",
              fontWeight: "700",
              fontFamily: "inherit",
              transition: "all 0.2s",
              background: active ? "rgba(184,134,11,0.15)" : "rgba(27,23,16,0.03)",
              color: active ? "#8A6508" : "#8A8270",
              borderColor: active ? "rgba(184,134,11,0.45)" : "rgba(27,23,16,0.06)",
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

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

  return (
    <label style={{ display: "block", flex: 1, minWidth: 0 }}>
      <span style={S.label}>{label}</span>
      <input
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
    </label>
  );
}

// Back odds and the opposite team's lay odds fill in each other
const otherOdds = (value, max) => {
  const odds = parseFloat(value);
  if (!(odds > 1)) return "";
  const result = backOddsFromOpposite(odds).toFixed(2);
  return result >= LIMITS.minOdds && result <= max ? result : "";
};

const EMPTY_LAYER = { opp: "", back: "", stake: "", cashout: "", fromOpp: false };

// Odds used in the maths. Converted odds are kept exact, not the 2 decimals shown.
const exactBackOdds = (back, opp, fromOpp) =>
  fromOpp && back !== "" ? backOddsFromOpposite(parseFloat(opp)) : parseFloat(back);

const money = (n) => (n > 0.005 ? "#1F7A4D" : n < -0.005 ? "#9B2C2C" : "#1B1710");

const capitals = (name) => name.trim().toUpperCase();

// With a team name the odds rows read "SA Odds Reach 1.30"
const levelLabel = (level, team) =>
  level === null ? "No Level Reached" : level === "all" ? "All Cashed Out" : `${team ? `${team} Odds ` : ""}Reach ${level.toFixed(2)}`;

// A tour is host nation vs touring nation, and "pick" is the side you backed
// ("first" or "second"). A tournament asks for your team and the opposite team.
const EMPTY_MATCH = { type: "tour", tournament: "", first: "", second: "", pick: "", mine: "", other: "", format: "", number: "" };

const matchSides = (info) =>
  info.type === "tour" ? [capitals(info.first), capitals(info.second)] : [capitals(info.mine), capitals(info.other)];

const pickedTeam = (info) =>
  info.type !== "tour" ? capitals(info.mine) : info.pick ? capitals(info[info.pick]) : "";

// Small optional section under the result: name the match and share it as a PNG.
function ShareResult({ info, onChange, entries, margin, rows, note }) {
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
    const now = new Date();
    const two = (n) => String(n).padStart(2, "0");
    const [first, second] = matchSides(info);
    // Tour: "INDIA TOUR OF ENGLAND" (touring side first). Tournament: "CSK vs MI".
    const title = first && second ? (tour ? `${second} TOUR OF ${first}` : `${first} vs ${second}`) : "";
    shareResultImage({
      date: now.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
      fileDate: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`,
      details: [tour ? "" : capitals(info.tournament), info.format, info.number && `MATCH ${info.number}`].filter(Boolean).join("  ·  "),
      title,
      detailsBelow: tour,
      team: pickedTeam(info),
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
    });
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
        <CalcToggle value={info.format} onChange={set("format")} options={["T20", "ODI", "TEST", "T10"].map((f) => ({ key: f, label: f }))} />
      </div>
      <label style={{ display: "block" }}>
        <span style={S.label}>MATCH NO.</span>
        <input type="text" inputMode="numeric" value={info.number} onChange={(e) => set("number")(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="e.g. 3" style={S.input} />
      </label>
      {tour && (
        <div>
          <span style={S.label}>YOUR TEAM</span>
          <CalcToggle value={info.pick} onChange={set("pick")} options={[{ key: "first", label: capitals(info.first) || "Host nation" }, { key: "second", label: capitals(info.second) || "Touring nation" }]} />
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

function TradingCalculatorModal({ onClose }) {
  const [mode, setMode] = useState("profit"); // "profit" | "investment" | "exit" | "average"
  const [oppositeOdds, setOppositeOdds] = useState("");
  const [fromOpposite, setFromOpposite] = useState(false); // which odds box was typed in
  const [totalStake, setTotalStake] = useState("");
  const [totalProfit, setTotalProfit] = useState("");
  const [entryCount, setEntryCount] = useState("1"); // profit tab: "1" | "2" | "3"
  const [layers, setLayers] = useState([EMPTY_LAYER, EMPTY_LAYER, EMPTY_LAYER]);
  const [rates, setRates] = useState(["", ""]); // optional common cashout rates S1, S2
  const [entryOdds, setEntryOdds] = useState("");
  const [exitOdds, setExitOdds] = useState("");
  const [amount, setAmount] = useState("");
  const [target, setTarget] = useState("");
  const [marginPct, setMarginPct] = useState("");
  const [matchInfo, setMatchInfo] = useState(EMPTY_MATCH); // only used in the downloaded image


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
  const changeLayer = (index, field, value) => {
    const patch = { [field]: value };
    if (field === "opp") Object.assign(patch, { back: otherOdds(value, LIMITS.maxOdds), fromOpp: true });
    if (field === "back") Object.assign(patch, { opp: otherOdds(value, LIMITS.maxOpposite), fromOpp: false });
    setLayers(layers.map((l, i) => (i === index ? { ...l, ...patch } : l)));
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
    mode !== "average" &&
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
  const parsed = layers.slice(0, count).map((l) => ({
    entry: exactBackOdds(l.back, l.opp, l.fromOpp),
    investment: parseFloat(l.stake),
    exit: parseFloat(l.cashout),
  }));
  const hasBet = (e) => e.entry >= LIMITS.minOdds && e.investment > 0;

  const layerError =
    layers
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

  const reset = () => {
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
          Not saved — this closes when you close the calculator.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <CalcToggle value={mode} onChange={setMode} options={[{ key: "profit", label: "Find profit" }, { key: "investment", label: "Find investment" }, { key: "exit", label: "Find cashout odds" }]} />
          <CalcToggle value={mode} onChange={setMode} options={[{ key: "average", label: "Find average odds" }]} />


          {mode === "profit" && (
            <CalcToggle value={entryCount} onChange={setEntryCount} options={[{ key: "1", label: "1 entry" }, { key: "2", label: "2 entries" }, { key: "3", label: "3 entries" }]} />
          )}

          {layered && (
            <>
              {layers.slice(0, count).map((l, i) => (
                <fieldset key={i} style={{ border: "1px solid rgba(184,134,11,0.25)", borderRadius: "10px", padding: "10px", display: "flex", flexDirection: "column", gap: "10px", minWidth: 0 }}>
                  <legend style={{ padding: "0 6px", fontSize: "11px", fontWeight: "800", color: "#8A6508" }}>ENTRY {i + 1}</legend>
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

          {!layered && mode !== "average" && (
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
          {mode !== "average" && (
            <CalcField kind="margin" label="PLATFORM MARGIN % (optional)" value={marginPct} onChange={setMarginPct} placeholder="e.g. 0.55" />
          )}

          {!layered && mode === "profit" && (
            <>
              {error && <p role="alert" style={{ fontSize: "12px", color: "#B23B3B" }}>{error}</p>}
              {singleRows ? (
                <>
                  <LayeredResult rows={singleRows} note={null} team={pickedTeam(matchInfo)} />
                  <ShareResult info={matchInfo} onChange={setMatchInfo} entries={[{ entry, exit, investment: amt }]} margin={margin} rows={singleRows} note={null} />
                </>
              ) : !error && (
                <p style={{ fontSize: "12px", color: "#8A8270", textAlign: "center" }}>Fill odds, investment and cashout odds to see the result.</p>
              )}
            </>
          )}

          {!layered && mode !== "average" && mode !== "profit" && (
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
                  <ShareResult info={matchInfo} onChange={setMatchInfo} entries={parsed} margin={margin} rows={levelRows} note={note} />
                </>
              ) : (
                !layerError && <p style={{ fontSize: "12px", color: "#8A8270", textAlign: "center" }}>Fill odds, investment and cashout odds for every entry to see the result.</p>
              )}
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

          {!layered && mode !== "average" && mode !== "profit" && (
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

function WalletModal({ balance, lockedAmount, onDeposit, onWithdraw, onClose }) {
  const [tab, setTab] = useState("deposit");
  const [amt, setAmt] = useState("");
  const [err, setErr] = useState("");
  const available = Math.max(0, Number(balance || 0) - Number(lockedAmount || 0));

  const handle = () => {
    const a = parseFloat(amt);
    if (!a || a <= 0) {
      setErr("Enter a valid amount");
      return;
    }
    if (tab === "withdraw" && a > available) {
      setErr(`Max withdrawable: ${fmt(available)} (${fmt(lockedAmount)} locked in pending bets)`);
      return;
    }
    tab === "deposit" ? onDeposit(a) : onWithdraw(a);
    onClose();
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(27, 20, 10, 0.55)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "20px" }}>
      <div style={{ ...S.card, width: "100%", maxWidth: "380px", padding: "28px", boxShadow: "0 30px 60px rgba(120, 90, 20, 0.14)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px" }}>
          <h2 style={{ fontSize: "17px", fontWeight: "800", color: "#1B1710" }}>Wallet</h2>
          <button onClick={onClose} style={{ background: "rgba(27,23,16,0.05)", border: "1px solid rgba(27,23,16,0.07)", borderRadius: "8px", padding: "7px", cursor: "pointer", color: "#6B6252", display: "flex" }}>
            <X size={15} />
          </button>
        </div>

        <div style={{ textAlign: "center", padding: "16px 0 20px", borderBottom: "1px solid rgba(27,23,16,0.06)" }}>
          <p style={{ fontSize: "11px", color: "#A69C87", marginBottom: "4px", fontWeight: "700", letterSpacing: "1px" }}>TOTAL BALANCE</p>
          <p style={{ fontSize: "30px", fontWeight: "800", color: "#1B1710", fontFamily: "DM Mono,monospace", letterSpacing: "-1px" }}>{fmt(balance)}</p>
          {Number(lockedAmount) > 0 && (
            <div style={{ marginTop: "8px", display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: "11px", color: "#B5720E" }}>🔒 Locked: {fmt(lockedAmount)}</span>
              <span style={{ fontSize: "11px", color: "#1F7A4D" }}>✅ Available: {fmt(available)}</span>
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: "8px", margin: "20px 0 18px" }}>
          {["deposit", "withdraw"].map((t) => (
            <button
              key={t}
              onClick={() => {
                setTab(t);
                setErr("");
                setAmt("");
              }}
              style={{
                flex: 1,
                padding: "9px",
                borderRadius: "8px",
                border: "1px solid",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: "700",
                fontFamily: "inherit",
                transition: "all 0.2s",
                background: tab === t ? (t === "deposit" ? "rgba(31,122,77,0.15)" : "rgba(155,44,44,0.15)") : "rgba(27,23,16,0.03)",
                color: tab === t ? (t === "deposit" ? "#1F7A4D" : "#9B2C2C") : "#8A8270",
                borderColor: tab === t ? (t === "deposit" ? "rgba(31,122,77,0.3)" : "rgba(155,44,44,0.3)") : "rgba(27,23,16,0.06)",
              }}
            >
              {t === "deposit" ? "Deposit" : "Withdraw"}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div>
            <label style={S.label}>AMOUNT (₹)</label>
            <input type="number" min="1" value={amt} onChange={(e) => { setAmt(e.target.value); setErr(""); }} placeholder="Enter amount" style={S.input} onKeyDown={(e) => e.key === "Enter" && handle()} />
          </div>

          <div style={{ display: "flex", gap: "6px" }}>
            {[500, 1000, 5000, 10000].map((a) => (
              <button key={a} onClick={() => { setAmt(String(a)); setErr(""); }} style={{ flex: 1, padding: "6px 4px", borderRadius: "7px", border: "1px solid rgba(27,23,16,0.07)", background: "rgba(27,23,16,0.03)", color: "#6B6252", fontSize: "11px", fontWeight: "600", cursor: "pointer", fontFamily: "inherit" }}>
                {a >= 1000 ? `${a / 1000}k` : a}
              </button>
            ))}
          </div>

          {err && <p style={{ fontSize: "12px", color: "#B23B3B" }}>{err}</p>}

          <button onClick={handle} className="action-btn" style={{ ...S.btn, background: tab === "deposit" ? "linear-gradient(135deg,#176B45,#1F7A4D)" : "linear-gradient(135deg,#7A2323,#9B2C2C)", color: "#1B1710", padding: "12px", fontSize: "14px" }}>
            {tab === "deposit" ? "Confirm Deposit" : "Confirm Withdrawal"}
          </button>
        </div>
      </div>
    </div>
  );
}

function StatsCards({ bets, statsFilters, onStatsFilterChange }) {
  const matchSummaries = useMemo(() => buildMatchSummaries(bets), [bets]);

  const filtered = matchSummaries.filter((m) => {
    if (statsFilters.tournament !== "all" && m.tournament !== statsFilters.tournament) return false;
    if (statsFilters.dateFrom && m.date < statsFilters.dateFrom) return false;
    if (statsFilters.dateTo && m.date > statsFilters.dateTo) return false;
    return true;
  });

  const total = filtered.length;
  const win = filtered.filter((m) => m.result === "Win").length;
  const loss = filtered.filter((m) => m.result === "Loss").length;
  const pending = filtered.filter((m) => m.result === "Pending").length;
  const netPL = filtered.reduce((sum, m) => sum + Number(m.netPL || 0), 0);
  const totalStake = filtered.reduce((sum, m) => sum + Number(m.totalStake || 0), 0);
  const winRate = total - pending > 0 ? Math.round((win / (total - pending)) * 100) : 0;
  const settledStake = filtered.filter((m) => m.result !== "Pending").reduce((sum, m) => sum + Number(m.totalStake || 0), 0);
 // const roi = settledStake > 0 ? ((netPL / settledStake) * 100).toFixed(1) : "0";

  const tournaments = [...new Set(matchSummaries.map((m) => m.tournament))];
  const hasActiveFilter = Object.values(statsFilters).some((v) => v && v !== "all");

  const cards = [
    { icon: <Activity size={16} />, label: "Total P/L", val: pl(netPL), sub: `${total} total matches`, col: netPL >= 0 ? "#1F7A4D" : "#9B2C2C" },
    { icon: <Flame size={16} />, label: "Win Rate", val: `${winRate}%`, sub: `${win}W • ${loss}L • ${pending} Pending`, col: "#B5720E" },

  ];

  return (
    <div>
      <div style={{ marginBottom: "14px", display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center", background: "rgba(27, 23, 16, 0.05)", border: "1px solid rgba(184,134,11,0.3)", borderRadius: "10px", padding: "10px" }}>
        <span style={{ fontSize: "11px", fontWeight: "600", color: "#A69C87", textTransform: "uppercase", letterSpacing: "0.5px" }}>Filter Stats:</span>

        <select value={statsFilters.tournament} onChange={(e) => onStatsFilterChange({ ...statsFilters, tournament: e.target.value })} style={{ padding: "6px 10px", background: "#FFFDF6", border: "1px solid rgba(184,134,11,0.4)", borderRadius: "6px", color: "#1B1710", fontSize: "12px", fontWeight: "500", cursor: "pointer" }}>
          <option value="all">All Tournaments</option>
          {tournaments.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <input type="date" value={statsFilters.dateFrom} onChange={(e) => onStatsFilterChange({ ...statsFilters, dateFrom: e.target.value })} style={{ padding: "6px 10px", background: "#FFFDF6", border: "1px solid rgba(184,134,11,0.4)", borderRadius: "6px", color: "#1B1710", fontSize: "12px", fontFamily: "inherit", cursor: "pointer" }} />
        <input type="date" value={statsFilters.dateTo} onChange={(e) => onStatsFilterChange({ ...statsFilters, dateTo: e.target.value })} style={{ padding: "6px 10px", background: "#FFFDF6", border: "1px solid rgba(184,134,11,0.4)", borderRadius: "6px", color: "#1B1710", fontSize: "12px", fontFamily: "inherit", cursor: "pointer" }} />

        {hasActiveFilter && (
          <button onClick={() => onStatsFilterChange({ tournament: "all", dateFrom: "", dateTo: "" })} style={{ padding: "6px 12px", background: "rgba(155,44,44,0.2)", border: "1px solid rgba(155,44,44,0.3)", borderRadius: "6px", color: "#9B2C2C", fontSize: "12px", fontWeight: "500", cursor: "pointer" }}>
            Reset
          </button>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: "12px" }}>
        {cards.map((c, i) => (
          <div key={i} className="stat-card" style={{ ...S.card, padding: "18px 20px", cursor: "default" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
              <span style={{ fontSize: "12px", fontWeight: "600", color: "#A69C87" }}>{c.label}</span>
              <div style={{ width: "28px", height: "28px", borderRadius: "8px", background: `${c.col}18`, display: "flex", alignItems: "center", justifyContent: "center", color: c.col }}>{c.icon}</div>
            </div>
            <div style={{ fontSize: "22px", fontWeight: "800", color: c.col, fontFamily: "DM Mono,monospace", letterSpacing: "-0.5px" }}>{c.val}</div>
            <div style={{ fontSize: "11px", color: "#A69C87", marginTop: "4px" }}>{c.sub}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FiltersBar({ bets, filters, onChange }) {
  const [open, setOpen] = useState(false);
  const matchSummaries = useMemo(() => buildMatchSummaries(bets), [bets]);
  const sports = [...new Set(matchSummaries.map((m) => m.sport))];
  const tournaments = [...new Set(matchSummaries.filter((m) => filters.sport === "all" || m.sport === filters.sport).map((m) => m.tournament))];
  const selS = { ...S.input, padding: "8px 10px", paddingRight: "28px", fontSize: "13px", appearance: "none", cursor: "pointer" };
  const inpS = { ...S.input, padding: "8px 10px", fontSize: "13px" };
  const hasActive = Object.entries(filters).some(([k, v]) => k !== "sortBy" && k !== "sortDir" && v && v !== "all");

  return (
    <div style={{ ...S.card, padding: "14px 16px", border: "1px solid rgba(184, 134, 11, 0.35)", background: "linear-gradient(120deg, rgba(255, 251, 240, 0.95), rgba(253, 246, 224, 0.9))" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
        <div style={{ position: "relative", flex: 1, minWidth: "180px" }}>
          <Search size={13} color="#A69C87" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
          <input value={filters.search} onChange={(e) => onChange({ ...filters, search: e.target.value })} placeholder="Search match, tournament..." style={{ ...inpS, paddingLeft: "30px", width: "100%" }} />
        </div>

        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {["Win", "Loss", "Pending", "Void"].map((r) => (
            <button
              key={r}
              onClick={() => onChange({ ...filters, result: filters.result === r ? "all" : r })}
              className="fil-tag"
              style={{
                padding: "6px 12px",
                borderRadius: "7px",
                border: `1px solid ${filters.result === r ? RC[r].border : "rgba(27,23,16,0.07)"}` ,
                background: filters.result === r ? RC[r].badge : "rgba(27,23,16,0.03)",
                color: filters.result === r ? RC[r].cls : "#8A8270",
                fontSize: "12px",
                fontWeight: "600",
                cursor: "pointer",
                transition: "all 0.15s",
              }}
            >
              {r}
            </button>
          ))}
        </div>

        <button onClick={() => setOpen(!open)} className="nav-btn" style={{ display: "flex", alignItems: "center", gap: "6px", padding: "7px 12px", borderRadius: "8px", border: "1px solid rgba(27,23,16,0.07)", background: "rgba(27,23,16,0.03)", color: open || hasActive ? "#D4AF37" : "#8A8270", cursor: "pointer", fontSize: "12px", fontWeight: "600", fontFamily: "inherit" }}>
          <SlidersHorizontal size={13} />
          Filters
        </button>

        {hasActive && (
          <button onClick={() => onChange(DEFAULT_FILTERS)} className="nav-btn" style={{ display: "flex", alignItems: "center", gap: "5px", padding: "7px 10px", borderRadius: "8px", border: "1px solid rgba(155,44,44,0.25)", background: "rgba(155,44,44,0.07)", color: "#B23B3B", cursor: "pointer", fontSize: "12px", fontWeight: "600", fontFamily: "inherit" }}>
            <RotateCcw size={12} />
            Reset
          </button>
        )}
      </div>

      {open && (
        <div style={{ marginTop: "14px", paddingTop: "14px", borderTop: "1px solid rgba(27,23,16,0.06)", display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(155px,1fr))", gap: "12px" }}>
          <div>
            <label style={S.label}>SPORT</label>
            <div style={{ position: "relative" }}>
              <select value={filters.sport} onChange={(e) => onChange({ ...filters, sport: e.target.value, tournament: "all" })} style={selS}>
                <option value="all">All Sports</option>
                {sports.map((s) => (
                  <option key={s} value={s}>
                    {SPORT_ICONS[s] || "🎯"} {s}
                  </option>
                ))}
              </select>
              <ChevronDown size={12} color="#8A8270" style={{ position: "absolute", right: "9px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
            </div>
          </div>

          <div>
            <label style={S.label}>TOURNAMENT</label>
            <div style={{ position: "relative" }}>
              <select value={filters.tournament} onChange={(e) => onChange({ ...filters, tournament: e.target.value })} style={selS}>
                <option value="all">All Tournaments</option>
                {tournaments.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <ChevronDown size={12} color="#8A8270" style={{ position: "absolute", right: "9px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
            </div>
          </div>

          <div>
            <label style={S.label}>BET TYPE</label>
            <div style={{ position: "relative" }}>
              <select value={filters.betType} onChange={(e) => onChange({ ...filters, betType: e.target.value })} style={selS}>
                <option value="all">All Types</option>
                <option value="Back">Back</option>
                <option value="Lay">Lay</option>
              </select>
              <ChevronDown size={12} color="#8A8270" style={{ position: "absolute", right: "9px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
            </div>
          </div>

          <div>
            <label style={S.label}>DATE FROM</label>
            <input type="date" value={filters.dateFrom} onChange={(e) => onChange({ ...filters, dateFrom: e.target.value })} style={inpS} />
          </div>

          <div>
            <label style={S.label}>DATE TO</label>
            <input type="date" value={filters.dateTo} onChange={(e) => onChange({ ...filters, dateTo: e.target.value })} style={inpS} />
          </div>

          <div>
            <label style={S.label}>MIN ODDS</label>
            <input type="number" step="0.01" min="1" value={filters.oddsMin} onChange={(e) => onChange({ ...filters, oddsMin: e.target.value })} placeholder="1.00" style={inpS} />
          </div>

          <div>
            <label style={S.label}>MAX ODDS</label>
            <input type="number" step="0.01" min="1" value={filters.oddsMax} onChange={(e) => onChange({ ...filters, oddsMax: e.target.value })} placeholder="10.00" style={inpS} />
          </div>

          <div>
            <label style={S.label}>MIN STAKE (₹)</label>
            <input type="number" min="0" value={filters.stakeMin} onChange={(e) => onChange({ ...filters, stakeMin: e.target.value })} placeholder="0" style={inpS} />
          </div>

          <div>
            <label style={S.label}>MAX STAKE (₹)</label>
            <input type="number" min="0" value={filters.stakeMax} onChange={(e) => onChange({ ...filters, stakeMax: e.target.value })} placeholder="50000" style={inpS} />
          </div>

          <div>
            <label style={S.label}>SORT BY</label>
            <div style={{ position: "relative" }}>
              <select value={filters.sortBy} onChange={(e) => onChange({ ...filters, sortBy: e.target.value })} style={selS}>
                <option value="date">Date</option>
                <option value="odds">Odds</option>
                <option value="stake">Stake</option>
                <option value="profitLoss">P/L</option>
                <option value="sport">Sport</option>
              </select>
              <ChevronDown size={12} color="#8A8270" style={{ position: "absolute", right: "9px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
            </div>
          </div>

          <div>
            <label style={S.label}>ORDER</label>
            <div style={{ display: "flex", gap: "6px" }}>
              {[ ["asc", "Asc"], ["desc", "Desc"] ].map(([v, l]) => (
                <button key={v} onClick={() => onChange({ ...filters, sortDir: v })} style={{ flex: 1, padding: "8px 6px", borderRadius: "8px", border: `1px solid ${filters.sortDir === v ? "rgba(184,134,11,0.35)" : "rgba(27,23,16,0.07)"}`, background: filters.sortDir === v ? "rgba(184,134,11,0.12)" : "rgba(27,23,16,0.03)", color: filters.sortDir === v ? "#D4AF37" : "#8A8270", fontSize: "12px", fontWeight: "600", cursor: "pointer", fontFamily: "inherit" }}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MatchCard({ bets, onUpdateBet, onAddBet, onDeleteBet, availableBalance, lockedAmount, totalWalletBalance }) {
  const [showAddBet, setShowAddBet] = useState(false);
  const [newBet, setNewBet] = useState({ type: "Back", selection: "", odds: "", stake: "" });
  const [editLearning, setEditLearning] = useState(false);
  const [learningRemark, setLearningRemark] = useState(bets[0]?.learningRemark || "");
  const [editingBetId, setEditingBetId] = useState(null);
  const [editBetData, setEditBetData] = useState({});
  const [editingMatch, setEditingMatch] = useState(false);
  const [matchEditData, setMatchEditData] = useState({ sport: "", tournament: "", matchName: "", matchNo: "", matchRemark: "" });
const isManualMatch = bets.some((b) => b.isManual);
  if (!bets || bets.length === 0) return null;

  const bet0 = bets[0];
  const teams = bet0.matchName.split(" vs ").map((t) => t.trim()).filter(Boolean);
  const netPL = bets.reduce((sum, b) => sum + Number(b.profitLoss || 0), 0);
  const totalStake = bets.reduce((sum, b) => sum + Number(b.stake || 0), 0);
  const anyPending = bets.some((b) => b.result === "Pending");
  const anySettled = bets.some((b) => b.result !== "Pending");
  const matchResult = anyPending ? "Pending" : netPL > 0 ? "Win" : netPL < 0 ? "Loss" : "Void";
  const isSettled = !anyPending;
  const rc = RC[matchResult] || RC.Pending;

  const actionIconBtn = (tone) => ({
    padding: "6px 10px",
    borderRadius: "6px",
    background: tone === "danger" ? "rgba(155,44,44,0.15)" : "rgba(184,134,11,0.15)",
    border: tone === "danger" ? "1px solid rgba(155,44,44,0.35)" : "1px solid rgba(184,134,11,0.35)",
    color: tone === "danger" ? "#9B2C2C" : "#D4AF37",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: "700",
    lineHeight: 1,
  });

  const handleWinnerClick = (winner) => {
    if (isSettled) return;
    bets.forEach((bet) => {
      if (bet.result !== "Pending") return; // skip already settled bets
      const betType = bet.betType || bet.type || "Back";
      const isLay = betType === "Lay";
      const selectionWon = bet.selection === winner;
      const odds = Number(bet.odds);
      const stake = Number(bet.stake);
      let result, profitLoss;
      if (isLay) {
        // Lay: you WIN when your selection LOSES, you LOSE when your selection WINS
        // Lay win = stake (backer pays you), Lay loss = (odds - 1) * stake (liability)
        if (selectionWon) {
          result = "Loss";
          profitLoss = -((odds - 1) * stake);
        } else {
          result = "Win";
          profitLoss = stake;
        }
      } else {
        // Back: standard
        if (selectionWon) {
          result = "Win";
          profitLoss = (odds - 1) * stake;
        } else {
          result = "Loss";
          profitLoss = -stake;
        }
      }
      onUpdateBet(bet.id, { result, profitLoss });
    });
  };

  const handleDeleteMatch = () => {
    if (!window.confirm(`Delete entire match "${bet0.matchName}" and all ${bets.length} bet(s)?`)) return;
    bets.forEach((bet) => onDeleteBet(bet.id));
  };

  const startEditBet = (bet) => {
    setEditingBetId(bet.id);
    setEditBetData({
      odds: bet.odds,
      stake: bet.stake,
      result: bet.result,
      selection: bet.selection,
      betType: bet.betType || bet.type || "Back",
      remark: bet.remark || "",
    });
  };

  const saveEditBet = (betId) => {
    const odds = parseFloat(editBetData.odds);
    const stake = parseFloat(editBetData.stake);
    if (isNaN(odds) || isNaN(stake) || odds < 1 || stake < 1) {
      alert("Enter valid odds (≥1) and stake (≥1)");
      return;
    }
    onUpdateBet(betId, {
      odds,
      stake,
      result: editBetData.result,
      selection: editBetData.selection,
      betType: editBetData.betType || "Back",
      remark: editBetData.remark,
    });
    setEditingBetId(null);
  };

  const startEditMatch = () => {
    setMatchEditData({
      sport: bet0.sport || "",
      tournament: bet0.tournament || "",
      matchName: bet0.matchName || "",
      matchNo: bet0.matchNo || "",
      matchRemark: bet0.matchRemark || "",
    });
    setEditingMatch(true);
  };

  const saveEditMatch = () => {
    if (!matchEditData.matchName.trim()) {
      alert("Match name is required");
      return;
    }
    bets.forEach((bet) =>
      onUpdateBet(bet.id, {
        sport: matchEditData.sport,
        tournament: matchEditData.tournament,
        matchName: matchEditData.matchName,
        matchNo: matchEditData.matchNo,
        matchRemark: matchEditData.matchRemark,
      }),
    );
    setEditingMatch(false);
  };

  const addAnotherBet = () => {
    if (!newBet.selection || !newBet.odds || !newBet.stake) {
      alert("Fill selection, odds and stake");
      return;
    }

    onAddBet({
      sport: bet0.sport,
      tournament: bet0.tournament,
      matchName: bet0.matchName,
      matchNo: bet0.matchNo,
      bets: [
        {
          betType: newBet.type,
          type: newBet.type,
          selection: newBet.selection,
          odds: parseFloat(newBet.odds),
          stake: parseFloat(newBet.stake),
          remark: "",
          learningRemark: "",
        },
      ],
    });

    setNewBet({ type: "Back", selection: "", odds: "", stake: "" });
    setShowAddBet(false);
  };

  return (
    <div className="match-card" style={{ ...S.card, borderLeft: `4px solid ${rc.lbdr}`, padding: "18px", boxShadow: "0 2px 12px rgba(120, 90, 20, 0.08)" }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "14px", gap: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span style={{ fontSize: "22px" }}>{SPORT_ICONS[bet0.sport] || "🎯"}</span>
          <div>
            <p style={{ fontSize: "14px", fontWeight: "700", color: "#1B1710" }}>{bet0.sport}</p>
            <p style={{ fontSize: "12px", color: "#A69C87", marginTop: "2px" }}>{bet0.tournament}</p>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", justifyContent: "flex-end" }}>
          <span style={{ padding: "4px 11px", borderRadius: "6px", background: rc.badge, color: rc.cls, fontSize: "11px", fontWeight: "700", border: `1px solid ${rc.border}` }}>
            {matchResult}
          </span>

          <button title="Edit match" onClick={startEditMatch} style={actionIconBtn("primary")}>✏️</button>
          <button title="Delete match" onClick={handleDeleteMatch} style={actionIconBtn("danger")}>🗑️</button>
        </div>
      </div>

      {editingMatch ? (
        <div style={{ ...S.card, padding: "12px", marginBottom: "12px", background: "rgba(184,134,11,0.08)" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "10px" }}>
            <div>
              <label style={{ ...S.label, fontSize: "10px" }}>SPORT</label>
              <input value={matchEditData.sport} onChange={(e) => setMatchEditData({ ...matchEditData, sport: e.target.value })} style={S.input} />
            </div>
            <div>
              <label style={{ ...S.label, fontSize: "10px" }}>TOURNAMENT</label>
              <input value={matchEditData.tournament} onChange={(e) => setMatchEditData({ ...matchEditData, tournament: e.target.value })} style={S.input} />
            </div>
          </div>
          <div style={{ marginBottom: "10px" }}>
            <label style={{ ...S.label, fontSize: "10px" }}>MATCH NAME</label>
            <input value={matchEditData.matchName} onChange={(e) => setMatchEditData({ ...matchEditData, matchName: e.target.value })} style={S.input} />
          </div>
          <div style={{ marginBottom: "10px" }}>
            <label style={{ ...S.label, fontSize: "10px" }}>MATCH NO.</label>
            <input value={matchEditData.matchNo} onChange={(e) => setMatchEditData({ ...matchEditData, matchNo: e.target.value })} style={S.input} />
          </div>
          <div style={{ marginBottom: "10px" }}>
            <label style={{ ...S.label, fontSize: "10px" }}>MATCH REMARK</label>
            <textarea value={matchEditData.matchRemark} onChange={(e) => setMatchEditData({ ...matchEditData, matchRemark: e.target.value })} style={{ ...S.input, resize: "vertical", minHeight: "60px" }} />
          </div>
          <div style={{ display: "flex", gap: "6px" }}>
            <button onClick={saveEditMatch} style={{ flex: 1, padding: "8px", borderRadius: "6px", border: "none", background: "rgba(31,122,77,0.2)", color: "#1F7A4D", fontSize: "11px", fontWeight: "700", cursor: "pointer" }}>
              Save Match
            </button>
            <button onClick={() => setEditingMatch(false)} style={{ flex: 1, padding: "8px", borderRadius: "6px", border: "1px solid rgba(27,23,16,0.1)", background: "transparent", color: "#8A8270", fontSize: "11px", fontWeight: "700", cursor: "pointer" }}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <p style={{ fontSize: "14px", fontWeight: "600", color: "#3A3323", marginBottom: "10px" }}>{bet0.matchName}</p>

          {bet0.matchRemark && (
            <div style={{ fontSize: "12px", color: "#D4AF37", marginBottom: "12px", padding: "8px 12px", background: "rgba(212,175,55,0.1)", borderRadius: "6px", borderLeft: "2px solid rgba(212,175,55,0.5)" }}>
              📝 <strong>Match Note:</strong> {bet0.matchRemark}
            </div>
          )}
        </>
      )}

      <div style={{ background: "rgba(27,23,16,0.02)", borderRadius: "8px", padding: "10px 0", marginBottom: "12px", overflow: "auto" }}>
        {bets.map((bet, i) => (
          <div key={bet.id}>
            {editingBetId === bet.id ? (
              <div style={{ padding: "12px", borderBottom: i < bets.length - 1 ? "1px solid rgba(27,23,16,0.05)" : "none", background: "rgba(184,134,11,0.08)" }}>
                <p style={{ fontSize: "11px", fontWeight: "700", color: "#D4AF37", marginBottom: "8px" }}>Edit Bet #{i + 1}</p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "8px", marginBottom: "8px" }}>
                  <div>
                    <label style={{ ...S.label, fontSize: "10px" }}>SELECTION</label>
                    <select value={editBetData.selection} onChange={(e) => setEditBetData({ ...editBetData, selection: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }}>
                      {teams.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ ...S.label, fontSize: "10px" }}>ODDS</label>
                    <input type="number" step="0.01" value={editBetData.odds} onChange={(e) => setEditBetData({ ...editBetData, odds: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }} />
                  </div>
                  <div>
                    <label style={{ ...S.label, fontSize: "10px" }}>STAKE</label>
                    <input type="number" value={editBetData.stake} onChange={(e) => setEditBetData({ ...editBetData, stake: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }} />
                  </div>
                  <div>
                    <label style={{ ...S.label, fontSize: "10px" }}>RESULT</label>
                    <select value={editBetData.result} onChange={(e) => setEditBetData({ ...editBetData, result: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }}>
                      <option value="Pending">Pending</option>
                      <option value="Win">Win</option>
                      <option value="Loss">Loss</option>
                      <option value="Void">Void</option>
                    </select>
                  </div>
                </div>

                <div style={{ marginBottom: "8px" }}>
                  <label style={{ ...S.label, fontSize: "10px" }}>REMARK</label>
                  <input value={editBetData.remark} onChange={(e) => setEditBetData({ ...editBetData, remark: e.target.value })} placeholder="Optional remark" style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }} />
                </div>

                <div style={{ display: "flex", gap: "6px" }}>
                  <button onClick={() => saveEditBet(bet.id)} style={{ flex: 1, padding: "7px", borderRadius: "6px", border: "none", background: "rgba(31,122,77,0.2)", color: "#1F7A4D", fontSize: "11px", fontWeight: "600", cursor: "pointer" }}>
                    Save
                  </button>

                  <button onClick={() => setEditingBetId(null)} style={{ flex: 1, padding: "7px", borderRadius: "6px", border: "1px solid rgba(27,23,16,0.1)", background: "transparent", color: "#8A8270", fontSize: "11px", fontWeight: "600", cursor: "pointer" }}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", alignItems: "center", padding: "10px 12px", borderBottom: i < bets.length - 1 ? "1px solid rgba(27,23,16,0.05)" : "none", gap: "12px", fontSize: "12px" }}>
                <div style={{ flex: 1 }}>
                  <span style={{ color: "#6B6252" }}>
                    {bet.betType || bet.type || "Back"} on <strong style={{ color: "#3A3323" }}>{bet.selection || "N/A"}</strong>
                  </span>
                  {bet.remark && <p style={{ fontSize: "11px", color: "#D4AF37", marginTop: "2px", fontStyle: "italic" }}>📝 {bet.remark}</p>}
                </div>

                <div style={{ color: "#6B6252", textAlign: "right", minWidth: "80px" }}>
                  <div>
                    Odds: <strong style={{ color: "#1B1710", fontFamily: "DM Mono" }}>{Number(bet.odds).toFixed(2)}</strong>
                  </div>
                  <div>
                    Stake: <strong style={{ color: "#1B1710", fontFamily: "DM Mono" }}>{fmt(bet.stake)}</strong>
                  </div>
                </div>

                <div style={{ textAlign: "right", minWidth: "60px" }}>
                  <p style={{ color: Number(bet.profitLoss) > 0 ? "#1F7A4D" : Number(bet.profitLoss) < 0 ? "#9B2C2C" : "#8A8270", fontSize: "13px", fontWeight: "700", fontFamily: "DM Mono" }}>
                    {pl(bet.profitLoss || 0)}
                  </p>
                </div>

                <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
  {bet.result === "Pending" && (
    <>
      <button
        title="Edit bet"
        onClick={() => startEditBet(bet)}
        style={actionIconBtn("primary")}
      >
        ✏️
      </button>

      <button
        title="Delete bet"
        onClick={() =>
          window.confirm("Delete this bet?") && onDeleteBet(bet.id)
        }
        style={actionIconBtn("danger")}
      >
        🗑️
      </button>
    </>
  )}
</div>
              </div>
            )}
          </div>
        ))}
      </div>

<div style={{
  display: "grid",
  gridTemplateColumns: isManualMatch ? "1fr" : "1fr 1fr",
  gap: "12px",
  marginBottom: "12px",
  padding: "10px 12px",
  background: "rgba(184,134,11,0.08)",
  borderRadius: "8px"
}}>
  {isManualMatch ? (
    <div>
      <p style={{ fontSize: "10px", color: "#D4AF37", marginBottom: "2px", fontWeight: "700" }}>
        📌 Manual Entry
      </p>
      <p style={{
        fontSize: "16px",
        fontWeight: "800",
        color: netPL > 0 ? "#1F7A4D" : netPL < 0 ? "#9B2C2C" : "#8A8270",
        fontFamily: "DM Mono"
      }}>
        {netPL >= 0 ? "Profit " : "Loss "}
        {pl(netPL)}
      </p>
    </div>
  ) : (
    <>
      <div>
        <p style={{ fontSize: "10px", color: "#A69C87", marginBottom: "2px" }}>Total Stake</p>
        <p style={{ fontSize: "13px", fontWeight: "700", color: "#6B6252", fontFamily: "DM Mono" }}>{fmt(totalStake)}</p>
      </div>
      <div>
        <p style={{ fontSize: "10px", color: "#A69C87", marginBottom: "2px" }}>Match P/L</p>
        <p style={{ fontSize: "13px", fontWeight: "700", color: netPL > 0 ? "#1F7A4D" : netPL < 0 ? "#9B2C2C" : "#8A8270", fontFamily: "DM Mono" }}>{pl(netPL)}</p>
      </div>
    </>
  )}
</div>

      <div style={{ display: "flex", gap: "8px", marginBottom: "12px", flexWrap: "wrap" }}>
        {teams.map((team) => (
          <button key={team} onClick={() => handleWinnerClick(team)} disabled={isSettled} style={{ flex: 1, minWidth: "120px", padding: "10px 12px", borderRadius: "8px", border: `2px solid ${isSettled ? "rgba(27,23,16,0.1)" : "rgba(184,134,11,0.3)"}`, background: isSettled ? "rgba(27,23,16,0.03)" : "rgba(184,134,11,0.15)", color: isSettled ? "#8A8270" : "#D4AF37", fontSize: "12px", fontWeight: "600", cursor: isSettled ? "not-allowed" : "pointer", opacity: isSettled ? 0.5 : 1, transition: "all 0.2s" }}>
            {team} Won
          </button>
        ))}
      </div>

      {isSettled && (
        <div style={{ marginBottom: "12px", padding: "12px", background: "rgba(31,122,77,0.08)", border: "1px solid rgba(31,122,77,0.3)", borderRadius: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
            <span style={{ fontSize: "12px", fontWeight: "700", color: "#1F7A4D" }}>💡 Learning Remark</span>
            <button onClick={() => setEditLearning(!editLearning)} style={{ background: "none", border: "none", color: "#1F7A4D", cursor: "pointer", fontSize: "12px", fontWeight: "600" }}>
              {editLearning ? "Done" : "Edit"}
            </button>
          </div>

          {editLearning ? (
            <textarea
              value={learningRemark}
              onChange={(e) => setLearningRemark(e.target.value)}
              onBlur={() => {
                bets.forEach((bet) => onUpdateBet(bet.id, { learningRemark }));
                setEditLearning(false);
              }}
              placeholder="What did you learn from this match?"
              style={{ ...S.input, resize: "vertical", minHeight: "60px", fontFamily: "'Inter', system-ui", width: "100%" }}
            />
          ) : (
            <p style={{ fontSize: "12px", color: learningRemark ? "#1F7A4D" : "#A69C87", margin: 0, fontStyle: "italic" }}>{learningRemark || "No learning notes added yet"}</p>
          )}
        </div>
      )}

      {!isSettled && (
        <button onClick={() => setShowAddBet(!showAddBet)} style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid rgba(184,134,11,0.3)", background: "rgba(184,134,11,0.1)", color: "#D4AF37", fontSize: "12px", fontWeight: "600", cursor: "pointer", marginBottom: showAddBet ? "10px" : "0" }}>
          + Add Another Bet to This Match
        </button>
      )}

      {showAddBet && (
        <div style={{ ...S.card, padding: "12px", background: "rgba(184,134,11,0.08)", display: "flex", flexDirection: "column", gap: "8px" }}>
          <p style={{ fontSize: "11px", fontWeight: "600", color: "#D4AF37", margin: 0 }}>Add Another Bet</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "8px" }}>
            <div>
              <label style={{ ...S.label, fontSize: "10px" }}>TYPE</label>
              <select value={newBet.type} onChange={(e) => setNewBet({ ...newBet, type: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }}>
                <option value="Back">Back</option>
                <option value="Lay">Lay</option>
              </select>
            </div>
            <div>
              <label style={{ ...S.label, fontSize: "10px" }}>SELECTION</label>
              <select value={newBet.selection} onChange={(e) => setNewBet({ ...newBet, selection: e.target.value })} style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }}>
                <option value="">Pick team</option>
                {teams.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ ...S.label, fontSize: "10px" }}>ODDS</label>
              <input type="number" step="0.01" min="1" value={newBet.odds} onChange={(e) => setNewBet({ ...newBet, odds: e.target.value })} placeholder="1.85" style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }} />
            </div>
            <div>
              <label style={{ ...S.label, fontSize: "10px" }}>STAKE (₹)</label>
              <input type="number" min="1" value={newBet.stake} onChange={(e) => setNewBet({ ...newBet, stake: e.target.value })} placeholder="500" style={{ ...S.input, padding: "6px 8px", fontSize: "11px" }} />
              <div style={{ display: "flex", gap: "4px", flexWrap: "wrap", marginTop: "5px" }}>
                {[1, 2, 5, 10].map((percent) => (
                  <button
                    key={percent}
                    type="button"
                    onClick={() => {
                      const stake = Math.max(1, Math.floor((Number(availableBalance || 0) * percent) / 100));
                      setNewBet((p) => ({ ...p, stake: String(stake) }));
                    }}
                    style={{ padding: "3px 7px", borderRadius: "5px", border: "1px solid rgba(184,134,11,0.25)", background: "rgba(184,134,11,0.12)", color: "#D4AF37", fontSize: "10px", fontWeight: "600", cursor: "pointer", fontFamily: "inherit" }}
                  >
                    {percent}%
                  </button>
                ))}
              </div>
              <div style={{ fontSize: "10px", color: "#8A8270", marginTop: "3px" }}>Wallet: {fmt(totalWalletBalance || 0)}</div>
              {Number(lockedAmount) > 0 && <div style={{ fontSize: "10px", color: "#B5720E", marginTop: "1px" }}>🔒 Locked: {fmt(lockedAmount)}</div>}
              <div style={{ fontSize: "10px", color: "#1F7A4D", marginTop: "1px" }}>Available: {fmt(availableBalance || 0)}</div>
            </div>
          </div>

          <div style={{ display: "flex", gap: "6px" }}>
            <button onClick={addAnotherBet} style={{ flex: 1, padding: "8px", borderRadius: "6px", border: "none", background: "rgba(184,134,11,0.3)", color: "#D4AF37", fontSize: "11px", fontWeight: "600", cursor: "pointer" }}>
              Place Bet
            </button>
            <button onClick={() => setShowAddBet(false)} style={{ flex: 1, padding: "8px", borderRadius: "6px", border: "1px solid rgba(27,23,16,0.1)", background: "transparent", color: "#8A8270", fontSize: "11px", fontWeight: "600", cursor: "pointer" }}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function BetRow({ bet, i, matchResult }) {
  const rc = RC[matchResult || bet.result] || RC.Void;
  return (
   <tr
  style={{
    borderBottom: "1px solid rgba(27,23,16,0.04)",
    background: i % 2 === 0 ? "transparent" : "rgba(27,23,16,0.01)",
  }}
>
  <td style={{ padding: "11px 14px", fontSize: "13px", color: "#6B6252" }}>
    {fmtD(bet.date)}
  </td>

  <td style={{ padding: "11px 14px" }}>
    <span style={{ fontSize: "14px", marginRight: "6px" }}>
      {SPORT_ICONS[bet.sport] || "🎯"}
    </span>
    <span style={{ fontSize: "13px", color: "#3A3323" }}>
      {bet.sport}
    </span>
  </td>

  <td
    style={{
      padding: "11px 14px",
      fontSize: "13px",
      color: "#6B6252",
      maxWidth: "160px",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    }}
  >
    {bet.matchName}
  </td>

  <td style={{ padding: "11px 14px", fontSize: "13px", color: "#6B6252" }}>
    {bet.tournament}
  </td>

  {/* TYPE */}
  <td style={{ padding: "11px 14px", fontSize: "13px", color: "#6B6252" }}>
    {bet.isManual ? "Manual" : bet.betType || bet.type || "Back"}
  </td>

  {/* SELECTION */}
  <td style={{ padding: "11px 14px", fontSize: "13px", color: "#6B6252" }}>
    {bet.isManual ? "Manual Entry" : bet.selection || "N/A"}
  </td>

  {/* ODDS */}
  <td
    style={{
      padding: "11px 14px",
      fontFamily: "DM Mono,monospace",
      fontSize: "13px",
      color: "#1B1710",
    }}
  >
    {bet.isManual ? "—" : Number(bet.odds || 0).toFixed(2)}
  </td>

  {/* STAKE */}
  <td
    style={{
      padding: "11px 14px",
      fontFamily: "DM Mono,monospace",
      fontSize: "13px",
      color: "#6B6252",
    }}
  >
    {bet.isManual ? "—" : fmt(bet.stake)}
  </td>

  {/* RESULT */}
  <td style={{ padding: "11px 14px" }}>
    <span
      style={{
        padding: "3px 9px",
        borderRadius: "6px",
        background: rc.badge,
        color: rc.cls,
        fontSize: "11px",
        fontWeight: "700",
        border: `1px solid ${rc.border}`,
      }}
    >
      {matchResult || bet.result}
    </span>
  </td>

  {/* P/L */}
  <td
    style={{
      padding: "11px 14px",
      fontFamily: "DM Mono,monospace",
      fontSize: "13px",
      fontWeight: "700",
      color:
        Number(bet.profitLoss) > 0
          ? "#1F7A4D"
          : Number(bet.profitLoss) < 0
          ? "#9B2C2C"
          : "#8A8270",
    }}
  >
    {pl(bet.profitLoss)}
  </td>

  {/* REMARK */}
  <td
    style={{
      padding: "11px 14px",
      fontSize: "13px",
      color: "#D4AF37",
      maxWidth: "200px",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    }}
    title={bet.remark}
  >
    {bet.remark ? `📝 ${bet.remark}` : "—"}
  </td>

  {/* LEARNING */}
  <td
    style={{
      padding: "11px 14px",
      fontSize: "13px",
      color: "#1F7A4D",
      maxWidth: "200px",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    }}
    title={bet.learningRemark}
  >
    {bet.learningRemark ? `💡 ${bet.learningRemark}` : "—"}
  </td>
</tr>
  );
}

function Dashboard({ user, onUpdateUser, onLogout }) {
  const [bets, setBets] = useState((user && user.bets) ? user.bets : []);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [view, setView] = useState("grid");
  const [showAdd, setShowAdd] = useState(false);
  const [showWallet, setShowWallet] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const [showManualBetModal, setShowManualBetModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [customSports, setCustomSports] = useState(JSON.parse(localStorage.getItem("customSports") || "{}"));
  const [customTournaments, setCustomTournaments] = useState(JSON.parse(localStorage.getItem("customTournaments") || "[]"));
  const [statsFilters, setStatsFilters] = useState({ tournament: "all", dateFrom: "", dateTo: "" });

  useEffect(() => {
    if (!user) return;
    fetchBets();
  }, [user]);

  const fetchBets = async () => {
    try {
      const data = await apiCall("/bets");
      setBets(data);
    } catch (e) {
      console.error("Failed to fetch bets:", e);
    }
  };

  const addBet = async (betData) => {
    setLoading(true);
    try {
      const res = await apiCall("/bets", { method: "POST", body: JSON.stringify(betData) });
      if (res.bets) setBets((prev) => [...res.bets, ...prev]);
      else if (res.bet) setBets((prev) => [res.bet, ...prev]);
      onUpdateUser({ walletBalance: res.walletBalance });
    } catch (e) {
      alert(`Failed to add bet: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const updateBet = async (betId, updates) => {
    try {
      const res = await apiCall(`/bets/${betId}`, { method: "PUT", body: JSON.stringify(updates) });
      setBets((prev) => prev.map((b) => (b.id === betId ? res.bet : b)));
      onUpdateUser({ walletBalance: res.walletBalance });
    } catch (e) {
      alert(`Failed to update bet: ${e.message}`);
    }
  };

  const deleteBet = async (betId) => {
    try {
      const res = await apiCall(`/bets/${betId}`, { method: "DELETE" });
      setBets((prev) => prev.filter((b) => b.id !== betId));
      onUpdateUser({ walletBalance: res.walletBalance });
    } catch (e) {
      alert(`Failed to delete bet: ${e.message}`);
    }
  };

  const handleDeposit = async (amount) => {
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
  const matchSummaryMap = useMemo(() => Object.fromEntries(matchSummaries.map((m) => [m.key, m])), [matchSummaries]);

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
      }, 0);
  }, [bets]);

  const availableBalance = useMemo(() => {
    return Math.max(0, Number(user.walletBalance || 0) - lockedAmount);
  }, [user.walletBalance, lockedAmount]);

  const filteredMatchSummaries = useMemo(() => {
    const list = matchSummaries.filter((m) => {
      const searchText = `${m.matchName || ""} ${m.tournament || ""}`.toLowerCase();
      if (filters.search && !searchText.includes(filters.search.toLowerCase())) return false;
      if (filters.sport !== "all" && m.sport !== filters.sport) return false;
      if (filters.tournament !== "all" && m.tournament !== filters.tournament) return false;
      if (filters.result !== "all" && m.result !== filters.result) return false;
      if (filters.betType !== "all" && !m.bets.some((b) => (b.betType || b.type || "Back") === filters.betType)) return false;
      if (filters.dateFrom && m.date < filters.dateFrom) return false;
      if (filters.dateTo && m.date > filters.dateTo) return false;
      if (filters.oddsMin && !m.bets.some((b) => Number(b.odds) >= parseFloat(filters.oddsMin))) return false;
      if (filters.oddsMax && !m.bets.some((b) => Number(b.odds) <= parseFloat(filters.oddsMax))) return false;
      if (filters.stakeMin && m.totalStake < parseFloat(filters.stakeMin)) return false;
      if (filters.stakeMax && m.totalStake > parseFloat(filters.stakeMax)) return false;
      return true;
    });

    list.sort((a, b) => {
      const getVal = (item) => {
        if (filters.sortBy === "stake") return Number(item.totalStake || 0);
        if (filters.sortBy === "profitLoss") return Number(item.netPL || 0);
        if (filters.sortBy === "odds") return Math.max(...item.bets.map((bet) => Number(bet.odds || 0)), 0);
        if (filters.sortBy === "sport") return item.sport || "";
        return item.date || "";
      };
      const va = getVal(a);
      const vb = getVal(b);
      if (typeof va === "string") return filters.sortDir === "asc" ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
      return filters.sortDir === "asc" ? va - vb : vb - va;
    });

    return list;
  }, [matchSummaries, filters]);

  const filteredSorted = useMemo(() => filteredMatchSummaries.flatMap((m) => m.bets), [filteredMatchSummaries]);
  const uniqueTournaments = useMemo(() => [...new Set(bets.map((b) => b.tournament))], [bets]);
  const isFiltered = Object.entries(filters).some(([k, v]) => k !== "sortBy" && k !== "sortDir" && v && v !== "all");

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
              <div style={{ fontSize: "10px", color: "#B8860B", fontWeight: "700", letterSpacing: "2px" }}>PORTFOLIO TRACKER</div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <button onClick={() => setShowWallet(true)} className="nav-btn" style={{ display: "flex", alignItems: "center", gap: "7px", padding: "9px 14px", borderRadius: "10px", border: "1px solid rgba(27,23,16,0.08)", background: "#FFFFFF", color: "#6B6252", cursor: "pointer", fontSize: "13px", fontWeight: "600", fontFamily: "inherit" }}>
              <Wallet size={14} />
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", lineHeight: 1.15 }}>
                <span style={{ fontSize: "10px", color: "#A69C87", fontWeight: "600" }}>Available</span>
                <span style={{ fontFamily: "DM Mono,monospace", fontSize: "13px" }}>{fmt(availableBalance)}</span>
              </div>
            </button>

            <button onClick={() => setShowCalculator(true)} className="nav-btn" style={{ display: "flex", alignItems: "center", gap: "7px", padding: "9px 14px", borderRadius: "10px", border: "1px solid rgba(27,23,16,0.08)", background: "#FFFFFF", color: "#6B6252", cursor: "pointer", fontSize: "13px", fontWeight: "600", fontFamily: "inherit" }}>
              <Calculator size={14} />
              Calculator
            </button>

            <button onClick={() => setShowAdd(true)} className="action-btn" style={{ display: "flex", alignItems: "center", gap: "8px", padding: "9px 18px", borderRadius: "10px", border: "none", cursor: "pointer", fontSize: "13px", fontWeight: "700", fontFamily: "inherit", background: "linear-gradient(135deg,#B8860B,#D4AF37)", color: "#1B1710", boxShadow: "0 3px 14px rgba(184,134,11,0.35)" }}>
              <Plus size={15} />
              Paper Trading
            </button>

            <button onClick={() => setShowManualBetModal(true)} className="nav-btn" style={{ display: "flex", alignItems: "center", gap: "7px", padding: "9px 14px", borderRadius: "10px", border: "1px solid rgba(184,134,11,0.35)", background: "rgba(184,134,11,0.08)", color: "#B8860B", cursor: "pointer", fontSize: "13px", fontWeight: "700", fontFamily: "inherit" }}>
              <Plus size={14} />
              Add Profit/Loss
            </button>

            <div style={{ width: "1px", height: "26px", background: "rgba(27,23,16,0.1)" }} />

            <div style={{ display: "flex", alignItems: "center", gap: "9px", padding: "6px 12px 6px 6px", borderRadius: "10px", border: "1px solid rgba(27,23,16,0.08)", background: "#FFFFFF" }}>
              <div style={{ width: "28px", height: "28px", borderRadius: "8px", background: "rgba(184,134,11,0.18)", display: "flex", alignItems: "center", justifyContent: "center", color: "#B8860B", flexShrink: 0 }}>
                <UserCircle2 size={15} />
              </div>
              <span style={{ fontSize: "13px", fontWeight: "600", color: "#4A4234" }}>{user.username}</span>
              <button onClick={onLogout} className="nav-btn" style={{ background: "none", border: "none", cursor: "pointer", color: "#A69C87", display: "flex", padding: "2px", marginLeft: "2px" }}>
                <LogOut size={14} />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: "1400px", margin: "0 auto", padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
        <StatsCards bets={bets} statsFilters={statsFilters} onStatsFilterChange={setStatsFilters} />
        <FiltersBar bets={bets} filters={filters} onChange={setFilters} />

        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px", flexWrap: "wrap", gap: "10px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <h2 style={{ fontSize: "15px", fontWeight: "700", color: "#4A4234" }}>
                {isFiltered ? `${filteredMatchSummaries.length} of ${matchSummaries.length}` : filteredMatchSummaries.length} MATCHES
              </h2>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <div style={{ display: "flex", background: "#FFFFFF", borderRadius: "10px", padding: "3px", border: "1px solid rgba(27,23,16,0.08)" }}>
                {[ ["grid", <LayoutGrid size={13} />], ["table", <AlignJustify size={13} />] ].map(([v, icon]) => (
                  <button key={v} onClick={() => setView(v)} style={{ padding: "6px 10px", borderRadius: "7px", border: "none", cursor: "pointer", background: view === v ? "rgba(184,134,11,0.18)" : "transparent", color: view === v ? "#B8860B" : "#A69C87", display: "flex", fontFamily: "inherit" }}>
                    {icon}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredMatchSummaries.length === 0 ? (
            <div style={{ ...S.card, padding: "48px 20px", textAlign: "center" }}>
              <Target size={36} color="#B8A98C" style={{ margin: "0 auto 12px" }} />
              <p style={{ fontSize: "15px", fontWeight: "600", color: "#8A8270" }}>{matchSummaries.length === 0 ? "No bets yet — add your first one." : "No matches match your filters"}</p>
              {isFiltered && <button onClick={() => setFilters(DEFAULT_FILTERS)} style={{ marginTop: "12px", padding: "8px 18px", borderRadius: "8px", border: "1px solid rgba(184,134,11,0.3)", background: "rgba(184,134,11,0.1)", color: "#D4AF37", cursor: "pointer", fontSize: "13px", fontWeight: "600", fontFamily: "inherit" }}>Clear filters</button>}
            </div>
          ) : view === "grid" ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(320px,1fr))", gap: "16px" }}>
              {filteredMatchSummaries.map((summary) => (
                <MatchCard key={summary.key} bets={summary.bets} onUpdateBet={updateBet} onAddBet={addBet} onDeleteBet={deleteBet} availableBalance={availableBalance} lockedAmount={lockedAmount} totalWalletBalance={user.walletBalance} />
              ))}
            </div>
          ) : (
            <div style={{ ...S.card, overflow: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid rgba(27,23,16,0.06)" }}>
                    {["Date", "Sport", "Match", "Tournament", "Type", "Selection", "Odds", "Stake", "Result", "P/L", "Remark", "Learning"].map((h) => (
                      <th key={h} style={{ padding: "10px 14px", textAlign: "left", fontSize: "11px", fontWeight: "700", color: "#A69C87", letterSpacing: "0.5px", whiteSpace: "nowrap" }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredSorted.map((b, i) => (
                    <BetRow key={b.id} bet={b} i={i} matchResult={matchSummaryMap[getMatchKey(b)]?.result} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {showAdd && (
        <AddBetModal
          onAdd={addBet}
          onClose={() => setShowAdd(false)}
          tournaments={[...new Set([...uniqueTournaments, ...customTournaments])]}
          onAddTournament={(updated) => { setCustomTournaments(updated); localStorage.setItem("customTournaments", JSON.stringify(updated)); }}
          customSports={customSports}
          onAddSport={setCustomSports}
          availableBalance={availableBalance}
          lockedAmount={lockedAmount}
          totalWalletBalance={user.walletBalance}
        />
      )}
      {showWallet && <WalletModal balance={user.walletBalance} lockedAmount={lockedAmount} onDeposit={handleDeposit} onWithdraw={handleWithdraw} onClose={() => setShowWallet(false)} />}
      {showCalculator && <TradingCalculatorModal onClose={() => setShowCalculator(false)} />}
      {showManualBetModal && (
        <ManualBetModal
          onAdd={addBet}
          onClose={() => setShowManualBetModal(false)}
          tournaments={[...new Set([...uniqueTournaments, ...customTournaments])]}
          onAddTournament={(updated) => { setCustomTournaments(updated); localStorage.setItem("customTournaments", JSON.stringify(updated)); }}
          customSports={customSports}
          onAddSport={setCustomSports}
        />
      )}
      {loading && <div style={{ position: "fixed", right: 20, bottom: 20, background: "rgba(27, 20, 10, 0.85)", color: "#1B1710", padding: "8px 12px", borderRadius: 8 }}>Saving...</div>}
    </div>
  );
}

const API_BASE = "https://bet-tracking-website.onrender.com/api";

const apiCall = async (endpoint, options = {}) => {
  const token = localStorage.getItem("betvault_token");
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: "Network error" }));
    throw new Error(err.message || `HTTP ${res.status}`);
  }

  return res.json();
};

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("betvault_token");
    if (token) {
      apiCall("/users/me")
        .then(setUser)
        .catch(() => localStorage.removeItem("betvault_token"))
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const handleLogin = (userData, token) => {
    localStorage.setItem("betvault_token", token);
    setUser(userData);
  };

  const handleLogout = () => {
    localStorage.removeItem("betvault_token");
    setUser(null);
  };

  const updateUser = (updates) => {
    setUser((prev) => ({ ...prev, ...updates }));
  };

  if (loading) {
    return <div style={{ minHeight: "100vh", background: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", color: "#1B1710" }}>Loading...</div>;
  }

  if (!user) return <AuthPage onLogin={handleLogin} />;
  return <Dashboard user={user} onUpdateUser={updateUser} onLogout={handleLogout} />;
}