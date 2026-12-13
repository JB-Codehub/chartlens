import { test } from "node:test";
import assert from "node:assert/strict";
import { SeriesStore, linearScale, priceDomain } from "../dist/core/index.js";
const bar = (time, close = 10) => ({
  time,
  open: 10,
  high: Math.max(10, close),
  low: Math.min(10, close),
  close,
});
test("history sorted, duplicates replaced and inputs copied", () => {
  const s = new SeriesStore();
  const a = bar(2);
  s.setHistory([a, bar(1), bar(2, 12)]);
  a.close = 99;
  assert.deepEqual(s.latest(2), [bar(1), bar(2, 12)]);
});
test("upsert handles complete snapshots arriving out of order", () => {
  const s = new SeriesStore();
  s.setHistory([bar(1), bar(3)]);
  s.pushUpdate(bar(2));
  s.pushUpdate(bar(3, 11));
  s.pushUpdate(bar(3, 11));
  assert.deepEqual(s.latest(10), [bar(1), bar(2), bar(3, 11)]);
});
test("capacity and returned data isolation", () => {
  const s = new SeriesStore(2);
  s.setHistory([bar(1), bar(2)]);
  s.pushUpdate(bar(3));
  const result = s.latest(2);
  result[0].close = 999;
  assert.deepEqual(s.latest(2), [bar(2), bar(3)]);
  assert.deepEqual(s.latest(0), []);
  s.clear();
  assert.deepEqual(s.latest(2), []);
});
test("invalid bar rejected without replacing existing history", () => {
  const s = new SeriesStore();
  s.setHistory([bar(1)]);
  assert.throws(() => s.setHistory([{ ...bar(2), high: 0 }]));
  assert.deepEqual(s.latest(2), [bar(1)]);
});
test("scale maps endpoints and inverted vertical axis", () => {
  const y = linearScale({ min: 10, max: 20 }, 300, 0);
  assert.equal(y(10), 300);
  assert.equal(y(20), 0);
  assert.equal(y(15), 150);
});
test("empty and flat data have valid price domains", () => {
  assert.deepEqual(priceDomain([]), { min: 0, max: 1 });
  const d = priceDomain([bar(1)]);
  assert.ok(d.min < 10 && d.max > 10);
});
