// Monotonic local durations. Wall times only cross a process boundary.
export class Samples {
  private values: number[] = [];
  private cursor = 0;
  add(v: number) {
    if (!Number.isFinite(v)) return;
    if (this.values.length < 256) this.values.push(v);
    else {
      this.values[this.cursor] = v;
      this.cursor = (this.cursor + 1) % 256;
    }
  }
  summary() {
    const sorted = this.values.slice().sort((a, b) => a - b);
    if (!sorted.length) return null;
    const q = (p: number) =>
      +sorted[Math.ceil(sorted.length * p) - 1].toFixed(3);
    return {
      n: sorted.length,
      p50: q(0.5),
      p95: q(0.95),
      p99: q(0.99),
      max: q(1),
    };
  }
}
export class Rate {
  private bins = new Map<number, number>();
  private start = performance.now();
  private prune(second: number) {
    for (const k of this.bins.keys()) if (k < second - 4) this.bins.delete(k);
  }
  add(now = performance.now()) {
    const second = Math.floor(now / 1000);
    this.prune(second);
    this.bins.set(second, (this.bins.get(second) ?? 0) + 1);
  }
  read() {
    const now = performance.now(),
      sec = Math.floor(now / 1000);
    this.prune(sec);
    const span = Math.max(
      1,
      (now - Math.max(this.start, (sec - 4) * 1000)) / 1000,
    );
    return +([...this.bins.values()].reduce((a, b) => a + b, 0) / span).toFixed(
      2,
    );
  }
}
export type TransportTiming = {
  received: number;
  serverAt: number;
  sentAt: number;
  serverMs: number;
  offsetMs?: number;
  rttMs?: number;
};
export const timing = new WeakMap<object, TransportTiming>();
export class Pipeline {
  private metrics = new Map<string, Samples>();
  private pending: { received: number; origin?: number }[] = [];
  private arrivals = new Rate();
  private applied = new Rate();
  private lastReceived?: number;
  private lastProcessed?: number;
  private lastRendered?: number;
  private lastEventMs?: number;
  private lastTransport?: TransportTiming;
  private trace: Record<string, number | undefined> = {};
  private nextTrace?: Record<string, number | undefined>;
  private scheduled?: number;
  private lastStart?: number;
  private lastEnd?: number;
  private frames = 0;
  private rendering = true;
  private fps: number | null = null;
  private previous?: number;
  private interactionUntil = 0;
  measure(name: string, ms: number) {
    let s = this.metrics.get(name);
    if (!s) {
      s = new Samples();
      this.metrics.set(name, s);
    }
    s.add(ms);
  }
  receive(e: { time: number }) {
    const t = timing.get(e),
      now = t?.received ?? performance.now();
    this.lastReceived = now;
    this.arrivals.add();
    if (t) {
      this.lastTransport = t;
      this.measure("providerLagEstimate", t.serverAt - e.time);
      this.measure("server", t.serverMs);
      if (t.offsetMs != null)
        this.measure(
          "networkEstimate",
          performance.timeOrigin + now + t.offsetMs - t.sentAt,
        );
    }
    return now;
  }
  aggregate(start: number, end: number) {
    this.lastStart = start;
    this.lastEnd = end;
    this.measure("aggregation", end - start);
  }
  process(received: number, start: number, e: { time: number }) {
    const now = performance.now();
    this.applied.add(now);
    this.lastProcessed = now;
    this.measure("browserProcessing", now - start);
    this.measure("receiveToProcessed", now - received);
    if (!this.rendering) return;
    const t = timing.get(e);
    this.nextTrace = {
      provider: t ? e.time : undefined,
      serverReceive: t?.serverAt,
      serverForward: t?.sentAt,
      browserReceive: received,
      aggregationStart: this.lastStart,
      aggregationEnd: this.lastEnd,
      processed: now,
    };
    if (this.pending.length < 256)
      this.pending.push({
        received,
        origin:
          t?.offsetMs == null
            ? undefined
            : e.time - t.offsetMs - performance.timeOrigin,
      });
    else this.pending[255] = { received };
  }
  setRendering(on: boolean) {
    this.rendering = on;
    this.pending.length = 0;
    this.nextTrace = undefined;
  }
  schedule(t: number) {
    this.scheduled = t;
  }
  interact() {
    this.interactionUntil = performance.now() + 150;
  }
  rendered(start: number, end: number) {
    this.frames++;
    this.measure("draw", end - start);
    if (start < this.interactionUntil) {
      if (
        this.previous != null &&
        start > this.previous &&
        start - this.previous < 200
      ) {
        const fps = 1000 / (start - this.previous);
        this.fps = this.fps == null ? fps : this.fps * 0.8 + fps * 0.2;
      }
      this.previous = start;
    }
    for (const { received, origin } of this.pending) {
      this.lastEventMs = end - received;
      this.measure("receiveToDraw", this.lastEventMs);
      if (origin != null) this.measure("providerToDrawEstimate", end - origin);
      this.lastRendered = end;
    }
    if (this.nextTrace) {
      this.trace = {
        ...this.nextTrace,
        scheduled: this.scheduled,
        drawStart: start,
        lastDraw: end,
      };
      this.nextTrace = undefined;
    }
    this.pending.length = 0;
  }
  summary() {
    const now = performance.now(),
      age = (t?: number) => (t == null ? null : Math.round(now - t)),
      t = this.lastTransport;
    return {
      ms: Object.fromEntries(
        [...this.metrics].map(([k, v]) => [k, v.summary()]),
      ),
      incomingPerSec: this.arrivals.read(),
      processedPerSec: this.applied.read(),
      frames: this.frames,
      interactionFps: this.fps ? Math.round(this.fps) : null,
      receivedAgeMs: age(this.lastReceived),
      processedAgeMs: age(this.lastProcessed),
      renderedAgeMs: age(this.lastRendered),
      lastEventMs: this.lastEventMs,
      clockOffsetMs: t?.offsetMs,
      clockRttMs: t?.rttMs,
      trace: { ...this.trace },
    };
  }
}
