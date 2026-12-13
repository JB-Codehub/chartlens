import { createChart, proxyFeed } from "../dist/index.js";
import { simulation } from "./simulation.js";
import { sharedFeed } from "../dist/feeds/shared.js";
const el = (id) => document.getElementById(id),
  sim = simulation();
const config = await fetch("/api/health").then((r) => r.json());
const symbols =
  config.symbols ?? (await fetch("/api/symbols").then((r) => r.json()));
const simulated = Object.assign(sharedFeed(sim), { clock: sim.clock });
import { markets } from "./markets.js";
const feeds = config.hosted
  ? { Simulated: simulated }
  : { Simulated: simulated, Live: proxyFeed() };
import { diagnostics } from "./diagnostics.js";
let chart, closeDiagnostics, cards;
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
  cards = markets(chart, feeds);
  closeDiagnostics = diagnostics(chart, feeds, cards, config.hosted);
}
function destroy() {
  closeDiagnostics?.();
  closeDiagnostics = undefined;
  cards?.dispose();
  cards = undefined;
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
  el("faults").append(button);
}
window.addEventListener("pagehide", destroy);
window.addEventListener("pageshow", (e) => {
  if (e.persisted) create();
});
create();
