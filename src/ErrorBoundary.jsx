import { Component } from "react";

// If a screen crashes, show a reload prompt instead of a blank page
export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "14px", padding: "24px", textAlign: "center", color: "#1B1710" }}>
        <div style={{ fontWeight: "700" }}>Something went wrong</div>
        <div style={{ fontSize: "13px", color: "#8A8270" }}>Your data is safe. Reload the page to continue.</div>
        <button onClick={() => window.location.reload()} style={{ padding: "11px 22px", borderRadius: "10px", border: "none", background: "linear-gradient(135deg,#B8860B,#D4AF37)", color: "#1B1710", fontWeight: "700", cursor: "pointer" }}>
          Reload
        </button>
      </div>
    );
  }
}
