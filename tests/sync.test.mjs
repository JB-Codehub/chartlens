import { synchronize } from "../dist/feeds/feed.js";
import { test } from "node:test";
import assert from "node:assert/strict";
test("buffer, recovery, cancellation and stale response rejection", async () => {
  let tick,
    status,
    stopped = false,
    requests = [],
    updates = [],
    snapshots = [];
  const feed = {
    subscribe(s, t, c) {
      tick = t;
      status = c;
      return () => (stopped = true);
    },
    history(s, p, signal) {
      return new Promise((r) => requests.push({ signal, r }));
    },
  };
  let a = { time: 0, open: 4, high: 4, low: 4, close: 4 };
  const run = synchronize(feed, "A", "1m", {
    status() {},
    snapshot(rows, recover) {
      snapshots.push(recover);
    },
    lookup(t) {
      return t === 0 ? a : undefined;
    },
    update(b) {
      updates.push(b);
    },
  });
  status("connected");
  tick({ time: 5000, symbol: "A", price: 5 });
  requests[0].r([a]);
  await Promise.resolve();
  assert.equal(updates[0].open, 4);
  assert.equal(updates[0].close, 5);
  status("reconnecting");
  status("connected");
  tick({ time: 60001, symbol: "A", price: 3 });
  run.recover();
  assert.ok(requests[1].signal.aborted);
  requests[1].r([a]);
  requests[2].r([a]);
  await Promise.resolve();
  assert.deepEqual(snapshots, [false, true]);
  assert.equal(updates.at(-1).time, 60000);
  run.recover();
  run.stop();
  requests[3].r([a]);
  await Promise.resolve();
  assert.ok(stopped);
  assert.equal(snapshots.length, 2);
});
