# Mobile portability

**Problem**  Make interaction logic transferable.

**Decision**  Use model coordinates with Pointer Events in the browser.

**Alternatives and rationale**  A WebView is simpler but retains browser dependencies.

**Trade-offs and limits**  Native gesture arbitration needs separate testing.

**Evidence**  parity.test.mjs and PORTABILITY.md. Alternatives were evaluated conceptually.

Revisit when a native host becomes available.
