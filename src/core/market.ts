import type { Candle } from "./types.js";
export const intervals = {
  "1m": 60000,
  "5m": 300000,
  "15m": 900000,
  "30m": 1800000,
  "1h": 3600000,
  "1D": 86400000,
};
export type Timeframe = keyof typeof intervals;
export interface PriceEvent {
  symbol: string;
  time: number;
  price: number;
  sequence?: number;
  eventId?: string;
  size?: number;
}
export type Range = { from: number; to: number };
export const bucket = (time: number, step: number) =>
  Math.floor(time / step) * step;
export function combine(a: Candle, b: Candle): Candle {
  const out = {
    ...a,
    high: Math.max(a.high, b.high),
    low: Math.min(a.low, b.low),
    close: b.close,
  };
  if (a.volume != null && b.volume != null) out.volume = a.volume + b.volume;
  else delete out.volume;
  return out;
}
export function aggregate(bars: readonly Candle[], step: number) {
  if (!Number.isSafeInteger(step) || step <= 0) throw RangeError("interval");
  const out: Candle[] = [];
  for (const b of bars) {
    const time = bucket(b.time, step),
      a = out.at(-1);
    if (a?.time === time) out[out.length - 1] = combine(a, b);
    else out.push({ ...b, time });
  }
  return out;
}
function before(a: PriceEvent, b: PriceEvent) {
  return (
    a.time < b.time ||
    (a.time === b.time && (a.sequence ?? 0) < (b.sequence ?? 0))
  );
}
export class CandleAggregator {
  #seen = new Set<string>();
  #meta = new Map<
    number,
    { first: PriceEvent; last: PriceEvent; bar: Candle }
  >();
  #latest = -Infinity;
  duplicate = 0;
  late = 0;
  rejected = 0;
  constructor(
    readonly symbol: string,
    readonly step: number,
  ) {
    if (!symbol || !Number.isSafeInteger(step) || step <= 0)
      throw RangeError("Invalid stream");
  }
  push(e: PriceEvent, seed?: Candle): Candle | undefined {
    if (
      (e.eventId != null &&
        (typeof e.eventId !== "string" || e.eventId.length > 256)) ||
      e.symbol !== this.symbol ||
      !Number.isSafeInteger(e.time) ||
      Math.abs(e.time) > 8.64e15 ||
      !Number.isFinite(e.price) ||
      (e.sequence != null && !Number.isSafeInteger(e.sequence)) ||
      (e.size != null && (!Number.isFinite(e.size) || e.size < 0))
    ) {
      this.rejected++;
      return;
    }
    const time = bucket(e.time, this.step);
    const key =
      e.eventId != null
        ? "id" + e.eventId
        : e.sequence != null
          ? "s" + e.sequence
          : [e.time, e.price, e.size].join("/");
    if (this.#seen.has(key)) {
      this.duplicate++;
      return;
    }
    this.#seen.add(key);
    if (this.#seen.size > 8192)
      this.#seen.delete(this.#seen.values().next().value!);
    if (e.time < this.#latest) this.late++;
    this.#latest = Math.max(e.time, this.#latest);
    let m = this.#meta.get(time);
    const tick: Candle = {
      time,
      open: e.price,
      high: e.price,
      low: e.price,
      close: e.price,
    };
    if (e.size != null) tick.volume = e.size;
    if (!m) {
      const seeded = seed?.time === time;
      m = {
        bar: seeded ? combine(seed, tick) : tick,
        first: seeded ? { ...e, time: -Infinity } : { ...e },
        last: { ...e },
      };
      this.#meta.set(time, m);
      if (this.#meta.size > 512)
        this.#meta.delete(this.#meta.keys().next().value!);
    } else {
      const prev = m.bar.close;
      m.bar = combine(m.bar, tick);
      if (before(e, m.first)) {
        m.first = { ...e };
        m.bar.open = e.price;
      }
      if (before(e, m.last)) m.bar.close = prev;
      else m.last = { ...e };
    }
    return { ...m.bar };
  }
}
