# Reconciliation

**Problem**  Recover from outages without double counting.

**Decision**  Buffer, replace overlaps from history, then replay active ticks.

**Alternatives and rationale**  Blind addition corrupts volume. Dropping all ticks can lose new quotes.

**Trade-offs and limits**  No authoritative within-bar sequence for the provider.

**Evidence**  sync.test.mjs. Alternatives were evaluated conceptually.

Revisit when provider exposes revision watermarks.
