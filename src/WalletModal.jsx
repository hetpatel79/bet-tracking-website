import { X } from "lucide-react";
import { useState } from "react";
import { S, useBackLayer } from "./ui.jsx";
import { fmt } from "./matchData.js";

export function WalletModal({ balance, lockedAmount, onDeposit, onWithdraw, onClose }) {
  useBackLayer(true, onClose);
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
      setErr(`Max withdrawable: ${fmt(available)} (${fmt(lockedAmount)} locked in ongoing matches)`);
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

        <div style={{ padding: "16px 0 20px", borderBottom: "1px solid rgba(27,23,16,0.06)" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
            <div style={{ textAlign: "center", padding: "12px 8px", borderRadius: "12px", background: "rgba(31,122,77,0.08)" }}>
              <p style={{ fontSize: "10px", color: "#1F7A4D", marginBottom: "4px", fontWeight: "800", letterSpacing: "1px" }}>AVAILABLE TO USE</p>
              <p style={{ fontSize: "20px", fontWeight: "800", color: "#1B1710", fontFamily: "DM Mono,monospace", letterSpacing: "-0.5px" }}>{fmt(available)}</p>
            </div>
            <div style={{ textAlign: "center", padding: "12px 8px", borderRadius: "12px", background: "rgba(181,114,14,0.08)" }}>
              <p style={{ fontSize: "10px", color: "#B5720E", marginBottom: "4px", fontWeight: "800", letterSpacing: "1px" }}>LOCKED</p>
              <p style={{ fontSize: "20px", fontWeight: "800", color: "#1B1710", fontFamily: "DM Mono,monospace", letterSpacing: "-0.5px" }}>{fmt(Number(lockedAmount) || 0)}</p>
            </div>
          </div>
          <p style={{ fontSize: "11px", color: "#A69C87", marginTop: "10px", textAlign: "center" }}>Total {fmt(balance)}. Locked is money in the entries of upcoming / ongoing matches, free again when you enter the result.</p>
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
