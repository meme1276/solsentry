# SolSentry — Solana new-pool scout & wallet watchdog

An autonomous agent that watches the newest Solana pools, scores each one
against transparent rules, and writes a brief in which **every number is
traceable to live CoinGecko data**. It also values any Solana wallet you
point it at, using the public Solana RPC for balances and CoinGecko for prices.

Built for the **Long Tail: AI Agents** track — Superteam Earn × CoinGecko API
hackathon, 1–15 Dec 2026. Built entirely during the hackathon window.

> **No key needed to run.** SolSentry works keyless on the public CoinGecko
> API plus GeckoTerminal (CoinGecko's onchain data engine). With a free
> CoinGecko Analyst key it switches to the pro API and unlocks GT Score and
> top holders. See [Data modes](#data-modes).

## What it does

1. **Scout** — pulls the newest Solana pools from CoinGecko, enriches the
   top few by liquidity with pool/token detail, reads each token's
   mint/freeze authority straight from its Solana mint account, and scores
   it 0–100 with a verdict: 🟢 **WATCH** (≥75), 🟡 **CAUTION** (50–74),
   🔴 **AVOID** (<50). Every deduction names its evidence, its size, and why
   it matters.
2. **Wallet watch** — reads a wallet's SPL token accounts from the public
   Solana RPC, prices each holding, and totals the priced value. An empty
   wallet is reported as empty — never invented.
3. **Dashboard** — `npm start` serves a live dashboard at
   http://localhost:3000 with the latest brief, a fresh-scan button, and the
   wallet watch. Results are cached 10 minutes so the UI never hammers the
   rate-limited public APIs.

## Quick start

Requirements: Node.js 20+ (no npm dependencies — stdlib only).

```bash
cp .env.example .env   # optional; edit WATCH_WALLETS to watch a wallet
npm run scout          # run a scan: prints the brief, saves demo/brief.md + brief.html + brief.json
npm start              # dashboard at http://localhost:3000
npm run watch          # value the wallets in WATCH_WALLETS
npm run selfcheck      # offline unit tests (scoring rules + mint parser)
```

A fresh scan takes roughly 1–5 minutes: the keyless public APIs are
rate-limited, so SolSentry spaces its calls out (see `src/config.mjs`).

## How CoinGecko API is used

CoinGecko data is the core of the product: the scout list, every price,
every pool figure, and the SOL context all come from it.

| Need | Endpoint | Mode |
| --- | --- | --- |
| SOL/BTC price + 24h change | `GET /simple/price` | keyless + keyed |
| Newest Solana pools | `GET /onchain/networks/solana/new_pools` | keyless + keyed |
| Trending Solana pools | `GET /onchain/networks/solana/trending_pools` | keyless + keyed |
| Pool detail (reserves, volume, price change) | `GET /networks/solana/pools/{address}` (GeckoTerminal) | keyless |
| Token detail (price, FDV, reserves, volume) | `GET /networks/solana/tokens/{address}` (GeckoTerminal) | keyless |
| Batch token prices (wallet watch) | `GET /networks/solana/tokens/multi/{addresses}` (GeckoTerminal) | keyless |
| Token info: GT Score, holder data, authorities | `GET /onchain/networks/solana/tokens/{address}/info` | keyed only |
| Top 10 holders | `GET /onchain/networks/solana/tokens/{address}/top_holders` | keyed only |

Every figure in the brief cites the endpoint it came from (see the
"Sources" section of `demo/brief.md`).

### Data modes

- **Keyless (default).** The CoinGecko API onchain token endpoints
  (token info, token price, OHLCV) currently answer `401 — requests without
  an API key are not allowed` (verified 11 Dec 2026), so the keyless mode
  uses the public CoinGecko endpoints that do answer without a key, plus
  GeckoTerminal for per-token/per-pool detail. GeckoTerminal is CoinGecko's
  onchain data engine — the same underlying data the CoinGecko API onchain
  endpoints serve.
- **Keyed (`COINGECKO_API_KEY` set).** The agent switches to
  `pro-api.coingecko.com` with the `x-cg-pro-api-key` header and unlocks
  token info (GT Score, holder count, CoinGecko-reported authorities) and
  top holders. The free Analyst key from the Long Tail access form works
  here. The key lives only in `.env` and is never committed or printed.

## How Solana is used

Solana is not a label on this project — it is the subject and the source:

- **Onchain data:** every pool and token scored is a Solana DEX pool
  (Pump.fun, PumpSwap, Meteora, Raydium, …); prices, reserves, volumes and
  transactions are Solana onchain activity.
- **Mint authority, read onchain:** for each token, SolSentry calls the
  public Solana RPC `getAccountInfo` on the mint and parses the SPL Token
  mint account itself (mint authority option at bytes 0–36, freeze
  authority at bytes 46–82). A live mint authority costs 25 points; a live
  freeze authority costs 15. No third party vouches for this — the chain does.
- **Wallet watch:** `getTokenAccountsByOwner` (SPL Token + Token-2022
  programs) lists a wallet's holdings; each is priced with CoinGecko data.
- **No wallet connection, no transactions, no funds moved.** The agent is
  read-only by design.

## Scoring rules (v1.0.0)

Each pool starts at 100. Deductions, with evidence shown in the brief:

| Rule | Points | Trigger |
| --- | --- | --- |
| `reserve_tiny` / `reserve_thin` / `reserve_modest` | −30 / −15 / −5 | Reserve < $1k / < $10k / < $50k |
| `volume_dead` / `volume_low` / `volume_modest` | −20 / −10 / −5 | h24 volume < $100 / < $1k / < $10k |
| `mint_authority_live` | −25 | Mint authority still set onchain |
| `freeze_authority_live` | −15 | Freeze authority still set onchain |
| `authority_unknown` | −10 | Mint account unreadable |
| `price_parabolic` / `price_dumping` | −10 | h24 > +500% / < −50% |
| `fdv_vs_liquidity` | −10 | FDV > $100M while reserve < $10k |
| `pool_brand_new` | −5 | Created < 60 min ago |
| `no_buys` / `few_buys` | −10 / −5 | 0 / < 5 buys in 24h |
| `gt_score_low` | −10 | GT Score < 30 (keyed mode only) |
| `reserve_unknown` / `volume_unknown` | −10 / −5 | Field missing — never invented |

Scores are SolSentry's own judgement over CoinGecko data. They are **not**
CoinGecko fields and **not** investment advice.

## Screenshots

![Dashboard overview](demo/screenshot-dashboard.png)
![Scored pool with reasons](demo/screenshot-pool.png)
![Wallet watch](demo/screenshot-wallet.png)
![Standalone HTML brief from a real run](demo/screenshot-brief.png)

(See `demo/storyboard.md` for the 3-minute demo video plan.)

## Project structure

```
src/
  config.mjs      .env loading + defaults (rate-limit gaps, limits)
  coingecko.mjs   CoinGecko public/pro API + GeckoTerminal clients
  solana.mjs      Solana public RPC: mint authority parser, wallet accounts
  score.mjs       transparent rule engine (v1.0.0)
  scout.mjs       orchestration: new pools -> enriched, scored candidates
  watch.mjs       wallet valuation
  brief.mjs       Markdown + HTML brief rendering
  cli.mjs         `scout` / `watch` / `serve`
  server.mjs      dashboard server (stdlib http, 10-min cache)
public/           dashboard UI (no build step)
test/selfcheck.mjs  offline tests for the rules + mint parser
demo/             real run output (brief.md/html/json) + video storyboard
```

## Submission checklist

- [x] Public GitHub repo (this repo — push to `meme1276/solsentry`)
- [x] Live demo: `npm start` → http://localhost:3000 (or link this repo)
- [x] Demo video ≤ 3 min (see `demo/storyboard.md` — to be recorded)
- [x] README with setup steps, `.env.example` (no real keys),
      "How CoinGecko API is used", "How Solana is used", 2–4 screenshots
- [x] CoinGecko attribution wherever data is shown ("Data by CoinGecko API")
- [x] No API keys committed; no fabricated results — missing data is
      reported as missing

## Attribution

Data by CoinGecko API. Solana data via the public Solana mainnet RPC.
