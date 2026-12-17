import { useState } from "react";
import { X, UserCircle2, KeyRound, AlertTriangle, LogOut, ShieldQuestion, CheckCircle2 } from "lucide-react";
import { S, useBackLayer } from "./ui.jsx";
import { apiCall } from "./api.js";
import { SECURITY_QUESTIONS, questionText, MIN_ANSWER_LENGTH } from "../shared/securityQuestions.js";

const warnBox = { display: "flex", gap: "8px", padding: "10px 12px", background: "rgba(184,134,11,0.1)", border: "1px solid rgba(184,134,11,0.35)", borderRadius: "8px", fontSize: "12.5px", color: "#6B4E06", lineHeight: 1.4 };

// Profile: shows the account and lets the user change the password with the old one, or with a security answer
export function ProfileModal({ user, onClose, onLogout, onPasswordChanged, onUsernameChanged }) {
  useBackLayer(true, onClose);
  const [view, setView] = useState("home"); // home | old | forgot
  const [oldPw, setOldPw] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [questions, setQuestions] = useState(null);
  const [qid, setQid] = useState("");
  const [answer, setAnswer] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [sqPw, setSqPw] = useState("");
  const [newName, setNewName] = useState("");
  const [namePw, setNamePw] = useState("");
  const [sq, setSq] = useState([{ id: "pet", answer: "" }, { id: "school", answer: "" }, { id: "city", answer: "" }]);
  const [done, setDone] = useState("");
  const [pwBlocked, setPwBlocked] = useState(false); // 3 wrong tries (old password or answer): wait 24 hours, stay signed in
  const [nameBlocked, setNameBlocked] = useState(false);
  const [sqBlocked, setSqBlocked] = useState(false); // 3 wrong passwords: this action waits 24 hours, the user stays signed in

  const setRow = (i, patch) => setSq((rows) => rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  const submitSq = async () => {
    if (!sqPw) return setErr("Enter your login password");
    if (sq.some((r) => r.answer.trim().length < MIN_ANSWER_LENGTH)) return setErr(`Answer all 3 questions (at least ${MIN_ANSWER_LENGTH} characters each)`);
    setLoading(true);
    setErr("");
    try {
      const res = await apiCall("/auth/security-questions", { method: "POST", body: JSON.stringify({ password: sqPw, securityQuestions: sq }) });
      setDone(res.message);
      go("home");
      setDone(res.message);
    } catch (e) {
      if (e.status === 429) setSqBlocked(true);
      setErr(e.message);
      setSqPw("");
    } finally {
      setLoading(false);
    }
  };

  const submitName = async () => {
    const name = newName.trim();
    if (!/^[A-Za-z0-9._-]{3,30}$/.test(name)) return setErr("Username must be 3 to 30 letters, numbers, dots, dashes or underscores (no spaces or @)");
    if (!namePw) return setErr("Enter your login password");
    setLoading(true);
    setErr("");
    try {
      const res = await apiCall("/auth/change-username", { method: "POST", body: JSON.stringify({ username: name, password: namePw }) });
      onUsernameChanged(res.username);
      go("home");
      setDone("Username changed.");
    } catch (e) {
      if (e.status === 429) setNameBlocked(true);
      setErr(e.message);
      setNamePw("");
    } finally {
      setLoading(false);
    }
  };

  const go = (v) => {
    setView(v);
    setErr("");
    setOldPw("");
    setPw("");
    setPw2("");
    setAnswer("");
    setQuestions(null);
    setDone("");
    setSqPw("");
    setNewName("");
    setNamePw("");
  };

  const handleError = (e) => {
    if (e.status === 429) setPwBlocked(true);
    setErr(e.message);
  };

  const checkNew = () => {
    if (pw.length < 4) return "New password must be at least 4 characters";
    if (pw !== pw2) return "Passwords don't match";
    return "";
  };

  const submitOld = async () => {
    if (!oldPw) return setErr("Enter your old password");
    const bad = checkNew();
    if (bad) return setErr(bad);
    setLoading(true);
    setErr("");
    try {
      const res = await apiCall("/auth/change-password", { method: "POST", body: JSON.stringify({ oldPassword: oldPw, newPassword: pw }) });
      onPasswordChanged(res.message);
    } catch (e) {
      handleError(e);
    } finally {
      setLoading(false);
    }
  };

  const loadQuestions = async () => {
    setLoading(true);
    setErr("");
    try {
      const res = await apiCall("/auth/forgot/questions", { method: "POST", body: JSON.stringify({ username: user.username }) });
      setQuestions(res.questions);
      setQid(res.questions[0]);
    } catch (e) {
      handleError(e);
    } finally {
      setLoading(false);
    }
  };

  const submitAnswer = async () => {
    if (answer.trim().length < MIN_ANSWER_LENGTH) return setErr("Type your answer");
    const bad = checkNew();
    if (bad) return setErr(bad);
    setLoading(true);
    setErr("");
    try {
      const res = await apiCall("/auth/change-password", { method: "POST", body: JSON.stringify({ questionId: qid, answer, newPassword: pw }) });
      onPasswordChanged(res.message);
    } catch (e) {
      handleError(e);
    } finally {
      setLoading(false);
    }
  };

  const goldBtn = { ...S.btn, width: "100%", padding: "12px", background: "linear-gradient(135deg,#B8860B,#D4AF37)", color: "#1B1710", fontWeight: "700", fontSize: "14px", opacity: loading ? 0.7 : 1, cursor: loading ? "not-allowed" : "pointer" };
  const linkBtn = { background: "none", border: "none", color: "#B8860B", fontWeight: "700", fontSize: "13px", cursor: "pointer", fontFamily: "inherit", padding: 0 };

  const newFields = (
    <>
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password" aria-label="New password" style={S.input} />
      <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Confirm new password" aria-label="Confirm new password" style={S.input} />
      <div style={warnBox}>
        <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: "1px" }} />
        <span>For your security, changing the password signs you out from all devices, including this one. You will sign in again with the new password.</span>
      </div>
    </>
  );

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(27, 20, 10, 0.55)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "20px" }}>
      <div style={{ ...S.card, width: "100%", maxWidth: "380px", maxHeight: "92vh", overflowY: "auto", padding: "26px", boxShadow: "0 30px 60px rgba(120, 90, 20, 0.14)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "18px" }}>
          <h2 style={{ fontSize: "17px", fontWeight: "800", color: "#1B1710" }}>{view === "home" ? "Account" : view === "sq" ? "Security questions" : "Change password"}</h2>
          <button onClick={onClose} aria-label="Close" style={{ background: "none", border: "none", cursor: "pointer", color: "#8A8270", display: "flex" }}>
            <X size={18} />
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {view === "home" && (
            <>
              {done && (
                <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "9px 12px", background: "rgba(46,125,50,0.09)", border: "1px solid rgba(46,125,50,0.25)", borderRadius: "8px", fontSize: "13px", color: "#2E7D32" }}>
                  <CheckCircle2 size={14} /> {done}
                </div>
              )}
              <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px", borderRadius: "12px", background: "rgba(184,134,11,0.08)" }}>
                <UserCircle2 size={34} color="#B8860B" />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: "700", color: "#1B1710" }}>{user.username}</div>
                  {user.email && <div style={{ fontSize: "12.5px", color: "#8A8270", overflow: "hidden", textOverflow: "ellipsis" }}>{user.email}</div>}
                </div>
              </div>
              <button onClick={() => go("name")} style={{ ...S.btn, width: "100%", padding: "12px", border: "1px solid rgba(184,134,11,0.4)", background: "#FFFFFF", color: "#6B4E06", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", cursor: "pointer" }}>
                <UserCircle2 size={15} /> Change username
              </button>
              <button onClick={() => go("old")} style={{ ...goldBtn, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
                <KeyRound size={15} /> Change password
              </button>
              <button onClick={() => go("sq")} style={{ ...S.btn, width: "100%", padding: "12px", border: "1px solid rgba(184,134,11,0.4)", background: "#FFFFFF", color: "#6B4E06", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", cursor: "pointer" }}>
                <ShieldQuestion size={15} /> Change security questions
              </button>
              <button onClick={onLogout} style={{ ...S.btn, width: "100%", padding: "12px", border: "1px solid rgba(27,23,16,0.12)", background: "#FFFFFF", color: "#6B6252", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", cursor: "pointer" }}>
                <LogOut size={15} /> Log out
              </button>
            </>
          )}

          {view === "sq" && (
            <>
              <div style={{ fontSize: "12.5px", color: "#8A8270", lineHeight: 1.4 }}>
                Pick 3 different questions. Any one answer can reset your password. This replaces your old questions.
              </div>
              {sq.map((row, i) => (
                <div key={i} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <select value={row.id} onChange={(e) => setRow(i, { id: e.target.value })} style={S.input} aria-label={`Security question ${i + 1}`}>
                    {SECURITY_QUESTIONS.filter((q) => q.id === row.id || !sq.some((o) => o.id === q.id)).map((q) => (
                      <option key={q.id} value={q.id}>{q.text}</option>
                    ))}
                  </select>
                  <input value={row.answer} onChange={(e) => setRow(i, { answer: e.target.value })} placeholder="Your answer" maxLength={100} style={S.input} aria-label={`Answer ${i + 1}`} />
                </div>
              ))}
              <input type="password" value={sqPw} onChange={(e) => setSqPw(e.target.value)} placeholder="Your login password" aria-label="Login password" style={S.input} disabled={sqBlocked} />
              {err && <div style={{ fontSize: "13px", color: "#B23B3B" }}>{err}</div>}
              <button onClick={submitSq} disabled={loading || sqBlocked} style={{ ...goldBtn, opacity: loading || sqBlocked ? 0.6 : 1 }}>{loading ? "Please wait..." : "Save security questions"}</button>
              <button onClick={() => go("home")} style={{ ...linkBtn, color: "#8A8270" }}>Back</button>
            </>
          )}

          {view === "name" && (
            <>
              <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={30} autoCapitalize="none" autoCorrect="off" placeholder="New username" aria-label="New username" style={S.input} />
              <input type="password" value={namePw} onChange={(e) => setNamePw(e.target.value)} placeholder="Your login password" aria-label="Login password" style={S.input} />
              {err && <div style={{ fontSize: "13px", color: "#B23B3B" }}>{err}</div>}
              <button onClick={submitName} disabled={loading || nameBlocked} style={{ ...goldBtn, opacity: loading || nameBlocked ? 0.6 : 1 }}>{loading ? "Please wait..." : "Change username"}</button>
              <button onClick={() => go("home")} style={{ ...linkBtn, color: "#8A8270" }}>Back</button>
            </>
          )}

          {view === "old" && (
            <>
              <input type="password" value={oldPw} onChange={(e) => setOldPw(e.target.value)} placeholder="Old password" aria-label="Old password" style={S.input} />
              {newFields}
              {err && <div style={{ fontSize: "13px", color: "#B23B3B" }}>{err}</div>}
              <button onClick={submitOld} disabled={loading || pwBlocked} style={{ ...goldBtn, opacity: loading || pwBlocked ? 0.6 : 1 }}>{loading ? "Please wait..." : "Change password"}</button>
              <button onClick={() => go("forgot")} style={linkBtn}>I don't know my old password</button>
              <button onClick={() => go("home")} style={{ ...linkBtn, color: "#8A8270" }}>Back</button>
            </>
          )}

          {view === "forgot" && (
            <>
              {!questions ? (
                <>
                  <div style={{ fontSize: "13px", color: "#4A4234", lineHeight: 1.4 }}>Answer one of your security questions to set a new password.</div>
                  {err && <div style={{ fontSize: "13px", color: "#B23B3B" }}>{err}</div>}
                  <button onClick={loadQuestions} disabled={loading} style={goldBtn}>{loading ? "Please wait..." : "Show my questions"}</button>
                </>
              ) : (
                <>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {questions.map((id) => (
                      <label key={id} style={{ display: "flex", gap: "8px", alignItems: "flex-start", fontSize: "13px", color: "#1B1710", cursor: "pointer" }}>
                        <input type="radio" name="pq" checked={qid === id} onChange={() => { setQid(id); setAnswer(""); }} style={{ marginTop: "3px", accentColor: "#B8860B" }} />
                        {questionText(id)}
                      </label>
                    ))}
                  </div>
                  <input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Your answer" aria-label="Security answer" style={S.input} />
                  {newFields}
                  {err && <div style={{ fontSize: "13px", color: "#B23B3B" }}>{err}</div>}
                  <button onClick={submitAnswer} disabled={loading || pwBlocked} style={{ ...goldBtn, opacity: loading || pwBlocked ? 0.6 : 1 }}>{loading ? "Please wait..." : "Change password"}</button>
                </>
              )}
              {!questions && null}
              <button onClick={() => go("old")} style={{ ...linkBtn, color: "#8A8270" }}>Back</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
