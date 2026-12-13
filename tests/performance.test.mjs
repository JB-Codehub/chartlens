import { test } from "node:test";
import assert from "node:assert/strict";
import { Samples, Pipeline, timing } from "../dist/feeds/metrics.js";
import { sharedFeed } from "../dist/feeds/shared.js";
import { synchronize } from "../dist/feeds/feed.js";
import { SeriesStore } from "../dist/core/index.js";
import { simulation } from "../demo/simulation.js";
test("recent samples use a bounded nearest-rank distribution", () => {
  const s = new Samples();
  assert.equal(s.summary(), null);
  for (let i = 1; i <= 512; i++) s.add(i);
  assert.deepEqual(s.summary(), {
    n: 256,
    p50: 384,
    p95: 500,
    p99: 510,
    max: 512,
  });
});
test("only a rendered event contributes to receipt latency", () => {
  const p = new Pipeline(),
    e = { time: 1000 };
  timing.set(e, { received: 10, serverAt: 2100, sentAt: 2101, serverMs: 1 });
  p.receive(e);
  p.process(10, 10, e);
  p.rendered(14, 16);
  p.rendered(30, 33);
  p.setRendering(false);
  p.process(40, 40, e);
  p.setRendering(true);
  p.rendered(60, 65);
  const stats = p.summary();
  assert.equal(stats.ms.receiveToDraw.n, 1);
  assert.equal(stats.ms.receiveToDraw.p50, 6);
  assert.equal(stats.ms.server.p50, 1);
  assert.equal(stats.ms.providerLagEstimate.max, 1100);
  assert.equal(stats.ms.networkEstimate, undefined);
});
test("one subscription per symbol, independent cancellation, isolated snapshots", async () => {
  let connects = 0,
    stops = 0,
    calls = 0,
    send,
    resolve,
    source;
  const shared = sharedFeed({
    subscribe(s, f, c) {
      connects++;
      send = f;
      c("connected");
      return () => stops++;
    },
    history(s, p, signal) {
      source = signal;
      calls++;
      return new Promise((r) => (resolve = r));
    },
  });
  const seen = [],
    states = [];
  const sub = () =>
    shared.subscribe(
      "A",
      (e) => seen.push(e),
      (s) => states.push(s),
    );
  const a = sub(),
    b = sub();
  send({ symbol: "A" });
  assert.equal(connects, 1);
  assert.equal(seen.length, 2);
  assert.deepEqual(states, ["connected", "connected"]);
  a();
  a();
  assert.equal(stops, 0);
  b();
  assert.equal(stops, 1);
  const abort = new AbortController();
  const req = (signal) => shared.history("A", "1m", signal);
  const first = req(abort.signal),
    second = req(new AbortController().signal),
    third = req(new AbortController().signal);
  abort.abort();
  await assert.rejects(first, /abort/i);
  assert.equal(source.aborted, false);
  assert.equal(calls, 1);
  resolve([{ close: 4 }]);
  (await second)[0].close = 8;
  assert.equal((await third)[0].close, 4);
});
test("gap counts follow corrections, inserts, eviction and replacement", () => {
  const s = new SeriesStore(3);
  const add = (t) =>
    s.pushUpdate({ time: t, open: 1, close: 1, high: 1, low: 1 });
  add(0);
  add(120);
  assert.equal(s.missing(60), 1);
  add(120);
  add(60);
  assert.equal(s.missing(60), 0);
  add(300);
  assert.equal(s.missing(60), 2);
  add(360);
  add(420);
  assert.equal(s.missing(60), 0);
  s.clear();
  assert.equal(s.missing(60), 0);
});
test("overflow requests fresh history instead of applying a partial queue", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let tick;
  const requests = [],
    states = [];
  const session = synchronize(
    {
      history(s, p, signal, end, n, fresh) {
        requests.push({ signal, fresh });
        return new Promise(() => {});
      },
      subscribe(s, f) {
        tick = f;
        return () => {};
      },
    },
    "A",
    "1m",
    { status: (s) => states.push(s) },
  );
  for (let i = 0; i < 2050; i++) tick({ symbol: "A", time: i, price: 1 });
  assert.ok(requests[0].signal.aborted);
  assert.equal(session.stats().queueDepth, 2);
  assert.match(states.at(-1), /overflow/);
  t.mock.timers.tick(250);
  assert.equal(requests[1].fresh, true);
  session.stop();
});
test("daily simulation matches minute extrema and close", async () => {
  const sim = simulation(),
    signal = new AbortController().signal;
  const day = (await sim.history("BTC/USD", "1D", signal, undefined, 1))[0];
  const mins = await sim.history(
    "BTC/USD",
    "1m",
    signal,
    undefined,
    1 + (sim.clock() - day.time) / 60000,
  );
  assert.deepEqual(day, {
    time: day.time,
    open: mins[0].open,
    close: mins.at(-1).close,
    high: Math.max(...mins.map((m) => m.high)),
    low: Math.min(...mins.map((m) => m.low)),
  });
});
