import test from "node:test";
import assert from "node:assert/strict";
import {
  SeriesStore,
  TimeScale,
  PriceScale,
  CandleAggregator,
  aggregate,
  ticks,
} from "../dist/core/index.js";
test("late events, size, invalid and duplicate observations", () => {
  const a = new CandleAggregator("A", 60);
  const tick = (time, price) => a.push({ time, price, symbol: "A", size: 1 });
  tick(5, 8);
  tick(9, 7);
  assert.equal(tick(9, 7), undefined);
  assert.deepEqual(tick(2, 3), {
    open: 3,
    close: 7,
    low: 3,
    high: 8,
    time: 0,
    volume: 3,
  });
  assert.equal(tick(120, 3).time, 120);
  assert.equal(tick(2, NaN), undefined);
  assert.deepEqual([a.duplicate, a.late, a.rejected], [1, 1, 1]);
});
test("range and aggregation", () => {
  const s = new SeriesStore();
  for (const time of [0, 60, 120])
    s.pushUpdate({ time, open: 1, close: 2, low: 1, high: 2 });
  assert.equal(s.nearest(50).time, 60);
  assert.equal(aggregate(s.range({ from: 0, to: 60 }), 120).length, 1);
});
test("zoom, pan, inverse scales and ticks", () => {
  const x = new TimeScale({ from: 0, to: 100 }, 200);
  assert.equal(new TimeScale(x.zoom(0.4, 70), 200).invert(70), 35);
  assert.equal(x.pan(20).from, 10);
  for (const m of ["log", "percentage", "linear"]) {
    const y = new PriceScale({ min: 1, max: 8 }, 200, m);
    assert.ok(Math.abs(y.invert(y.map(3)) - 3) < 1e-9);
  }
  assert.throws(() => new PriceScale({ min: 0, max: 1 }, 10, "log"));
  assert.deepEqual(ticks(100, 50), [25, 75]);
});
