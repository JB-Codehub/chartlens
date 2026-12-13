# Drawing anchors

**Problem**  Keep user geometry during zoom.

**Decision**  Store timestamp and price.

**Alternatives and rationale**  Pixels drift on resize. Index positions shift on prepend.

**Trade-offs and limits**  Ownership ends at symbol or source changes.

**Evidence**  Browser gesture exercise. Alternatives were evaluated conceptually.

Revisit when persistent workspaces need serialization.
