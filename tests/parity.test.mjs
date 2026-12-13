import test from "node:test";
import assert from "node:assert/strict";
import {
  TimeScale,
  PriceScale,
  CandleAggregator,
  Average,
  SeriesStore,
  analyze,
} from "../dist/core/index.js";
import f from "./fixtures/parity.json" with { type: "json" };
test("portable parity vectors", () => {
  const a = new CandleAggregator("A", 60000),
    avg = new Average("SMA", 2);
  const bars = f.prices.map((price, i) =>
    a.push({ price, time: f.times[i], symbol: "A" }),
  );
  assert.deepEqual(bars.at(-1), f.bar);
  assert.deepEqual(
    f.prices.map((p) => avg.push(p) ?? null),
    f.sma2,
  );
  const s = new SeriesStore();
  s.setHistory([f.bar, { ...f.bar, time: 120000 }]);
  s.pushUpdate({ ...f.correction, time: 120000 });
  const r = analyze(s.latest(2), f.range, 60000);
  assert.equal(r.expected - r.count, f.missing);
  assert.equal(r.coverage, f.coverage);
  assert.ok(Math.abs(r.drawdown - f.drawdown) < 1e-9);
  const d = f.scale,
    x = new TimeScale({ from: d.min, to: d.max }, d.size),
    y = new PriceScale(d, d.size);
  assert.equal(x.map(d.value), d.x);
  assert.equal(y.map(d.value), d.y);
  assert.equal(x.invert(d.x), d.value);
  assert.equal(y.invert(d.y), d.value);
  assert.deepEqual(x.zoom(0.5, d.x), d.zoomHalf);
});
