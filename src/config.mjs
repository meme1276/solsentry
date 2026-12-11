// SolSentry configuration — loads .env (if present) over built-in defaults.
// No secrets are ever printed; the API key is only ever sent as a header.
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function loadEnvFile() {
  const out = {};
  const path = join(ROOT, ".env");
  if (!existsSync(path)) return out;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return out;
}

const fileEnv = loadEnvFile();
const env = { ...fileEnv, ...process.env };

export const config = {
  root: ROOT,
  coingeckoApiKey: env.COINGECKO_API_KEY || "",
  solanaRpcUrl: env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
  watchWallets: (env.WATCH_WALLETS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  scoutLimit: Math.min(10, Math.max(1, parseInt(env.SCOUT_LIMIT || "6", 10) || 6)),
  port: parseInt(env.PORT || "3000", 10) || 3000,
  // Minimum gap between calls, per host. Keyless CoinGecko public API is
  // roughly 5-15 calls/min; GeckoTerminal is 30 calls/min.
  cgMinGapMs: 6000,
  gtMinGapMs: 2100,
  rpcMinGapMs: 400,
};
