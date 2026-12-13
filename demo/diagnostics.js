import { createChart } from "../dist/index.js";
const labels = {
  history: "History request",
  providerLagEstimate: "Provider → server *",
  server: "Server processing",
  networkEstimate: "Network + delivery *",
  aggregation: "Aggregation",
  browserProcessing: "Processing",
  receiveToProcessed: "Receipt → processed",
  averages: "Moving averages",
  indicator: "Indicator sample",
  plotAnalytics: "Plot analysis",
  comparison: "Market analysis",
  schedule: "Render wait",
  priceCanvas: "Price canvas",
  overlayCanvas: "Overlay canvas",
  draw: "Chart frame",
  receiveToDraw: "Receipt → draw",
  providerToDrawEstimate: "Provider → draw *",
};
const get = (id) => document.getElementById(id);
const write = (el, v) => {
  if (el.textContent !== String(v)) el.textContent = v;
};
export function diagnostics(chart, feeds, markets, hosted) {
  const panel = document.querySelector("details"),
    raw = panel.querySelector("pre"),
    body = get("timings");
  const rows = new Map(),
    cells = new Map();
  let latency,
    timer,
    observer,
    long = 0,
    server,
    request,
    source,
    last,
    previous,
    latestFps;
  const stats = get("counters");
  function counter(label, value) {
    let cell = cells.get(label);
    if (!cell) {
      const pair = document.createElement("div"),
        title = document.createElement("dt");
      title.textContent = label;
      cell = document.createElement("dd");
      pair.append(title, cell);
      stats.append(pair);
      cells.set(label, cell);
    }
    write(cell, value ?? "—");
  }
  for (const [key, title] of Object.entries(labels)) {
    const row = body.insertRow();
    row.insertCell().textContent = title;
    rows.set(
      key,
      Array.from({ length: 5 }, () => row.insertCell()),
    );
  }
  if (
    globalThis.PerformanceObserver?.supportedEntryTypes.includes("longtask")
  ) {
    observer = new PerformanceObserver(
      (list) => (long += list.getEntries().length),
    );
    observer.observe({ type: "longtask", buffered: true });
  }
  async function poll() {
    if (hosted || request) return;
    const controller = (request = new AbortController());
    try {
      const r = await fetch("/api/performance", { signal: controller.signal });
      if (r.ok && !controller.signal.aborted) server = await r.json();
    } catch {
      server = undefined;
    } finally {
      if (request === controller) request = undefined;
    }
  }
  function update() {
    if (!panel.open) return;
    const d = chart.diagnostics(true),
      m = d.performance,
      market = markets.summary();
    const id = [d.source, d.symbol, d.period].join("/");
    if (id !== source) {
      source = id;
      last = undefined;
      previous = undefined;
      latestFps = undefined;
      latency?.setHistory([]);
    }
    const ms = { ...m.ms, comparison: market.comparisonMs };
    for (const [key, row] of rows) {
      const q = ms[key];
      row.forEach((cell, i) =>
        write(cell, q?.[["n", "p50", "p95", "p99", "max"][i]] ?? "—"),
      );
    }
    const rates = feeds[d.source].rates();
    write(
      get("rate"),
      Object.entries(rates)
        .map(([s, n]) => s + "  " + n + "/s")
        .join("    ") || "No active stream",
    );
    if (m.interactionFps) latestFps = m.interactionFps;
    counter("Processed / s", m.processedPerSec);
    counter(
      "Queue · chart / cards",
      (d.queueDepth ?? 0) +
        " / " +
        Object.values(market.queues).reduce((a, b) => a + b, 0),
    );
    counter("Frames · main / total", d.paints + " / " + d.allFrames);
    counter("Last interaction FPS", latestFps);
    counter("Long tasks ≥ 50 ms", observer ? long : null);
    counter("Duplicates / late", (d.duplicates ?? 0) + " / " + (d.late ?? 0));
    counter(
      "Reconnects / overflows",
      (d.reconnects ?? 0) + " / " + (d.overflow ?? 0),
    );
    counter(
      "WS · upstream / clients",
      server
        ? server.upstream + " / " + server.downstream
        : hosted
          ? "0 / " + (d.source === "Demo WS" ? Object.keys(rates).length : 0)
          : "—",
    );
    counter(
      "WS queued bytes ↑ / ↓",
      server
        ? server.upstreamBufferedBytes + " / " + server.downstreamBufferedBytes
        : "—",
    );
    counter("Slow clients closed", hosted ? null : server?.slowConsumers);
    counter("Last received · ms", m.receivedAgeMs);
    counter("Last processed · ms", m.processedAgeMs);
    counter("Last rendered · ms", m.renderedAgeMs);
    counter(
      "Heap · MiB",
      performance.memory
        ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1)
        : null,
    );
    counter(
      "Clock offset / RTT · ms",
      m.clockRttMs == null
        ? null
        : m.clockOffsetMs.toFixed(1) + " / " + m.clockRttMs.toFixed(1),
    );
    if (m.lastEventMs != null && last !== m.trace.lastDraw) {
      const time =
          Math.floor((performance.timeOrigin + m.trace.lastDraw) / 1000) * 1000,
        v = +m.lastEventMs.toFixed(2);
      last = m.trace.lastDraw;
      if (previous !== time) {
        latency.pushUpdate({ time, open: v, high: v, low: v, close: v });
        previous = time;
      }
    }
    write(raw, JSON.stringify({ ...d, ...market, rates, server }, null, 2));
  }
  function toggle() {
    clearInterval(timer);
    request?.abort();
    request = undefined;
    if (!panel.open) {
      latency?.destroy();
      latency = undefined;
      last = previous = undefined;
      return;
    }
    latency ??= createChart(get("latency"), {
      intervalMs: 1000,
      capacity: 120,
      visibleBars: 60,
    });
    latency.setSeries({ type: "line" });
    poll();
    update();
    let n = 0;
    timer = setInterval(() => {
      if (++n % 4 === 0) poll();
      update();
    }, 500);
  }
  panel.addEventListener("toggle", toggle);
  toggle();
  return () => {
    panel.removeEventListener("toggle", toggle);
    clearInterval(timer);
    observer?.disconnect();
    request?.abort();
    latency?.destroy();
    body.replaceChildren();
    stats.replaceChildren();
    raw.textContent = "";
    get("rate").textContent = "";
  };
}
