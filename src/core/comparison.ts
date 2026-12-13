import type { Candle } from "./types.js";

const minute = 60000;
type Sample = number | null;

// Keep each missing minute in its original slot, including a missing base.
export function minuteWindow(
  bars: readonly Candle[],
  end: number,
  minutes: number,
): Sample[] {
  if (
    !Number.isSafeInteger(minutes) ||
    minutes < 1 ||
    minutes > 1440 ||
    !Number.isSafeInteger(end) ||
    end % minute
  )
    throw RangeError("Invalid minute window");
  const values = new Map(bars.map((b) => [b.time, b.close]));
  return Array.from({ length: minutes + 1 }, (_, i) => {
    const value = values.get(end - (minutes - i) * minute);
    return value != null && value > 0 && Number.isFinite(value) ? value : null;
  });
}
export function indexed(values: readonly Sample[]): Sample[] {
  const base = values[0];
  return values.map((v) =>
    v != null && base != null && base > 0 ? (100 * v) / base : null,
  );
}
// Inputs end at the same completed minute. Never bridge missing quotes.
export function returnCorrelation(
  a: readonly Sample[],
  b: readonly Sample[],
  minimum = 30,
) {
  if (a.length !== b.length || !Number.isInteger(minimum) || minimum < 2)
    throw RangeError("Invalid return window");
  let count = 0,
    mx = 0,
    my = 0,
    xx = 0,
    yy = 0,
    xy = 0;
  for (let i = 1; i < a.length; i++) {
    const x0 = a[i - 1],
      y0 = b[i - 1],
      x1 = a[i],
      y1 = b[i];
    if (
      x0 == null ||
      y0 == null ||
      x1 == null ||
      y1 == null ||
      x0 <= 0 ||
      y0 <= 0
    )
      continue;
    const x = x1 / x0 - 1,
      y = y1 / y0 - 1;
    const dx = x - mx,
      dy = y - my;
    count++;
    mx += dx / count;
    my += dy / count;
    xx += dx * (x - mx);
    yy += dy * (y - my);
    xy += dx * (y - my);
  }
  const value =
    count >= minimum && xx > 0 && yy > 0
      ? Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy)))
      : null;
  return { count, value };
}

// All series use the same minute slots. An unheld asset cannot create a gap.
export function portfolioValues(
  prices: readonly (readonly Sample[])[],
  units: readonly number[],
): Sample[] {
  if (
    !prices.length ||
    prices.length !== units.length ||
    prices.some((p) => p.length !== prices[0].length) ||
    units.some((n) => !Number.isFinite(n) || n < 0)
  )
    throw RangeError("Invalid portfolio");
  return prices[0].map((_, t) => {
    let total = 0;
    for (let i = 0; i < units.length; i++) {
      if (!units[i]) continue;
      const v = prices[i][t];
      if (v == null || !Number.isFinite(v) || v <= 0) return null;
      total += v * units[i];
    }
    return Number.isFinite(total) ? total : null;
  });
}
