// SolSentry CLI.
//   node src/cli.mjs scout [--limit N] [--out dir]   run a scout scan
//   node src/cli.mjs watch [wallet ...]               value watched wallets
//   node src/cli.mjs serve                            start the dashboard
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { config } from "./config.mjs";
import { runScout } from "./scout.mjs";
import { runWatch } from "./watch.mjs";
import { renderMarkdownBrief, renderHtmlBrief } from "./brief.mjs";

const args = process.argv.slice(2);
const cmd = args[0] || "scout";

function flagValue(name, fallback) {
  const i = args.indexOf(name);
  return i !== -1 && args[i + 1] ? args[i + 1] : fallback;
}

if (cmd === "scout") {
  const limit = parseInt(flagValue("--limit", String(config.scoutLimit)), 10) || config.scoutLimit;
  const outDir = flagValue("--out", join(config.root, "demo"));
  console.log(`SolSentry scout — limit ${limit}, data mode: ${process.env.COINGECKO_API_KEY ? "keyed-pro" : "keyless-public"}`);
  const result = await runScout({ limit, onProgress: (m) => console.log("  " + m) });
  const md = renderMarkdownBrief(result);
  const html = renderHtmlBrief(result);
  console.log("\n" + md);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "brief.md"), md);
  writeFileSync(join(outDir, "brief.html"), html);
  writeFileSync(join(outDir, "brief.json"), JSON.stringify(result, null, 2));
  console.log(`\nSaved brief to ${outDir}/brief.md, brief.html, brief.json`);
  if (result.errors.length) {
    console.log("\nWarnings (partial data):");
    for (const e of result.errors) console.log("  - " + e);
  }
} else if (cmd === "watch") {
  const wallets = args.slice(1).filter((a) => !a.startsWith("--"));
  const list = wallets.length ? wallets : config.watchWallets;
  if (!list.length) {
    console.log("No wallets to watch. Set WATCH_WALLETS in .env or pass addresses: node src/cli.mjs watch <address> ...");
    process.exit(0);
  }
  const result = await runWatch(list);
  for (const w of result.wallets) {
    console.log(`\nWallet ${w.wallet}`);
    if (w.error) { console.log(`  error: ${w.error}`); continue; }
    if (w.empty) { console.log("  no SPL token accounts (empty wallet)"); continue; }
    for (const h of w.holdings) {
      console.log(`  ${h.symbol || h.mint.slice(0, 8)} — ${h.amount} × $${h.priceUsd === null ? "n/a" : h.priceUsd} = ${h.valueUsd === null ? "unpriced" : "$" + h.valueUsd.toFixed(2)}`);
    }
    console.log(`  TOTAL (priced holdings): $${w.totalUsd.toFixed(2)}`);
  }
} else if (cmd === "serve") {
  const { startServer } = await import("./server.mjs");
  await startServer();
} else {
  console.log("Usage: node src/cli.mjs [scout|watch|serve]");
  process.exit(1);
}
