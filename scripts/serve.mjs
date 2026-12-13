import { gzipSync } from "node:zlib";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { loadEnvFile } from "node:process";
import { WebSocketServer } from "ws";
import { symbols, parameters, history } from "../server/provider.mjs";
import { quote } from "../demo/simulation.js";
import { stream } from "../server/stream.mjs";
try {
  loadEnvFile();
} catch {}
const hosted = Boolean(
  process.env.RAILWAY_PROJECT_ID || process.env.CHARTLENS_PUBLIC === "1",
);
const port = Number(process.env.PORT || 4173),
  key = hosted ? undefined : process.env.TWELVE_DATA_API_KEY;
const subscribe = stream(key);
// Hosted assets are immutable for the lifetime of the container.
const assets = new Map();
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};
function allowed(req) {
  if (hosted) return true; // Only static assets and simulation metadata are public.
  return (
    ["127.0.0.1:" + port, "localhost:" + port].includes(req.headers.host) &&
    (!req.headers.origin ||
      req.headers.origin === "http://" + req.headers.host) &&
    req.headers["sec-fetch-site"] !== "cross-site"
  );
}
const server = createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  if (!allowed(req) || req.method !== "GET") {
    res.writeHead(403);
    return res.end();
  }
  const json = (x, code = 200) => {
    res.writeHead(code, { "Content-Type": "application/json" });
    res.end(JSON.stringify(x));
  };
  try {
    const { pathname: path, searchParams: q } = new URL(
      req.url,
      "http://localhost",
    );
    if (path === "/") {
      res.writeHead(302, { Location: "/demo/index.html" });
      return res.end();
    }
    if (path === "/api/health")
      return json({
        configured: !!key,
        symbols,
        hosted,
        defaults: parameters(new URLSearchParams()),
      });
    if (path === "/api/performance" && !hosted)
      return json({
        ...subscribe.stats(),
        downstream: wss.clients.size,
        downstreamBufferedBytes: [...wss.clients].reduce(
          (n, c) => n + c.bufferedAmount,
          0,
        ),
        slowConsumers,
      });
    if (path === "/api/symbols") return json(symbols);
    if (path === "/api/history" && !hosted) {
      const abort = new AbortController();
      res.on("close", () => abort.abort());
      try {
        const started = performance.now();
        const rows = await history(
          parameters(q),
          key,
          abort.signal,
          q.get("fresh") === "1",
        );
        res.setHeader(
          "Server-Timing",
          "history;dur=" + (performance.now() - started).toFixed(2),
        );
        return json(rows);
      } catch (e) {
        return json(
          {
            error:
              e instanceof TypeError ? "Malformed provider data" : e.message,
          },
          /limit|Quota/.test(e.message) ? 429 : 400,
        );
      }
    }
    if (
      !/^\/(demo|dist|examples)\/([\w-]+\/)*[\w-]+\.(html|js|css)$/.test(path)
    )
      throw Error();
    const headers = { "Content-Type": types[extname(path)] };
    if (
      hosted &&
      ["/demo/main.js", "/demo/styles.css", "/demo/index.html"].includes(path)
    ) {
      let asset = assets.get(path);
      if (!asset) {
        const file = await readFile("." + path);
        asset = { file, gzip: gzipSync(file) };
        assets.set(path, asset);
      }
      headers.Vary = "Accept-Encoding";
      if (/\bgzip\b/.test(req.headers["accept-encoding"] ?? ""))
        headers["Content-Encoding"] = "gzip";
      res.writeHead(200, headers);
      res.end(headers["Content-Encoding"] ? asset.gzip : asset.file);
      return;
    }
    const file = await readFile("." + path);
    res.writeHead(200, headers);
    res.end(file);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
// Credential-free timed quotes. Same deterministic path as historical candles.
function demoStream(symbol, send) {
  send({ state: "connected" });
  const timer = setInterval(() => {
    const serverAt = performance.timeOrigin + performance.now(),
      time = Math.floor(serverAt);
    send({ symbol, time, serverAt, price: quote(symbol, time) });
  }, 1000);
  return () => clearInterval(timer);
}
const wss = new WebSocketServer({ noServer: true, maxPayload: 512 });
let upgrades = 0,
  slowConsumers = 0;
setInterval(() => (upgrades = 0), 60000).unref();
server.on("upgrade", (req, socket, head) => {
  try {
    const u = new URL(req.url, "http://localhost"),
      s = u.searchParams.get("symbol"),
      demo = u.pathname === "/ws/demo";
    if (
      !allowed(req) ||
      !req.headers.origin ||
      (hosted &&
        (!demo || req.headers.origin !== "https://" + req.headers.host)) ||
      (!demo && u.pathname !== "/ws/market") ||
      !symbols.includes(s) ||
      wss.clients.size >= (demo ? 128 : 12) ||
      ++upgrades > (demo ? 400 : 40)
    )
      return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      // One timestamp echo per connection for an approximate clock offset.
      ws.once("message", (data) => {
        if (data.toString() === "clock" && ws.readyState === 1)
          ws.send(
            JSON.stringify({
              clock: performance.timeOrigin + performance.now(),
            }),
          );
      });
      const send = (msg) => {
        if (ws.readyState !== 1) return;
        if (ws.bufferedAmount > 65536) {
          slowConsumers++;
          ws.terminate();
          return;
        }
        if (msg.serverAt != null) {
          const at = performance.now(),
            sentAt = performance.timeOrigin + at;
          ws.send(
            JSON.stringify({
              ...msg,
              sentAt,
              serverMs: at - (msg.serverAt - performance.timeOrigin),
            }),
          );
        } else ws.send(JSON.stringify(msg));
      };
      const stop = demo ? demoStream(s, send) : subscribe(s, send);
      ws.on("close", stop);
      ws.on("error", () => ws.terminate());
    });
  } catch {
    socket.destroy();
  }
});
server.listen(port, hosted ? "0.0.0.0" : "127.0.0.1", () =>
  console.log(
    hosted
      ? "Serving simulation on port " + port
      : "Open http://127.0.0.1:" + port,
  ),
);
