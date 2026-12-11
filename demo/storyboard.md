# Demo video — storyboard (3 minutes max)

Status: **NOT YET RECORDED — no screen recording was available in the
build environment.** Record this with a phone screen recording, Loom, or
OBS while running the commands below. Do not fake the demo: every frame
below is a real command against live data.

## Shot list (total ≈ 2:40)

| # | Time | What the viewer sees | Narration |
|---|------|----------------------|-----------|
| 1 | 0:00–0:15 | Terminal: `npm run selfcheck` → "all tests passed" | "SolSentry is a Solana pool scout built on live CoinGecko data. First, the rules themselves are tested offline." |
| 2 | 0:15–0:45 | Terminal: `npm run scout` running, then the printed brief — one WATCH pool and one CAUTION pool with their reasons | "It pulls the newest Solana pools, reads each token's mint authority straight from the chain, and scores it with reasons you can audit." |
| 3 | 0:45–1:20 | Browser: `npm start` → dashboard at localhost:3000; scroll the scored cards; click "Run fresh scan" | "The dashboard shows the same brief live. Every figure cites the CoinGecko endpoint it came from." |
| 4 | 1:20–1:50 | Browser: scroll to Wallet watch; terminal: `node src/cli.mjs watch <wallet>` showing "no SPL token accounts (empty wallet)" | "The wallet watch values any Solana wallet from the public RPC. An empty wallet is reported as empty — nothing is invented." |
| 5 | 1:50–2:20 | Editor: `src/score.mjs` rules table + README "How CoinGecko API is used" | "Scoring is a transparent rule engine, and the README documents exactly which CoinGecko endpoints drive every number." |
| 6 | 2:20–2:40 | Terminal: `cat .env.example` (no real key) + `git log --oneline` | "It runs with no API key at all, and with a free Analyst key it unlocks GT Score and top holders. Built 11–15 Dec 2026 for the Long Tail AI Agents track." |

## Recording checklist

- [ ] Record in 1080p, terminal font large enough to read
- [ ] Run `npm run scout` once before recording so the first scan is warm
      (a cold scan takes 1–5 minutes due to public API rate limits)
- [ ] Upload to YouTube / Loom / X as unlisted-or-public, anyone-with-link
- [ ] Paste the link into the Superteam Earn submission + this README
