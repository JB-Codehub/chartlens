import { createChart, proxyFeed } from "../dist/index.js";
import { socketFeed } from "../dist/feeds/feed.js";
import { simulation } from "./simulation.js";
import { sharedFeed } from "../dist/feeds/shared.js";
const el = (id) => document.getElementById(id),
  sim = simulation();
const config = await fetch("/api/health").then((r) => r.json());
const symbols =
  config.symbols ?? (await fetch("/api/symbols").then((r) => r.json()));
const simulated = Object.assign(sharedFeed(sim), { clock: sim.clock });
import { markets } from "./markets.js";
const stream = socketFeed("/ws/demo", simulation(true).history);
const feeds = config.hosted
  ? { "Demo WS": stream, Simulated: simulated }
  : { Simulated: simulated, Live: proxyFeed(), "Demo WS": stream };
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
  display(location.hash === "#gallery" || location.hash === "#markets");
  function faults() {
    const enabled = chart.diagnostics().source === "Simulated";
    for (const b of document.querySelectorAll(
      "#disconnect,#connect,#faults button",
    ))
      b.disabled = !enabled;
  }
  chart.subscribe("connectionChanged", faults);
  faults();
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
function display(gallery) {
  for (const [id, selected] of [
    ["chart-tab", !gallery],
    ["gallery-tab", gallery],
  ]) {
    const tab = el(id);
    tab.tabIndex = selected ? 0 : -1;
    tab.setAttribute("aria-selected", String(selected));
  }
  el("workspace").hidden = gallery;
  el("gallery").hidden = !gallery;
  chart?.setRenderingEnabled(!gallery);
  cards?.display(gallery);
}
function openView(gallery) {
  if (!chart) create();
  history.replaceState(null, "", gallery ? "#gallery" : "#chart");
  display(gallery);
  scrollTo(0, 0);
}
el("chart-tab").onclick = () => openView(false);
el("gallery-tab").onclick = () => openView(true);
document.querySelector('a[href="#gallery"]').onclick = (e) => {
  e.preventDefault();
  openView(true);
  el("gallery-tab").focus();
};
document.querySelector("nav").onkeydown = (e) => {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
  e.preventDefault();
  const gallery = e.key === "End" || (e.key !== "Home" && el("gallery").hidden);
  openView(gallery);
  el(gallery ? "gallery-tab" : "chart-tab").focus();
};
for (const b of document.querySelectorAll("[data-kind]"))
  b.onclick = () => {
    if (!chart) create();
    chart.setSeries({ type: b.dataset.kind });
    openView(false);
    el("chart-tab").focus();
  };
window.addEventListener("hashchange", () =>
  display(location.hash === "#gallery"),
);
window.addEventListener("pagehide", destroy);
window.addEventListener("pageshow", (e) => {
  if (e.persisted) create();
});
create();
