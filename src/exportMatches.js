// Turns a list of match summaries into a CSV, Excel or PDF file, then downloads it or shares it (the share menu of the phone).
// The files hold everything needed for analysis: one row per entry (every bet or manual profit/loss),
// with the match details repeated on each row, plus a per-match summary (Excel and PDF).
// The Excel and PDF libraries are loaded only when needed, so the app opens as fast as before.

import { backedTeam, teamLabel } from "./seriesData.js";
import { investedOf } from "./matchData.js";

const RESULT = { Win: "Profit", Loss: "Loss", Pending: "Pending", Void: "Void" };
const num = (v) => Math.round((Number(v) || 0) * 100) / 100;
const day = (v) => (v ? String(v).slice(0, 10) : "");

// "T20 · Match 3" -> format "T20", number 3
function splitNo(matchNo) {
  const text = String(matchNo || "");
  const [first, ...rest] = text.split("·").map((t) => t.trim());
  // Keep the number; if the label has none (for example "Manual"), keep the label so nothing is lost
  if (!rest.length) return { format: "", number: (text.match(/\d+/) || [text])[0] };
  const tail = rest.join(" ");
  return { format: first, number: /^match\s+\d+$/i.test(tail) ? tail.replace(/\D/g, "") : tail };
}

const ENTRY_HEAD = ["Date", "Sport", "Kind", "Tournament / Tour", "Format", "Match no.", "Match", "Team 1", "Team 2", "Entry type", "Bet type", "Selection", "Backed team", "Against team", "Odds", "Stake (₹)", "Entry result", "Entry profit / loss (₹)", "Entry invested (₹)", "Entry return (%)", "Entry remark", "Learning remark", "Match result", "Match profit / loss (₹)", "Odds before match", "Toss won by", "Toss decision", "Match winner"];
const MATCH_HEAD = ["Date", "Sport", "Kind", "Tournament / Tour", "Format", "Match no.", "Match", "Team 1", "Team 2", "Backed team(s)", "Entries", "Result", "Total stake (₹)", "Profit / loss (₹)", "Invested (₹)", "Return (%)", "Match remark", "Learning remarks", "Odds before match", "Toss won by", "Toss decision", "Match winner"];

// Odds before the match, toss and winner, for the downloads
function infoCells(m, t1, t2) {
  const info = (m.bets.find((b) => b.matchInfo) || {}).matchInfo || {};
  const odds = [t1, t2, "Draw"].filter((t) => t && info.odds && info.odds[t]).map((t) => `${t} ${info.odds[t]}`).join(" / ");
  return [odds, info.tossWinner || "", info.tossDecision === "Bat" ? "Bat first" : info.tossDecision === "Bowl" ? "Bowl first" : "", info.winner || ""];
}

function entryRows(matches, kind, teams = []) {
  const rows = [];
  for (const m of matches) {
    const kindText = typeof kind === "function" ? kind(m) : kind;
    const { format, number } = splitNo(m.matchNo);
    const [t1, t2] = String(m.matchName || "").split(/\s+vs\s+/i);
    const bets = [...m.bets].sort((a, b) => day(a.date).localeCompare(day(b.date)));
    for (const b of bets) {
      const backed = backedTeam(b, m.matchName, teams);
      const against = backed ? [t1, t2].map((t) => teamLabel(teams, t)).find((t) => t !== teamLabel(teams, backed)) || "" : "";
      rows.push([
        day(b.date) || m.date || "", m.sport || b.sport || "", kindText, m.tournament || "", format, number, m.matchName || "",
        teamLabel(teams, t1), teamLabel(teams, t2),
        b.isManual ? "Manual profit/loss" : "Paper trading", b.isManual ? "" : b.betType || "", b.selection || "", backed ? teamLabel(teams, backed) : /^draw$/i.test(b.selection || "") && b.betType !== "Lay" ? "Draw" : "", against,
        b.isManual ? "" : num(b.odds), b.isManual ? "" : num(b.stake), RESULT[b.result] || b.result || "", num(b.profitLoss),
        investedOf(b) > 0 ? num(investedOf(b)) : "", investedOf(b) > 0 ? num(((Number(b.profitLoss) || 0) / investedOf(b)) * 100) : "",
        b.remark || "", b.learningRemark || "", RESULT[m.result] || m.result || "", num(m.netPL),
        ...infoCells(m, t1, t2),
      ]);
    }
  }
  return rows;
}

