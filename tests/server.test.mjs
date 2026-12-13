import { CandleAggregator } from "../dist/core/index.js";
import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { normalize, parameters } from "../server/provider.mjs";
import { stream } from "../server/stream.mjs";
test("REST UTC, deduplication, errors and parameter bounds", () => {
  const row = {
    datetime: "2024-01-01 00:01:00",
    open: "1",
    high: "2",
    low: "1",
    close: "2",
  };
  const a = normalize({
    values: [row, { ...row, datetime: "2024-01-01" }, row],
  });
  assert.equal(a.length, 2);
  assert.equal(a[0].time, 1704067200000);
  assert.throws(() => normalize({ status: "error", code: 401 }), /credentials/);
  assert.throws(() => normalize({ status: "error", code: 429 }), /Quota/);
  assert.throws(() => parameters(new URLSearchParams("limit=5001")));
  assert.throws(() => normalize({ values: [{ ...row, low: "3" }] }));
});
test("shared subscriptions, heartbeat, disconnect and rejection", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  let socket,
    sent = [],
    messages = [];
  const sub = stream(
    "fake",
    () =>
      (socket = Object.assign(new EventEmitter(), {
        readyState: 1,
        send: (x) => sent.push(JSON.parse(x).action),
        close() {},
      })),
  );
  const symbol = "BTC/USD",
    stop = sub(symbol, (m) => messages.push(m));
  socket.emit("open");
  const stop2 = sub(symbol, () => {});
  socket.emit(
    "message",
    JSON.stringify({ event: "subscribe-status", success: [{ symbol }] }),
  );
  socket.emit(
    "message",
    JSON.stringify({
      event: "price",
      symbol,
      timestamp: 10,
      price: 20,
      day_volume: 100,
    }),
  );
  assert.ok(Number.isFinite(messages[1].serverAt));
  assert.deepEqual(messages[1], {
    symbol,
    time: 10000,
    price: 20,
    serverAt: messages[1].serverAt,
    eventId: "quote-1",
  });
  for (const price of [20, 21, 20])
    socket.emit(
      "message",
      JSON.stringify({ event: "price", symbol, timestamp: 10, price }),
    );
  const agg = new CandleAggregator(symbol, 60000);
  const closes = messages.slice(1).map((e) => agg.push(e)?.close);
  assert.deepEqual(closes, [20, undefined, 21, 20]);
  assert.equal(agg.duplicate, 1);
  assert.equal(sub.stats().subscriptions, 1);
  t.mock.timers.tick(10000);
  stop2();
  socket.emit("close");
  t.mock.timers.tick(2000);
  socket.emit("open");
  socket.emit(
    "message",
    JSON.stringify({ event: "subscribe-status", fails: [{ symbol }] }),
  );
  assert.ok(messages.at(-1).error);
  stop();
  assert.deepEqual(sent, [
    "subscribe",
    "heartbeat",
    "subscribe",
    "unsubscribe",
  ]);
});
