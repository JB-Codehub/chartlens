import type { Feed } from "./feed.js";
import type { Candle, PriceEvent } from "../core/index.js";
import { Rate } from "./metrics.js";
type Listener = { tick: (e: PriceEvent) => void; status: (s: string) => void };
type Channel = {
  listeners: Set<Listener>;
  state?: string;
  stop: () => void;
  rate: Rate;
};
type Request = {
  controller: AbortController;
  promise: Promise<Candle[]>;
  users: number;
};
// Scope sharing to one adapter instance, never across provider accounts.
export function sharedFeed(feed: Feed) {
  const channels = new Map<string, Channel>(),
    requests = new Map<string, Request>();
  const shared: Feed & { rates: () => Record<string, number> } = {
    rates: () =>
      Object.fromEntries([...channels].map(([key, c]) => [key, c.rate.read()])),
    subscribe(symbol, tick, status) {
      const listener = { tick, status };
      let entry = channels.get(symbol);
      if (!entry) {
        const c: Channel = {
          listeners: new Set([listener]),
          stop: () => {},
          rate: new Rate(),
        };
        channels.set(symbol, c);
        entry = c;
        try {
          c.stop = feed.subscribe(
            symbol,
            (e) => {
              c.rate.add();
              for (const l of c.listeners) l.tick(e);
            },
            (s) => {
              c.state = s;
              for (const l of c.listeners) l.status(s);
            },
          );
        } catch (error) {
          channels.delete(symbol);
          throw error;
        }
      } else {
        entry.listeners.add(listener);
        if (entry.state) status(entry.state);
      }
      return () => {
        if (entry.listeners.delete(listener) && !entry.listeners.size) {
          channels.delete(symbol);
          entry.stop();
        }
      };
    },
    async history(symbol, period, signal, end, limit, fresh) {
      signal.throwIfAborted();
      const key = JSON.stringify([symbol, period, end, limit, !!fresh]);
      let req = requests.get(key);
      if (!req) {
        const controller = new AbortController();
        const promise = feed.history(
          symbol,
          period,
          controller.signal,
          end,
          limit,
          fresh,
        );
        req = { controller, promise, users: 0 };
        requests.set(key, req);
        const cleanup = () => {
          if (requests.get(key) === req) requests.delete(key);
        };
        promise.then(cleanup, cleanup);
      }
      const current = req;
      current.users++;
      return new Promise<Candle[]>((resolve, reject) => {
        const abort = () => {
          if (--current.users === 0 && requests.get(key) === current) {
            requests.delete(key);
            current.controller.abort();
          }
          reject(signal.reason);
        };
        signal.addEventListener("abort", abort, { once: true });
        current.promise.then(
          (rows) => {
            signal.removeEventListener("abort", abort);
            if (!signal.aborted) resolve(rows.map((b) => ({ ...b })));
          },
          (e) => {
            signal.removeEventListener("abort", abort);
            reject(e);
          },
        );
      });
    },
  };
  return shared;
}
