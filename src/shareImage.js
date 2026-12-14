// Draws the calculator result as a picture and shares it as a PNG.
const WIDTH = 720;
const PAD = 40;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const font = (ctx, size, weight = 400) => {
  ctx.font = `${weight} ${size}px ${FONT}`;
};

function text(ctx, value, x, y, { size = 22, weight = 400, color = "#1B1710", align = "left", max } = {}) {
  font(ctx, size, weight);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  let shown = String(value);
  if (max && ctx.measureText(shown).width > max) {
    const chars = [...shown];
    while (chars.length && ctx.measureText(`${chars.join("")}…`).width > max) chars.pop();
    shown = `${chars.join("")}…`;
  }
  ctx.fillText(shown, x, y);
}

function box(ctx, x, y, w, h, radius, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function wrap(ctx, value, max) {
  const lines = [""];
  for (const word of value.split(" ")) {
    const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (ctx.measureText(next).width > max && lines[lines.length - 1]) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

// The result card: a dark header, the match, who won and a large profit or loss figure.
function paintResult(ctx, { date, title, details, team, teamLabel = "Your team", result }) {
  const inner = WIDTH - PAD * 2;
  const loss = result.loss;
  const ink = loss ? "#B01212" : "#17603A";
  const soft = loss ? "#FCEBEA" : "#E6F4EC";
  const edge = loss ? "rgba(176,18,18,0.25)" : "rgba(23,96,58,0.25)";

  // Header band
  ctx.fillStyle = "#0B1530";
  ctx.fillRect(0, 0, WIDTH, 120);
  ctx.fillStyle = "#C9962B";
  ctx.fillRect(0, 120, WIDTH, 5);
  text(ctx, "BetVault", PAD, 62, { size: 30, weight: 800, color: "#F2D58A" });
  text(ctx, "MATCH RESULT", PAD, 92, { size: 15, weight: 700, color: "rgba(255,255,255,0.65)" });
  text(ctx, date, WIDTH - PAD, 76, { size: 20, weight: 600, color: "#FFFFFF", align: "right" });

  let y = 125 + 52;
  if (details) {
    text(ctx, String(details).toUpperCase(), PAD, y, { size: 17, weight: 700, color: "#8A6508", max: inner });
    y += 14;
  }
  if (title) {
    y += 38;
    let size = 38;
    font(ctx, size, 800);
    while (size > 20 && ctx.measureText(title).width > inner) font(ctx, --size, 800);
    text(ctx, title, PAD, y, { size, weight: 800, color: "#0B1530", max: inner });
  }
  if (team) {
    y += 38;
    text(ctx, `${teamLabel}: ${team}`, PAD, y, { size: 21, weight: 600, color: "#6B6252", max: inner });
  }

  // Winner
  y += 34;
  if (result.winner) {
    box(ctx, PAD, y, inner, 84, 16, "#FFFFFF", "rgba(27,23,16,0.1)");
    box(ctx, PAD + 14, y + 18, 6, 48, 3, "#C9962B");
    text(ctx, result.winner === "No result" || result.winner === "Draw" ? "RESULT" : "WINNER", PAD + 30, y + 34, { size: 15, weight: 700, color: "#8A8270" });
    text(ctx, result.winner === "No result" || result.winner === "Draw" ? result.winner : `${result.winner} won`, PAD + 30, y + 64, { size: 28, weight: 800, color: "#0B1530", max: inner - 60 });
    y += 84 + 24;
  }

  // Profit or loss
  const heroHeight = 150;
  box(ctx, PAD, y, inner, heroHeight, 20, soft, edge);
  text(ctx, loss ? "LOSS" : "PROFIT", WIDTH / 2, y + 40, { size: 18, weight: 800, color: ink, align: "center" });
  text(ctx, `${loss ? "-" : "+"}${result.amount}`, WIDTH / 2, y + 102, { size: 60, weight: 800, color: ink, align: "center", max: inner - 40 });
  y += heroHeight;

  // Footer
  y += 34;
  ctx.fillStyle = "rgba(27,23,16,0.1)";
  ctx.fillRect(PAD, y, inner, 1.5);
  y += 36;
  text(ctx, "Tracked with BetVault", WIDTH / 2, y, { size: 17, weight: 600, color: "#8A8270", align: "center" });
  return y + 34;
}

// Returns the height used, so the same code can first measure and then draw.
function paint(ctx, { date, title, details, detailsBelow, team, teamLabel = "Your team", entries = [], total, fee, rows = [], note }) {
  const inner = WIDTH - PAD * 2;
  let y = 60;

  text(ctx, "BetVault", PAD, y, { size: 24, weight: 800, color: "#8A6508" });
  text(ctx, date, WIDTH - PAD, y, { size: 20, weight: 600, color: "#6B6252", align: "right" });
  y += 22;

  const drawDetails = () => {
    if (!details) return;
    y += 36;
    text(ctx, details, PAD, y, { size: 22, weight: 600, color: "#6B6252", max: inner });
  };
  if (!detailsBelow) drawDetails();
  if (title) {
    y += 44;
    // Long team names get a smaller title so both stay readable
    let size = 34;
    font(ctx, size, 800);
    while (size > 18 && ctx.measureText(title).width > inner) font(ctx, --size, 800);
    text(ctx, title, PAD, y, { size, weight: 800, color: "#0B1530", max: inner });
  }
  if (detailsBelow) drawDetails();
  if (team) {
    y += 36;
    text(ctx, `${teamLabel}: ${team}`, PAD, y, { size: 21, weight: 700, color: "#17603A", max: inner });
  }

  y += 30;
  const entriesHeight = entries.length * 52 + (total ? 52 : 0) + 8;
  box(ctx, PAD, y, inner, entriesHeight, 18, "#FFFFFF", "rgba(27,23,16,0.08)");
  let line = y + 38;
  for (const e of entries) {
    text(ctx, e.label, PAD + 22, line, { size: 21, weight: 800, color: "#8A6508" });
    text(ctx, e.bet, PAD + 76, line, { size: 21, weight: 600, max: 360 });
    text(ctx, e.cashout, WIDTH - PAD - 22, line, { size: 21, weight: 600, color: "#6B6252", align: "right" });
    line += 52;
  }
  if (total) {
    text(ctx, "Total invested", PAD + 22, line, { size: 21, weight: 700, color: "#6B6252" });
    text(ctx, total, WIDTH - PAD - 22, line, { size: 22, weight: 800, align: "right" });
  }
  y += entriesHeight + 56;

  text(ctx, "Result", WIDTH / 2, y, { size: 30, weight: 800, color: "#0B1530", align: "center" });
  y += 24;
  box(ctx, PAD, y, inner, rows.length * 80, 18, "#FFFFFF", "rgba(27,23,16,0.08)");
  rows.forEach((r, i) => {
    const top = y + i * 80;
    if (i) {
      ctx.fillStyle = "rgba(27,23,16,0.08)";
      ctx.fillRect(PAD + 18, top, inner - 36, 1.5);
    }
    box(ctx, PAD + 18, top + 16, 6, 48, 3, r.loss ? "#E01010" : "#17803D");
    // A long team name moves the odds to a second line instead of cutting them off
    font(ctx, 22, 700);
    const fits = ctx.measureText(r.label).width <= 270;
    const parts = fits ? [r.label] : r.label.replace(" Reach ", "\nReach ").split("\n");
    parts.forEach((part, n) => text(ctx, part, PAD + 40, top + (parts.length > 1 ? 36 + n * 28 : 48), { size: 22, weight: 700, color: "#0B0F1A", max: 270 }));
    const tint = r.loss ? "rgba(200,30,30,0.10)" : "rgba(31,122,77,0.12)";
    const ink = r.loss ? "#B01212" : "#17603A";
    box(ctx, 360, top + 16, 112, 48, 10, tint);
    text(ctx, r.percent, 416, top + 49, { size: 22, weight: 800, color: ink, align: "center", max: 104 });
    box(ctx, 484, top + 16, 180, 48, 10, tint);
    text(ctx, r.amount, 574, top + 49, { size: 22, weight: 800, color: ink, align: "center", max: 170 });
  });
  y += rows.length * 80;

  if (note) {
    font(ctx, 21, 500);
    const lines = wrap(ctx, `Note: ${note}`, inner - 44);
    const height = lines.length * 32 + 30;
    y += 18;
    box(ctx, PAD, y, inner, height, 16, "#FFF6E9", "rgba(214,140,40,0.35)");
    lines.forEach((l, i) => text(ctx, l, PAD + 22, y + 40 + i * 32, { size: 21, weight: 500, color: "#0B0F1A" }));
    y += height;
  }

  y += 40;
  const footer = `${fee ? `Includes ${fee}% platform fee. ` : ""}Figures are rounded.`;
  text(ctx, footer, WIDTH / 2, y, { size: 17, color: "#8A8270", align: "center" });
  return y + 32;
}

// Phones can hand the file to their share menu; other browsers download it.
export const canShareImage = () => {
  try {
    return !!navigator.canShare?.({ files: [new File([""], "result.png", { type: "image/png" })] });
  } catch {
    return false;
  }
};

function download(file) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

export function shareResultImage(data) {
  const canvas = document.createElement("canvas");
  const draw = data.result ? paintResult : paint;
  const height = draw(canvas.getContext("2d"), data);
  const scale = 2;
  canvas.width = WIDTH * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.fillStyle = "#FBF8F0";
  ctx.fillRect(0, 0, WIDTH, height);
  draw(ctx, data);

  const name = [data.title || data.team, data.fileDate]
    .join(" ")
    .replace(/[^\p{L}\p{M}\p{N} ._-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Made without waiting: some phones only open the share menu straight from the tap
  const bytes = Uint8Array.from(atob(canvas.toDataURL("image/png").split(",")[1]), (c) => c.charCodeAt(0));
  const file = new File([bytes], `BetVault ${name}.png`, { type: "image/png" });

  if (!canShareImage()) return download(file);
  navigator.share({ files: [file] }).catch((err) => {
    if (err.name !== "AbortError") download(file); // closing the menu is not a failure
  });
}
