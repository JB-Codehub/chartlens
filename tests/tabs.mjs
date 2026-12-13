import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHART_BROWSER || undefined,
});
try {
  const p = await b.newPage({ viewport: { width: 390, height: 780 } });
  p.setDefaultTimeout(10000);
  let connections = 0,
    total = 0;
  p.on("websocket", (ws) => {
    connections++;
    total++;
    ws.on("close", () => connections--);
  });
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto(process.env.DEMO_URL || "http://localhost:4173/demo/index.html");
  await p
    .locator("#chart")
    .getByLabel("Source", { exact: true })
    .selectOption("Demo WS");
  await p.click("#portfolio-tab");
  await p.waitForFunction(() =>
    document.querySelector("#balance").textContent.includes("$"),
  );
  const start = await p.locator("#balance").innerText();
  await p.waitForFunction(
    (a) => document.querySelector("#balance").textContent !== a,
    start,
  );
  console.log(
    "Updated balance",
    start,
    await p.locator("#balance").innerText(),
    connections,
    total,
  );
  const before = total;
  const stats = await p.evaluate(async () => {
    const times = [],
      overflow = new Set();
    const frame = () =>
      new Promise((resolve) => requestAnimationFrame(resolve));
    for (let i = 0; i < 40; i++) {
      const id = ["activity", "correlation", "compare", "portfolio"][i % 4];
      await frame();
      const t = performance.now();
      document.getElementById(id + "-tab").click();
      await frame();
      const panel = document.getElementById(id);
      if (
        !panel.offsetWidth ||
        document.documentElement.scrollWidth > innerWidth
      )
        overflow.add(id);
      times.push(performance.now() - t);
    }
    return { ms: times.sort((a, b) => a - b), overflow: [...overflow] };
  });
  console.log(
    "40 warm switches to next frame P50/P95/max (ms)",
    stats.ms[19],
    stats.ms[37],
    stats.ms[39],
    "new connections",
    total - before,
    "overflow",
    stats.overflow,
  );
  assert.deepEqual(stats.overflow, []);
  assert.equal(total, before);
  await p.click("#chart-tab");
  await p.waitForTimeout(500);
  console.log("Price sockets", connections);
  assert.equal(connections, 1);
} finally {
  await b.close();
}
