import {
  analyze,
  events,
  swings,
  Average,
  intervals,
  type SeriesStore,
  type Timeframe,
  type Range,
  type Rules,
  type Candle,
  type Study,
} from "../core/index.js";
import { Studies } from "./studies.js";
import type { Indicator } from "../core/index.js";
import { Sketch, type Drawing } from "./annotations.js";
import {
  line,
  fmt,
  stamp,
  type Geometry,
  type Point,
} from "./canvas-renderer.js";
import type { widget } from "./widget.js";
import type { Feed } from "../feeds/feed.js";
import { createChart, type ChartApi } from "./create-chart.js";
type Quality = "historical" | "provisional" | "recovered" | "corrected";
export function lenses(
  ui: ReturnType<typeof widget>,
  store: SeriesStore,
  ctx: () => {
    step: number;
    period: Timeframe;
    symbol: string;
    feed?: Feed;
    source: string;
    g: Geometry;
    range: Range;
  },
  actions: {
    measure: (name: string, ms: number) => void;
    invalidate: (full?: boolean) => void;
    view: (r: Range) => void;
    emit: (event: string, data: unknown) => void;
    recover: () => void;
    tool: (s: string) => void;
  },
) {
  const { button, panel, top, show, select } = ui;
  let sketch = new Sketch(),
    quality = new Map<number, Quality>(),
    selection: Range | undefined,
    child: ChartApi | undefined,
    request = new AbortController();
  let integrity = true,
    levels = false,
    rules: Rules = {},
    markers: ReturnType<typeof events> = [],
    lastEvent = "",
    moving = -1;
  const recovered = new Set<number>();
  const extra = new Studies();
  const studies = new Map<string, Average>(),
    values = new Map<string, Map<number, number>>();
  let calculated = 0;
  function resetStudies() {
    extra.reset();
    for (const [k, v] of studies) studies.set(k, new Average(v.name, v.period));
    values.clear();
    calculated = 0;
  }
  function invalidate() {
    actions.invalidate();
  }
  function close() {
    request.abort();
    child?.destroy();
    child = undefined;
    panel.hidden = true;
    panel.replaceChildren();
  }
  function clear(resetDrawings = true) {
    close();
    resetStudies();
    quality.clear();
    recovered.clear();
    selection = undefined;
    markers = [];
    lastEvent = "";
    if (resetDrawings) sketch = new Sketch();
    else sketch.preview = undefined;
  }
  function mark(b: Candle, q: Quality, checkStudies = true) {
    quality.set(b.time, q);
    if (q === "recovered") recovered.add(b.time);
    else recovered.delete(b.time);
    if (quality.size > store.length + 100) {
      const first = store.at(0)?.time ?? 0;
      for (const t of quality.keys())
        if (t < first) {
          quality.delete(t);
          recovered.delete(t);
        }
    }
    if (
      checkStudies &&
      (b.time < (store.at(-1)?.time ?? 0) || calculated >= store.length)
    )
      resetStudies();
    actions.emit("dataIntegrityChanged", { time: b.time, quality: q });
  }
  function addIndicator(
    name: Study | Indicator,
    { period = name === "ATR" || name === "RSI" ? 14 : 20 } = {},
  ) {
    if (name !== "SMA" && name !== "EMA") {
      if (!["Volume", "ATR", "RSI", "MACD", "Bollinger", "VWAP"].includes(name))
        throw RangeError("Unknown indicator");
      extra.set(name, period);
      invalidate();
      return () => {
        extra.items.delete(name);
        invalidate();
      };
    }
    const id = name + " " + period;
    if (studies.size >= 8 && !studies.has(id))
      throw RangeError("Eight studies maximum");
    studies.set(id, new Average(name, period));
    resetStudies();
    invalidate();
    return () => {
      studies.delete(id);
      values.delete(id);
      invalidate();
    };
  }
  function addPriceLine({
    price,
    label,
    color,
  }: {
    price: number;
    label?: string;
    color?: string;
  }) {
    if (!Number.isFinite(price)) throw RangeError("Invalid price");
    const p = { time: 0, price };
    sketch.commit([
      ...sketch.items,
      { a: p, b: p, type: "horizontal", label: label?.slice(0, 48), color },
    ]);
    invalidate();
    actions.emit("drawingCreated", { price });
  }
  function setAnalysisRules(r: Rules) {
    events([], r, [], 1);
    rules = { ...r };
    invalidate();
  }
  function analyzeRange(r: Range) {
    return analyze(store.range(r), r, ctx().step);
  }
  function paint(
    c: CanvasRenderingContext2D,
    bars: Candle[],
    paneHeight: number,
  ) {
    const { g, step } = ctx(),
      { x, y, w, h } = g;

    extra.paint(
      c,
      g,
      store,
      step,
      paneHeight,
      bars,
      18 + 16 * studies.size,
      (ms) => actions.measure("indicator", ms),
    );
    c.save();
    c.beginPath();
    c.rect(0, 0, w, h);
    c.clip();
    if (integrity) {
      const colors = {
        provisional: "#e6b450",
        corrected: "#ac83ff",
        recovered: "#32b6ef",
        historical: "transparent",
      };
      let end = ctx().range.from;
      for (const b of bars) {
        const left = x.map(b.time - step / 2);
        if (b.time - end >= step) {
          c.fillStyle = "#e6b45025";
          c.fillRect(x.map(end - step / 2), 0, left - x.map(end - step / 2), h);
        }
        const q = quality.get(b.time);
        if (q) {
          c.fillStyle = colors[q];
          c.fillRect(
            left,
            h - 5,
            Math.max(2, x.map(b.time + step / 2) - left),
            5,
          );
        }
        end = b.time + step;
      }
    }
    if (studies.size) {
      const averageStart = performance.now();
      // Commit only closed candles. Preview the active bar from a separate rolling calculation below.
      const count = store.length - 1;
      for (const [id, avg] of studies) {
        let data = values.get(id);
        if (!data) {
          data = new Map();
          values.set(id, data);
        }
        for (let i = calculated; i < count; i++) {
          const b = store.at(i)!,
            v = avg.push(b.close);
          if (v != null) data.set(b.time, v);
        }
        const last = store.at(-1);
        if (last) {
          const v = avg.preview(last.close);
          if (v != null) data.set(last.time, v);
        }
      }
      calculated = Math.max(0, count);
      actions.measure("averages", performance.now() - averageStart);
      let i = 0;
      for (const [id, data] of values) {
        const color = ["#eab04c", "#9277ff", "#5badff", "#e687cf"][i % 4];
        let prev: Point | undefined;
        for (const b of bars) {
          const price = data.get(b.time);
          if (price == null) continue;
          if (prev && b.time - prev.time === step)
            line(
              c,
              x.map(prev.time),
              y.map(prev.price),
              x.map(b.time),
              y.map(price),
              color,
            );
          prev = { time: b.time, price };
        }
        c.fillStyle = color;
        c.fillText(
          id + " · " + (prev ? fmt(prev.price) : "warming up"),
          10,
          18 + 16 * i++,
        );
      }
    }
    const analyticsStart = performance.now();
    if (levels) {
      const s = swings(bars.slice(0, -1));
      for (const [name, p] of Object.entries(s))
        if (p != null) {
          c.setLineDash([4, 5]);
          line(c, 0, y.map(p), w, y.map(p), "#708bff");
          c.setLineDash([]);
          c.fillStyle = "#708bff";
          c.fillText(name + " " + fmt(p), 8, y.map(p) - 5);
        }
    }
    const thresholds = sketch.items
      .filter((d) => d.type === "horizontal")
      .map((d) => d.a.price);
    markers = [];
    if (
      bars.length &&
      (rules.breakouts || rules.movePercent || thresholds.length)
    ) {
      const start = Math.max(
        0,
        store.lower(bars[0].time) - (rules.window ?? 20),
      );
      markers = events(
        store.range({ from: store.at(start)!.time, to: bars.at(-1)!.time }),
        rules,
        thresholds,
        step,
      )
        .filter((e) => e.time >= bars[0].time)
        .slice(-500);
      let right = -Infinity;
      for (const e of markers) {
        const u = x.map(e.time);
        if (u > right) {
          c.fillStyle = "#be8bff";
          c.fillText(
            e.price > e.reference ? "▲" : "▼",
            u - 5,
            y.map(e.price) - 9,
          );
          right = u + 12;
        }
      }
      const e = markers.at(-1);
      if (e && e.time === store.at(-1)?.time && lastEvent !== e.time + e.name) {
        lastEvent = e.time + e.name;
        actions.emit("marketEvent", { ...e, provisional: true });
      }
    }
    actions.measure("plotAnalytics", performance.now() - analyticsStart);
    c.restore();
  }
  function overlay(c: CanvasRenderingContext2D) {
    const { g, step } = ctx();
    c.save();
    c.beginPath();
    c.rect(0, 0, g.w, g.h);
    c.clip();
    if (selection) {
      c.fillStyle = "#649bff26";
      const a = g.x.map(selection.from - step / 2);
      c.fillRect(a, 0, g.x.map(selection.to + step / 2) - a, g.h);
    }
    sketch.paint(c, g);
    c.restore();
  }
  function diagnostics() {
    const { step } = ctx();
    return {
      missing: store.missing(step),
      recovered: recovered.size,
    };
  }
  function description(time: number) {
    const event = markers.find((e) => e.time === time);
    return (
      " · " +
      (quality.get(time) ?? "historical") +
      (event ? " · " + event.name + " vs " + fmt(event.reference) : "")
    );
  }
  function open(text: string) {
    close();
    show(text);
    panel.querySelector("button")!.onclick = close;
  }
  function inspect(r: Range, measurement = "") {
    const { period, step, feed, source, symbol } = ctx();
    selection = r;
    actions.invalidate(false);
    actions.emit("rangeSelected", { ...r });
    const a = analyzeRange(r);
    let detail = [
      period + " · " + source,
      stamp(r.from) + " – " + stamp(r.to + step) + " UTC",
      a.duration / 60000 +
        " min · " +
        a.count +
        "/" +
        a.expected +
        " bars · " +
        fmt(100 * a.coverage) +
        "% coverage",
      measurement,
    ];
    if ("open" in a)
      detail.push(
        "Change " +
          fmt(a.change) +
          " (" +
          (a.percent == null ? "—" : fmt(a.percent) + "%") +
          ")",
        "High " + fmt(a.high) + " · Low " + fmt(a.low),
        "Spread " + fmt(a.spread) + " · Largest " + fmt(a.largest),
        "Drawdown " +
          fmt(a.drawdown) +
          "% · σ " +
          (a.volatility == null ? "—" : fmt(a.volatility) + "%"),
        "Up " + a.bullish + " · Down " + a.bearish + " · Doji " + a.doji,
        "Volume " + (a.volume ?? "unavailable"),
      );
    open(" Range insight\n" + detail.filter(Boolean).join("\n"));
    button(panel, "Zoom selection", "Zoom", () => {
      actions.view({ from: r.from - step / 2, to: r.to + step / 2 });
      close();
    });
    button(panel, "Clear selection", "Clear", () => {
      selection = undefined;
      actions.invalidate(false);
      close();
    });
    button(panel, "Copy analysis", "Copy", () =>
      navigator.clipboard
        .writeText(detail.join("\n"))
        .catch(() => panel.append("Clipboard unavailable")),
    );
    button(panel, "Export selection", "JSON", () => {
      const link = panel.ownerDocument.createElement("a"),
        url = URL.createObjectURL(
          new Blob([JSON.stringify(store.range(r))], {
            type: "application/json",
          }),
        );
      link.href = url;
      link.download = "selection.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    if (step <= 60000 || !feed) {
      panel.append("\nFiner history unavailable");
      return;
    }
    const limit = (a.expected * step) / 60000;
    if (limit > 5000) {
      panel.append("\nSelect at most 5,000 minutes for detail");
      return;
    }
    const btn = button(panel, "Inspect one minute", "Inspect 1m", async () => {
      btn.disabled = true;
      request = new AbortController();
      const { signal } = request;
      try {
        const data = (
          await feed.history(
            symbol,
            "1m",
            signal,
            source === "Live"
              ? Math.min(Date.now(), r.to + step - 1)
              : r.to + step - 1,
            limit,
          )
        ).filter((b) => b.time >= r.from && b.time < r.to + step);
        if (signal.aborted) return;
        if (!data.length) throw Error("No finer history");
        panel.append("\n1m · " + data.length + "/" + limit + " bars");
        const box = panel.ownerDocument.createElement("div");
        box.style.height = "160px";
        panel.append(box);
        child = createChart(box, {
          height: 160,
          width: box.clientWidth || 280,
          visibleBars: limit,
        });
        child.setHistory(data);
        child.fitContent();
      } catch (e) {
        if (!signal.aborted) panel.append("\n" + String(e));
      }
    });
  }
  function snap(p: Point) {
    const b = store.nearest(p.time);
    return b && Math.abs(b.time - p.time) <= ctx().step / 2
      ? b.time
      : Math.round(p.time / ctx().step) * ctx().step;
  }
  function menu(p: Point) {
    const t = snap(p),
      b = store.nearest(t);
    open(
      " " +
        stamp(t) +
        " UTC · " +
        fmt(p.price) +
        "\n" +
        (b?.time === t
          ? "Close " + fmt(b.close) + description(t)
          : "No observation") +
        "\n",
    );
    button(panel, "Add threshold", "Level", () => {
      addPriceLine(p);
      close();
    });
    button(panel, "Analyze candle", "Analyze candle", () =>
      inspect({ from: t, to: t }),
    );
    button(panel, "Recover data", "Recover", () => {
      actions.recover();
      close();
    });
  }
  function navigate() {
    const { step } = ctx();
    const rows = store.latest(store.length);
    const all = events(
      rows,
      rules,
      sketch.items.filter((d) => d.type === "horizontal").map((d) => d.a.price),
      step,
    ).slice(-500);
    if (!all.length) {
      open(
        " No matching observations. Enable a study signal or add a price level.",
      );
      return;
    }
    let i = all.length - 1;
    function display() {
      const e = all[i],
        range = ctx().range,
        half = (range.to - range.from) / 2;
      actions.view({ from: e.time - half, to: e.time + half });
      open(
        " " +
          e.name +
          " · " +
          (i + 1) +
          "/" +
          all.length +
          "\n" +
          stamp(e.time) +
          " UTC\nClose " +
          fmt(e.price) +
          " · Reference " +
          fmt(e.reference) +
          description(e.time) +
          "\n",
      );
      if (i > 0)
        button(panel, "Previous event", "Previous", () => {
          i--;
          display();
        });
      if (i < all.length - 1)
        button(panel, "Next event", "Next", () => {
          i++;
          display();
        });
      button(panel, "Inspect event", "Inspect", () =>
        inspect({ from: e.time, to: e.time }),
      );
    }
    display();
  }
  function gesture(stage: string, type: string, a: Point, b: Point) {
    if (stage === "cancel") {
      sketch.preview = undefined;
      moving = -1;
      actions.invalidate(false);
      return;
    }
    if (
      type === "pan" ||
      type === "cross" ||
      type === "price" ||
      type === "time"
    )
      return;
    if (type === "edit" && stage === "start") moving = sketch.hit(ctx().g, a);
    let d: Drawing = { type, a, b };
    if (type === "edit") {
      if (moving < 0) return;
      const old = sketch.items[moving];
      const endpoint =
        old.type === "trend" &&
        Math.abs(old.b.time - a.time) < Math.abs(old.a.time - a.time)
          ? "b"
          : "a";
      d = { ...old, [endpoint]: b };
    }
    sketch.preview = d;
    actions.invalidate(false);
    if (stage !== "end") return;
    sketch.preview = undefined;
    if (type === "range" || type === "measure") {
      const u = snap(a),
        v = snap(b);
      inspect(
        { from: Math.min(u, v), to: Math.max(u, v) },
        type === "measure"
          ? fmt(a.price) +
              " → " +
              fmt(b.price) +
              " · Δ " +
              fmt(b.price - a.price) +
              (a.price ? " (" + fmt((b.price / a.price - 1) * 100) + "%)" : "")
          : "",
      );
    } else if (!sketch.locked) {
      if (type === "edit") {
        sketch.commit(sketch.items.map((item, i) => (i === moving ? d : item)));
        sketch.selected = moving;
        moving = -1;
      } else sketch.commit([...sketch.items, d]);
      actions.emit(
        type === "edit" ? "drawingUpdated" : "drawingCreated",
        structuredClone(d),
      );
      invalidate();
    }
    actions.tool("pan");
  }
  const tools = select(
    top,
    "Tool",
    [
      "pan",
      "cross",
      "range",
      "measure",
      "trend",
      "horizontal",
      "vertical",
      "edit",
    ],
    "pan",
    (s) => actions.tool(s),
  );
  function drawing(k: string) {
    if (sketch.locked) return;
    if (k === "undo") sketch.undo();
    if (k === "redo") sketch.redo();
    if (k === "delete" && sketch.selected >= 0)
      sketch.commit(sketch.items.filter((_, i) => i !== sketch.selected));
    invalidate();
  }
  button(top, "Analyze range", "Range", () => actions.tool("range"));
  button(top, "Studies and analysis", "Studies", () => {
    open(" Studies & signals\n");
    for (const name of ["SMA", "EMA"] as const)
      for (const period of [9, 20, 50, 200]) {
        const id = name + " " + period;
        button(panel, id, (studies.has(id) ? "✓ " : "") + id, () => {
          if (studies.has(id)) {
            studies.delete(id);
            values.delete(id);
            invalidate();
          } else addIndicator(name, { period });
          close();
        });
      }
    panel.append("\nOverlays & lower pane\n");
    for (const name of [
      "Volume",
      "ATR",
      "RSI",
      "MACD",
      "Bollinger",
      "VWAP",
    ] as const) {
      button(panel, name, (extra.items.has(name) ? "✓ " : "") + name, () => {
        if (extra.items.has(name)) {
          extra.items.delete(name);
          invalidate();
        } else addIndicator(name);
        close();
      });
    }
    panel.append("\nSignals\n");
    button(panel, "Swing levels", "Swings", () => {
      levels = !levels;
      invalidate();
      close();
    });
    button(panel, "Breakouts", "20-bar breaks", () => {
      setAnalysisRules({ ...rules, breakouts: !rules.breakouts });
      close();
    });
    button(panel, "Rolling move", "20-bar move ≥1%", () => {
      setAnalysisRules({ ...rules, movePercent: rules.movePercent ? 0 : 1 });
      close();
    });
    button(panel, "Browse events", "Browse events", navigate);
    panel.append("\nDrawing tools\n");
    for (const k of ["undo", "redo", "delete"])
      button(panel, k, k, () => {
        drawing(k);
        close();
      });
    button(panel, "Hide drawings", sketch.hidden ? "Show" : "Hide", () => {
      sketch.hidden = !sketch.hidden;
      invalidate();
      close();
    });
    button(panel, "Lock drawings", sketch.locked ? "Unlock" : "Lock", () => {
      sketch.locked = !sketch.locked;
      close();
    });
    button(panel, "Clear drawings", "Clear", () => {
      if (!sketch.locked) sketch.commit([]);
      close();
      invalidate();
    });
  });
  button(top, "Data integrity", "Integrity", () => {
    const { range, step, source } = ctx(),
      bars = store.range(range);
    const count = (q: Quality) =>
      bars.filter((b) => quality.get(b.time) === q).length;
    const gaps = bars
      .slice(1)
      .reduce(
        (n, b, i) =>
          n + Math.max(0, Math.round((b.time - bars[i].time) / step) - 1),
        0,
      );
    open(
      " Integrity · " +
        source +
        "\n" +
        bars.length +
        " observations · " +
        step / 60000 +
        " min each\n" +
        gaps +
        " missing between visible observations\nAmber shading indicates unknown intervals.\nGold · " +
        count("provisional") +
        " provisional\nBlue · " +
        count("recovered") +
        " recovered\nViolet · " +
        count("corrected") +
        " corrected\nUnmarked bars come from history.\n",
    );
    button(panel, "Toggle integrity", integrity ? "Hide" : "Show", () => {
      integrity = !integrity;
      invalidate();
      close();
    });
    if (ctx().feed)
      button(panel, "Recover data", "Recover", () => {
        actions.recover();
        close();
      });
  });
  return {
    pane: () => extra.pane,
    diagnostics,
    tools,
    mark,
    clear,
    paint,
    overlay,
    description,
    gesture,
    menu,
    drawing,
    addIndicator,
    addPriceLine,
    setAnalysisRules,
    analyzeRange,
    resetStudies,
    close,
  };
}
