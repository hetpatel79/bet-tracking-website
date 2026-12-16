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
  const out = await apiCall("/scan", { method: "POST", body: JSON.stringify({ image, mime: "image/jpeg" }) });
  return { matches: out.matches || [], kind: out.kind || "" }; // kind: "schedule", "tournament" (points table, squads) or ""
}

// No picture: the server searches the web for the matches on a day
export const findMatchesOnline = async ({ when, query }) => (await apiCall("/scan/find", { method: "POST", body: JSON.stringify({ when, query }) })).matches || [];


// Pictures of a tournament or tour (points table, squads, fixtures): what is in them, as one series
export async function readSeries(files) {
  const images = [];
  for (const file of files) {
    try {
      images.push({ image: await pictureData(file), mime: "image/jpeg" });
    } catch {
      throw new Error("A picture could not be opened. Try a screenshot instead.");
    }
  }
  const out = await apiCall("/scan/series", { method: "POST", body: JSON.stringify({ images }) });
  return { series: out.series, kind: out.kind || "" }; // kind: "tournament" or "schedule" (a list of matches)
}
