# Indicator state

**Problem**  Support active previews and corrections.

**Decision**  Commit closed samples and preview the latest value.

**Alternatives and rationale**  Recomputing all history on every tick is costly.

**Trade-offs and limits**  Correction or eviction can trigger a full rebuild.

**Evidence**  indicators.test.mjs. Alternatives were evaluated conceptually.

Revisit when long-window correction loads require checkpoints.
