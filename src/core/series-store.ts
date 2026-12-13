import type { Candle } from "./types.js";

function validate(c: Candle): void {
  if (
    !Number.isSafeInteger(c.time) ||
    Math.abs(c.time) > 8.64e15 ||
    (c.volume != null && (!Number.isFinite(c.volume) || c.volume < 0)) ||
    ![c.open, c.high, c.low, c.close].every(Number.isFinite) ||
    c.high < Math.max(c.open, c.close) ||
    c.low > Math.min(c.open, c.close) ||
    c.high < c.low
  ) {
    throw new TypeError("Invalid candle");
  }
}

export class SeriesStore {
  #bars: Candle[] = [];
  constructor(private readonly capacity = 10000) {
    if (!Number.isSafeInteger(capacity) || capacity < 1)
      throw new RangeError("Invalid capacity");
  }
  setHistory(input: readonly Candle[]): void {
    const byTime = new Map<number, Candle>();
    for (const c of input) {
      validate(c);
      byTime.set(c.time, { ...c });
    }
    this.#bars = [...byTime.values()]
      .sort((a, b) => a.time - b.time)
      .slice(-this.capacity);
  }
  /** Upsert a complete candle snapshot by timestamp; no tick aggregation yet. */
  pushUpdate(c: Candle): void {
    validate(c);
    const bars = this.#bars;
    let lo = 0,
      hi = bars.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (bars[mid].time < c.time) lo = mid + 1;
      else hi = mid;
    }
    if (bars[lo]?.time === c.time) bars[lo] = { ...c };
    else bars.splice(lo, 0, { ...c });
    if (bars.length > this.capacity)
      bars.splice(0, bars.length - this.capacity);
  }
  latest(count: number): Candle[] {
    if (!Number.isSafeInteger(count) || count < 0)
      throw new RangeError("Invalid count");
    return count === 0 ? [] : this.#bars.slice(-count).map((c) => ({ ...c }));
  }
  get length() {
    return this.#bars.length;
  }
  at(i: number) {
    const c = this.#bars.at(i);
    return c ? { ...c } : undefined;
  }
  lower(t: number) {
    let l = 0,
      h = this.length;
    while (l < h) {
      const i = (l + h) >>> 1;
      if (this.#bars[i].time < t) l = i + 1;
      else h = i;
    }
    return l;
  }
  range({ from, to }: { from: number; to: number }) {
    return this.#bars
      .slice(this.lower(from), this.lower(Math.floor(to) + 1))
      .map((c) => ({ ...c }));
  }
  nearest(t: number) {
    const i = this.lower(t),
      a = i ? this.at(i - 1) : undefined,
      b = this.at(i);
    return !a ? b : !b || t - a.time <= b.time - t ? a : b;
  }
  clear(): void {
    this.#bars = [];
  }
}
