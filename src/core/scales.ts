import type { Candle, Domain } from "./types.js";

export function linearScale(domain: Domain, from: number, to: number) {
  const { min, max } = domain;
  if (!(max > min) || ![min, max, from, to].every(Number.isFinite))
    throw new RangeError("Invalid scale");
  return (value: number): number =>
    from + ((value - min) / (max - min)) * (to - from);
}
export function priceDomain(bars: readonly Candle[]): Domain {
  if (!bars.length) return { min: 0, max: 1 };
  let min = Infinity,
    max = -Infinity;
  for (const c of bars) {
    min = Math.min(min, c.low);
    max = Math.max(max, c.high);
  }
  const pad =
    max === min ? Math.max(Math.abs(min) * 0.01, 0.01) : (max - min) * 0.1;
  return { min: min - pad, max: max + pad };
}
