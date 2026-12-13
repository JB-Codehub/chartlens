import test from "node:test";
import assert from "node:assert/strict";
import { Average, events, analyze, swings } from "../dist/core/index.js";
const rows = [10, 12, 9, 15, 18].map((close, time) => ({
  time,
  open: 10,
  high: Math.max(10, close),
  low: Math.min(10, close),
  close,
}));
test("drawdown, spread, unknown volume and gaps", () => {
  const a = analyze(rows, { from: 0, to: 5 }, 1);
  assert.equal(a.drawdown, 25);
  assert.equal(a.spread, 9);
  assert.equal(a.coverage, 5 / 6);
  assert.equal(a.volume, undefined);
  assert.equal(swings(rows).support, 9);
});
test("warmup and repeatable active preview", () => {
  for (const name of ["SMA", "EMA"]) {
    const avg = new Average(name, 3);
    assert.equal(avg.push(1), undefined);
    avg.push(2);
    assert.equal(avg.preview(3), 2);
    assert.equal(avg.push(3), 2);
    assert.equal(avg.preview(6), name === "SMA" ? 11 / 3 : 4);
  }
});
test("breakout excludes current bar, crossing and cooldown", () => {
  const a = events(
    rows,
    { window: 2, breakouts: true, cooldownMs: 3 },
    [11],
    1,
  );
  assert.deepEqual(
    a.filter((e) => e.name === "Breakout").map((e) => e.time),
    [3],
  );
  assert.equal(a.filter((e) => e.name === "Above 11").length, 1);
  assert.throws(() => events(rows, { window: -1 }, [], 1));
});
