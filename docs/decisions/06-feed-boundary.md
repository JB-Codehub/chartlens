# Feed boundary

**Problem**  Avoid coupling credentials to a chart.

**Decision**  Inject history and subscription adapters.

**Alternatives and rationale**  Embedding provider logic in the renderer obstructs static use.

**Trade-offs and limits**  Host must run an adapter for live mode.

**Evidence**  Static example and live browser smoke. Alternatives were evaluated conceptually.

Revisit when host needs different transport semantics.
