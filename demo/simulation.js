import { intervals, bucket } from "../dist/core/index.js";
export function simulation() {
  let now = bucket(Date.now(), 60000),
    online = true,
    notify = () => {},
    inject = (kind) => {};
  function price(s, i) {
    const base = { "BTC/USD": 65000, "ETH/USD": 3200, "BTC/EUR": 57000 }[s];
    return (
      base *
      (1 +
        0.009 * Math.sin(i / 23) +
        0.004 * Math.cos(i / 6) +
        0.002 * Math.sin(i * 19) +
        0.001 * Math.sin(i * 1.3))
    );
  }
  return {
    inject(kind) {
      inject(kind);
    },
    connect(v) {
      online = v;
      notify(v ? "connected" : "reconnecting");
    },
    async history(s, p, signal, end = now, limit = 300) {
      const step = intervals[p],
        last = bucket(Math.min(now, end), step);
      const rows = [];
      for (
        let t = last - (limit - 1) * step;
        t <= Math.min(last + step - 1, now);
        t += 60000
      ) {
        const i = t / 60000,
          open = price(s, i - 1),
          close = price(s, i);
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
    subscribe(s, tick, state) {
      notify = state;
      online = true;
      state("connected");
      let speed = 1;
      inject = (kind) => {
        if (!online) return;
        const e = {
          symbol: s,
          time: now + 59999,
          price: price(s, now / 60000),
        };
        if (kind === "duplicate") {
          tick(e);
          tick(e);
        }
        if (kind === "late") {
          tick(e);
          tick({ ...e, time: now + 15000, price: e.price * 0.999 });
        }
        if (kind === "gap") {
          now += 60000;
        }
        if (kind === "correction") {
          tick({ ...e, time: now + 45000, price: e.price * 1.01 });
        }
        if (kind === "speed") speed = speed === 1 ? 10 : 1;
      };
      const timer = setInterval(() => {
        for (let j = 0; j < speed; j++) {
          now += 60000;
          if (online) {
            const i = now / 60000;
            tick({ symbol: s, time: now, price: price(s, i - 1) });
            tick({ symbol: s, time: now + 59999, price: price(s, i) });
          }
        }
      }, 1000);
      return () => {
        clearInterval(timer);
        notify = () => {};
        inject = () => {};
      };
    },
  };
}
