# TypeScript core

**Problem**  Reuse market rules across hosts.

**Decision**  Compile ES2022 core without DOM types.

**Alternatives and rationale**  A framework store adds coupling and a runtime dependency.

**Trade-offs and limits**  Requires an explicit adapter for each host.

**Evidence**  tsconfig.core.json and npm test. Alternatives were evaluated conceptually.

Revisit when another runtime needs a shared binary format.
