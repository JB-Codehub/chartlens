import { intervals, bucket } from "../dist/core/index.js";
const instruments = {
  "BTC/USD": [65000, 0],
  "ETH/USD": [3200, 2],
  "SOL/USD": [155, 4],
  "BTC/EUR": [57000, 0],
};
function price(s, i) {
  const [base, phase] = instruments[s];
  return (
    base *
    (1 +
      0.009 * Math.sin(i / 23 + phase) +
      0.004 * Math.cos(i / 6) +
      0.002 * Math.sin(i * 19) +
      0.003 * Math.sin(i * (0.69 + phase * 0.1) + phase) +
      0.001 * Math.sin(i * 1.3))
  );
}
export function simulation() {
  let now = bucket(Date.now(), 60000),
    online = true,
    speed = 1,
    timer;
  const clients = new Set();
  function broadcast(kind) {
    for (const { symbol, tick } of clients) {
      const i = now / 60000,
        e = { symbol, time: now + 59999, price: price(symbol, i) };
      if (kind === "minute")
        tick({ ...e, time: now, price: price(symbol, i - 1) });
      if (kind !== "correction") tick(e);
      if (kind === "duplicate") tick(e);
      if (kind === "late")
        tick({ ...e, time: now + 15000, price: e.price * 0.999 });
      if (kind === "correction")
        tick({ ...e, time: now + 45000, price: e.price * 1.01 });
    }
  }
  return {
    clock: () => now,
    inject(kind) {
      if (!online) return;
      if (kind === "speed") speed = speed === 1 ? 10 : 1;
      else if (kind === "gap") now += 60000;
      else broadcast(kind);
    },
    connect(v) {
      online = v;
      for (const c of clients) c.state(v ? "connected" : "reconnecting");
    },
    async history(s, p, signal, end = now, limit = 300) {
      const step = intervals[p],
        last = bucket(Math.min(now, end), step),
        rows = [];
      // Freeze the cutoff before yielding. synchronize buffers later ticks.
      const first = last - (limit - 1) * step,
        cutoff = Math.min(last + step - 1, now);
      let close = price(s, first / 60000 - 1),
        slice = performance.now();
      for (let t = first; t <= cutoff; t += 60000) {
        if (
          (t - first) % (2048 * 60000) === 0 &&
          performance.now() - slice >= 5
        ) {
          if (globalThis.scheduler?.yield) await globalThis.scheduler.yield();
          else await new Promise((r) => setTimeout(r, 0));
          signal.throwIfAborted();
          slice = performance.now();
        }
        const open = close;
        close = price(s, t / 60000);
        const b = {
          time: bucket(t, step),
          open,
          close,
          high: Math.max(open, close) * 1.0005,
          low: Math.min(open, close) * 0.9995,
        };
        const a = rows.at(-1);
        if (a && a.time === b.time) {
          a.close = close;
          a.high = Math.max(a.high, b.high);
          a.low = Math.min(a.low, b.low);
        } else rows.push(b);
      }
      return rows;
    },
    subscribe(symbol, tick, state) {
      const client = { symbol, tick, state };
      clients.add(client);
      state(online ? "connected" : "reconnecting");
      if (clients.size === 1)
        timer = setInterval(() => {
          for (let j = 0; j < speed; j++) {
            now += 60000;
            if (online) broadcast("minute");
          }
        }, 1000);
      return () => {
        clients.delete(client);
        if (!clients.size) clearInterval(timer);
      };
    },
  };
}
