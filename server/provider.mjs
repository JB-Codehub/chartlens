import { SeriesStore } from "../dist/core/index.js";
export const symbols = ["BTC/USD", "ETH/USD", "SOL/USD", "BTC/EUR"];
export const periods = {
  "1m": "1min",
  "5m": "5min",
  "15m": "15min",
  "30m": "30min",
  "1h": "1h",
  "1D": "1day",
};
export function parameters(q) {
  const symbol = q.get("symbol") ?? process.env.DEFAULT_SYMBOL ?? symbols[0];
  const interval = q.get("interval") ?? process.env.DEFAULT_INTERVAL ?? "1min";
  const limit = Number(q.get("limit") ?? process.env.HISTORY_LIMIT ?? 300);
  const end = q.has("end") ? Number(q.get("end")) : undefined;
  if (
    !symbols.includes(symbol) ||
    !Object.values(periods).includes(interval) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 5000 ||
    (end != null &&
      (!Number.isSafeInteger(end) || end < 0 || end > Date.now() + 86400000)) ||
    [...q.keys()].some(
      (k) => !["symbol", "interval", "limit", "end", "fresh"].includes(k),
    )
  )
    throw Error("Invalid history parameters");
  return { symbol, interval, limit, end };
}
function numeric(v) {
  if (typeof v !== "number" && (typeof v !== "string" || !v.trim()))
    throw Error("Invalid data");
  return Number(v);
}
export function normalize(data, status = 200) {
  if (data.status === "error" || status >= 400) {
    const code = Number(data.code) || status;
    throw Error(
      {
        401: "Invalid credentials",
        403: "Subscription does not include this instrument",
        429: "Quota exhausted",
        400: "Unsupported request",
        404: "No history",
      }[code] ?? "Provider rejected history",
    );
  }
  if (!Array.isArray(data.values) || !data.values.length)
    throw Error("No history");
  const s = new SeriesStore(5000);
  s.setHistory(
    data.values.map((v) => ({
      time: Date.parse(
        v.datetime.replace(" ", "T") +
          (v.datetime.length === 10 ? "T00:00:00" : "") +
          "Z",
      ),
      open: numeric(v.open),
      high: numeric(v.high),
      low: numeric(v.low),
      close: numeric(v.close),
      ...(v.volume == null ? {} : { volume: numeric(v.volume) }),
    })),
  );
  return s.latest(5000);
}
const cache = new Map();
let since = 0,
  count = 0;
export async function history(p, key, signal, fresh = false) {
  if (!key) throw Error("Missing server API key");
  const id = JSON.stringify(p),
    hit = cache.get(id);
  if (!fresh && hit?.expires > Date.now()) return hit.rows;
  if (Date.now() - since > 60000) {
    since = Date.now();
    count = 0;
  }
  if (++count > 8) throw Error("Local history limit reached");
  const q = new URLSearchParams({
    symbol: p.symbol,
    interval: p.interval,
    outputsize: String(p.limit),
    timezone: "UTC",
  });
  if (p.end != null)
    q.set(
      "end_date",
      new Date(p.end).toISOString().slice(0, 19).replace("T", " "),
    );
  let data, status;
  try {
    const res = await fetch("https://api.twelvedata.com/time_series?" + q, {
      headers: { Authorization: "apikey " + key },
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      redirect: "error",
    });
    status = res.status;
    data = await res.json();
  } catch {
    throw Error("History network failure");
  }
  if (data.meta?.symbol && data.meta.symbol !== p.symbol)
    throw Error("Unexpected instrument");
  const rows = normalize(data, status);
  if (cache.size >= 24) cache.delete(cache.keys().next().value);
  cache.set(id, { rows, expires: Date.now() + (p.end ? 60000 : 10000) });
  return rows;
}
