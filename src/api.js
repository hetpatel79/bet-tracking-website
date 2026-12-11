

const API_BASE = "https://bet-tracking-website.onrender.com/api";

export const apiCall = async (endpoint, options = {}) => {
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
    const data = await res.json().catch(() => ({ message: "Network error" }));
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
