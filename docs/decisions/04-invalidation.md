# Invalidation

**Problem**  Avoid idle redraws.

**Decision**  Coalesce dirty work into one requested frame.

**Alternatives and rationale**  A continuous loop simplifies animation but wastes idle work.

**Trade-offs and limits**  Careful invalidation required on every state transition.

**Evidence**  Crosshair workload in BENCHMARKS.md. Alternatives were evaluated conceptually.

Revisit when continuous animated content is added.
