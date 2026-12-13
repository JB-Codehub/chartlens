import { createChart, proxyFeed } from "../dist/index.js";
import { simulation } from "./simulation.js";
const el = (id) => document.getElementById(id),
  sim = simulation();
const symbols = await fetch("/api/symbols").then((r) => r.json());
const config = await fetch("/api/health").then((r) => r.json());
import { markets } from "./markets.js";
const feeds = config.hosted
  ? { Simulated: sim }
  : { Simulated: sim, Live: proxyFeed() };
let chart, timer, closeMarkets;
function create() {
  if (chart) return;
  chart = createChart(el("chart"), {
    toolbar: true,
    visibleBars: 105,
    capacity: 100000,
    symbols,
    symbol: config.defaults?.symbol ?? symbols[0],
    feeds,
  });
  closeMarkets = markets(chart, feeds);
  timer = setInterval(() => {
    if (document.querySelector("details").open)
      document.querySelector("pre").textContent = JSON.stringify(
        chart.diagnostics(true),
        null,
        2,
      );
  }, 500);
}
function destroy() {
  clearInterval(timer);
  closeMarkets?.();
  closeMarkets = undefined;
  el("mode").textContent = "Chart closed";
  chart?.destroy();
  chart = null;
}
el("start").onclick = () => chart?.resume();
el("stop").onclick = () => chart?.pause();
el("destroy").onclick = destroy;
el("reset").onclick = create;
el("disconnect").onclick = () => sim.connect(false);
el("connect").onclick = () => sim.connect(true);
for (const [kind, label] of Object.entries({
  duplicate: "Duplicate",
  late: "Late tick",
  gap: "Skip minute",
  correction: "Revise high",
  speed: "Toggle 10×",
})) {
  const button = document.createElement("button");
  button.textContent = label;
  button.onclick = () => sim.inject(kind);
  document.querySelector("pre").before(button);
}
window.addEventListener("pagehide", destroy);
window.addEventListener("pageshow", (e) => {
  if (e.persisted) create();
});
create();
