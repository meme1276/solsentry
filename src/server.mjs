// SolSentry dashboard server — zero dependencies, Node stdlib only.
// Serves the dashboard UI and JSON APIs. Scout results are cached for
// 10 minutes so the UI never hammers the rate-limited public APIs.
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { config } from "./config.mjs";
import { runScout } from "./scout.mjs";
import { runWatch } from "./watch.mjs";

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };

let cachedBrief = null;
let cachedAt = 0;
const CACHE_MS = 10 * 60 * 1000;

async function getBrief(force) {
  if (!force && cachedBrief && Date.now() - cachedAt < CACHE_MS) return cachedBrief;
  cachedBrief = await runScout({});
  cachedAt = Date.now();
  return cachedBrief;
}

export async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      if (url.pathname === "/api/brief") {
        const brief = await getBrief(url.searchParams.get("fresh") === "1");
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(brief));
        return;
      }
      if (url.pathname === "/api/watch") {
        const wallets = url.searchParams.get("wallets")
          ? url.searchParams.get("wallets").split(",").map((s) => s.trim()).filter(Boolean)
          : config.watchWallets;
        const result = await runWatch(wallets);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(result));
        return;
      }
      if (url.pathname === "/api/config") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ dataMode: process.env.COINGECKO_API_KEY ? "keyed-pro" : "keyless-public", watchWallets: config.watchWallets, scoutLimit: config.scoutLimit }));
        return;
      }
      let path = url.pathname === "/" ? "/index.html" : url.pathname;
      const file = join(config.root, "public", path);
      if (!existsSync(file) || !file.startsWith(join(config.root, "public"))) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("not found");
        return;
      }
      res.writeHead(200, { "Content-Type": MIME[extname(file)] || "application/octet-stream" });
      res.end(readFileSync(file));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: err.message }));
    }
  });
  server.listen(config.port, () => {
    console.log(`SolSentry dashboard: http://localhost:${config.port}`);
    console.log(`API: /api/brief · /api/watch · /api/config`);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) startServer();
