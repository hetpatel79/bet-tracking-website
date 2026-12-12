import { useEffect, useRef } from "react";
import { pushLayer } from "./backNav.js";

// While `active`, the phone's back gesture calls onBack (to close this popup or page)
export function useBackLayer(active, onBack) {
  const ref = useRef(onBack);
  ref.current = onBack;
  useEffect(() => (active ? pushLayer(() => ref.current()) : undefined), [active]);
}

// Shared look of cards, fields and toggle buttons
export const S = {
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

export function CalcToggle({ options, value, onChange }) {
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

// Bottom-safe popup used by the entry forms: scrolls when the form is taller than the screen
export function Sheet({ title, subtitle, onClose, children, maxWidth = 440 }) {
  useBackLayer(true, onClose);
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(27, 20, 10, 0.55)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "16px" }}>
      <div role="dialog" aria-label={title} style={{ ...S.card, width: "100%", maxWidth, maxHeight: "100%", overflowY: "auto", padding: "clamp(16px, 4.5vw, 24px)" }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px", marginBottom: "16px" }}>
          <div>
            <h2 style={{ fontSize: "17px", fontWeight: "800", color: "#1B1710" }}>{title}</h2>
            {subtitle && <p style={{ fontSize: "12px", color: "#8A8270", marginTop: "2px" }}>{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: "rgba(27,23,16,0.05)", border: "1px solid rgba(27,23,16,0.07)", borderRadius: "8px", padding: "7px 11px", cursor: "pointer", color: "#6B6252", fontSize: "15px", lineHeight: 1 }}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const primaryButton = { ...S.btn, width: "100%", border: "none", padding: "12px", background: "linear-gradient(135deg,#B8860B,#D4AF37)", boxShadow: "0 4px 16px rgba(184,134,11,0.3)" };

// Sets one end of a From/To date range and keeps From on or before To:
// moving From past To moves To along, and moving To before From moves From back.
export function withRange(filters, key, value, fromKey = "dateFrom", toKey = "dateTo") {
  const next = { ...filters, [key]: value };
  if (next[fromKey] && next[toKey] && next[fromKey] > next[toKey]) {
    if (key === fromKey) next[toKey] = value;
    else next[fromKey] = value;
  }
  return next;
}

// Date field that says "Select date" while empty (phones otherwise show a blank box)
export function DateInput({ style, value, ...rest }) {
  return (
    <span style={{ position: "relative", display: "block" }}>
      <style>{".bv-empty-date,.bv-empty-date *{color:transparent !important;-webkit-text-fill-color:transparent !important}.bv-empty-date::-webkit-datetime-edit{visibility:hidden}.bv-empty-date::-webkit-calendar-picker-indicator{-webkit-text-fill-color:initial}"}</style>
      <input type="date" value={value} className={value ? undefined : "bv-empty-date"} style={{ ...style, ...(value ? null : { color: "transparent" }) }} {...rest} />
      {!value && <span aria-hidden="true" style={{ position: "absolute", left: "14px", top: 0, bottom: 0, display: "flex", alignItems: "center", pointerEvents: "none", color: "#A39A86", fontSize: "14px" }}>Select date</span>}
    </span>
  );
}
