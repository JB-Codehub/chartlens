import type { Candle } from "./types.js";
import { Average } from "./analysis.js";
export type Indicator =
  "RSI" | "MACD" | "ATR" | "Volume" | "Bollinger" | "VWAP";
export type Sample = {
  value: number;
  upper?: number;
  lower?: number;
  signal?: number;
};
export class IndicatorState {
  private prev?: number;
  private gain = 0;
  private loss = 0;
  private atr = 0;
  private n = 0;
  private fast = new Average("EMA", 12);
  private slow = new Average("EMA", 26);
  private signal = new Average("EMA", 9);
  private prices: number[] = [];
  private day = -1;
  private total = 0;
  private volume = 0;
  private valid = true;
  constructor(
    readonly name: Indicator,
    readonly period = 14,
  ) {
    if (!Number.isInteger(period) || period < 1 || period > 1000)
      throw RangeError("Invalid period");
  }
  sample(b: Candle, commit = true): Sample | undefined {
    const { name, period: p } = this,
      v = b.close;
    if (name === "Volume")
      return b.volume == null ? undefined : { value: b.volume };
    if (name === "Bollinger") {
      const next = [...this.prices, v].slice(-p);
      if (commit) this.prices = next;
      if (next.length < p) return;
      const value = next.reduce((a, b) => a + b) / p;
      const sigma = Math.sqrt(
        next.reduce((s, n) => s + (n - value) ** 2, 0) / p,
      );
      return { value, upper: value + 2 * sigma, lower: value - 2 * sigma };
    }
    if (name === "VWAP") {
      const day = Math.floor(b.time / 86400000),
        same = day === this.day,
        valid = (!same || this.valid) && b.volume != null;
      const volume = (same ? this.volume : 0) + (b.volume ?? 0);
      const total =
        (same ? this.total : 0) + ((b.volume ?? 0) * (b.high + b.low + v)) / 3;
      if (commit) {
        this.valid = valid;
        this.day = day;
        this.total = total;
        this.volume = volume;
      }
      return valid && volume ? { value: total / volume } : undefined;
    }
    if (name === "MACD") {
      const key = commit ? "push" : "preview";
      const a = this.fast[key](v),
        b = this.slow[key](v);
      if (a == null || b == null) return;
      return { value: a - b, signal: this.signal[key](a - b) };
    }
    const prev = this.prev;
    if (commit) this.prev = v;
    if (name === "RSI" && prev == null) return;
    const n = this.n + 1;
    const smooth = (a: number, x: number) => a + (x - a) / Math.min(n, p);
    const delta = v - (prev ?? v),
      gain = smooth(this.gain, Math.max(0, delta)),
      loss = smooth(this.loss, Math.max(0, -delta));
    const atr = smooth(
      this.atr,
      Math.max(b.high, prev ?? b.high) - Math.min(b.low, prev ?? b.low),
    );
    if (commit) {
      this.n = n;
      this.atr = atr;
      this.gain = gain;
      this.loss = loss;
    }
    if (n < p) return;
    return {
      value:
        name === "ATR" ? atr : gain + loss ? (100 * gain) / (gain + loss) : 50,
    };
  }
}
