# Canvas 2D

**Problem**  Render many candles with small per-bar overhead.

**Decision**  Retain Canvas with two plot layers and a small navigator.

**Alternatives and rationale**  SVG offers semantic nodes. WebGL adds resource and shader management.

**Trade-offs and limits**  Manual hit testing and accessibility labels.

**Evidence**  BENCHMARKS.md measures Canvas only. Alternatives were evaluated conceptually.

Revisit when dense views repeatedly exceed the frame budget.
