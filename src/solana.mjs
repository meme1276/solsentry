// Solana public JSON-RPC client (no key, no wallet, read-only).
// Used for two things the CoinGecko keyless surface cannot answer:
//  1. Mint authority: parsed straight from the SPL Token mint account.
//  2. Wallet balances: token accounts owned by a watched wallet.
// Every call retries on transient socket errors.
import { config } from "./config.mjs";

const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

async function rpc(method, params, tries = 3) {
  let lastError;
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const res = await fetch(config.solanaRpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      const json = await res.json();
      if (json.error) throw new Error(`Solana RPC ${method}: ${json.error.message}`);
      return json.result;
    } catch (err) {
      lastError = err;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw lastError;
}

// SPL Token mint account layout (first 82 bytes; Token-2022 mints carry
// extra extension bytes after them, the header is identical):
//   0..4   mint_authority option (u32: 0 = none, 1 = present)
//   4..36  mint_authority pubkey (if present)
//   36..44 total supply (u64)
//   44     decimals (u8)
//   45     is_initialized (u8)
//   46..50 freeze_authority option (u32)
//   50..82 freeze_authority pubkey (if present)
export function parseMintAuthorities(base64Data) {
  const buf = Buffer.from(base64Data, "base64");
  if (buf.length < 82) return { error: `mint account only ${buf.length} bytes, expected >= 82` };
  const mintAuthPresent = buf.readUInt32LE(0) === 1;
  const freezeAuthPresent = buf.readUInt32LE(46) === 1;
  return {
    mintAuthority: mintAuthPresent ? buf.subarray(4, 36).toString("hex") : null,
    mintAuthorityRenounced: !mintAuthPresent,
    freezeAuthority: freezeAuthPresent ? buf.subarray(50, 82).toString("hex") : null,
    freezeAuthorityRenounced: !freezeAuthPresent,
    supplyRaw: buf.readBigUInt64LE(36).toString(),
    decimals: buf[44],
    accountBytes: buf.length,
  };
}

export async function getMintAuthorities(mint) {
  const result = await rpc("getAccountInfo", [mint, { encoding: "base64" }]);
  if (!result || !result.value || !result.value.data) {
    return { error: "mint account not found on Solana" };
  }
  return {
    ...parseMintAuthorities(result.value.data[0]),
    source: "Solana RPC getAccountInfo (public mainnet RPC)",
  };
}

export async function getWalletTokenAccounts(wallet) {
  const out = [];
  for (const programId of [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID]) {
    const result = await rpc("getTokenAccountsByOwner", [wallet, { programId }, { encoding: "jsonParsed" }]);
    for (const { account } of result.value || []) {
      const info = account.data.parsed.info;
      const amount = Number(info.tokenAmount.uiAmount || 0);
      if (amount > 0) out.push({ mint: info.mint, amount, decimals: info.tokenAmount.decimals });
    }
  }
  return { source: "Solana RPC getTokenAccountsByOwner (public mainnet RPC)", accounts: out };
}
