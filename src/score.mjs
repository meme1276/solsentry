// Transparent rule engine. Every deduction names its evidence, its size,
// and why it matters. Scores are this project's own judgement over
// CoinGecko data — they are NOT CoinGecko fields, and not investment advice.
export const RULES_VERSION = "1.0.0";

function num(value) {
  // null / undefined / "" mean "unknown", not zero.
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

// pool: enriched pool object assembled by the scout.
// Returns { score, verdict, deductions: [{ rule, points, evidence, why }] }.
export function scorePool(pool) {
  const deductions = [];
  const deduct = (rule, points, evidence, why) =>
    deductions.push({ rule, points, evidence, why });

  const reserve = num(pool.reserveUsd);
  if (reserve === null) deduct("reserve_unknown", -10, "reserve_in_usd missing", "Cannot size the pool's liquidity.");
  else if (reserve < 1000) deduct("reserve_tiny", -30, `reserve $${reserve.toFixed(0)}`, "Under $1k of liquidity: exits can move price violently.");
  else if (reserve < 10000) deduct("reserve_thin", -15, `reserve $${reserve.toFixed(0)}`, "Thin liquidity: large trades face heavy slippage.");
  else if (reserve < 50000) deduct("reserve_modest", -5, `reserve $${reserve.toFixed(0)}`, "Modest liquidity for a new pool.");

  const vol24 = num(pool.volumeUsd24h);
  if (vol24 === null) deduct("volume_unknown", -5, "h24 volume missing", "No trading activity reported.");
  else if (vol24 < 100) deduct("volume_dead", -20, `h24 volume $${vol24.toFixed(0)}`, "Almost no trading in the last 24h.");
  else if (vol24 < 1000) deduct("volume_low", -10, `h24 volume $${vol24.toFixed(0)}`, "Very low trading activity.");
  else if (vol24 < 10000) deduct("volume_modest", -5, `h24 volume $${vol24.toFixed(0)}`, "Modest trading activity.");

  if (pool.mintAuthorityRenounced === false)
    deduct("mint_authority_live", -25, "mint authority still set", "The creator can mint new supply at will.");
  if (pool.freezeAuthorityRenounced === false)
    deduct("freeze_authority_live", -15, "freeze authority still set", "Holders' tokens can be frozen by the authority.");
  if (pool.mintAuthorityRenounced === null || pool.mintAuthorityRenounced === undefined)
    deduct("authority_unknown", -10, "mint account unreadable", "Could not verify mint/freeze authority onchain.");

  const ch24 = num(pool.priceChange24hPct);
  if (ch24 !== null && ch24 > 500)
    deduct("price_parabolic", -10, `h24 ${ch24.toFixed(0)}%`, "Parabolic 24h move: late buyers usually pay the top.");
  else if (ch24 !== null && ch24 < -50)
    deduct("price_dumping", -10, `h24 ${ch24.toFixed(0)}%`, "Sharp 24h dump: sellers are exiting fast.");

  const fdv = num(pool.fdvUsd);
  if (fdv !== null && reserve !== null && fdv > 100_000_000 && reserve < 10_000)
    deduct("fdv_vs_liquidity", -10, `FDV $${(fdv / 1e6).toFixed(1)}M vs reserve $${reserve.toFixed(0)}`, "Huge valuation backed by almost no liquidity.");

  const ageMin = pool.ageMinutes;
  if (ageMin !== null && ageMin < 60)
    deduct("pool_brand_new", -5, `created ${Math.max(1, Math.round(ageMin))} min ago`, "Minutes old: no track record at all.");

  const buys = num(pool.transactions24hBuys);
  if (buys === 0) deduct("no_buys", -10, "0 buys in 24h", "Nobody is buying this token.");
  else if (buys !== null && buys < 5) deduct("few_buys", -5, `${buys} buys in 24h`, "Barely any buyers so far.");

  if (pool.gtScore !== null && pool.gtScore !== undefined && pool.gtScore < 30)
    deduct("gt_score_low", -10, `GT Score ${pool.gtScore}`, "CoinGecko's trust score for this token is low.");

  const score = Math.max(0, 100 + deductions.reduce((sum, d) => sum + d.points, 0));
  const verdict = score >= 75 ? "WATCH" : score >= 50 ? "CAUTION" : "AVOID";
  return { score, verdict, deductions };
}