function matchRows(matches, kind, teams = []) {
  return matches.map((m) => {
    const kindText = typeof kind === "function" ? kind(m) : kind;
    const { format, number } = splitNo(m.matchNo);
    const [t1, t2] = String(m.matchName || "").split(/\s+vs\s+/i);
    const backedList = [...new Set(m.bets.map((b) => backedTeam(b, m.matchName, teams)).filter(Boolean))].map((t) => teamLabel(teams, t)).join(" | ");
    const learning = m.bets.map((b) => b.learningRemark).filter(Boolean).join(" | ");
    return [m.date || "", m.sport || "", kindText, m.tournament || "", format, number, m.matchName || "", teamLabel(teams, t1), teamLabel(teams, t2), backedList, m.bets.length, RESULT[m.result] || m.result || "", num(m.totalStake), num(m.netPL), m.invested > 0 ? num(m.invested) : "", m.returnPct === null || m.returnPct === undefined ? "" : num(m.returnPct), (m.bets.find((b) => b.matchRemark) || {}).matchRemark || "", learning, ...infoCells(m, t1, t2)];
  });
}

// Keeps only the columns that carry information for this selection:
// no odds/stake/bet-type columns when every entry is a manual profit/loss, no "Entry type" unless both kinds are mixed,
// and no remark columns that are empty everywhere.
function tidy(head, rows, matches, widths) {
  const entries = matches.flatMap((m) => m.bets);
  const paper = entries.some((b) => !b.isManual);
  const manual = entries.some((b) => b.isManual);
  const dropIf = (h) => {
    if (!paper && /^(Bet type|Odds$|Stake|Total stake)/.test(h)) return true;
    if (!(paper && manual) && h === "Entry type") return true;
    return false;
  };
  const optional = /remark|^(Odds before match|Toss|Match winner|Entry invested|Entry return|Invested|Return)/i;
  const keep = head.map((h, i) => !dropIf(h) && !(optional.test(h) && rows.every((r) => r[i] === "")));
  const pick = (r) => r.filter((_, i) => keep[i]);
  return { head: pick(head), rows: rows.map(pick), widths: widths ? pick(widths) : undefined };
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

export function csvText(matches, kind = "", teams = []) {
  const quote = (v) => `"${String(safe(v)).replace(/"/g, '""')}"`;
  const t = tidy(ENTRY_HEAD, entryRows(matches, kind, teams), matches);
  const lines = [t.head, ...t.rows].map((r) => r.map((v) => (typeof v === "number" ? String(v) : quote(v))).join(","));
  return "﻿" + lines.join("\r\n"); // BOM so Excel reads ₹ correctly
}

const MIME = { csv: "text/csv", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pdf: "application/pdf" };

// Can this phone or browser share a file of this kind straight to another app?
export const canShareFile = (format = "xlsx") => {
  try {
    return !!navigator.canShare?.({ files: [new File(["x"], `matches.${format}`, { type: MIME[format] || "application/octet-stream" })] });
  } catch {
    return false;
  }
};

export async function downloadMatches(options) {
  const { blob, fileName } = await buildMatches(options);
  return save(blob, fileName);
}

// Opens the share menu with the file, so it can go straight to an AI app, mail or WhatsApp. Returns false if the person closed the menu.
export async function shareMatches(options) {
  const { blob, fileName } = await buildMatches(options);
  const file = new File([blob], fileName, { type: MIME[options.format] || blob.type });
  if (!canShareFile(options.format)) { save(blob, fileName); return true; }
  try {
    await navigator.share({ files: [file], title: String(options.title || "Matches") });
    return true;
  } catch (err) {
    if (err && err.name === "AbortError") return false; // closing the menu is not a failure
    throw err;
  }
}

async function buildMatches({ matches, format, title, kind = "", teams = [] }) {
  const base = String(title || "matches").replace(/[^A-Za-z0-9 _-]+/g, "").trim().replace(/\s+/g, "-") || "matches";
  if (format === "csv") return { blob: new Blob([csvText(matches, kind, teams)], { type: "text/csv;charset=utf-8" }), fileName: `${base}.csv` };

  if (format === "xlsx") {
    const { default: writeExcelFile } = await import("write-excel-file/universal-single-thread");
    const cell = (v, bold) => (typeof v === "number" ? { value: v, type: Number, ...(bold ? { fontWeight: "bold" } : {}) } : v === "" ? null : { value: String(safe(v)), ...(bold ? { fontWeight: "bold" } : {}) });
    const sheet = (head, rows, widths) => {
      const t = tidy(head, rows, matches, widths);
      const asDate = (v) => {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v));
        return m ? { value: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])), type: Date, format: "dd-mmm-yyyy" } : null;
      };
      return { data: [t.head.map((value) => ({ value, fontWeight: "bold" })), ...t.rows.map((r) => r.map((v, i) => (t.head[i] === "Date" && asDate(v)) || cell(v)))], columns: t.widths.map((width) => ({ width })) };
    };
    const blob = await writeExcelFile([
      { sheet: "Matches", ...sheet(MATCH_HEAD, matchRows(matches, kind, teams), [12, 10, 12, 34, 8, 10, 14, 26, 26, 30, 8, 10, 14, 16, 12, 12, 24, 30]) },
      { sheet: "Entries", ...sheet(ENTRY_HEAD, entryRows(matches, kind, teams), [12, 10, 12, 34, 8, 10, 14, 26, 26, 18, 10, 14, 26, 26, 8, 12, 12, 18, 12, 12, 24, 30, 12, 18]) },
    ]).toBlob();
    return { blob, fileName: `${base}.xlsx` };
  }

  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFontSize(15);
  doc.text(String(title || "Matches"), 40, 40);
  doc.setFontSize(9);
  doc.text(`Downloaded ${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`, 40, 56);
  // The standard PDF font has no rupee sign, so amounts are written with "Rs"
  const rs = (h) => h.replace("(₹)", "(Rs)");
  const nice = (v) => {
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v));
    return d ? new Date(+d[1], +d[2] - 1, +d[3]).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : String(v);
  };
  const money = (v) => (typeof v === "number" ? v.toLocaleString("en-IN") : nice(v));
  const totalNet = num(matches.reduce((a, m) => a + (Number(m.netPL) || 0), 0));
  const totalStake = num(matches.reduce((a, m) => a + (Number(m.totalStake) || 0), 0));
  const withMoney = matches.flatMap((mm) => mm.bets).filter((b) => investedOf(b) > 0);
  const totalInvested = num(withMoney.reduce((a, b) => a + investedOf(b), 0));
  const totalReturn = totalInvested > 0 ? num((withMoney.reduce((a, b) => a + (Number(b.profitLoss) || 0), 0) / totalInvested) * 100) : "";
  // Choose some of the columns by name, then drop the ones that carry no information
  const view = (head, rows, names) => {
    const idx = names.map((n) => head.indexOf(n));
    return tidy(idx.map((i) => head[i]), rows.map((r) => idx.map((i) => r[i])), matches);
  };
  // The tournament name is already the page title, so it is not repeated on every row
  const titleText = String(title || "").trim().toLowerCase();
  const noTitleRepeat = (t) => {
    const keep = t.head.map((h, i) => !(h === "Tournament / Tour" && t.rows.length && t.rows.every((r) => String(r[i]).trim().toLowerCase() === titleText)));
    const pick = (r) => r.filter((_, i) => keep[i]);
    return { head: pick(t.head), rows: t.rows.map(pick) };
  };
  const right = (head) => Object.fromEntries(head.map((h, i) => [i, /₹|%|Odds|Entries/.test(h) ? { halign: "right" } : {}]));
  const style = { styles: { fontSize: 8, cellPadding: 4 }, headStyles: { fillColor: [184, 134, 11] } };

  // Team 1 and Team 2 already give the full names, so "Backed team(s)" uses the short names only
  const shortBacked = (mm) => [...new Set(mm.bets.map((b) => backedTeam(b, mm.matchName, teams)).filter(Boolean))].join(" | ");
  const matchData = matchRows(matches, kind, teams).map((r, i) => r.map((v, c) => (MATCH_HEAD[c] === "Backed team(s)" ? shortBacked(matches[i]) : v)));
  const m = noTitleRepeat(view(MATCH_HEAD, matchData, ["Date", "Tournament / Tour", "Format", "Match no.", "Team 1", "Team 2", "Backed team(s)", "Entries", "Result", "Odds before match", "Toss won by", "Toss decision", "Match winner", "Total stake (₹)", "Profit / loss (₹)", "Invested (₹)", "Return (%)", "Match remark", "Learning remarks"]));
  const totalRow = m.head.map((h) => (h === "Team 1" ? `Total (${matches.length})` : h.startsWith("Total stake") ? money(totalStake) : h.startsWith("Profit") ? money(totalNet) : h.startsWith("Invested") && totalInvested ? money(totalInvested) : h.startsWith("Return") ? money(totalReturn) : ""));
  autoTable(doc, {
    startY: 68,
    head: [m.head.map(rs)],
    body: [...m.rows.map((r) => r.map(money)), totalRow],
    ...style,
    columnStyles: { ...right(m.head), ...(m.head.indexOf("Date") >= 0 ? { [m.head.indexOf("Date")]: { cellWidth: 62 } } : {}) },
    didParseCell: (d) => { if (d.section === "body" && d.row.index === m.rows.length) d.cell.styles.fontStyle = "bold"; },
  });
  // The matches table already says everything about a match with a single manual profit/loss entry
  // (date, match, backed team, result, profit/loss), so only the entries that add something are listed:
  // matches with several entries, paper trades (odds, stake) and remarks not already shown above
  const adds = (mm, b) => {
    if (mm.bets.length > 1 || !b.isManual) return true;
    const shown = [(mm.bets.find((x) => x.matchRemark) || {}).matchRemark, b.learningRemark].filter(Boolean);
    return Boolean(b.remark && !shown.includes(b.remark));
  };
  const listed = matches.map((mm) => ({ ...mm, bets: mm.bets.filter((b) => adds(mm, b)) })).filter((mm) => mm.bets.length);
  if (listed.length) {
    doc.addPage();
    doc.setFontSize(12);
    doc.text(listed.length === matches.length ? "All entries" : "Entries", 40, 40);
    // One bet column ("Back" or "Lay KKR"); the backed team uses short names because the Match column names both teams
    const entryData = entryRows(listed, kind, teams).map((r) => r.map((v, c) => {
      if (ENTRY_HEAD[c] === "Bet type" && v === "Lay") return `Lay ${r[ENTRY_HEAD.indexOf("Selection")]}`;
      if (ENTRY_HEAD[c] === "Backed team" && v && v !== "Draw") return r[ENTRY_HEAD.indexOf("Selection")] && r[ENTRY_HEAD.indexOf("Bet type")] !== "Lay" ? r[ENTRY_HEAD.indexOf("Selection")] : v;
      return v;
    }));
    const cols = ["Date", "Match", "Entry type", "Bet type", "Backed team", "Odds", "Stake (₹)", "Entry result", "Entry profit / loss (₹)", "Entry invested (₹)", "Entry return (%)", "Entry remark", "Learning remark"];
    const e = view(ENTRY_HEAD, entryData, cols);
    autoTable(doc, {
      startY: 52,
      head: [e.head.map(rs)],
      body: e.rows.map((r) => r.map(money)),
      ...style,
      columnStyles: { ...right(e.head), ...(e.head.indexOf("Date") >= 0 ? { [e.head.indexOf("Date")]: { cellWidth: 62 } } : {}) },
    });
  }
  return { blob: doc.output("blob"), fileName: `${base}.pdf` };
}
