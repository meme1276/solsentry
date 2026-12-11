// CoinGecko data client.
//
// Two modes, both honest about what they use:
//  - KEYLESS (default): the public CoinGecko API endpoints that answer
//    without a key (simple/price, coins/markets, onchain new_pools and
//    trending_pools) plus GeckoTerminal, CoinGecko's onchain data engine,
//    for per-token and per-pool detail. The CoinGecko API onchain token
//    endpoints (token info, token price, OHLCV) currently answer 401
//    without an API key, so they are not used in this mode.
//  - KEYED (COINGECKO_API_KEY set): pro-api.coingecko.com with the
//    x-cg-pro-api-key header, which unlocks token info (GT Score,
//    mint/freeze authority, holder data) and top holders.
//
// Every function records its source endpoint so the brief can cite it.
import { config } from "./config.mjs";

const CG_PUBLIC = "https://api.coingecko.com/api/v3";
const CG_PRO = "https://pro-api.coingecko.com/api/v3";
const GT = "https://api.geckoterminal.com/api/v2";

// One in-flight timer per host so concurrent callers still respect gaps.
const lastCall = new Map();
async function throttle(host, gapMs) {
  const now = Date.now();
  const wait = (lastCall.get(host) || 0) + gapMs - now;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall.set(host, Date.now());
}

async function getJson(url, { host, gapMs, headers = {}, tries = 3 } = {}) {
  let lastError;
  for (let attempt = 0; attempt < tries; attempt++) {
    await throttle(host, gapMs);
    const res = await fetch(url, { headers: { Accept: "application/json", ...headers } });
    if (res.status === 429) {
      const retryAfter = parseInt(res.headers.get("retry-after") || "30", 10);
      await new Promise((r) => setTimeout(r, Math.min(60, retryAfter) * 1000));
      continue;
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      lastError = new Error(`HTTP ${res.status} from ${url}: ${body.slice(0, 200)}`);
      lastError.status = res.status;
      if (res.status >= 400 && res.status < 500 && res.status !== 429) break;
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      continue;
    }
    return await res.json();
  }
  throw lastError || new Error(`Request failed: ${url}`);
}

const hasKey = Boolean(config.coingeckoApiKey);
const keyHeaders = hasKey ? { "x-cg-pro-api-key": config.coingeckoApiKey } : {};
const cgBase = hasKey ? CG_PRO : CG_PUBLIC;

export const dataMode = hasKey ? "keyed-pro" : "keyless-public";

// --- CoinGecko public API (works keyless; keyed mode uses the pro host) ---

export async function getSolPrice() {
  const url = `${cgBase}/simple/price?ids=solana,bitcoin&vs_currencies=usd&include_24hr_change=true`;
  const json = await getJson(url, { host: "coingecko", gapMs: config.cgMinGapMs, headers: keyHeaders });
  return { source: "GET /simple/price (api.coingecko.com)", data: json };
}

export async function getNewPools(page = 1) {
  const url = `${cgBase}/onchain/networks/solana/new_pools?page=${page}`;
  const json = await getJson(url, { host: "coingecko", gapMs: config.cgMinGapMs, headers: keyHeaders });
  return { source: "GET /onchain/networks/solana/new_pools (api.coingecko.com)", data: json.data || [] };
}

export async function getTrendingPools() {
  const url = `${cgBase}/onchain/networks/solana/trending_pools`;
  const json = await getJson(url, { host: "coingecko", gapMs: config.cgMinGapMs, headers: keyHeaders });
  return { source: "GET /onchain/networks/solana/trending_pools (api.coingecko.com)", data: json.data || [] };
}

// --- Keyed-only CoinGecko endpoints (return null in keyless mode) ---

export async function getTokenInfo(mint) {
  if (!hasKey) return null;
  const url = `${CG_PRO}/onchain/networks/solana/tokens/${mint}/info`;
  const json = await getJson(url, { host: "coingecko", gapMs: 500, headers: keyHeaders });
  return { source: "GET /onchain/networks/solana/tokens/{address}/info (pro-api.coingecko.com)", data: json.data?.attributes || null };
}

export async function getTopHolders(mint) {
  if (!hasKey) return null;
  const url = `${CG_PRO}/onchain/networks/solana/tokens/${mint}/top_holders?holders=10`;
  const json = await getJson(url, { host: "coingecko", gapMs: 500, headers: keyHeaders });
  return { source: "GET /onchain/networks/solana/tokens/{address}/top_holders (pro-api.coingecko.com)", data: json.data || [] };
}

// --- GeckoTerminal: CoinGecko's onchain data engine (keyless) ---
// Used for per-token and per-pool detail in keyless mode. The CoinGecko API
// onchain endpoints serve this same underlying data; GeckoTerminal's public
// API is the keyless way to read it.

export async function getTokenDetail(mint) {
  const url = `${GT}/networks/solana/tokens/${mint}`;
  const json = await getJson(url, { host: "geckoterminal", gapMs: config.gtMinGapMs });
  return { source: "GET /networks/solana/tokens/{address} (api.geckoterminal.com)", data: json.data?.attributes || null };
}

export async function getPoolDetail(poolAddress) {
  const url = `${GT}/networks/solana/pools/${poolAddress}`;
  const json = await getJson(url, { host: "geckoterminal", gapMs: config.gtMinGapMs });
  return { source: "GET /networks/solana/pools/{address} (api.geckoterminal.com)", data: json.data?.attributes || null };
}

export async function getTokenPrices(mints) {
  if (!mints.length) return { source: "GET /networks/solana/tokens/multi/{addresses} (api.geckoterminal.com)", data: [] };
  const url = `${GT}/networks/solana/tokens/multi/${mints.join(",")}`;
  const json = await getJson(url, { host: "geckoterminal", gapMs: config.gtMinGapMs });
  return { source: "GET /networks/solana/tokens/multi/{addresses} (api.geckoterminal.com)", data: json.data || [] };
}
