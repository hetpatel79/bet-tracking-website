import { useState } from "react";
import { Eye, EyeOff, Mail, Lock, AtSign, AlertCircle, Calculator, LogIn, UserPlus, KeyRound, CheckCircle2, ArrowLeft } from "lucide-react";
import { S } from "./ui.jsx";
import { apiCall } from "./api.js";
import { TradingCalculatorModal } from "./TradingCalculator.jsx";
import { SECURITY_QUESTIONS, questionText, MIN_ANSWER_LENGTH } from "../shared/securityQuestions.js";

const DEFAULT_SECURITY = [
  { id: "pet", answer: "" },
  { id: "school", answer: "" },
  { id: "city", answer: "" },
];

const lockMessage = (e) => {
  const until = e.data?.lockedUntil ? new Date(e.data.lockedUntil) : null;
  const when = until && !isNaN(until) ? ` Try again after ${until.toLocaleString()}.` : "";
  return `${e.message}${when}`;
};

export function AuthPage({ onLogin, notice = "" }) {
  const [mode, setMode] = useState("login");
  const [f, setF] = useState({ username: "", email: "", password: "", confirm: "" });
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const [security, setSecurity] = useState(DEFAULT_SECURITY);
  const [canReset, setCanReset] = useState(false); // "Forgot password?" is only offered after a wrong password
  const [info, setInfo] = useState(notice);
  const [fg, setFg] = useState({ questions: null, qid: "", answer: "", pw: "", pw2: "" });

  const field = (key, val) => setF((p) => ({ ...p, [key]: val }));

  const handleLogin = async () => {
    if (!f.username || !f.password) {
      setErr("Username and password required");
      return;
    }
    setLoading(true);
    setErr("");
    setInfo("");
    setCanReset(false);
    try {
      const res = await apiCall("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: f.username, password: f.password }),
      });
      onLogin(res.user, res.token);
    } catch (e) {
      setCanReset((e.status === 401 || e.status === 403) && !!e.data?.canReset); // shown from the first wrong password
      setErr(e.status === 423 ? lockMessage(e) : e.message);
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
    if (security.some((q) => q.answer.trim().length < MIN_ANSWER_LENGTH)) {
      setErr(`Answer all 3 security questions (at least ${MIN_ANSWER_LENGTH} characters each)`);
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
          securityQuestions: security,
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
    setInfo("");
    setCanReset(false);
    setSecurity(DEFAULT_SECURITY);
    setFg({ questions: null, qid: "", answer: "", pw: "", pw2: "" });
    setF({ username: "", email: "", password: "", confirm: "" });
  };

  const setSec = (i, patch) => setSecurity((rows) => rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  // Forgot password: step 1 shows the account's 3 questions, step 2 checks one answer and sets a new password
  const startForgot = () => {
    setMode("forgot");
    setErr("");
    setInfo("");
    setFg({ questions: null, qid: "", answer: "", pw: "", pw2: "" });
  };

  const loadQuestions = async () => {
    if (!f.username.trim()) {
      setErr("Enter your username or email");
      return;
    }
    setLoading(true);
    setErr("");
    try {
      const res = await apiCall("/auth/forgot/questions", { method: "POST", body: JSON.stringify({ username: f.username.trim() }) });
      setFg({ questions: res.questions, qid: res.questions[0], answer: "", pw: "", pw2: "" });
    } catch (e) {
      setErr(e.status === 423 ? lockMessage(e) : e.message);
    } finally {
      setLoading(false);
    }
  };

  const submitReset = async () => {
    if (fg.answer.trim().length < MIN_ANSWER_LENGTH) {
      setErr("Type your answer");
      return;
    }
    if (fg.pw.length < 4) {
      setErr("New password must be at least 4 characters");
      return;
    }
    if (fg.pw !== fg.pw2) {
      setErr("Passwords don't match");
      return;
    }
    setLoading(true);
    setErr("");
    try {
      const res = await apiCall("/auth/forgot/reset", {
        method: "POST",
        body: JSON.stringify({ username: f.username.trim(), questionId: fg.qid, answer: fg.answer, newPassword: fg.pw }),
      });
      const name = f.username.trim();
      sw("login");
      setF({ username: name, email: "", password: "", confirm: "" });
      setInfo(res.message || "Password changed. Please sign in.");
    } catch (e) {
      if (e.status === 423) {
        setErr(lockMessage(e));
        setFg((p) => ({ ...p, questions: null, answer: "" }));
      } else {
        setErr(e.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const onKey = (e) => {
    if (e.key === "Enter" && !loading) {
      if (mode === "login") handleLogin();
      else if (mode === "signup") handleSignup();
      else if (fg.questions) submitReset();
      else loadQuestions();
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
          {mode !== "forgot" && <div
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
          </div>}

          {mode === "forgot" && (
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "18px" }}>
              <button onClick={() => sw("login")} aria-label="Back to sign in" style={{ background: "none", border: "none", cursor: "pointer", color: "#8A8270", padding: 0, display: "flex" }}>
                <ArrowLeft size={18} />
              </button>
              <div style={{ fontFamily: "'Fraunces', serif", fontSize: "19px", fontWeight: "600", color: "#1B1710" }}>Reset password</div>
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {info && (
              <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "9px 12px", background: "rgba(46,125,50,0.09)", border: "1px solid rgba(46,125,50,0.25)", borderRadius: "8px" }}>
                <CheckCircle2 size={13} color="#2E7D32" style={{ flexShrink: 0 }} />
                <span style={{ fontSize: "13px", color: "#2E7D32" }}>{info}</span>
              </div>
            )}
            <div>
              <label style={S.label}>{mode === "signup" ? "USERNAME" : "USERNAME OR EMAIL"}</label>
              <div style={{ position: "relative" }}>
                <AtSign size={14} color="#B8860B" style={{ position: "absolute", left: "11px", top: "50%", transform: "translateY(-50%)" }} />
                <input
                  value={f.username}
                  onChange={(e) => field("username", e.target.value)}
                  placeholder={mode === "signup" ? "your_username" : "username or email"}
                  style={{ ...S.input, paddingLeft: "34px" }}
                  onKeyDown={onKey}
                  disabled={mode === "forgot" && !!fg.questions}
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

            {mode !== "forgot" && <div>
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
            </div>}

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

            {mode === "signup" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <div>
                  <label style={{ ...S.label, display: "flex", alignItems: "center", gap: "6px" }}>
                    <KeyRound size={12} color="#B8860B" /> SECURITY QUESTIONS
                  </label>
                  <div style={{ fontSize: "12px", color: "#8A8270", lineHeight: 1.4 }}>
                    Pick 3 different questions. If you forget your password, answering any one of them lets you reset it.
                  </div>
                </div>
                {security.map((row, i) => (
                  <div key={i} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    <select value={row.id} onChange={(e) => setSec(i, { id: e.target.value })} style={S.input} aria-label={`Security question ${i + 1}`}>
                      {SECURITY_QUESTIONS.filter((q) => q.id === row.id || !security.some((o) => o.id === q.id)).map((q) => (
                        <option key={q.id} value={q.id}>{q.text}</option>
                      ))}
                    </select>
                    <input
                      value={row.answer}
                      onChange={(e) => setSec(i, { answer: e.target.value })}
                      placeholder="Your answer"
                      maxLength={100}
                      style={S.input}
                      aria-label={`Answer ${i + 1}`}
                    />
                  </div>
                ))}
              </div>
            )}

            {mode === "forgot" && fg.questions && (
              <>
                <div>
                  <label style={S.label}>ANSWER ANY ONE QUESTION</label>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {fg.questions.map((id) => (
                      <label key={id} style={{ display: "flex", gap: "8px", alignItems: "flex-start", fontSize: "13px", color: "#1B1710", cursor: "pointer" }}>
                        <input type="radio" name="fq" checked={fg.qid === id} onChange={() => setFg((p) => ({ ...p, qid: id, answer: "" }))} style={{ marginTop: "3px", accentColor: "#B8860B" }} />
                        {questionText(id)}
                      </label>
                    ))}
                  </div>
                </div>
                <input value={fg.answer} onChange={(e) => setFg((p) => ({ ...p, answer: e.target.value }))} placeholder="Your answer" style={S.input} aria-label="Security answer" onKeyDown={onKey} />
                <input type={showPw ? "text" : "password"} value={fg.pw} onChange={(e) => setFg((p) => ({ ...p, pw: e.target.value }))} placeholder="New password" style={S.input} aria-label="New password" onKeyDown={onKey} />
                <input type={showPw ? "text" : "password"} value={fg.pw2} onChange={(e) => setFg((p) => ({ ...p, pw2: e.target.value }))} placeholder="Confirm new password" style={S.input} aria-label="Confirm new password" onKeyDown={onKey} />
              </>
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

            {mode === "login" && canReset && (
              <button type="button" onClick={startForgot} style={{ background: "none", border: "none", color: "#B8860B", fontWeight: "700", fontSize: "13px", cursor: "pointer", fontFamily: "inherit", textAlign: "center", padding: 0 }}>
                Forgot password?
              </button>
            )}

            <button
              onClick={mode === "login" ? handleLogin : mode === "signup" ? handleSignup : fg.questions ? submitReset : loadQuestions}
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
              ) : mode === "forgot" ? (
                <>
                  <KeyRound size={16} />
                  {fg.questions ? "Reset Password" : "Show My Questions"}
                </>
              ) : (
                <>
                  <UserPlus size={16} />
                  Create Account
                </>
              )}
            </button>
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
