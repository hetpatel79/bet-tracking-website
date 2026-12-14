import { apiCall } from "./api.js";

// Makes a phone photo small enough to send: at most 1600 pixels on the long side, as a JPEG
export async function pictureData(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}

export async function readSchedule(file) {
  let image;
  try {
    image = await pictureData(file);
  } catch {
    throw new Error("That picture could not be opened. Try a screenshot instead.");
  }
  return (await apiCall("/scan", { method: "POST", body: JSON.stringify({ image, mime: "image/jpeg" }) })).matches || [];
}

// No picture: the server searches the web for the matches on a day
export const findMatchesOnline = async ({ when, query }) => (await apiCall("/scan/find", { method: "POST", body: JSON.stringify({ when, query }) })).matches || [];

// The cricket schedule assistant: understands the question, searches CREX, Cricbuzz and ESPNcricinfo,
// and returns either a short text or matches grouped in sections
export const askAssistant = async ({ text, history }) => apiCall("/scan/ask", { method: "POST", body: JSON.stringify({ text, history }) });
