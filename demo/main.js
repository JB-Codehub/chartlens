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
  display(current());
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

const tabs = [...document.querySelectorAll("nav [role=tab]")];
const ids = tabs.map((t) => t.id.slice(0, -4));
function current() {
  const id = location.hash.slice(1);
  return ids.includes(id)
    ? id
    : ["gallery", "markets"].includes(id)
      ? "compare"
      : "chart";
}
function display(id) {
  for (const [i, tab] of tabs.entries()) {
    const selected = ids[i] === id;
    tab.tabIndex = selected ? 0 : -1;
    tab.setAttribute("aria-selected", String(selected));
    el(tab.getAttribute("aria-controls")).hidden = !selected;
  }
  el("window").hidden = id === "correlation";
  chart?.setRenderingEnabled(id === "chart");
  cards?.display(id === "chart" ? null : id);
}
function openView(id) {
  if (!chart) create();
  history.replaceState(null, "", "#" + id);
  display(id);
  el(id + "-tab").focus({ preventScroll: true });
  scrollTo(0, 0);
}
tabs.forEach((tab, i) => (tab.onclick = () => openView(ids[i])));
document.querySelector("nav").onkeydown = (e) => {
  const i = tabs.indexOf(e.target),
    n = tabs.length;
  const next = {
    ArrowLeft: (i + n - 1) % n,
    ArrowRight: (i + 1) % n,
    Home: 0,
    End: n - 1,
  }[e.key];
  if (next === undefined) return;
  e.preventDefault();
  openView(ids[next]);
};
el("picker").onclick = () => {
  el("views").hidden = !el("views").hidden;
  el("picker").setAttribute("aria-expanded", String(!el("views").hidden));
  if (!el("views").hidden) el("views").scrollIntoView({ block: "nearest" });
};
for (const b of document.querySelectorAll("[data-kind]"))
  b.onclick = () => {
    if (!chart) create();
    chart.setSeries({ type: b.dataset.kind });
    el("picker").click();
    openView("chart");
  };
window.addEventListener("hashchange", () => display(current()));
window.addEventListener("pagehide", destroy);
window.addEventListener("pageshow", (e) => {
  if (e.persisted) create();
});
create();
