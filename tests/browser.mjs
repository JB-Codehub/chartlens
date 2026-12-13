import { chromium } from "playwright";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
const port = 43179,
  url = "http://127.0.0.1:" + port;
const server = spawn(process.execPath, ["scripts/serve.mjs"], {
  env: {
    ...process.env,
    PORT: String(port),
    ...(process.argv.includes("--live") ? {} : { TWELVE_DATA_API_KEY: "" }),
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("exit", reject);
  });
  browser = await chromium.launch({
    executablePath: process.env.CHART_BROWSER || undefined,
  });
  const page = await browser.newPage({
    viewport: { width: 1200, height: 800 },
    hasTouch: true,
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  const chart = page.locator("#chart"),
    canvas = chart.locator("canvas").nth(1);
  await canvas.waitFor();
  const select = (label, value) =>
    chart.getByLabel(label, { exact: true }).selectOption(value);
  const click = (name) =>
    chart.getByRole("button", { name, exact: true }).click();
  assert.equal((await page.request.get(url + "/.env")).status(), 404);
  assert.equal(await chart.locator("output").textContent(), "connected");
  assert.equal(await page.locator("#markets").isVisible(), false);
  assert.equal(await page.getByRole("tab").count(), 5);
  for (const type of ["line", "area", "ohlc", "candlestick"]) {
    await page.click("#picker");
    await page.locator('[data-kind="' + type + '"]').click();
    assert.equal(
      await chart.getByLabel("Series", { exact: true }).inputValue(),
      type,
    );
  }
  await page.click("#activity-tab");
  await page.waitForFunction(
    () =>
      document.querySelectorAll("#activity strong").length === 3 &&
      [...document.querySelectorAll("#activity strong")].every((n) =>
        n.textContent.includes("%"),
      ),
  );
  await page.locator("#window").selectOption("30");
  await page.click("#correlation-tab");
  await page.getByRole("button", { name: "Compare BTC and ETH" }).click();
  await page.waitForFunction(
    () => document.querySelectorAll("#legend [aria-pressed=true]").length === 2,
  );
  await page.locator("#compare").waitFor();
  await page.locator("#legend button").last().click();

  await page.click("#portfolio-tab");
  await page.waitForFunction(() =>
    document.querySelector("#balance").textContent.includes("$"),
  );
  for (const i of await page.locator("#holdings input").all())
    await i.fill("0");
  await page.getByText("$0.00", { exact: true }).waitFor();
  await page.locator("#portfolio-tab").press("ArrowLeft");
  await page.locator("#activity button").last().click();
  assert.equal(
    await chart.getByLabel("Symbol", { exact: true }).inputValue(),
    "SOL/USD",
  );
  await select("Symbol", "BTC/USD");
  await select("Source", "Demo WS");
  await page.click("summary");
  await page.waitForFunction(
    () =>
      JSON.parse(document.querySelector("pre").textContent || "{}").performance
        ?.ms?.server?.n >= 2,
  );
  await page.click("summary");
  await select("Source", "Simulated");
  if (process.argv.includes("--live")) {
    await select("Source", "Live");
    await page.waitForFunction(
      () =>
        document
          .querySelector("#chart")
          .firstChild.shadowRoot.querySelector("output").textContent ===
        "connected",
      null,
      { timeout: 25000 },
    );
    await page.click("summary");
    await page.waitForFunction(
      () =>
        JSON.parse(document.querySelector("pre").textContent || "{}")
          .processed > 0,
      null,
      { timeout: 30000 },
    );
    console.log("Live chart processed quote and loaded history");
    await page.click("summary");
    await select("Source", "Simulated");
  }
  const initial = await chart.locator("strong").textContent();
  await page.waitForTimeout(1200);
  assert.notEqual(await chart.locator("strong").textContent(), initial);
  if (process.argv.includes("--preview"))
    await page.screenshot({ path: "desktop-preview.png" });
  await click("Zoom in");
  await click("Zoom out");
  await canvas.hover({ position: { x: 200, y: 150 } });
  await page.mouse.wheel(0, 120);
  await page.mouse.down();
  await page.mouse.move(350, 250, { steps: 5 });
  await page.mouse.up();
  await canvas.press("End");
  await select("Symbol", "ETH/USD");
  await select("Timeframe", "5m");
  await select("Series", "line");
  await canvas.click({ button: "right", position: { x: 200, y: 150 } });
  await click("Close");
  await click("Studies and analysis");
  await click("EMA 20");
  await click("Studies and analysis");
  await click("RSI");
  await click("Studies and analysis");
  await click("Bollinger");
  await click("Data integrity");
  await click("Close");
  await select("Tool", "trend");
  const rect = await canvas.boundingBox();
  const drag = async (x, y, u, v) => {
    await page.mouse.move(rect.x + x, rect.y + y);
    await page.mouse.down();
    await page.mouse.move(rect.x + u, rect.y + v, { steps: 4 });
    await page.mouse.up();
  };
  await drag(100, 80, 220, 110);
  await canvas.press("Control+z");
  await canvas.press("Control+Shift+z");
  await drag(rect.width - 20, 100, rect.width - 20, 130);
  await click("Analyze range");
  await drag(150, 130, 240, 175);
  assert.match(await chart.locator("aside").textContent(), /coverage/);
  await click("Inspect one minute");
  await chart.locator("aside canvas").first().waitFor();
  await click("Close");
  await click("Go to UTC date");
  await click("Jump");
  await page.click("summary");
  await page.getByRole("button", { name: "Duplicate", exact: true }).click();
  await page.waitForFunction(
    () =>
      JSON.parse(document.querySelector("pre").textContent || "{}").duplicates >
      0,
  );
  await page.locator("#latency canvas").first().waitFor();
  assert.match(await page.locator("#timings").textContent(), /Receipt → draw/);
  assert.match(
    await page.locator("#rate").textContent(),
    /^ETH\/USD\s+[\d.]+\/s$/,
  );
  await page.click("#disconnect");
  assert.equal(await chart.locator("output").textContent(), "reconnecting");
  await page.click("#connect");
  await page.waitForFunction(
    () =>
      document
        .querySelector("#chart")
        .firstChild.shadowRoot.querySelector("output").textContent ===
      "connected",
  );
  await click("Replay history");
  assert.equal(await page.locator("#markets").isVisible(), false);
  await click("Step replay");
  await click("End replay");
  if (process.argv.includes("--bench"))
    await (await import("./bench.mjs")).benchmark(page, browser.version());
  await page.setViewportSize({ width: 390, height: 750 });
  if (process.argv.includes("--preview"))
    await page.screenshot({ path: "mobile-preview.png" });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await canvas.tap({ position: { x: 100, y: 100 } });
  const touch = await page.context().newCDPSession(page);
  const box = await canvas.boundingBox();
  const gesture = async (type, xs) =>
    touch.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: xs.map((x, id) => ({ x: x + box.x, y: box.y + 100, id })),
    });
  await gesture("touchStart", [60, 170]);
  await gesture("touchMove", [40, 190]);
  await gesture("touchEnd", []);
  await click("Fullscreen");
  await page.waitForFunction(() => !!document.fullscreenElement);
  await page.evaluate(() => document.exitFullscreen());
  if (!(await page.locator("details[open]").count()))
    await page.click("summary");
  await page.click("#destroy");
  assert.equal(await chart.locator("canvas").count(), 0);
  assert.equal(await page.locator("canvas").count(), 0);
  await page.click("#reset");
  await canvas.waitFor();
  await page.evaluate(async () => {
    const { createChart } = await import("/dist/index.js");
    const host = document.body.appendChild(document.createElement("div"));
    const a = createChart(host, { width: 320, height: 240 }),
      b = createChart(host, { width: 320, height: 240 });
    a.setHistory([{ time: 60000, open: 1, high: 1, low: 1, close: 1 }]);
    if (b.getVisibleData().length || a.getVisibleData().length !== 1)
      throw Error("isolation");
    a.destroy();
    a.destroy();
    b.resize(400, 200);
    b.destroy();
    if (host.childElementCount) throw Error("leak");
    host.remove();
  });
  await page.goto(url + "/examples/vanilla/index.html");
  await page.locator("canvas").first().waitFor();
  await page.goto(url + "/examples/embedded/index.html");
  await page.frameLocator("iframe").locator("canvas").first().waitFor();
  assert.deepEqual(errors, []);
  console.log("Browser checks passed", browser.version());
} finally {
  await browser?.close();
  server.kill();
}
