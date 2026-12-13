import { Pipeline } from "../feeds/metrics.js";
import { navigation } from "./navigation.js";
import { lenses } from "./lenses.js";
import {
  SeriesStore,
  intervals,
  TimeScale,
  type Range,
  type Candle,
  type Timeframe,
  type Mode,
  type Domain,
} from "../core/index.js";
import { synchronize, type Feed } from "../feeds/feed.js";
import {
  render,
  surface,
  resize,
  cross,
  fmt,
  stamp,
  type Kind,
  type Point,
  type Geometry,
} from "./canvas-renderer.js";
import { widget } from "./widget.js";
import { pointers } from "./pointer.js";
export interface ChartOptions {
  width?: number;
  height?: number;
  intervalMs?: number;
  visibleBars?: number;
  capacity?: number;
  toolbar?: boolean;
  theme?: "dark" | "light";
  timeframe?: Timeframe;
  symbol?: string;
  symbols?: string[];
  feeds?: Record<string, Feed>;
  source?: string;
  autoResize?: boolean;
  followLive?: boolean;
}
export type ChartApi = ReturnType<typeof createChart>;
export function createChart(
  container: HTMLElement,
  options: ChartOptions = {},
) {
  const doc = container.ownerDocument,
    win = doc.defaultView!;
  let period = options.timeframe ?? "1m",
    step = options.intervalMs ?? intervals[period],
    symbol = options.symbol ?? "BTC/USD",
    source = options.source ?? Object.keys(options.feeds ?? {})[0] ?? "Static";
  if (
    options.feeds &&
    (!Object.hasOwn(options.feeds, source) ||
      (options.intervalMs != null && options.intervalMs !== intervals[period]))
  )
    throw RangeError("Invalid source or feed interval");
  const count = options.visibleBars ?? 60,
    capacity = options.capacity ?? 10000;
  let width = options.width ?? (container.clientWidth || 800),
    height = options.height ?? (container.clientHeight || 400);
  const positive = (n: number) => Number.isFinite(n) && n > 0;
  if (
    !win ||
    ![width, height, step, count].every(positive) ||
    !Number.isSafeInteger(count)
  )
    throw RangeError("Invalid chart options");
  const store = new SeriesStore(capacity),
    ui = widget(container, !!options.toolbar);
  const main = surface(doc),
    over = surface(doc);
  over.canvas.tabIndex = 0;
  over.canvas.setAttribute(
    "aria-label",
    "Market chart. Arrow keys pan, plus and minus zoom.",
  );
  ui.main.append(main.canvas, over.canvas);
  let range = { from: 0, to: step * count },
    following = options.followLive ?? true,
    kind: Kind = "candlestick",
    mode: Mode = "linear",
    dark = options.theme !== "light",
    manual: Domain | undefined,
    grid = true;
  let g: Geometry,
    w = 1,
    h = 1,
    hover: Point | undefined,
    tool = "pan",
    dead = false,
    frame = 0,
    enabled = true,
    dirty = true,
    paints = 0,
    allFrames = 0,
    duration = 0,
    visible = 0;
  let perf = new Pipeline();
  let session: ReturnType<typeof synchronize> | undefined,
    controller = new AbortController();
  const listeners = new Map<string, Set<(data: any) => void>>();
  function alive() {
    if (dead) throw Error("Chart has been destroyed");
  }
  function emit(event: string, data?: unknown) {
    for (const f of listeners.get(event) ?? []) f(data);
  }
  function subscribe(event: string, fn: (data: any) => void) {
    alive();
    if (!listeners.has(event)) listeners.set(event, new Set());
    const set = listeners.get(event)!;
    set.add(fn);
    return () => {
      set.delete(fn);
    };
  }
  function lookup(t: number) {
    const b = store.at(store.lower(t));
    return b?.time === t ? b : undefined;
  }
  function status(s: string) {
    ui.status.textContent = s;
    ui.status.title = s;
    emit("connectionChanged", s);
  }
  function paint() {
    if (dead) return;
    const t = win.performance.now();
    if (dirty) {
      const bars = store.range(range),
        last = store.at(-1);
      visible = bars.length;
      const paneHeight = lens.pane() ? Math.min(105, Math.floor(h / 4)) : 0;
      const offset = 34 + paneHeight + "px";
      if (ui.nav.style.bottom !== offset) ui.nav.style.bottom = offset;
      const canvasStart = performance.now();
      g = render(
        main,
        w,
        h - paneHeight,
        bars,
        range,
        step,
        kind,
        mode,
        dark,
        manual,
        last,
        grid,
      );
      perf.measure("priceCanvas", performance.now() - canvasStart);
      const priceText = last
        ? fmt(last.close) +
          " " +
          (options.feeds ? (symbol.split("/")[1] ?? "") : "")
        : "—";
      if (ui.price.textContent !== priceText) ui.price.textContent = priceText;
      lens.paint(main, bars, paneHeight);
      overview.draw(range, step);
      dirty = false;
      paints++;
    }
    const overlayStart = performance.now();
    over.clearRect(0, 0, w, h);
    lens.overlay(over);
    const b = hover ? store.nearest(hover.time) : store.at(-1);
    if (hover && b) cross(over, g, { time: b.time, price: hover.price });
    perf.measure("overlayCanvas", performance.now() - overlayStart);
    const infoText = b
      ? [
          stamp(b.time),
          "UTC",
          "O",
          fmt(b.open),
          "H",
          fmt(b.high),
          "L",
          fmt(b.low),
          "C",
          fmt(b.close),
          b.open ? ((b.close / b.open - 1) * 100).toFixed(2) + "% vs open" : "",
        ].join(" ") + lens.description(b.time)
      : "No data";
    if (ui.info.textContent !== infoText) ui.info.textContent = infoText;
    const end = win.performance.now();
    duration = end - t;
    allFrames++;
    perf.rendered(t, end);
  }
  function invalidate(full = true) {
    if (dead) return;
    dirty ||= full;
    if (!enabled) return;
    if (!frame) {
      const scheduled = win.performance.now();
      perf.schedule(scheduled);
      frame = win.requestAnimationFrame(() => {
        perf.measure("schedule", win.performance.now() - scheduled);
        frame = 0;
        paint();
      });
    }
  }
  function size(a: number, b: number) {
    alive();
    if (!positive(a) || !positive(b)) throw RangeError("Invalid size");
    width = a;
    height = b;
    ui.host.style.width = a + "px";
    ui.host.style.height = b + "px";
    w = ui.main.clientWidth || a;
    h = ui.main.clientHeight || b;
    overview.size();
    for (const c of [main, over]) resize(c, w, h, win.devicePixelRatio || 1);
    invalidate();
  }
  let replay: Candle[] = [],
    replayIndex = 0,
    replayTimer: number | undefined;
  function pauseReplay() {
    win.clearInterval(replayTimer);
    replayTimer = undefined;
  }
  function stepReplay() {
    const b = replay[replayIndex++];
    if (!b) {
      pauseReplay();
      status("Replay complete");
      return;
    }
    pushUpdate(b);
    lens.mark(b, "historical");
  }
  function playReplay(speed = 1) {
    pauseReplay();
    status("Replay · " + source);
    replayTimer = win.setInterval(stepReplay, 1000 / speed);
  }
  function beginReplay() {
    if (!replay.length) {
      if (store.length < 3) {
        status("Need at least three bars");
        return;
      }
      stop();
      replay = store.latest(capacity).slice(0, -1);
      replayIndex = Math.max(
        1,
        replay.length - Math.min(100, Math.floor(replay.length / 2)),
      );
      setHistory(replay.slice(0, replayIndex));
    }
    lens.close();
    ui.show(" Historical replay · " + source + "\nCompleted bars only\n");
    button(ui.panel, "Play replay", "Play", () => playReplay());
    button(ui.panel, "Fast replay", "4×", () => playReplay(4));
    button(ui.panel, "Pause replay", "Pause", () => {
      pauseReplay();
      status("Replay paused");
    });
    button(ui.panel, "Step replay", "Step", () => {
      pauseReplay();
      stepReplay();
    });
    button(ui.panel, "End replay", "Exit replay", () => start(false));
    status("Replay · " + source);
  }
  let paging = false,
    exhausted = false;
  async function older(r: Range) {
    const feed = options.feeds?.[source],
      first = store.at(0);
    if (
      !feed ||
      !first ||
      paging ||
      exhausted ||
      r.from > first.time + step * 3 ||
      store.length >= capacity ||
      !session
    )
      return;
    const { signal } = controller;
    const end = Math.floor(Math.min(first.time - 1, r.to + step * 10));
    const limit = Math.min(
      capacity - store.length,
      5000,
      Math.max(300, Math.ceil((end - r.from) / step) + 10),
    );
    if (end < 0) return;
    paging = true;
    emit("historyRequested", { end, limit });
    try {
      const rows = await feed.history(symbol, period, signal, end, limit);
      if (signal.aborted || dead) return;
      const a = rows.filter((b) => b.time < first.time);
      if (a.length) prependHistory(a);
      else exhausted = true;
    } catch (e) {
      if (!signal.aborted) {
        status(String(e));
        emit("error", String(e));
      }
    } finally {
      if (!signal.aborted) paging = false;
    }
  }
  function view(r: Range, follow = false, load = true) {
    alive();
    if (!(r.to > r.from) || ![r.from, r.to].every((n) => Math.abs(n) < 8.64e15))
      throw RangeError("Invalid range");
    range = { ...r };
    following = follow;
    invalidate();
    emit("viewportChanged", { ...r });
    if (load && !follow) void older(r);
  }
  function live(span = count * step) {
    const end = (store.at(-1)?.time ?? 0) + step * 0.5;
    view({ from: end - span, to: end }, true);
  }
  function fit() {
    const a = store.at(0),
      b = store.at(-1);
    if (a && b)
      view({ from: a.time - step / 2, to: b.time + step / 2 }, false, false);
  }
  function go(t: number) {
    const d = (range.to - range.from) / 2;
    view({ from: t - d, to: t + d });
  }
  function pan(dx: number) {
    view(new TimeScale(range, g.w).pan(dx));
  }
  function zoom(f: number, x = g.w / 2) {
    const span = range.to - range.from;
    view(
      new TimeScale(range, g.w).zoom(
        Math.max(
          step * 2,
          Math.min(step * Math.max(capacity * 2, count), span * f),
        ) / span,
        x,
      ),
    );
  }
  function scale(f: number) {
    const { min, max } = manual ?? g.y.domain,
      mid = (min + max) / 2,
      half = ((max - min) * f) / 2;
    if (half > 0 && Number.isFinite(half) && (mode !== "log" || mid > half)) {
      manual = { min: mid - half, max: mid + half };
      invalidate();
    }
  }
  function setHistory(rows: readonly Candle[]) {
    alive();
    store.setHistory(rows);
    lens.clear(false);
    live();
    following = options.followLive ?? true;
    invalidate();
    emit("dataUpdated", store.length);
  }
  function pushUpdate(b: Candle) {
    alive();
    const last = store.at(-1);
    const first = store.at(0)?.time;
    store.pushUpdate(b);
    if (first !== store.at(0)?.time) lens.resetStudies();
    lens.mark(
      b,
      options.feeds
        ? "provisional"
        : last && last.time >= b.time
          ? "corrected"
          : "provisional",
    );
    if (!last || b.time > last.time) {
      if (following) live(range.to - range.from);
      if (last) emit("candleClosed", last);
    }
    invalidate();
    emit("dataUpdated", store.length);
  }
  function prependHistory(rows: readonly Candle[]) {
    alive();
    store.setHistory([...rows, ...store.latest(capacity)]);
    lens.resetStudies();
    invalidate();
    emit("dataUpdated", store.length);
  }
  function stop() {
    pauseReplay();
    replay = [];
    paging = false;
    exhausted = false;
    session?.stop();
    session = undefined;
    controller.abort();
    controller = new AbortController();
  }
  function start(resetDrawings = true) {
    alive();
    stop();
    const feed = options.feeds?.[source];
    if (!feed) return;
    lens.clear(resetDrawings);
    store.clear();
    hover = undefined;
    manual = undefined;
    ui.panel.hidden = true;
    perf = new Pipeline();
    perf.setRendering(enabled);
    invalidate();
    session = synchronize(
      feed,
      symbol,
      period,
      {
        status,
        lookup,
        update: pushUpdate,
        snapshot(rows, recover) {
          if (!recover) {
            setHistory(rows);
            const last = rows.at(-1);
            if (last && last.time + step > Date.now())
              lens.mark(last, "provisional");
          } else {
            const first = store.at(0)?.time,
              tail = store.at(-1)?.time ?? -Infinity;
            let rebuild = false;
            for (const b of rows) {
              const prev = lookup(b.time);
              const changed =
                !prev ||
                (["open", "high", "low", "close", "volume"] as const).some(
                  (k) => prev[k] !== b[k],
                );
              if (changed) {
                store.pushUpdate(b);
                rebuild ||= b.time < tail;
              }
              lens.mark(
                b,
                !prev ? "recovered" : changed ? "corrected" : "historical",
                false,
              );
            }
            const end = rows.at(-1);
            if (end && end.time + step > Date.now())
              lens.mark(end, "provisional", false);
            if (rebuild || first !== store.at(0)?.time) lens.resetStudies();
            if (following) live(range.to - range.from);
            invalidate();
          }
        },
      },
      perf,
    );
  }
  function setTimeframe(p: Timeframe) {
    alive();
    if (!Object.hasOwn(intervals, p)) throw RangeError("Unknown interval");
    period = p;
    step = intervals[p];
    timeSelect.value = p;
    if (options.feeds) start(false);
    else live();
    emit("timeframeChanged", period);
  }
  function chartType(k: Kind) {
    alive();
    kind = k;
    typeSelect.value = k;
    invalidate();
  }
  function theme(t: "light" | "dark") {
    alive();
    dark = t === "dark";
    ui.host.classList.toggle("light", !dark);
    invalidate();
  }
  function priceScale(m: Mode) {
    alive();
    mode = m;
    scaleSelect.value = m;
    manual = undefined;
    invalidate();
  }
  function reset() {
    manual = undefined;
    live();
  }
  function fullscreen() {
    void (
      doc.fullscreenElement ? doc.exitFullscreen() : ui.host.requestFullscreen()
    ).catch(() => status("Fullscreen unavailable"));
  }
  function choose(s: string) {
    tool = s;
    lens.tools.value = s;
    over.canvas.style.cursor = s === "pan" ? "grab" : "crosshair";
  }
  function key(k: string) {
    if (["undo", "redo", "delete"].includes(k)) lens.drawing(k);
    if (["t", "h", "v", "m"].includes(k))
      choose(
        (
          {
            t: "trend",
            h: "horizontal",
            v: "vertical",
            m: "measure",
          } as Record<string, string>
        )[k],
      );
    const keys: Record<string, () => void> = {
      "+": () => zoom(0.8),
      "=": () => zoom(0.8),
      "-": () => zoom(1.25),
      arrowleft: () => pan(-80),
      arrowright: () => pan(80),
      home: () => go(store.at(0)?.time ?? 0),
      end: () => live(),
      r: reset,
      f: fullscreen,
      c: () => choose(tool === "cross" ? "pan" : "cross"),
      escape: () => {
        choose("pan");
        lens.close();
        hover = undefined;
        invalidate(false);
      },
    };
    keys[k]?.();
  }
  const { button, select, top, bottom, nav } = ui;
  ui.status.onclick = () => {
    lens.close();
    ui.show(
      " " +
        source +
        " · " +
        (ui.status.textContent || "Static") +
        "\n" +
        "Last history request " +
        (session?.stats().lastFetch
          ? stamp(session.stats().lastFetch) + " UTC"
          : "unavailable"),
    );
  };
  const symbolSelect = options.symbols
    ? select(top, "Symbol", options.symbols, symbol, (s) => {
        symbol = s;
        start();
      })
    : undefined;
  const timeSelect = select(
    top,
    "Timeframe",
    Object.keys(intervals),
    period,
    (p) => setTimeframe(p as Timeframe),
  );
  if (!options.feeds) timeSelect.disabled = true;
  const typeSelect = select(
    top,
    "Series",
    ["candlestick", "line", "area", "ohlc"],
    kind,
    (k) => chartType(k as Kind),
  );
  if (options.feeds)
    select(top, "Source", Object.keys(options.feeds), source, (s) => {
      source = s;
      start();
    });
  const overview = navigation(ui, store, view, !!options.toolbar);
  const lens = lenses(
    ui,
    store,
    () => ({
      step,
      period,
      symbol,
      source,
      feed: session ? options.feeds?.[source] : undefined,
      g,
      range,
    }),
    {
      measure: (name, ms) => perf.measure(name, ms),
      invalidate,
      emit,
      view,
      recover: () => session?.recover(),
      tool: choose,
    },
  );
  button(top, "Theme", "◐", () => theme(dark ? "light" : "dark"));
  button(top, "Fullscreen", "⛶", fullscreen);
  for (const [k, name, label] of [
    ["arrowleft", "Earlier", "‹"],
    ["-", "Zoom out", "−"],
    ["r", "Reset", "↺"],
    ["+", "Zoom in", "+"],
    ["arrowright", "Later", "›"],
  ])
    button(nav, name, label, () => key(k));
  for (const [label, hours] of Object.entries({
    "1H": 1,
    "4H": 4,
    "1D": 24,
    "1W": 168,
    "1M": 720,
  }))
    button(bottom, label, label, () => {
      live(Math.max(step, hours * 3600000));
      void older(range);
    });
  button(bottom, "All loaded", "ALL", fit);
  button(bottom, "Go to UTC date", "Go to", () => {
    lens.close();
    ui.show(" UTC date & time");
    const input = doc.createElement("input");
    input.type = "datetime-local";
    input.value = stamp(store.at(-1)?.time ?? Date.now()).replace(" ", "T");
    ui.panel.append(input);
    button(ui.panel, "Jump", "Jump", () => {
      if (Number.isFinite(input.valueAsNumber)) {
        go(input.valueAsNumber);
        lens.close();
      }
    });
  });
  const scaleSelect = select(
    bottom,
    "Price scale",
    ["linear", "log", "percentage"],
    mode,
    (m) => priceScale(m as Mode),
  );
  if (options.feeds) button(bottom, "Replay history", "Replay", beginReplay);
  button(bottom, "Auto scale", "Auto", () => {
    manual = undefined;
    invalidate();
  });
  button(bottom, "Toggle grid", "Grid", () => {
    grid = !grid;
    invalidate();
  });
  button(bottom, "Return to latest", "→ Latest", () => live());
  function interact() {
    perf.interact();
  }
  for (const type of ["pointermove", "pointerdown", "wheel", "keydown"])
    over.canvas.addEventListener(type, interact, { passive: true });
  const unbind = pointers(over.canvas, {
    geometry: () => g,
    hover(p) {
      hover = p;
      invalidate(false);
      emit("crosshairMoved", p ? { ...p } : undefined);
    },
    zoom,
    pan,
    scale,
    reset(axis) {
      manual = undefined;
      if (!axis) fit();
      invalidate();
    },
    key,
    tool: () => tool,
    menu: lens.menu,
    gesture: lens.gesture,
  });
  theme(dark ? "dark" : "light");
  size(width, height);
  paint();
  const observer = new ResizeObserver(() => {
    if (dead) return;
    if (
      (options.autoResize ?? (!options.width && !options.height)) &&
      container.clientWidth &&
      container.clientHeight
    )
      size(container.clientWidth, container.clientHeight);
    else size(width, height);
  });
  observer.observe(container);
  observer.observe(ui.main);
  start();
  queueMicrotask(() => {
    if (!dead) emit("ready");
  });
  return {
    setRenderingEnabled(on: boolean) {
      alive();
      if (enabled === on) return;
      enabled = on;
      perf.setRendering(on);
      if (!enabled) {
        if (frame) win.cancelAnimationFrame(frame);
        frame = 0;
      } else
        size(container.clientWidth || width, container.clientHeight || height);
    },
    setSeries: (o: { type: Kind }) => chartType(o.type),
    setSymbol: (s: string) => {
      if (!options.symbols?.includes(s)) throw RangeError("Unsupported symbol");
      symbol = s;
      symbolSelect!.value = s;
      start();
    },
    analyzeRange: lens.analyzeRange,
    addPriceLine: lens.addPriceLine,
    setAnalysisRules: lens.setAnalysisRules,
    addIndicator: lens.addIndicator,
    setHistory,
    pushUpdate,
    prependHistory,
    subscribe,
    resize: size,
    setTimeframe,
    setTheme: theme,
    setChartType: chartType,
    setPriceScale: priceScale,
    setVisibleRange: view,
    getVisibleRange: () => ({ ...range }),
    getVisibleData: () => store.range(range),
    getDataInRange: (r: Range) => store.range(r),
    getCandleAtTime: lookup,
    getNearestCandle: (t: number) => store.nearest(t),
    zoomIn: () => zoom(0.8),
    zoomOut: () => zoom(1.25),
    panBy: pan,
    fitContent: fit,
    resetViewport: reset,
    scrollToLive: () => live(),
    goToTime: go,
    pause() {
      if (replay.length) {
        pauseReplay();
        status("Replay paused");
      } else {
        stop();
        status("paused");
      }
    },
    resume: start,
    recover: () => session?.recover(),
    diagnostics: (includeIntegrity = false) => ({
      connection: ui.status.textContent,
      ...(includeIntegrity ? lens.diagnostics() : {}),
      symbol,
      period,
      source,
      visible,
      count: store.length,
      paints,
      allFrames,
      duration,
      following,
      ...session?.stats(),
      ...(includeIntegrity ? { performance: perf.summary() } : {}),
    }),
    destroy() {
      if (dead) return;
      dead = true;
      stop();
      lens.clear();
      observer.disconnect();
      unbind();
      for (const type of ["pointermove", "pointerdown", "wheel", "keydown"])
        over.canvas.removeEventListener(type, interact);
      listeners.clear();
      store.clear();
      if (frame) win.cancelAnimationFrame(frame);
      for (const c of [main, over]) {
        c.canvas.width = c.canvas.height = 0;
        c.canvas.remove();
      }
      ui.host.remove();
      ui.root.replaceChildren();
      ui.main.replaceChildren();
      ui.top.replaceChildren();
      ui.bottom.replaceChildren();
      ui.nav.replaceChildren();
    },
  };
}
