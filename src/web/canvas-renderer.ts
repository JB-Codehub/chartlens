import {
  PriceScale,
  TimeScale,
  priceDomain,
  ticks,
  combine,
  type Candle,
  type Range,
  type Mode,
  type Domain,
} from "../core/index.js";
export type Kind = "candlestick" | "line" | "area" | "ohlc";
export type Point = { time: number; price: number };
export type Geometry = { x: TimeScale; y: PriceScale; w: number; h: number };
export function line(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  u: number,
  v: number,
  color: string,
) {
  c.strokeStyle = color;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.stroke();
}
export const stamp = (t: number) =>
  new Date(t).toISOString().slice(0, 16).replace("T", " ");
const formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 10 });
export const fmt = (n: number) => formatter.format(Number(n.toPrecision(7)));
const up = "#14baa0",
  down = "#f46572",
  blue = "#548aff";
export function surface(doc: Document) {
  const canvas = doc.createElement("canvas"),
    ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas unavailable");
  canvas.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;touch-action:none;outline-offset:-2px";
  return ctx;
}
export function resize(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  dpr: number,
) {
  const a = Math.round(w * dpr),
    b = Math.round(h * dpr);
  if (c.canvas.width !== a || c.canvas.height !== b) {
    c.canvas.width = a;
    c.canvas.height = b;
  }
  c.setTransform(a / w, 0, 0, b / h, 0, 0);
  c.font = "11px system-ui";
}
function dense(bars: Candle[], x: TimeScale) {
  if (bars.length < x.width * 2) return bars;
  const out: Candle[] = [];
  for (const b of bars) {
    const a = out.at(-1);
    if (a && Math.floor(x.map(a.time)) === Math.floor(x.map(b.time)))
      out[out.length - 1] = combine(a, b);
    else out.push(b);
  }
  return out;
}
export function render(
  c: CanvasRenderingContext2D,
  width: number,
  height: number,
  bars: Candle[],
  range: Range,
  step: number,
  kind: Kind,
  mode: Mode,
  dark: boolean,
  manual: Domain | undefined,
  last: Candle | undefined,
  grid: boolean,
) {
  const bg = dark ? "#0c1423" : "#fff",
    fg = dark ? "#9cafc8" : "#455970",
    rule = dark ? "#1c293d" : "#e7edf5";
  const w = Math.max(1, width - 88),
    h = Math.max(1, height - 26);
  c.fillStyle = bg;
  c.fillRect(0, 0, width, height);
  let d = manual ?? priceDomain(bars);
  const base = bars[0]?.open ?? 1;
  if (
    mode === "log" &&
    d.min <= 0 &&
    bars.length &&
    bars.every((b) => b.low > 0)
  )
    d = {
      ...d,
      min: bars.reduce((v, b) => Math.min(v, b.low), Infinity) * 0.98,
    };
  const invalid =
    (mode === "log" && (d.min <= 0 || bars.some((b) => b.low <= 0))) ||
    (mode === "percentage" && !base);
  if (invalid) mode = "linear";
  const x = new TimeScale(range, w),
    y = new PriceScale(d, h, mode, base);
  const label = (p: number) =>
    mode === "percentage" ? y.value(p).toFixed(2) + "%" : fmt(p);
  const py = last ? y.map(last.close) : NaN;
  for (const v of ticks(h, 54)) {
    if (grid) line(c, 0, v, w, v, rule);
    if (!(Math.abs(py - v) < 19)) {
      c.fillStyle = fg;
      c.fillText(label(y.invert(v)), w + 7, v + 4, 78);
    }
  }
  c.textAlign = "center";
  for (const u of ticks(w, 115)) {
    if (grid) line(c, u, 0, u, h, rule);
    const s = stamp(x.invert(u));
    c.fillStyle = fg;
    c.fillText(
      step < 60000
        ? new Date(x.invert(u)).toISOString().slice(11, 19)
        : range.to - range.from < 86400000
          ? s.slice(11)
          : s.slice(5),
      u,
      h + 17,
      100,
    );
  }
  c.textAlign = "left";
  if (!bars.length || invalid) {
    c.fillStyle = fg;
    c.fillText(
      invalid ? "Scale unavailable · linear shown" : "No observations in view",
      14,
      22,
    );
  }
  c.save();
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  const bw = Math.max(1, Math.min(35, x.map(range.from + step) * 0.72));
  let prev: Candle | undefined;
  for (const b of dense(bars, x)) {
    const u = x.map(b.time),
      v = y.map(b.close),
      o = y.map(b.open),
      color = b.close >= b.open ? up : down;
    if (kind === "line" || kind === "area") {
      if (
        prev &&
        (b.time - prev.time <= step || (bw === 1 && u - x.map(prev.time) < 2))
      ) {
        const a = x.map(prev.time),
          p = y.map(prev.close);
        if (kind === "area") {
          c.fillStyle = "#528aff2a";
          c.beginPath();
          c.moveTo(a, h);
          c.lineTo(a, p);
          c.lineTo(u, v);
          c.lineTo(u, h);
          c.fill();
        }
        c.lineWidth = 1.7;
        line(c, a, p, u, v, blue);
        c.lineWidth = 1;
      } else {
        c.fillStyle = blue;
        c.fillRect(u - 1, v - 1, 2, 2);
      }
      prev = b;
      continue;
    }
    line(c, u, y.map(b.high), u, y.map(b.low), color);
    if (kind === "ohlc") {
      line(c, u - bw / 2, o, u, o, color);
      line(c, u, v, u + bw / 2, v, color);
    } else {
      c.fillStyle = color;
      c.fillRect(u - bw / 2, Math.min(o, v), bw, Math.max(1, Math.abs(o - v)));
    }
  }
  c.restore();
  if (last && py >= 0 && py <= h) {
    const color = last.close >= last.open ? "#098b7b" : "#d7495b";
    c.setLineDash([3, 4]);
    line(c, 0, py, w, py, color);
    c.setLineDash([]);
    const v = Math.min(h - 10, Math.max(10, py));
    c.fillStyle = color;
    c.fillRect(w, v - 10, 88, 20);
    c.fillStyle = "white";
    c.fillText(label(last.close), w + 6, v + 4, 78);
  }
  return { x, y, w, h };
}
export function cross(c: CanvasRenderingContext2D, g: Geometry, p: Point) {
  const u = g.x.map(p.time),
    v = g.y.map(p.price);
  if (u < 0 || u > g.w || v < 0 || v > g.h) return;
  c.setLineDash([4, 4]);
  line(c, u, 0, u, g.h, "#8395b0");
  line(c, 0, v, g.w, v, "#8395b0");
  c.setLineDash([]);
  const left = Math.max(0, Math.min(g.w - 128, u - 64));
  c.fillStyle = "#354c73";
  c.fillRect(left, g.h, 128, 25);
  c.fillRect(g.w, v - 10, 88, 20);
  c.fillStyle = "white";
  c.fillText(stamp(p.time) + " UTC", left + 6, g.h + 16, 115);
  c.fillText(fmt(p.price), g.w + 6, v + 4, 77);
}
