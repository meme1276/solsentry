// SolSentry self-checks — offline, deterministic, no network.
// Run: npm run selfcheck
import { strict as assert } from "node:assert";
import { scorePool } from "../src/score.mjs";
import { parseMintAuthorities } from "../src/solana.mjs";

// 1. A healthy pool scores 100 with no deductions.
{
  const r = scorePool({
    reserveUsd: 120000, volumeUsd24h: 45000, mintAuthorityRenounced: true,
    freezeAuthorityRenounced: true, priceChange24hPct: 12, fdvUsd: 900000,
    ageMinutes: 300, transactions24hBuys: 120, gtScore: 65,
  });
  assert.equal(r.score, 100);
  assert.equal(r.verdict, "WATCH");
  assert.equal(r.deductions.length, 0);
}

// 2. A classic rug setup: tiny reserve, no volume, live mint authority.
{
  const r = scorePool({
    reserveUsd: 420, volumeUsd24h: 30, mintAuthorityRenounced: false,
    freezeAuthorityRenounced: false, priceChange24hPct: 900, fdvUsd: 200000000,
    ageMinutes: 12, transactions24hBuys: 1, gtScore: 12,
  });
  assert.equal(r.verdict, "AVOID");
  assert.ok(r.score < 50, `expected <50, got ${r.score}`);
  const rules = r.deductions.map((d) => d.rule);
  for (const want of ["reserve_tiny", "volume_dead", "mint_authority_live", "freeze_authority_live", "price_parabolic", "fdv_vs_liquidity", "pool_brand_new", "few_buys", "gt_score_low"]) {
    assert.ok(rules.includes(want), `missing deduction ${want}`);
  }
}

// 3. Mid pool lands in CAUTION: -15 thin reserve, -10 low volume,
// -5 few buyers, -5 brand new = 65.
{
  const r = scorePool({
    reserveUsd: 6000, volumeUsd24h: 800, mintAuthorityRenounced: true,
    freezeAuthorityRenounced: true, priceChange24hPct: -8, fdvUsd: 300000,
    ageMinutes: 30, transactions24hBuys: 3, gtScore: 55,
  });
  assert.equal(r.score, 65);
  assert.equal(r.verdict, "CAUTION");
}

// 4. Missing data is penalised, never invented.
{
  const r = scorePool({ reserveUsd: null, volumeUsd24h: null, mintAuthorityRenounced: null, freezeAuthorityRenounced: null, priceChange24hPct: null, fdvUsd: null, ageMinutes: null, transactions24hBuys: null });
  assert.ok(r.deductions.some((d) => d.rule === "reserve_unknown"));
  assert.ok(r.deductions.some((d) => d.rule === "authority_unknown"));
}

// 5. Mint authority parser: renounced authorities, supply, decimals.
{
  // Build a synthetic 82-byte mint account: no authorities, supply 1e15, 6 decimals.
  const buf = Buffer.alloc(82);
  buf.writeUInt32LE(0, 0); // mint authority: none
  buf.writeBigUInt64LE(1000000000000000n, 36);
  buf[44] = 6;
  buf[45] = 1;
  buf.writeUInt32LE(0, 46); // freeze authority: none
  const parsed = parseMintAuthorities(buf.toString("base64"));
  assert.equal(parsed.mintAuthorityRenounced, true);
  assert.equal(parsed.freezeAuthorityRenounced, true);
  assert.equal(parsed.supplyRaw, "1000000000000000");
  assert.equal(parsed.decimals, 6);
}
{
  // Same, but with both authorities live.
  const buf = Buffer.alloc(82);
  buf.writeUInt32LE(1, 0);
  buf.fill(0xab, 4, 36);
  buf.writeBigUInt64LE(500n, 36);
  buf[44] = 9;
  buf.writeUInt32LE(1, 46);
  buf.fill(0xcd, 50, 82);
  const parsed = parseMintAuthorities(buf.toString("base64"));
  assert.equal(parsed.mintAuthorityRenounced, false);
  assert.equal(parsed.freezeAuthorityRenounced, false);
  assert.equal(parsed.mintAuthority, "ab".repeat(32));
}

console.log("selfcheck: all tests passed");
