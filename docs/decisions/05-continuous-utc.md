# Continuous UTC

**Problem**  Expose missing readings.

**Decision**  Map elapsed milliseconds directly.

**Alternatives and rationale**  Session compression hides weekends but needs a correct calendar.

**Trade-offs and limits**  Long gaps consume width.

**Evidence**  UTC fixture and provider scope. Alternatives were evaluated conceptually.

Revisit when exchange calendars are validated.
