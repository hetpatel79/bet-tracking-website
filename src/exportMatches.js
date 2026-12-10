// Turns a list of match summaries into a CSV, Excel or PDF file and downloads it.
// The Excel and PDF libraries are loaded only when needed, so the app opens as fast as before.

const HEAD = ["Date", "Tournament / Tour", "Match no.", "Match", "Result", "Stake (₹)", "Profit / Loss (₹)"];

const NAME = { Win: "Profit", Loss: "Loss", Pending: "Pending", Void: "Void" };

function rowsOf(matches) {
  return matches.map((m) => [
    m.date || "",
    m.tournament || "",
    m.matchNo || "",
    m.matchName || "",
    NAME[m.result] || m.result || "",
    Math.round(Number(m.totalStake) || 0),
    Math.round(Number(m.netPL) || 0),
  ]);
}

function totalsOf(matches) {
  return ["", "", "", `Total (${matches.length} ${matches.length === 1 ? "match" : "matches"})`, "", Math.round(matches.reduce((a, m) => a + (Number(m.totalStake) || 0), 0)), Math.round(matches.reduce((a, m) => a + (Number(m.netPL) || 0), 0))];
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

export function csvText(matches) {
  const quote = (v) => `"${String(safe(v)).replace(/"/g, '""')}"`;
  const lines = [HEAD, ...rowsOf(matches), totalsOf(matches)].map((r) => r.map((v) => (typeof v === "number" ? String(v) : quote(v))).join(","));
  return "﻿" + lines.join("\r\n"); // BOM so Excel reads ₹ correctly
}

export async function downloadMatches({ matches, format, title }) {
  const base = String(title || "matches").replace(/[^A-Za-z0-9 _-]+/g, "").trim().replace(/\s+/g, "-") || "matches";
  if (format === "csv") return save(new Blob([csvText(matches)], { type: "text/csv;charset=utf-8" }), `${base}.csv`);

  if (format === "xlsx") {
    const { default: writeExcelFile } = await import("write-excel-file/universal-single-thread");
    const head = HEAD.map((value) => ({ value, fontWeight: "bold" }));
    const cell = (v, bold) => (typeof v === "number" ? { value: v, type: Number, ...(bold ? { fontWeight: "bold" } : {}) } : { value: String(safe(v)), ...(bold ? { fontWeight: "bold" } : {}) });
    const data = [head, ...rowsOf(matches).map((r) => r.map((v) => cell(v))), totalsOf(matches).map((v) => cell(v, true))];
    const blob = await writeExcelFile(data, { sheet: "Matches", columns: [{ width: 12 }, { width: 34 }, { width: 16 }, { width: 18 }, { width: 10 }, { width: 12 }, { width: 18 }] }).toBlob();
    return save(blob, `${base}.xlsx`);
  }

  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFontSize(15);
  doc.text(String(title || "Matches"), 40, 40);
  doc.setFontSize(9);
  doc.text(`Downloaded ${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`, 40, 56);
  // The standard PDF font has no rupee sign, so amounts are written with "Rs"
  const head = HEAD.map((h) => h.replace("(₹)", "(Rs)"));
  const money = (n) => (typeof n === "number" ? n.toLocaleString("en-IN") : n);
  autoTable(doc, {
    startY: 68,
    head: [head],
    body: [...rowsOf(matches), totalsOf(matches)].map((r) => r.map((v) => (typeof v === "number" ? money(v) : String(v)))),
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [184, 134, 11] },
    columnStyles: { 5: { halign: "right" }, 6: { halign: "right" } },
    didParseCell: (d) => { if (d.row.index === matches.length) d.cell.styles.fontStyle = "bold"; },
  });
  doc.save(`${base}.pdf`);
}
