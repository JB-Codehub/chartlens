import {
  SeriesStore,
  minuteWindow,
  indexed,
  returnCorrelation,
  bucket,
} from "../dist/core/index.js";
import { synchronize } from "../dist/feeds/feed.js";
import { plot } from "./performance.js";
import { Samples } from "../dist/feeds/metrics.js";
function text(el, value) {
  if (typeof el === "string") el = get(el);
  if (el.textContent !== value) el.textContent = value;
}
function attr(el, key, value) {
  if (el.getAttribute(key) !== String(value)) el.setAttribute(key, value);
}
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
  const canvas = document.createElement("canvas"),
    period = get("window");
  canvas.setAttribute("aria-label", "Normalized prices over time");
  get("legend").before(canvas);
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
      get("chart-tab").click();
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
  const analytics = new Samples();
  let series = [],
    matrix = [],
    lastMinute,
    windowSize,
    updated = 0,
    timer;
  let dirty = true,
    closedDirty = true;
  function changed(closed) {
    dirty = true;
    closedDirty ||= closed;
    const wait = 200 - (performance.now() - updated);
    if (wait <= 0) schedule();
    else
      timer ??= setTimeout(() => {
        timer = undefined;
        schedule();
      }, wait);
  }
  function draw() {
    frame = undefined;
    if (!active) return;
    const end = bucket(feeds[active].clock?.() ?? Date.now(), 60000),
      minutes = Number(period.value);
    const rollover = end !== lastMinute,
      windowChanged = minutes !== windowSize;
    const refresh =
      (dirty && (timer == null || performance.now() - updated >= 200)) ||
      windowChanged ||
      rollover;
    if (refresh) {
      const start = performance.now();
      const rows = stores.map((s, i) =>
        states[i] === "connected"
          ? s.range({ from: end - Math.max(61, minutes) * 60000, to: end })
          : [],
      );
      series = rows.map((r) => indexed(minuteWindow(r, end, minutes)));
      if (closedDirty || rollover) {
        const closed = rows.map((r) => minuteWindow(r, end - 60000, 60));
        matrix = names.map(() => []);
        for (let i = 0; i < names.length; i++)
          for (let j = i; j < names.length; j++)
            matrix[i][j] = matrix[j][i] = returnCorrelation(
              closed[i],
              closed[j],
            );
      }
      updated = performance.now();
      analytics.add(updated - start);
      lastMinute = end;
      windowSize = minutes;
      dirty = closedDirty = false;
    }
    // Finish geometry reads and canvas work before updating document text.
    plot(canvas, series, colors, selected, slot);
    const { symbol } = chart.diagnostics();
    text("stamp", active + " · " + utc(end));
    text("cursor", utc(end - (minutes - (slot ?? minutes)) * 60000));
    text(
      "notice",
      states
        .map((s, i) => (s === "connected" ? "" : names[i] + " · " + s))
        .filter(Boolean)
        .join("   "),
    );
    let coverage;
    names.forEach((name, i) => {
      const v = series[i].at(-1);
      attr(legend[i], "aria-pressed", selected.has(i));
      text(legend[i], name + " " + change(series[i][slot ?? minutes]));
      attr(tiles[i], "aria-current", symbol === name + "/USD");
      if (refresh) {
        text(
          tiles[i].lastChild,
          v == null && states[i] === "connected" ? "Pending" : change(v),
        );
        tiles[i].disabled = states[i] !== "connected";
        tiles[i].title =
          v == null
            ? "Waiting for both endpoint prices"
            : "Open " + name + "/USD";
        tint(tiles[i], v == null ? null : v - 100);
      }
      cells[i].forEach((b, j) => {
        const { value, count } = matrix[i][j];
        const chosen =
          i !== j && selected.size === 2 && selected.has(i) && selected.has(j);
        if (chosen) coverage = count;
        attr(b, "aria-pressed", chosen);
        if (refresh) {
          text(b, value == null ? "—" : value.toFixed(2));
          b.title = count + "/60 aligned returns · 30 required, with variation";
          tint(b, value);
        }
      });
    });
    text(
      "pairs",
      coverage == null
        ? "Select a pair to compare"
        : coverage + "/60 aligned returns · minimum 30",
    );
  }
  function pointer(e) {
    const previous = slot;
    slot = Math.round(
      +period.value *
        Math.max(
          0,
          Math.min(1, (e.offsetX - 4) / Math.max(1, canvas.clientWidth - 60)),
        ),
    );
    if (previous !== slot) schedule();
  }
  canvas.onpointermove = canvas.onpointerdown = pointer;
  canvas.onpointerleave = period.onchange = () => {
    slot = undefined;
    schedule();
  };
  const clockTimer = setInterval(() => {
    if (
      (active === "Live" || active === "Demo WS") &&
      bucket(Date.now(), 60000) !== lastMinute
    )
      changed(true);
  }, 1000);
  const observer = new ResizeObserver(schedule);
  observer.observe(canvas);
  function stop() {
    sessions.forEach((s) => s.stop());
    sessions = [];
    stores.forEach((s) => s.clear());
    active = undefined;
    dirty = closedDirty = true;
    clearTimeout(timer);
    timer = undefined;
  }
  let visible = false;
  function refresh() {
    const { source, connection } = chart.diagnostics();
    get("mode").textContent = /^Replay/.test(connection)
      ? connection
      : source === "Live"
        ? "Twelve Data · " + connection
        : source === "Demo WS"
          ? "Simulated · WebSocket"
          : "Simulated · 1 min / sec";
    const paused = connection === "paused" || /^Replay/.test(connection);
    get("markets").hidden = paused;
    if (!visible || paused) {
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
          clearTimeout(timer);
          timer = undefined;
          dirty = closedDirty = true;
          schedule();
        },
        lookup(time) {
          const b = store.at(store.lower(time));
          return b?.time === time ? b : undefined;
        },
        snapshot(rows, recover) {
          if (recover) rows.forEach((b) => store.pushUpdate(b));
          else store.setHistory(rows);
          dirty = closedDirty = true;
          schedule();
        },
        update(b) {
          store.pushUpdate(b);
          changed(b.time !== lastMinute);
        },
      }),
    );
    schedule();
  }
  const off = chart.subscribe("connectionChanged", refresh);
  refresh();
  function dispose() {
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
    canvas.width = canvas.height = 0;
    canvas.remove();
    get("markets").hidden = true;
    for (const id of ["legend", "matrix", "activity"])
      get(id).replaceChildren();
  }
  return {
    dispose,
    display(show) {
      visible = show;
      refresh();
    },
    summary: () => ({
      comparisonMs: analytics.summary(),
      queues: Object.fromEntries(
        sessions.map((s, i) => [names[i], s.stats().queueDepth]),
      ),
    }),
  };
}
