import {
  CandleAggregator,
  bucket,
  intervals,
  type PriceEvent,
  type Timeframe,
  type Candle,
} from "../core/index.js";
export interface Feed {
  history(
    symbol: string,
    period: Timeframe,
    signal: AbortSignal,
    end?: number,
    limit?: number,
    fresh?: boolean,
  ): Promise<Candle[]>;
  subscribe(
    symbol: string,
    tick: (e: PriceEvent) => void,
    status: (state: string) => void,
  ): () => void;
}
export function proxyFeed(): Feed {
  return {
    async history(symbol, period, signal, end, limit, fresh) {
      const interval = {
        "1m": "1min",
        "5m": "5min",
        "15m": "15min",
        "30m": "30min",
        "1h": "1h",
        "1D": "1day",
      }[period];
      const q = new URLSearchParams({ symbol, interval });
      if (end != null) q.set("end", String(Math.floor(end)));
      if (limit) q.set("limit", String(limit));
      if (fresh) q.set("fresh", "1");
      const r = await fetch("/api/history?" + q, { signal });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || "History failed");
      return data;
    },
    subscribe(symbol, tick, status) {
      let ws: WebSocket,
        timer: number,
        closed = false,
        attempt = 0,
        last = 0;
      function connect() {
        ws = new WebSocket(
          (location.protocol === "https:" ? "wss://" : "ws://") +
            location.host +
            "/ws/market?symbol=" +
            encodeURIComponent(symbol),
        );
        ws.onmessage = (e) => {
          if (closed) return;
          const m = JSON.parse(e.data);
          if (m.error || m.state) {
            last = m.state === "connected" ? Date.now() : 0;
            status(m.error || m.state);
          } else if (m.symbol === symbol) {
            last = Date.now();
            attempt = 0;
            tick(m);
          }
        };
        ws.onclose = () => {
          if (!closed) {
            last = 0;
            status("reconnecting");
            timer = window.setTimeout(
              connect,
              Math.min(30000, 1000 * 2 ** attempt++) + Math.random() * 500,
            );
          }
        };
      }
      connect();
      const monitor = setInterval(() => {
        if (last && Date.now() - last > 30000) {
          last = 0;
          status("stale");
          ws.close();
        }
      }, 5000);
      return () => {
        closed = true;
        clearTimeout(timer);
        clearInterval(monitor);
        ws.close();
      };
    },
  };
}
export interface Sink {
  status(s: string): void;
  snapshot(rows: Candle[], recover: boolean): void;
  lookup(time: number): Candle | undefined;
  update(bar: Candle): void;
}
export function synchronize(
  feed: Feed,
  symbol: string,
  period: Timeframe,
  sink: Sink,
) {
  const step = intervals[period];
  let agg = new CandleAggregator(symbol, step),
    pending: PriceEvent[] = [],
    busy = true,
    dead = false,
    loaded = false,
    online = false,
    issue = "",
    attempt = 0;
  let request = new AbortController(),
    retry: ReturnType<typeof setTimeout> | undefined;
  const stats = {
    received: 0,
    processed: 0,
    reconnects: 0,
    lastTick: 0,
    lastFetch: 0,
    overflow: 0,
  };
  function apply(e: PriceEvent) {
    const time = bucket(e.time, step);
    const seed = sink.lookup(time);
    // Closed historical snapshots outrank delayed price observations.
    if (seed && time < watermark) return;
    const bar = agg.push(e, seed);
    if (bar) {
      sink.update(bar);
      stats.processed++;
    }
  }
  let watermark = -Infinity;
  async function sync() {
    if (dead) return;
    clearTimeout(retry);
    request.abort();
    request = new AbortController();
    const { signal } = request;
    busy = true;
    sink.status(loaded ? "recovering" : "loading");
    try {
      const rows = await feed.history(
        symbol,
        period,
        signal,
        undefined,
        undefined,
        loaded,
      );
      if (dead || signal.aborted) return;
      if (!rows.length) throw Error("No history");
      sink.snapshot(rows, loaded);
      watermark = rows.at(-1)!.time;
      stats.lastFetch = Date.now();
      agg = new CandleAggregator(symbol, step);
      loaded = true;
      busy = false;
      attempt = 0;
      for (const e of pending) apply(e);
      pending = [];
      sink.status(issue || (online ? "connected" : "waiting for stream"));
    } catch (e) {
      if (dead || signal.aborted) return;
      sink.status(e instanceof Error ? e.message : "History unavailable");
      if (
        attempt++ < 3 &&
        !/credentials|Subscription|Quota|limit/.test(String(e))
      )
        retry = setTimeout(sync, 2000 * 2 ** attempt);
    }
  }
  const stop = feed.subscribe(
    symbol,
    (e) => {
      if (dead || e.symbol !== symbol) return;
      stats.received++;
      stats.lastTick = e.time;
      if (busy) {
        if (pending.length >= 2048) {
          pending.shift();
          stats.overflow++;
        }
        pending.push(e);
      } else apply(e);
    },
    (s) => {
      if (dead) return;
      if (s === "connected") {
        const resume = !!issue;
        issue = "";
        online = true;
        if (resume) {
          stats.reconnects++;
          void sync();
        } else if (loaded && !busy) sink.status(s);
      } else {
        online = false;
        issue = s;
        busy = true;
        sink.status(s);
      }
    },
  );
  void sync();
  return {
    recover: sync,
    stats: () => ({
      ...stats,
      duplicates: agg.duplicate,
      late: agg.late,
      rejected: agg.rejected,
    }),
    stop() {
      dead = true;
      clearTimeout(retry);
      request.abort();
      stop();
      pending = [];
    },
  };
}
