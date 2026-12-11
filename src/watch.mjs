// Wallet watch: value a Solana wallet's token accounts with live prices.
// Balances come from the public Solana RPC; prices from CoinGecko's onchain
// data (GeckoTerminal keyless surface). A wallet with no token accounts is
// reported as empty — never invented.
import { getWalletTokenAccounts } from "./solana.mjs";
import { getTokenPrices } from "./coingecko.mjs";

export async function runWatch(wallets) {
  const out = { generatedAt: new Date().toISOString(), wallets: [] };
  for (const wallet of wallets) {
    const entry = { wallet, holdings: [], totalUsd: 0, error: null, sources: [] };
    try {
      const { accounts, source } = await getWalletTokenAccounts(wallet);
      entry.sources.push(source);
      if (!accounts.length) {
        entry.empty = true;
        out.wallets.push(entry);
        continue;
      }
      const prices = await getTokenPrices([...new Set(accounts.map((a) => a.mint))]);
      entry.sources.push(prices.source);
      const byMint = new Map((prices.data || []).map((d) => [d.attributes.address, d.attributes]));
      for (const acc of accounts) {
        const p = byMint.get(acc.mint);
        const priceUsd = p ? Number(p.price_usd) : null;
        const valueUsd = priceUsd !== null && Number.isFinite(priceUsd) ? priceUsd * acc.amount : null;
        entry.holdings.push({
          mint: acc.mint,
          symbol: p?.symbol || null,
          name: p?.name || null,
          amount: acc.amount,
          priceUsd,
          valueUsd,
        });
        if (valueUsd !== null) entry.totalUsd += valueUsd;
      }
      entry.holdings.sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));
    } catch (err) {
      entry.error = err.message;
    }
    out.wallets.push(entry);
  }
  return out;
}
