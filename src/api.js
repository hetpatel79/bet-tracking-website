

const API_BASE = import.meta.env.VITE_API_URL || "https://bet-tracking-website.onrender.com/api";
const TIMEOUT_MS = 60000; // the free server can take a while to wake up

export const apiCall = async (endpoint, options = {}) => {
  const token = localStorage.getItem("betvault_token");
  let res;
  try {
    res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch (e) {
    const error = new Error(e?.name === "TimeoutError" ? "The server is taking too long. Please try again." : "Cannot reach the server. Check your internet and try again.");
    error.network = true;
    throw error;
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({ message: "The server is starting up. Please try again in a minute." }));
    // A signed-in request was refused: the session was ended (password reset or account locked)
    if (res.status === 401 && token && !endpoint.startsWith("/auth/")) {
      localStorage.removeItem("betvault_token");
      window.dispatchEvent(new Event("betvault-session-ended"));
    }
    const error = new Error(data.message || `HTTP ${res.status}`);
    error.status = res.status;
    error.data = data;
    throw error;
  }

  return res.json();
};
