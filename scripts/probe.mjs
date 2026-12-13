import { loadEnvFile } from "node:process";
import { history, parameters } from "../server/provider.mjs";
import { stream } from "../server/stream.mjs";
try {
  loadEnvFile();
} catch {}
const key = process.env.TWELVE_DATA_API_KEY;
const p = parameters(new URLSearchParams());
const stop = stream(key)(p.symbol, (msg) => {
  console.log("WS", msg.state ?? msg.error ?? "normalized quote");
  if (msg.price || msg.error)
    queueMicrotask(() => {
      stop();
      clearTimeout(timeout);
    });
});
const timeout = setTimeout(() => {
  console.log("WS no quote in 20 seconds");
  stop();
}, 20000);
try {
  const a = await history(p, key, new AbortController().signal);
  console.log("REST", a.length, "bars", a[0].time < a.at(-1).time);
} catch (e) {
  console.log("REST", e.message);
}
