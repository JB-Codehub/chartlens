import type { widget } from "./widget.js";
import type { SeriesStore, Range } from "../core/index.js";
import { line, resize } from "./canvas-renderer.js";
export function navigation(
  ui: ReturnType<typeof widget>,
  store: SeriesStore,
  view: (r: Range) => void,
  toolbar: boolean,
) {
  const el = ui.host.ownerDocument.createElement("canvas"),
    c = el.getContext("2d")!;
  el.style.cssText =
    "height:34px;width:100%;touch-action:none;cursor:ew-resize";
  el.setAttribute("aria-label", "Historical overview. Drag edges to resize.");
  if (toolbar) ui.bottom.before(el);
  let start = 0,
    span = 1,
    width = 1,
    r: Range = { from: 0, to: 1 },
    drag = "",
    anchor = 0,
    initial = r;
  const map = (t: number) => ((t - start) * width) / span;
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId);
    initial = r;
    anchor = e.offsetX;
    drag =
      Math.abs(anchor - map(r.from)) < 12
        ? "left"
        : Math.abs(anchor - map(r.to)) < 12
          ? "right"
          : "pan";
  };
  el.onpointermove = (e) => {
    if (!drag) return;
    const d = ((e.offsetX - anchor) * span) / width;
    const from = initial.from + (drag === "right" ? 0 : d),
      to = initial.to + (drag === "left" ? 0 : d);
    if (to - from >= span / width) view({ from, to });
  };
  el.onlostpointercapture =
    el.onpointercancel =
    el.onpointerup =
      () => (drag = "");
  function size() {
    if (!toolbar) return;
    width = el.clientWidth || 1;
    resize(
      c,
      width,
      34,
      ui.host.ownerDocument.defaultView?.devicePixelRatio || 1,
    );
  }
  function draw(range: Range, step: number) {
    if (!toolbar) return;
    c.clearRect(0, 0, width, 34);
    if (!store.length) return;
    r = range;
    start = store.at(0)!.time - step / 2;
    span = store.at(-1)!.time + step / 2 - start;
    const sampled = [];
    let min = Infinity,
      max = -Infinity;
    for (
      let i = 0;
      i < store.length;
      i += Math.max(1, Math.ceil(store.length / width))
    ) {
      const b = store.at(i)!;
      sampled.push(b);
      min = Math.min(min, b.close);
      max = Math.max(max, b.close);
    }
    c.strokeStyle = "#6083c9";
    c.beginPath();
    for (const b of sampled)
      c.lineTo(map(b.time), 30 - (26 * (b.close - min)) / (max - min || 1));
    c.stroke();
    const a = map(r.from),
      b = map(r.to);
    c.fillStyle = "#528aff33";
    c.fillRect(a, 0, b - a, 34);
    for (const x of [a, b]) line(c, x, 0, x, 34, "#83acff");
  }
  return { draw, size };
}
