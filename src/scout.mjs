// Scout orchestration: newest Solana pools -> enriched, scored candidates.
// Every number in the output carries the endpoint it came from.
import { config } from "./config.mjs";
import { dataMode, getNewPools, getSolPrice, getTokenDetail, getPoolDetail, getTokenInfo, getTopHolders } from "./coingecko.mjs";
import { getMintAuthorities } from "./solana.mjs";
import { scorePool, RULES_VERSION } from "./score.mjs";

const num = (v) => {
  // null / undefined / "" mean "unknown", not zero.
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function ageMinutes(iso) {
  if (!iso) return null;
  return (Date.now() - new Date(iso).getTime()) / 60000;
}

// Pick the non-SOL side of a pool as the token under review.
function baseTokenOf(poolAttr) {
  const name = poolAttr.name || "";
  const base = name.split("/")[0].trim();
  return { symbol: base || "?" };
}

export async function runScout({ limit = config.scoutLimit, onProgress = () => {} } = {}) {
  const startedAt = new Date().toISOString();
  const sources = [];
  const errors = [];

  onProgress("Fetching SOL price (CoinGecko)…");
  let sol = null;
  try {
    const r = await getSolPrice();
    sources.push(r.source);
    sol = { priceUsd: r.data?.solana?.usd ?? null, change24hPct: r.data?.solana?.usd_24h_change ?? null };
  } catch (err) {
    errors.push(`SOL price: ${err.message}`);
  }

  onProgress("Fetching newest Solana pools (CoinGecko)…");
  let pools;
  try {
    const r = await getNewPools(1);
    sources.push(r.source);
    pools = r.data;
  } catch (err) {
    errors.push(`new pools: ${err.message}`);
    pools = [];
  }

  // Rank newest pools by reserve so the enrich budget goes to real pools.
  const ranked = [...pools]
    .map((p) => ({ raw: p, a: p.attributes || {} }))
    .sort((x, y) => (num(y.a.reserve_in_usd) ?? -1) - (num(x.a.reserve_in_usd) ?? -1))
    .slice(0, limit);

  const candidates = [];
  for (const [i, { raw, a }] of ranked.entries()) {
    onProgress(`Enriching pool ${i + 1}/${ranked.length}: ${a.name || a.address}…`);
    const baseToken = raw.relationships?.base_token?.data?.id?.replace("solana_", "") || null;
    const candidate = {
      poolAddress: a.address,
      poolName: a.name || a.address,
      tokenSymbol: baseTokenOf(a).symbol,
      tokenMint: baseToken,
      dex: raw.relationships?.dex?.data?.id || null,
      poolCreatedAt: a.pool_created_at || null,
      ageMinutes: ageMinutes(a.pool_created_at),
      priceUsd: num(a.base_token_price_usd),
      fdvUsd: num(a.fdv_usd),
      marketCapUsd: num(a.market_cap_usd),
      reserveUsd: num(a.reserve_in_usd),
      volumeUsd24h: num(a.volume_usd?.h24),
      priceChange24hPct: num(a.price_change_percentage?.h24),
      transactions24hBuys: num(a.transactions?.h24?.buys),
      transactions24hSells: num(a.transactions?.h24?.sells),
      mintAuthorityRenounced: null,
      freezeAuthorityRenounced: null,
      gtScore: null,
      topHolders: null,
      sources: [...sources],
      detailSource: null,
    };

    // Pool + token detail (GeckoTerminal in keyless mode).
    try {
      const [poolDetail, tokenDetail] = await Promise.all([
        getPoolDetail(a.address).catch((e) => ({ error: e })),
        baseToken ? getTokenDetail(baseToken).catch((e) => ({ error: e })) : Promise.resolve(null),
      ]);
      if (poolDetail && !poolDetail.error && poolDetail.data) {
        candidate.detailSource = poolDetail.source;
        if (candidate.reserveUsd === null) candidate.reserveUsd = num(poolDetail.data.total_reserve_in_usd);
        if (candidate.volumeUsd24h === null) candidate.volumeUsd24h = num(poolDetail.data.volume_usd?.h24);
        if (candidate.priceChange24hPct === null) candidate.priceChange24hPct = num(poolDetail.data.price_change_percentage?.h24);
        if (candidate.fdvUsd === null) candidate.fdvUsd = num(poolDetail.data.fdv_usd);
      }
      if (tokenDetail && !tokenDetail.error && tokenDetail.data) {
        candidate.detailSource = candidate.detailSource || tokenDetail.source;
        if (candidate.fdvUsd === null) candidate.fdvUsd = num(tokenDetail.data.fdv_usd);
        if (candidate.reserveUsd === null) candidate.reserveUsd = num(tokenDetail.data.total_reserve_in_usd);
        if (candidate.tokenSymbol === "?") candidate.tokenSymbol = tokenDetail.data.symbol || "?";
      }
    } catch (err) {
      errors.push(`detail ${a.address}: ${err.message}`);
    }

    // Mint / freeze authority, straight from the Solana mint account.
    if (baseToken) {
      try {
        const auth = await getMintAuthorities(baseToken);
        if (!auth.error) {
          candidate.mintAuthorityRenounced = auth.mintAuthorityRenounced;
          candidate.freezeAuthorityRenounced = auth.freezeAuthorityRenounced;
          candidate.sources.push(auth.source);
        } else {
          errors.push(`authority ${baseToken}: ${auth.error}`);
        }
      } catch (err) {
        errors.push(`authority ${baseToken}: ${err.message}`);
      }
    }

    // Keyed mode extras: CoinGecko token info (GT Score) and top holders.
    if (dataMode === "keyed-pro" && baseToken) {
      try {
        const info = await getTokenInfo(baseToken);
        if (info?.data) {
          candidate.gtScore = info.data.gt_score ?? null;
          candidate.holderCount = info.data.holder_count ?? null;
          if (candidate.mintAuthorityRenounced === null) {
            candidate.mintAuthorityRenounced = info.data.mint_authority ? false : true;
            candidate.freezeAuthorityRenounced = info.data.freeze_authority ? false : true;
          }
          candidate.sources.push(info.source);
        }
        const holders = await getTopHolders(baseToken);
        if (holders?.data?.length) {
          candidate.topHolders = holders.data.slice(0, 5).map((h) => ({
            address: h.attributes?.address,
            pct: h.attributes?.percentage,
          }));
          candidate.sources.push(holders.source);
        }
      } catch (err) {
        errors.push(`pro info ${baseToken}: ${err.message}`);
      }
    }

    candidate.assessment = scorePool(candidate);
    candidates.push(candidate);
  }

  const verdictCounts = { WATCH: 0, CAUTION: 0, AVOID: 0 };
  for (const c of candidates) verdictCounts[c.assessment.verdict]++;

  // Merge every per-candidate source (GeckoTerminal detail, Solana RPC)
  // into the top-level source list so the brief cites all of them.
  const allSources = [...new Set([
    ...sources,
    ...candidates.flatMap((c) => c.sources),
    ...candidates.map((c) => c.detailSource).filter(Boolean),
  ])];

  return {
    agent: "SolSentry",
    rulesVersion: RULES_VERSION,
    dataMode,
    generatedAt: startedAt,
    sol,
    sources: allSources,
    errors,
    summary: {
      poolsScanned: pools.length,
      poolsScored: candidates.length,
      verdictCounts,
    },
    candidates,
  };
}
