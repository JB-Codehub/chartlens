import type { Geometry, Point } from "./canvas-renderer.js";
export function pointers(
  el: HTMLCanvasElement,
  actions: {
    geometry(): Geometry;
    hover(p?: Point): void;
    zoom(f: number, x: number): void;
    pan(px: number): void;
    scale(f: number): void;
    reset(axis: boolean): void;
    key(k: string): void;
    menu(p: Point): void;
    tool(): string;
    gesture(
      stage: "start" | "move" | "end" | "cancel",
      tool: string,
      a: Point,
      b: Point,
    ): void;
  },
) {
  const fingers = new Map<number, { x: number; y: number }>();
  let start: Point | undefined,
    tool = "",
    dist = 0,
    lastTap = 0,
    moved = false,
    timer: ReturnType<typeof setTimeout> | undefined;
  function position(e: MouseEvent) {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function point({ x, y }: { x: number; y: number }) {
    const g = actions.geometry();
    return { time: Math.round(g.x.invert(x)), price: g.y.invert(y) };
  }
  function pinch() {
    const [a, b] = [...fingers.values()];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist && d > 4) actions.zoom(dist / d, (a.x + b.x) / 2);
    dist = d;
  }
  function cancel() {
    clearTimeout(timer);
    if (start) actions.gesture("cancel", tool, start, start);
    start = undefined;
    dist = 0;
    for (const id of fingers.keys())
      if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
    fingers.clear();
  }
  el.onpointerdown = (e) => {
    if (e.button !== 0) return;
    el.focus({ preventScroll: true });
    el.setPointerCapture(e.pointerId);
    const p = position(e),
      g = actions.geometry();
    fingers.set(e.pointerId, p);
    if (fingers.size > 1) {
      clearTimeout(timer);
      if (start) actions.gesture("cancel", tool, start, start);
      start = undefined;
      pinch();
      return;
    }
    start = point(p);
    moved = false;
    tool =
      p.x > g.w
        ? "price"
        : p.y > g.h
          ? "time"
          : e.shiftKey
            ? "range"
            : actions.tool();
    actions.gesture("start", tool, start, start);
    if (e.pointerType === "touch" && tool === "pan")
      timer = setTimeout(() => {
        if (start) {
          tool = "cross";
          actions.hover(start);
        }
      }, 450);
  };
  el.onpointermove = (e) => {
    const p = position(e),
      prev = fingers.get(e.pointerId);
    if (!prev) {
      if (!fingers.size) actions.hover(point(p));
      return;
    }
    fingers.set(e.pointerId, p);
    if (fingers.size > 1) {
      pinch();
      return;
    }
    if (!start) return;
    const dx = prev.x - p.x,
      dy = prev.y - p.y;
    if (dx || dy) {
      moved = true;
      clearTimeout(timer);
    }
    if (tool === "pan") actions.pan(dx);
    else if (tool === "price") actions.scale(Math.exp(-dy * 0.012));
    else if (tool === "time")
      actions.zoom(Math.exp(dx * 0.01), actions.geometry().w / 2);
    else {
      actions.hover(point(p));
      actions.gesture("move", tool, start, point(p));
    }
  };
  el.onpointerup = (e) => {
    if (!fingers.has(e.pointerId)) return;
    const p = point(position(e));
    if (start) {
      if (!moved && tool === "pan") {
        actions.hover(p);
        if (e.pointerType === "touch" && Date.now() - lastTap < 320)
          actions.reset(false);
        lastTap = Date.now();
      }
      actions.gesture("end", tool, start, p);
      start = undefined;
    }
    cancel();
  };
  el.onpointercancel = cancel;
  el.onlostpointercapture = (e) => {
    if (fingers.has(e.pointerId)) cancel();
  };
  el.onpointerleave = () => {
    if (!fingers.size) actions.hover();
  };
  el.onwheel = (e) => {
    e.preventDefault();
    const f = Math.exp(
      Math.max(-1, Math.min(1, e.deltaY * (e.deltaMode ? 16 : 1) * 0.0015)),
    );
    if (e.shiftKey) actions.scale(f);
    else actions.zoom(f, position(e).x);
  };
  el.ondblclick = (e) => actions.reset(position(e).x > actions.geometry().w);
  el.oncontextmenu = (e) => {
    e.preventDefault();
    actions.menu(point(position(e)));
  };
  el.onkeydown = (e) => {
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k !== "z") return;
      actions.key(e.shiftKey ? "redo" : "undo");
    } else if (
      [
        "+",
        "=",
        "-",
        "arrowleft",
        "arrowright",
        "home",
        "end",
        "r",
        "c",
        "t",
        "h",
        "v",
        "m",
        "f",
        "escape",
        "delete",
      ].includes(k)
    ) {
      if (k === "escape") cancel();
      actions.key(k);
    } else return;
    e.preventDefault();
  };
  return () => {
    cancel();
    el.onpointerdown =
      el.onpointermove =
      el.onpointerup =
      el.onpointercancel =
      el.onlostpointercapture =
      el.onpointerleave =
      el.onwheel =
      el.ondblclick =
      el.oncontextmenu =
      el.onkeydown =
        null;
  };
}
