import { cpus, platform, release } from "node:os";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
export async function benchmark(page, version) {
  const recovery = await page.evaluate(async () => {
    const output = document
      .querySelector("#chart")
      .firstChild.shadowRoot.querySelector("output");
    document.querySelector("#disconnect").click();
    const start = performance.now();
    document.querySelector("#connect").click();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    if (output.textContent !== "connected")
      throw Error("Recovery did not finish");
    return performance.now() - start;
  });
  const results = await page.evaluate(async () => {
    const { createChart } = await import("/dist/index.js");
    const host = document.body.appendChild(document.createElement("div"));
    const frame = () =>
      new Promise((resolve) => requestAnimationFrame(resolve));
    const now = () => performance.now();
    const heap = () => Math.round(performance.memory.usedJSHeapSize / 1048576);
    const result = [];
    const bar = (i) => ({
      time: i * 60000,
      open: 100,
      high: 103,
      low: 97,
      close: 100 + Math.sin(i),
    });
    const build = () =>
      createChart(host, {
        width: 960,
        height: 480,
        capacity: 100000,
        visibleBars: 120,
      });
    for (const n of [1000, 10000, 100000]) {
      const data = Array.from({ length: n }, (_, i) => bar(i));
      const t = now(),
        chart = build();
      chart.setHistory(data);
      const init = now() - t;
      await frame();
      await frame();
      result.push({
        n,
        init,
        heapMiB: heap(),
        visible: chart.diagnostics().visible,
        draw: chart.diagnostics().duration,
      });
      chart.destroy();
    }
    const chart = build();
    chart.setHistory(Array.from({ length: 10000 }, (_, i) => bar(i)));
    await frame();
    await frame();
    const canvas = host.firstChild.shadowRoot.querySelectorAll("canvas")[1];
    const stats = {},
      pct = (a, p) => a.sort((a, b) => a - b)[Math.ceil(a.length * p) - 1];
    async function measure(label, fn, n = 45, wait = 0) {
      const draws = [],
        times = [],
        start = chart.diagnostics().paints;
      for (let i = 0; i < n; i++) {
        if (wait) await new Promise((r) => setTimeout(r, wait));
        const t = now();
        fn(i);
        await frame();
        times.push(now() - t);
        draws.push(chart.diagnostics().duration);
      }
      stats[label] = {
        p50: pct(times, 0.5),
        p95: pct(times, 0.95),
        draw95: pct(draws, 0.95),
        paints: chart.diagnostics().paints - start,
      };
    }
    await measure("pan", () => chart.panBy(-4));
    await measure("zoom", (i) => (i % 2 ? chart.zoomOut() : chart.zoomIn()));
    await measure("inspect", (i) =>
      canvas.dispatchEvent(
        new PointerEvent("pointermove", {
          clientX: canvas.getBoundingClientRect().left + 50 + i,
          clientY: canvas.getBoundingClientRect().top + 150,
        }),
      ),
    );
    await measure(
      "interval",
      (i) => chart.setTimeframe(i % 2 ? "1m" : "5m"),
      12,
    );
    chart.setTimeframe("1m");
    await measure("normal", (i) => chart.pushUpdate(bar(10000 + i)), 6, 985);
    let sent = 0;
    const start = now(),
      paints = chart.diagnostics().paints;
    await new Promise((resolve) => {
      const timer = setInterval(() => {
        chart.pushUpdate({ ...bar(10005), close: 100 + Math.sin(sent++) });
        if (sent >= 200) {
          clearInterval(timer);
          resolve();
        }
      }, 10);
    });
    const rate = (sent * 1000) / (now() - start),
      stressPaints = chart.diagnostics().paints - paints;
    const other = build();
    other.setHistory(chart.getVisibleData());
    await measure("two", () => {
      chart.panBy(-2);
      other.panBy(-2);
    });
    other.destroy();
    chart.destroy();
    const before = heap(),
      t = now();
    for (let i = 0; i < 100; i++) {
      const a = build();
      a.setHistory([bar(i)]);
      a.destroy();
    }
    const cycle = now() - t;
    await frame();
    const retained = host.childElementCount;
    host.remove();
    return {
      result,
      stats,
      rate,
      stressPaints,
      cycle,
      retained,
      before,
      after: heap(),
    };
  });
  const files = readdirSync("dist", { recursive: true }).filter((f) =>
    f.endsWith(".js"),
  );
  const size = (paths) =>
    gzipSync(Buffer.concat(paths.map((f) => readFileSync("dist/" + f)))).length;
  const round = (n) => n.toFixed(2);
  const text = [
    "# Measured performance",
    "",
    [
      platform(),
      release(),
      cpus()[0].model,
      "headless Chromium",
      version,
      process.version,
    ].join(" · "),
    "",
    "Static 960 × 480 CSS pixels, 120 requested bars, toolbar off. One cold sample per size. Initialization includes createChart and setHistory before scheduled drawing. Heap is page-wide and approximate.",
    "",
    "Bars | Visible | Init ms | Last draw ms | Heap MiB",
    "---|---|---|---|---",
    ...results.result.map((r) =>
      [r.n, r.visible, round(r.init), round(r.draw), r.heapMiB].join(" | "),
    ),
    "",
    "10k retained bars. Milliseconds from JS action through the next animation callback after the chart callback. This approximates scheduling and drawing, excluding physical presentation. 45 foreground samples per action except 12 static interval changes and six 1 Hz updates. Two instances share a page. Main paints exclude overlay-only draws.",
    "",
    "Action | p50 ms | p95 ms | JS draw p95 ms | Main paints",
    "---|---|---|---|---",
    ...Object.entries(results.stats).map(([k, v]) =>
      [k, round(v.p50), round(v.p95), round(v.draw95), v.paints].join(" | "),
    ),
    "",
    "200 snapshot replacements at a requested 100 Hz achieved " +
      round(results.rate) +
      " updates/s and " +
      results.stressPaints +
      " main paints.",
    "100 create/destroy cycles took " +
      round(results.cycle) +
      " ms with " +
      results.retained +
      " chart roots remaining. Page heap moved from " +
      results.before +
      " to " +
      results.after +
      " MiB without forced GC. This does not prove absence of leaks.",
    "Concatenated unminified ESM gzip estimate in bytes, excluding declarations and server code. Core " +
      size(files.filter((f) => f.startsWith("core"))) +
      ", all modules " +
      size(files) +
      ".",
    "Simulated reconnect and overlap to next animation callback took " +
      round(recovery) +
      " ms (one local run, no provider network).",
    "Run npm run benchmark after installing Chromium. No device FPS guarantee or competitor comparison.",
  ].join("\n");
  writeFileSync("docs/BENCHMARKS.md", text + "\n");
  console.log(text);
}
