import {
  SeriesStore,
  minuteWindow,
  indexed,
  returnCorrelation,
  bucket,
} from "../dist/core/index.js";
import { synchronize } from "../dist/feeds/feed.js";
import { plot } from "./performance.js";
const colors = ["#ffbf63", "#86b6ff", "#52e1c2"];
const names = ["BTC", "ETH", "SOL"];
const get = (id) => document.getElementById(id);
const utc = (t) => new Date(t).toISOString().slice(11, 16) + " UTC";
const change = (v) =>
  v == null ? "—" : (v >= 100 ? "+" : "") + (v - 100).toFixed(2) + "%";
function tint(button, value) {
  button.style.background =
    value == null
      ? "#18253a"
      : "rgba(" +
        (value >= 0 ? "24,174,143" : "223,83,106") +
        "," +
        (0.12 + 0.52 * Math.min(1, Math.abs(value))) +
        ")";
}
function add(parent, tag, label, click) {
  const el = document.createElement(tag);
  el.textContent = label;
  if (click) el.onclick = click;
  get(parent).append(el);
  return el;
}
export function markets(chart, feeds) {
  const canvas = get("comparison").querySelector("canvas"),
    period = get("window");
  const stores = names.map(() => new SeriesStore(310));
  let active,
    sessions = [],
    selected = new Set([0, 1, 2]),
    frame,
    slot,
    states = [];
  for (const id of ["legend", "matrix", "activity"]) get(id).replaceChildren();
  function schedule() {
    frame ??= requestAnimationFrame(draw);
  }
  const legend = names.map((name, i) => {
    const b = add("legend", "button", name, () => {
      if (!selected.delete(i) || !selected.size) selected.add(i);
      schedule();
    });
    b.style.setProperty("--ink", colors[i]);
    return b;
  });
  const tiles = names.map((name) => {
    const b = add("activity", "button", name + "/USD", () => {
      chart.setSymbol(name + "/USD");
      get("chart").scrollIntoView({ block: "center" });
    });
    b.append(document.createElement("strong"));
    return b;
  });
  for (const label of ["", ...names]) add("matrix", "span", label);
  const cells = names.map((name, i) => {
    add("matrix", "span", name);
    return names.map((other, j) => {
      const b = add("matrix", "button", "—", () => {
        selected = new Set([i, j]);
        schedule();
        if (innerWidth <= 1000)
          get("comparison").scrollIntoView({ block: "center" });
      });
      b.setAttribute("aria-label", "Compare " + name + " and " + other);
      b.disabled = i === j;
      return b;
    });
  });
  function draw() {
    frame = undefined;
    if (!active) return;
    const end = bucket(feeds[active].clock?.() ?? Date.now(), 60000),
      minutes = Number(period.value);
    const rows = stores.map((store, i) =>
      states[i] === "connected" ? store.latest(310) : [],
    );
    const series = rows.map((r) => indexed(minuteWindow(r, end, minutes)));
    const closed = rows.map((r) => minuteWindow(r, end - 60000, 60));
    const { symbol } = chart.diagnostics();
    get("stamp").textContent = active + " · " + utc(end);
    get("cursor").textContent = utc(
      end - (minutes - (slot ?? minutes)) * 60000,
    );
    get("notice").textContent = states
      .map((s, i) => (s === "connected" ? "" : names[i] + " · " + s))
      .filter(Boolean)
      .join("   ");
    plot(canvas, series, colors, selected, slot);
    let coverage;
    names.forEach((name, i) => {
      const v = series[i].at(-1);
      legend[i].setAttribute("aria-pressed", selected.has(i));
      legend[i].textContent = name + " " + change(series[i][slot ?? minutes]);
      tiles[i].lastChild.textContent = change(v);
      tiles[i].setAttribute("aria-current", symbol === name + "/USD");
      tiles[i].disabled = states[i] !== "connected";
      tiles[i].title =
        v == null
          ? "Waiting for both endpoint prices"
          : "Open " + name + "/USD";
      if (v == null && states[i] === "connected")
        tiles[i].lastChild.textContent = "Pending";
      tint(tiles[i], v == null ? null : v - 100);
      cells[i].forEach((b, j) => {
        const { value, count } = returnCorrelation(closed[i], closed[j]);
        const chosen =
          i !== j && selected.size === 2 && selected.has(i) && selected.has(j);
        if (chosen) coverage = count;
        b.setAttribute("aria-pressed", chosen);
        b.textContent = value == null ? "—" : value.toFixed(2);
        b.title = count + "/60 aligned returns · 30 required, with variation";
        tint(b, value);
      });
    });
    get("pairs").textContent =
      coverage == null
        ? "Select a pair to compare"
        : coverage + "/60 aligned returns · minimum 30";
  }
  function pointer(e) {
    slot = Math.round(
      +period.value *
        Math.max(
          0,
          Math.min(1, (e.offsetX - 4) / Math.max(1, canvas.clientWidth - 60)),
        ),
    );
    schedule();
  }
  canvas.onpointermove = canvas.onpointerdown = pointer;
  canvas.onpointerleave = period.onchange = () => {
    slot = undefined;
    schedule();
  };
  const clockTimer = setInterval(() => {
    if (active === "Live") schedule();
  }, 1000);
  const observer = new ResizeObserver(schedule);
  observer.observe(canvas);
  function stop() {
    sessions.forEach((s) => s.stop());
    sessions = [];
    stores.forEach((s) => s.clear());
    active = undefined;
  }
  function refresh() {
    const { source, connection } = chart.diagnostics();
    get("mode").textContent = /^Replay/.test(connection)
      ? connection
      : source === "Live"
        ? "Twelve Data · " + connection
        : "Simulated · 1 min / sec";
    const paused = connection === "paused" || /^Replay/.test(connection);
    get("markets").hidden = paused;
    if (paused) {
      stop();
      return;
    }
    if (active === source) {
      schedule();
      return;
    }
    stop();
    active = source;
    states = names.map(() => "loading");
    sessions = stores.map((store, i) =>
      synchronize(feeds[source], names[i] + "/USD", "1m", {
        status(s) {
          states[i] = s;
          schedule();
        },
        lookup(time) {
          const b = store.at(store.lower(time));
          return b?.time === time ? b : undefined;
        },
        snapshot(rows, recover) {
          if (recover) rows.forEach((b) => store.pushUpdate(b));
          else store.setHistory(rows);
          schedule();
        },
        update(b) {
          store.pushUpdate(b);
          schedule();
        },
      }),
    );
    schedule();
  }
  const off = chart.subscribe("connectionChanged", refresh);
  refresh();
  return () => {
    off();
    stop();
    clearInterval(clockTimer);
    observer.disconnect();
    cancelAnimationFrame(frame);
    canvas.onpointermove =
      canvas.onpointerdown =
      canvas.onpointerleave =
      period.onchange =
        null;
    get("markets").hidden = true;
    for (const id of ["legend", "matrix", "activity"])
      get(id).replaceChildren();
  };
}
