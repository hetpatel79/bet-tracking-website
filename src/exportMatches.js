// Turns a list of match summaries into a CSV, Excel or PDF file and downloads it.
// The files hold everything needed for analysis: one row per entry (every bet or manual profit/loss),
// with the match details repeated on each row, plus a per-match summary (Excel and PDF).
// The Excel and PDF libraries are loaded only when needed, so the app opens as fast as before.

const RESULT = { Win: "Profit", Loss: "Loss", Pending: "Pending", Void: "Void" };
const num = (v) => Math.round((Number(v) || 0) * 100) / 100;
const day = (v) => (v ? String(v).slice(0, 10) : "");

// "T20 · Match 3" -> format "T20", number 3
function splitNo(matchNo) {
  const text = String(matchNo || "");
  const [first, ...rest] = text.split("·").map((t) => t.trim());
  if (!rest.length) return { format: "", number: (text.match(/\d+/) || [""])[0] };
  return { format: first, number: (rest.join(" ").match(/\d+/) || [""])[0] };
}

const ENTRY_HEAD = ["Date", "Sport", "Kind", "Tournament / Tour", "Format", "Match no.", "Match", "Entry type", "Bet type", "Selection", "Odds", "Stake (₹)", "Entry result", "Entry profit / loss (₹)", "Entry remark", "Learning remark", "Match result", "Match profit / loss (₹)"];
const MATCH_HEAD = ["Date", "Sport", "Kind", "Tournament / Tour", "Format", "Match no.", "Match", "Entries", "Result", "Total stake (₹)", "Profit / loss (₹)", "Match remark", "Learning remarks"];

function entryRows(matches, kind) {
  const rows = [];
  for (const m of matches) {
    const { format, number } = splitNo(m.matchNo);
    const bets = [...m.bets].sort((a, b) => day(a.date).localeCompare(day(b.date)));
    for (const b of bets) {
      rows.push([
        day(b.date) || m.date || "", m.sport || b.sport || "", kind, m.tournament || "", format, number, m.matchName || "",
        b.isManual ? "Manual profit/loss" : "Paper trading", b.isManual ? "" : b.betType || "", b.selection || "",
        b.isManual ? "" : num(b.odds), b.isManual ? "" : num(b.stake), RESULT[b.result] || b.result || "", num(b.profitLoss),
        b.remark || "", b.learningRemark || "", RESULT[m.result] || m.result || "", num(m.netPL),
      ]);
    }
  }
  return rows;
}

function matchRows(matches, kind) {
  return matches.map((m) => {
    const { format, number } = splitNo(m.matchNo);
    const learning = m.bets.map((b) => b.learningRemark).filter(Boolean).join(" | ");
    return [m.date || "", m.sport || "", kind, m.tournament || "", format, number, m.matchName || "", m.bets.length, RESULT[m.result] || m.result || "", num(m.totalStake), num(m.netPL), (m.bets.find((b) => b.matchRemark) || {}).matchRemark || "", learning];
  });
}

function save(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// A cell that starts with = + - @ could run as a formula in Excel, so it is shown as plain text
const safe = (v) => (typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : v);

export function csvText(matches, kind = "") {
  const quote = (v) => `"${String(safe(v)).replace(/"/g, '""')}"`;
  const lines = [ENTRY_HEAD, ...entryRows(matches, kind)].map((r) => r.map((v) => (typeof v === "number" ? String(v) : quote(v))).join(","));
  return "﻿" + lines.join("\r\n"); // BOM so Excel reads ₹ correctly
}

export async function downloadMatches({ matches, format, title, kind = "" }) {
  const base = String(title || "matches").replace(/[^A-Za-z0-9 _-]+/g, "").trim().replace(/\s+/g, "-") || "matches";
  if (format === "csv") return save(new Blob([csvText(matches, kind)], { type: "text/csv;charset=utf-8" }), `${base}.csv`);

  if (format === "xlsx") {
    const { default: writeExcelFile } = await import("write-excel-file/universal-single-thread");
    const cell = (v, bold) => (typeof v === "number" ? { value: v, type: Number, ...(bold ? { fontWeight: "bold" } : {}) } : v === "" ? null : { value: String(safe(v)), ...(bold ? { fontWeight: "bold" } : {}) });
    const sheet = (head, rows, widths) => ({ data: [head.map((value) => ({ value, fontWeight: "bold" })), ...rows.map((r) => r.map((v) => cell(v)))], columns: widths.map((width) => ({ width })) });
    const blob = await writeExcelFile([
      { sheet: "Matches", ...sheet(MATCH_HEAD, matchRows(matches, kind), [12, 10, 12, 34, 8, 10, 18, 8, 10, 14, 16, 24, 30]) },
      { sheet: "Entries", ...sheet(ENTRY_HEAD, entryRows(matches, kind), [12, 10, 12, 34, 8, 10, 18, 18, 10, 14, 8, 12, 12, 18, 24, 30, 12, 18]) },
    ]).toBlob();
    return save(blob, `${base}.xlsx`);
  }

  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFontSize(15);
  doc.text(String(title || "Matches"), 40, 40);
  doc.setFontSize(9);
  doc.text(`Downloaded ${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`, 40, 56);
  // The standard PDF font has no rupee sign, so amounts are written with "Rs"
  const rs = (h) => h.replace("(₹)", "(Rs)");
  const money = (v) => (typeof v === "number" ? v.toLocaleString("en-IN") : String(v));
  const totalNet = num(matches.reduce((a, m) => a + (Number(m.netPL) || 0), 0));
  const totalStake = num(matches.reduce((a, m) => a + (Number(m.totalStake) || 0), 0));
  const summary = matchRows(matches, kind).map((r) => [r[0], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], r[12]]);
  autoTable(doc, {
    startY: 68,
    head: [["Date", "Tournament / Tour", "Format", "Match no.", "Match", "Entries", "Result", "Stake (Rs)", "Profit / loss (Rs)", "Remark", "Learning remarks"]],
    body: [...summary.map((r) => r.map(money)), ["", "", "", "", `Total (${matches.length})`, "", "", money(totalStake), money(totalNet), "", ""]],
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [184, 134, 11] },
    columnStyles: { 7: { halign: "right" }, 8: { halign: "right" } },
    didParseCell: (d) => { if (d.section === "body" && d.row.index === summary.length) d.cell.styles.fontStyle = "bold"; },
  });
  doc.addPage();
  doc.setFontSize(12);
  doc.text("All entries", 40, 40);
  const entries = entryRows(matches, kind).map((r) => [r[0], r[6], r[7], r[8], r[9], r[10], r[11], r[12], r[13], r[14], r[15]]);
  autoTable(doc, {
    startY: 52,
    head: [["Date", "Match", "Entry type", "Bet type", "Selection", "Odds", rs("Stake (₹)"), "Result", rs("Profit / loss (₹)"), "Remark", "Learning remark"]],
    body: entries.map((r) => r.map(money)),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [184, 134, 11] },
    columnStyles: { 5: { halign: "right" }, 6: { halign: "right" }, 8: { halign: "right" } },
  });
  doc.save(`${base}.pdf`);
}
