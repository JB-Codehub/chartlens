import { chromium } from "playwright";
const browser = await chromium.launch({
  executablePath: process.env.CHART_BROWSER || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 840 },
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const metrics = async () =>
    Object.fromEntries(
      (await cdp.send("Performance.getMetrics")).metrics.map((m) => [
        m.name,
        m.value,
      ]),
    );
  const sockets = [],
    history = [];
  page.on("websocket", (s) =>
    sockets.push(new URL(s.url()).searchParams.get("symbol")),
  );
  page.on("response", (r) => {
    if (r.url().includes("/api/history"))
      history.push(new URL(r.url()).searchParams.get("symbol"));
  });
  page.on("pageerror", (e) => console.error(e.message));
  await page.addInitScript(() => {
    window.audit = { long: [], first: 0 };
    new PerformanceObserver((list) =>
      audit.long.push(...list.getEntries().map((e) => e.duration)),
    ).observe({ type: "longtask", buffered: true });
    function frame() {
      if (
        document
          .querySelector("#chart")
          ?.firstChild?.shadowRoot?.querySelector("strong")
          ?.textContent?.includes("USD")
      )
        audit.first = performance.now();
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  await page.goto(process.argv[2] || "http://localhost:4173/demo/index.html");
  await page.waitForFunction(() => audit.first);
  console.log(
    "load",
    await page.evaluate(() => ({
      first: audit.first,
      resources: performance.getEntriesByType("resource").length,
      ttfb: performance.getEntriesByType("navigation")[0].responseStart,
    })),
  );
  if (process.argv.includes("--live")) {
    await page.getByLabel("Source", { exact: true }).selectOption("Live");
    await page.click("summary");
    await page.waitForTimeout(12000);
    console.log({ sockets, history }, await page.locator("pre").textContent());
  } else {
    for (const target of [
      "#comparison canvas",
      "#chart main canvas:last-of-type",
    ]) {
      await page.click(
        target.startsWith("#comparison") ? "#gallery-tab" : "#chart-tab",
      );
      const el = page.locator(target);
      await el.scrollIntoViewIfNeeded();
      const before = await metrics();
      const durations = await el.evaluate(async (canvas) => {
        const delay = [],
          start = performance.now();
        let prev = start;
        for (let i = 0; i < 100; i++) {
          const r = canvas.getBoundingClientRect();
          canvas.dispatchEvent(
            new PointerEvent("pointermove", {
              clientX: r.x + 20 + (i * (r.width - 100)) / 100,
              clientY: r.y + 80,
              pointerType: "mouse",
              bubbles: true,
            }),
          );
          await new Promise(requestAnimationFrame);
          const now = performance.now();
          delay.push(now - prev);
          prev = now;
        }
        return delay.sort((a, b) => a - b);
      });
      const after = await metrics();
      console.log(target, {
        median: durations[49],
        p95: durations[94],
        p99: durations[98],
        max: durations[99],
        cpuMs: (after.TaskDuration - before.TaskDuration) * 1000,
        layouts: after.LayoutCount - before.LayoutCount,
      });
    }
    console.log(
      "daily history ms",
      await page.evaluate(async () => {
        const { simulation } = await import("/demo/simulation.js");
        const s = simulation(),
          result = [];
        for (let i = 0; i < 5; i++) {
          const t = performance.now();
          await s.history("BTC/USD", "1D", new AbortController().signal);
          result.push(performance.now() - t);
        }
        return result;
      }),
    );
    await page.waitForTimeout(250);
    console.log("long tasks ms", await page.evaluate(() => audit.long));
  }
} finally {
  await browser.close();
}
