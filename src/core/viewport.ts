import type { Range } from "./market.js";
import type { Domain } from "./types.js";
export type Mode = "linear" | "log" | "percentage";
export class PriceScale {
  constructor(
    readonly domain: Domain,
    readonly height: number,
    readonly mode: Mode = "linear",
    readonly base = domain.min,
  ) {
    if (
      !(domain.max > domain.min && height > 0) ||
      (mode === "log" && domain.min <= 0) ||
      (mode === "percentage" && base === 0)
    )
      throw RangeError("Invalid price domain");
  }
  value(p: number) {
    return this.mode === "log"
      ? Math.log(p)
      : this.mode === "percentage"
        ? (p / this.base - 1) * 100
        : p;
  }
  map(p: number) {
    const a = this.value(this.domain.min),
      b = this.value(this.domain.max);
    return (this.height * (b - this.value(p))) / (b - a);
  }
  invert(y: number) {
    const a = this.value(this.domain.min),
      b = this.value(this.domain.max),
      v = b - (y / this.height) * (b - a);
    return this.mode === "log"
      ? Math.exp(v)
      : this.mode === "percentage"
        ? (1 + v / 100) * this.base
        : v;
  }
}
export class TimeScale {
  constructor(
    readonly range: Range,
    readonly width: number,
  ) {
    if (!(width > 0 && range.to > range.from))
      throw RangeError("Invalid time domain");
  }
  map(t: number) {
    return (
      ((t - this.range.from) * this.width) / (this.range.to - this.range.from)
    );
  }
  invert(x: number) {
    return (
      this.range.from + (x / this.width) * (this.range.to - this.range.from)
    );
  }
  zoom(factor: number, x: number) {
    const t = this.invert(x);
    return {
      from: t + (this.range.from - t) * factor,
      to: t + (this.range.to - t) * factor,
    };
  }
  pan(px: number) {
    return { from: this.invert(px), to: this.invert(px + this.width) };
  }
}
export function ticks(size: number, spacing: number) {
  const n = Math.max(1, Math.floor(size / spacing));
  return Array.from({ length: n }, (_, i) => (size * (i + 0.5)) / n);
}
