import test from "node:test";
import assert from "node:assert/strict";
import {
  indexed,
  minuteWindow,
  returnCorrelation,
} from "../dist/core/index.js";
test("Index fixes a common base and leaves gaps in place", () => {
  const bars = [
    { time: 0, close: 50 },
    { time: 120000, close: 55 },
  ];
  assert.deepEqual(indexed(minuteWindow(bars, 120000, 2)), [100, null, 110]);
  assert.deepEqual(indexed(minuteWindow(bars, 120000, 3)), [
    null,
    null,
    null,
    null,
  ]);
});
test("Pearson uses adjacent aligned returns and rejects flat or short samples", () => {
  const a = [100, 110, 99, null, 100, 110],
    b = [100, 90, 99, 110, 100, 90];
  assert.equal(returnCorrelation(a, b).count, 3);
  assert.equal(returnCorrelation(a, b).value, null);
  assert.ok(returnCorrelation(a, b, 3).value < -0.999);
  assert.equal(returnCorrelation(a, a, 3).value, 1);
  assert.equal(
    returnCorrelation(
      a,
      b.map(() => 5),
      3,
    ).value,
    null,
  );
  assert.throws(() => returnCorrelation(a, []));
});
