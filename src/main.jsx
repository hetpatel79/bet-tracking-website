import React from "react";
import ReactDOM from "react-dom/client";
import App from "./BetVault.jsx";
import { ErrorBoundary } from "./ErrorBoundary.jsx";
import "./index.css";

// After an update the page can still point at files that were replaced: reload once to get the new ones
window.addEventListener("vite:preloadError", () => {
  try {
    if (sessionStorage.getItem("bv-reloaded")) return;
    sessionStorage.setItem("bv-reloaded", "1");
  } catch {
    return;
  }
  window.location.reload();
});

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);