import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { loadEnvFile } from "node:process";
import { WebSocketServer } from "ws";
import { symbols, parameters, history } from "../server/provider.mjs";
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
        hosted,
        defaults: parameters(new URLSearchParams()),
      });
    if (path === "/api/symbols") return json(symbols);
    if (path === "/api/history" && !hosted) {
      const abort = new AbortController();
      res.on("close", () => abort.abort());
      try {
        return json(
          await history(
            parameters(q),
            key,
            abort.signal,
            q.get("fresh") === "1",
          ),
        );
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
    const file = await readFile("." + path);
    res.writeHead(200, { "Content-Type": types[extname(path)] });
    res.end(file);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
const wss = new WebSocketServer({ noServer: true, maxPayload: 512 });
let upgrades = 0;
setInterval(() => (upgrades = 0), 60000).unref();
server.on("upgrade", (req, socket, head) => {
  if (hosted) return socket.destroy();
  try {
    const u = new URL(req.url, "http://localhost"),
      s = u.searchParams.get("symbol");
    if (
      !allowed(req) ||
      !req.headers.origin ||
      u.pathname !== "/ws/market" ||
      !symbols.includes(s) ||
      wss.clients.size >= 12 ||
      ++upgrades > 40
    )
      return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      const stop = subscribe(s, (msg) => {
        if (ws.bufferedAmount > 65536) ws.terminate();
        else if (ws.readyState === 1) ws.send(JSON.stringify(msg));
      });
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
