const $ = (s) => document.querySelector(s);
const fmtUsd = (n) => n === null || n === undefined ? "n/a" : n < 0.01 ? "$" + n.toExponential(2) : "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const fmtPct = (n) => n === null || n === undefined ? "n/a" : (n >= 0 ? "+" : "") + n.toFixed(1) + "%";
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const badge = (v) => v === "WATCH" ? "🟢 WATCH" : v === "CAUTION" ? "🟡 CAUTION" : "🔴 AVOID";

async function loadBrief(fresh) {
  $("#status").textContent = fresh ? "Scanning live data…" : "Loading…";
  const r = await fetch("/api/brief" + (fresh ? "?fresh=1" : ""));
  const b = await r.json();
  if (b.error) { $("#status").textContent = "Error: " + b.error; return; }
  $("#status").textContent = "Updated " + new Date(b.generatedAt).toLocaleTimeString() + " · mode " + b.dataMode;
  $("#summary").innerHTML = `
    <div class="pill"><b>${b.summary.poolsScanned}</b>new pools scanned</div>
    <div class="pill"><b>🟢 ${b.summary.verdictCounts.WATCH}</b>WATCH</div>
    <div class="pill"><b>🟡 ${b.summary.verdictCounts.CAUTION}</b>CAUTION</div>
    <div class="pill"><b>🔴 ${b.summary.verdictCounts.AVOID}</b>AVOID</div>
    <div class="pill"><b>${b.sol?.priceUsd ? fmtUsd(b.sol.priceUsd) : "n/a"}</b>SOL ${fmtPct(b.sol?.change24hPct)}</div>`;
  $("#pools").innerHTML = b.candidates.map((c) => {
    const a = c.assessment;
    const reasons = a.deductions.length
      ? "<ul>" + a.deductions.map((d) => `<li><b>${d.points}</b> — ${esc(d.evidence)}. ${esc(d.why)}</li>`).join("") + "</ul>"
      : '<p class="ok">No deductions — passed every rule.</p>';
    return `<article class="card ${a.verdict.toLowerCase()}">
      <h3>${badge(a.verdict)} — ${esc(c.poolName)} <span class="score">${a.score}/100</span></h3>
      <p class="meta">Pool <code>${esc(c.poolAddress)}</code> · ${esc(c.dex || "")} · mint <code>${esc(c.tokenMint || "n/a")}</code></p>
      <table>
        <tr><th>Price</th><td>${fmtUsd(c.priceUsd)}</td><th>FDV</th><td>${fmtUsd(c.fdvUsd)}</td></tr>
        <tr><th>Reserve</th><td>${fmtUsd(c.reserveUsd)}</td><th>h24 volume</th><td>${fmtUsd(c.volumeUsd24h)}</td></tr>
        <tr><th>h24 change</th><td>${fmtPct(c.priceChange24hPct)}</td><th>Buys / sells h24</th><td>${c.transactions24hBuys ?? "n/a"} / ${c.transactions24hSells ?? "n/a"}</td></tr>
        <tr><th>Mint authority</th><td>${c.mintAuthorityRenounced === null ? "unknown" : c.mintAuthorityRenounced ? "renounced ✅" : "LIVE ⚠️"}</td><th>Freeze authority</th><td>${c.freezeAuthorityRenounced === null ? "unknown" : c.freezeAuthorityRenounced ? "renounced ✅" : "LIVE ⚠️"}</td></tr>
      </table>${reasons}</article>`;
  }).join("") || '<p class="muted">No pools scored.</p>';
  $("#sources").textContent = "Sources: " + b.sources.join(" · ") + (b.errors.length ? " · Warnings: " + b.errors.join(" | ") : "");
}

async function loadWatch() {
  try {
    const r = await fetch("/api/watch");
    const w = await r.json();
    if (!w.wallets || !w.wallets.length) { $("#wallets").innerHTML = '<p class="muted">No wallets configured. Set WATCH_WALLETS in .env.</p>'; return; }
    $("#wallets").innerHTML = w.wallets.map((x) => {
      if (x.error) return `<div class="card"><h3>${esc(x.wallet)}</h3><p>Error: ${esc(x.error)}</p></div>`;
      if (x.empty) return `<div class="card"><h3>${esc(x.wallet)}</h3><p>No SPL token accounts — empty wallet.</p></div>`;
      const rows = x.holdings.map((h) => `<tr><td>${esc(h.symbol || h.mint.slice(0, 8))}</td><td>${h.amount}</td><td>${h.priceUsd === null ? "n/a" : fmtUsd(h.priceUsd)}</td><td>${h.valueUsd === null ? "unpriced" : fmtUsd(h.valueUsd)}</td></tr>`).join("");
      return `<div class="card"><h3>${esc(x.wallet)}</h3><table><tr><th>Token</th><th>Amount</th><th>Price</th><th>Value</th></tr>${rows}</table><p>Total (priced holdings): <b>${fmtUsd(x.totalUsd)}</b></p></div>`;
    }).join("");
  } catch (e) { $("#wallets").innerHTML = '<p class="muted">Wallet watch unavailable: ' + esc(e.message) + "</p>"; }
}

$("#refresh").addEventListener("click", async (e) => {
  e.target.disabled = true;
  await loadBrief(true);
  e.target.disabled = false;
});
loadBrief(false);
loadWatch();
