# Sorted store

**Problem**  Keep lookup and corrections predictable.

**Decision**  Use binary search plus a bounded ordered array.

**Alternatives and rationale**  A tree speeds historical insertion at higher implementation cost.

**Trade-offs and limits**  Full-capacity evictions and prepends can be linear.

**Evidence**  SeriesStore tests and 100k initial load. Alternatives were evaluated conceptually.

Revisit when measured sustained corrections dominate.
