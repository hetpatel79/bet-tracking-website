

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
    const err = await res.json().catch(() => ({ message: "Network error" }));
    throw new Error(err.message || `HTTP ${res.status}`);
  }

  return res.json();
};
