import {
  IndicatorState,
  type Sample,
  type Indicator,
  type SeriesStore,
  type Candle,
} from "../core/index.js";
import { fmt, line, type Geometry } from "./canvas-renderer.js";
type Tracker = {
  state: IndicatorState;
  data: Map<number, Sample>;
  index: number;
};
const lower = ["RSI", "MACD", "ATR", "Volume"];
export class Studies {
  items = new Map<Indicator, Tracker>();
  get pane() {
    return [...this.items.keys()].find((k) => lower.includes(k));
  }
  set(name: Indicator, period = name === "Bollinger" ? 20 : 14) {
    const state = new IndicatorState(name, period);
    if (lower.includes(name) && this.pane) this.items.delete(this.pane);
    this.items.set(name, { state, index: 0, data: new Map() });
  }
  reset() {
    for (const [name, v] of this.items) {
      v.state = new IndicatorState(name, v.state.period);
      v.index = 0;
      v.data.clear();
    }
  }
  paint(
    c: CanvasRenderingContext2D,
    g: Geometry,
    s: SeriesStore,
    step: number,
    extra: number,
    rows: readonly Candle[],
    offset: number,
    measure: (ms: number) => void,
  ) {
    const { x, y, w, h } = g;
    for (const [name, tracker] of this.items) {
      const started = performance.now();
      const { data, state } = tracker;
      for (let i = tracker.index; i < s.length; i++) {
        const b = s.at(i)!,
          value = state.sample(b, i < s.length - 1);
        if (value) data.set(b.time, value);
        else data.delete(b.time);
      }
      tracker.index = Math.max(0, s.length - 1);
      measure(performance.now() - started);
      const pane = lower.includes(name);

      let min = name === "RSI" || name === "Volume" ? 0 : Infinity,
        max = name === "RSI" ? 100 : -Infinity;
      for (const b of rows) {
        const v = data.get(b.time);
        if (v) {
          min = Math.min(min, v.value, v.signal ?? Infinity);
          max = Math.max(max, v.value, v.signal ?? -Infinity);
        }
      }
      const map = (v: number) =>
        pane
          ? h + extra - 6 - ((extra - 27) * (v - min)) / (max - min || 1)
          : y.map(v);
      c.save();
      c.beginPath();
      c.rect(0, pane ? h + 26 : 0, w, pane ? extra : h);
      c.clip();
      if (pane) line(c, 0, h + 27, w, h + 27, "#657997");
      let prev: Sample | undefined,
        t = 0;
      for (const b of rows) {
        const v = data.get(b.time);
        if (v) {
          if (name === "Volume")
            line(
              c,
              x.map(b.time),
              map(0) + 22,
              x.map(b.time),
              map(v.value) + 22,
              "#5896e8",
            );
          else if (prev && b.time - t === step)
            for (const key of ["value", "upper", "lower", "signal"] as const) {
              const a = prev[key],
                z = v[key],
                shift = pane ? 22 : 0;
              if (a != null && z != null)
                line(
                  c,
                  x.map(t),
                  map(a) + shift,
                  x.map(b.time),
                  map(z) + shift,
                  key === "value" ? "#629bff" : "#ae82ef",
                );
            }
        }
        prev = v;
        t = b.time;
      }
      if (pane && Number.isFinite(min) && Number.isFinite(max)) {
        c.fillStyle = "#8798b4";
        c.fillText(fmt(max), w + 7, h + 45, 76);
        c.fillText(fmt(min), w + 7, h + extra + 17, 76);
      }
      c.fillStyle = "#689bfa";
      c.fillText(
        (name === "VWAP" ? "Bar VWAP" : name) +
          " · " +
          (prev ? fmt(prev.value) : "insufficient data"),
        10,
        pane ? h + 43 : offset,
      );
      offset += 16;
      c.restore();
    }
  }
}
