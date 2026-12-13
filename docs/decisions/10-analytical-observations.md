# Analytical observations

**Problem**  Explain historical crossings.

**Decision**  Evaluate typed close-based rules and rebuild a bounded list for navigation.

**Alternatives and rationale**  Executable predicates complicate validation and portability.

**Trade-offs and limits**  On-demand scans and viewport boundaries limit notification semantics.

**Evidence**  analysis.test.mjs. Alternatives were evaluated conceptually.

Revisit when alerts need durable delivery independent of view.
