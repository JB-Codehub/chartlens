import { IndicatorState } from "../dist/core/index.js";
import assert from "node:assert/strict";
import test from "node:test";
const bar = (close, volume) => ({
  time: 0,
  open: close,
  high: close + 1,
  low: close - 1,
  close,
  volume,
});
test("Wilder averages, warmup and uncommitted previews", () => {
  const r = new IndicatorState("RSI", 2),
    a = new IndicatorState("ATR", 2);
  r.sample(bar(1));
  assert.equal(r.sample(bar(2)), undefined);
  assert.equal(r.sample(bar(3), false).value, 100);
  assert.equal(r.sample(bar(1)).value, 50);
  a.sample(bar(1));
  assert.equal(a.sample(bar(5)).value, 3.5);
});
test("MACD signal, Bollinger population sigma and missing interval volume", () => {
  const m = new IndicatorState("MACD"),
    b = new IndicatorState("Bollinger", 2),
    v = new IndicatorState("VWAP");
  for (let i = 1; i <= 33; i++) m.sample(bar(i));
  assert.deepEqual(m.sample(bar(34)), { value: 7, signal: 7 });
  b.sample(bar(1));
  assert.deepEqual(b.sample(bar(3)), { value: 2, upper: 4, lower: 0 });
  assert.equal(v.sample(bar(10, 1)).value, 10);
  assert.equal(v.sample(bar(20, 3)).value, 17.5);
  assert.equal(v.sample(bar(5)), undefined);
});
