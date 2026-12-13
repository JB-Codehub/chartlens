import type { Candle } from "./types.js";
import type { Range } from "./market.js";
export function analyze(rows: Candle[], r: Range, step: number) {
  const expected = Math.floor((r.to - r.from) / step) + 1;
  const coverage = expected > 0 ? Math.min(1, rows.length / expected) : 0;
  const summary = {
    ...r,
    count: rows.length,
    expected,
    coverage,
    duration: r.to - r.from + step,
  };
  if (!rows.length) return summary;
  const open = rows[0].open,
    close = rows.at(-1)!.close;
  let high = -Infinity,
    low = Infinity,
    largest = 0,
    peak = -Infinity,
    drawdown = 0,
    bullish = 0,
    bearish = 0,
    volume: number | undefined = 0;
  let n = 0,
    mean = 0,
    m2 = 0;
  for (const [i, b] of rows.entries()) {
    high = Math.max(high, b.high);
    low = Math.min(low, b.low);
    largest = Math.max(largest, b.high - b.low);
    peak = Math.max(peak, b.close);
    if (peak > 0) drawdown = Math.max(drawdown, 1 - b.close / peak);
    if (b.close > b.open) bullish++;
    if (b.close < b.open) bearish++;
    volume = volume != null && b.volume != null ? volume + b.volume : undefined;
    const a = rows[i - 1];
    if (a && a.close && b.time - a.time === step) {
      const change = b.close / a.close - 1,
        delta = change - mean;
      mean += delta / ++n;
      m2 += delta * (change - mean);
    }
  }
  return {
    ...summary,
    open,
    close,
    change: close - open,
    percent: open ? (close / open - 1) * 100 : undefined,
    high,
    low,
    spread: high - low,
    largest,
    drawdown: drawdown * 100,
    bullish,
    bearish,
    doji: rows.length - bullish - bearish,
    volatility: n ? 100 * Math.sqrt(m2 / n) : undefined,
    volume,
  };
}
export type Study = "SMA" | "EMA";
export class Average {
  #values: number[] = [];
  #sum = 0;
  #ema = 0;
  #cursor = 0;
  constructor(
    readonly name: Study,
    readonly period: number,
  ) {
    if (
      !Number.isInteger(period) ||
      period < 1 ||
      period > 10000 ||
      !["EMA", "SMA"].includes(name)
    )
      throw RangeError("Invalid study");
  }
  preview(v: number) {
    if (this.#values.length < this.period - 1) return;
    if (this.name === "EMA" && this.#values.length === this.period)
      return this.#ema + (2 / (this.period + 1)) * (v - this.#ema);
    return (this.#sum + v - (this.#values[this.#cursor] ?? 0)) / this.period;
  }
  push(v: number) {
    const full = this.#values.length === this.period;
    this.#sum += v - (this.#values[this.#cursor] ?? 0);
    this.#values[this.#cursor] = v;
    this.#cursor = (this.#cursor + 1) % this.period;
    if (this.#values.length < this.period) return;
    this.#ema =
      full && this.name === "EMA"
        ? this.#ema + (2 / (this.period + 1)) * (v - this.#ema)
        : this.#sum / this.period;
    return this.#ema;
  }
}
export type Rules = {
  window?: number;
  movePercent?: number;
  cooldownMs?: number;
  breakouts?: boolean;
};
export function events(
  bars: Candle[],
  rules: Rules,
  levels: number[],
  step: number,
) {
  const n = rules.window ?? 20,
    last = new Map<string, number>();
  const out: {
    time: number;
    name: string;
    price: number;
    reference: number;
  }[] = [];
  if (
    !Number.isInteger(n) ||
    n < 1 ||
    n > 500 ||
    ![rules.movePercent ?? 0, rules.cooldownMs ?? 0].every(
      (v) => Number.isFinite(v) && v >= 0,
    )
  )
    throw RangeError("Invalid rule");
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i],
      a = bars[i - 1];
    function add(name: string, reference: number) {
      if (b.time - (last.get(name) ?? -Infinity) < (rules.cooldownMs ?? 0))
        return;
      last.set(name, b.time);
      out.push({ time: b.time, name, price: b.close, reference });
    }
    if (b.time - a.time === step)
      for (const p of levels) {
        if (a.close <= p && b.close > p) add("Above " + p, p);
        if (a.close >= p && b.close < p) add("Below " + p, p);
      }
    if (i < n || b.time - bars[i - n].time !== n * step) continue;
    if (rules.breakouts) {
      let high = -Infinity,
        low = Infinity;
      for (let j = i - n; j < i; j++) {
        high = Math.max(high, bars[j].high);
        low = Math.min(low, bars[j].low);
      }
      if (b.close > high) add("Breakout", high);
      if (b.close < low) add("Breakdown", low);
    }
    const base = bars[i - n].close;
    if (
      rules.movePercent &&
      base &&
      Math.abs(b.close / base - 1) * 100 >= rules.movePercent
    )
      add("Move ≥ " + rules.movePercent + "%", base);
  }
  return out;
}
export function swings(bars: Candle[]) {
  let support, resistance;
  for (let i = 2; i < bars.length - 2; i++) {
    const b = bars[i],
      neighbors = [bars[i - 2], bars[i - 1], bars[i + 1], bars[i + 2]];
    if (neighbors.every((a) => a.high < b.high)) resistance = b.high;
    if (neighbors.every((a) => a.low > b.low)) support = b.low;
  }
  return { support, resistance };
}
