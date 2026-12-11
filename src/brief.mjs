// Renders a scout result as a Markdown brief and as a standalone HTML brief.
// Every figure cites the endpoint it came from. Scores are this project's
// own rules, not CoinGecko fields, and are not investment advice.
import { RULES_VERSION } from "./score.mjs";

const fmtUsd = (n) =>
  n === null || n === undefined ? "n/a" : n < 0.01 ? `$${n.toExponential(2)}` : `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const fmtPct = (n) => (n === null || n === undefined ? "n/a" : `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function verdictBadge(v) {
  return v === "WATCH" ? "🟢 WATCH" : v === "CAUTION" ? "🟡 CAUTION" : "🔴 AVOID";
}

export function renderMarkdownBrief(result) {
  const lines = [];
  lines.push(`# SolSentry scout brief — ${result.generatedAt}`);
  lines.push("");
  lines.push(`Data mode: **${result.dataMode}** · Scoring rules v${RULES_VERSION} · SOL ${result.sol?.priceUsd ? fmtUsd(result.sol.priceUsd) + " (" + fmtPct(result.sol.change24hPct) + " 24h)" : "n/a"}`);
  lines.push("");
  lines.push(`Scanned ${result.summary.poolsScanned} newest Solana pools, scored ${result.summary.poolsScored}: ` +
    `🟢 ${result.summary.verdictCounts.WATCH} WATCH · 🟡 ${result.summary.verdictCounts.CAUTION} CAUTION · 🔴 ${result.summary.verdictCounts.AVOID} AVOID.`);
  lines.push("");
  for (const c of result.candidates) {
    const a = c.assessment;
    lines.push(`## ${verdictBadge(a.verdict)} — ${c.poolName} · score ${a.score}/100`);
    lines.push("");
    lines.push(`- Pool: \`${c.poolAddress}\` (${c.dex || "unknown DEX"}) · token mint \`${c.tokenMint || "n/a"}\``);
    lines.push(`- Price: ${fmtUsd(c.priceUsd)} · FDV: ${fmtUsd(c.fdvUsd)} · Reserve: ${fmtUsd(c.reserveUsd)} · h24 volume: ${fmtUsd(c.volumeUsd24h)} · h24: ${fmtPct(c.priceChange24hPct)}`);
    lines.push(`- Buys/sells h24: ${c.transactions24hBuys ?? "n/a"} / ${c.transactions24hSells ?? "n/a"} · Age: ${c.ageMinutes === null ? "n/a" : Math.max(1, Math.round(c.ageMinutes)) + " min"}`);
    lines.push(`- Mint authority: ${c.mintAuthorityRenounced === null ? "unknown" : c.mintAuthorityRenounced ? "renounced ✅" : "LIVE ⚠️"} · Freeze authority: ${c.freezeAuthorityRenounced === null ? "unknown" : c.freezeAuthorityRenounced ? "renounced ✅" : "LIVE ⚠️"}`);
    if (c.gtScore !== null && c.gtScore !== undefined) lines.push(`- GT Score: ${c.gtScore}`);
    if (a.deductions.length) {
      lines.push(`- Why:`);
      for (const d of a.deductions) lines.push(`  - ${d.points} — ${d.evidence}. ${d.why}`);
    } else {
      lines.push(`- Why: no deductions — passed every rule.`);
    }
    lines.push("");
  }
  lines.push(`### Sources`);
  for (const s of result.sources) lines.push(`- ${s}`);
  if (result.errors.length) {
    lines.push("");
    lines.push(`### Errors (partial data — see notes above)`);
    for (const e of result.errors) lines.push(`- ${e}`);
  }
  lines.push("");
  lines.push(`Data by CoinGecko API. Scores are SolSentry's own rules, not CoinGecko fields, and are not investment advice.`);
  return lines.join("\n");
}

export function renderHtmlBrief(result) {
  const rows = result.candidates.map((c) => {
    const a = c.assessment;
    const cls = a.verdict.toLowerCase();
    const reasons = a.deductions.length
      ? `<ul>${a.deductions.map((d) => `<li><b>${d.points}</b> — ${esc(d.evidence)}. ${esc(d.why)}</li>`).join("")}</ul>`
      : `<p class="ok">No deductions — passed every rule.</p>`;
    return `<section class="card ${cls}">
      <h2>${verdictBadge(a.verdict)} — ${esc(c.poolName)} <span class="score">${a.score}/100</span></h2>
      <p class="meta">Pool <code>${esc(c.poolAddress)}</code> · ${esc(c.dex || "")} · mint <code>${esc(c.tokenMint || "n/a")}</code></p>
      <table>
        <tr><th>Price</th><td>${fmtUsd(c.priceUsd)}</td><th>FDV</th><td>${fmtUsd(c.fdvUsd)}</td></tr>
        <tr><th>Reserve</th><td>${fmtUsd(c.reserveUsd)}</td><th>h24 volume</th><td>${fmtUsd(c.volumeUsd24h)}</td></tr>
        <tr><th>h24 change</th><td>${fmtPct(c.priceChange24hPct)}</td><th>Buys / sells h24</th><td>${c.transactions24hBuys ?? "n/a"} / ${c.transactions24hSells ?? "n/a"}</td></tr>
        <tr><th>Mint authority</th><td>${c.mintAuthorityRenounced === null ? "unknown" : c.mintAuthorityRenounced ? "renounced ✅" : "LIVE ⚠️"}</td><th>Freeze authority</th><td>${c.freezeAuthorityRenounced === null ? "unknown" : c.freezeAuthorityRenounced ? "renounced ✅" : "LIVE ⚠️"}</td></tr>
      </table>
      ${reasons}
    </section>`;
  }).join("\n");
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>SolSentry scout brief</title><style>
    body{font-family:system-ui,sans-serif;max-width:900px;margin:0 auto;padding:24px;background:#0f1115;color:#e8eaf0}
    .card{border:1px solid #2a2f3a;border-radius:12px;padding:16px;margin:16px 0;background:#171a21}
    .card.watch{border-left:6px solid #22c55e}.card.caution{border-left:6px solid #eab308}.card.avoid{border-left:6px solid #ef4444}
    .score{float:right}.meta{color:#9aa3b2}table{border-collapse:collapse;margin:8px 0}th,td{padding:4px 14px 4px 0;text-align:left}
    th{color:#9aa3b2;font-weight:600}.ok{color:#22c55e}footer{color:#9aa3b2;font-size:13px;margin-top:24px}
    code{font-size:12px;word-break:break-all}
  </style></head><body>
  <h1>🛰️ SolSentry scout brief</h1>
  <p>Generated ${esc(result.generatedAt)} · data mode <b>${esc(result.dataMode)}</b> · rules v${RULES_VERSION} · SOL ${result.sol?.priceUsd ? fmtUsd(result.sol.priceUsd) + " (" + fmtPct(result.sol.change24hPct) + " 24h)" : "n/a"}</p>
  <p>Scanned ${result.summary.poolsScanned} newest Solana pools, scored ${result.summary.poolsScored}: 🟢 ${result.summary.verdictCounts.WATCH} WATCH · 🟡 ${result.summary.verdictCounts.CAUTION} CAUTION · 🔴 ${result.summary.verdictCounts.AVOID} AVOID.</p>
  ${rows}
  <footer>Sources: ${result.sources.map(esc).join(" · ")}<br>Data by CoinGecko API. Scores are SolSentry's own rules, not CoinGecko fields, and are not investment advice.</footer>
  </body></html>`;
}
