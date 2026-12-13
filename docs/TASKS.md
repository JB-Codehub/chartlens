# Implementation tracker

Baseline on Node 24.18.0 passed both compilers and all six starter tests. Work order follows dependencies. See [report](REPORT.md) for verification boundaries.

|ID|Priority|Depends on|Acceptance|Status and tests|Known issues|
|---|---|---|---|---|---|
|A|P0|Baseline|Bounded ordered events, ranges, inverse scales|Verified, core, market and parity tests|Same-second quotes lack unique IDs|
|B|P0|A|Real history, quote, overlap and resubscription|Verified for BTC/USD, probe, server, sync and live Chromium|Reconnect faults tested with fakes, no forced provider outage|
|C|P0|A,B|Pan, zoom, switching, responsive chart, independent teardown|Verified Chromium desktop and emulated touch, browser.mjs|No physical handset or cross-browser results|
|D1|P1|C|Integrity shading, range coverage, nested minute chart|Implemented, browser workflow and analysis tests|Minute request capped at 5,000, no market calendars|
|D2|P1|C|Averages, rules, swing levels, drawings, date and navigator|Implemented, analysis and browser tests cover a subset|Limited editing, single page per trigger, no tick-window alerts|
|E1|P2|D1,D2|Replay, navigation, studies, export|Partial, indicator tests and replay smoke|One lower pane, selected JSON, no bookmark persistence|
|E2|P2|E1|Additional chart types, patterns and drawing customization|Partial, area and OHLC available|Heikin-Ashi, baseline, complex patterns, channels and Fibonacci deferred|
|F|P0|C|Pack audit, examples, measurements, decisions and demo|Verified npm pack, TypeScript and Chromium examples, benchmark|No long-duration memory profile|
|G|P3|E|Dart parity, synchronized charts, persistent workspaces|Deferred, shared JSON vectors pass in TypeScript|No native implementation|

## Remaining verification

Prioritize exchange/session semantics before adding stock symbols. Exercise long-running live streams with overlapping snapshots and high-rate late events. Expand browser assertions for edge paging, analytical markers and exports. Verify physical touch gestures and screen-reader navigation before broad rollout.

## Market comparison milestone

1. Verified aligned returns and shared subscription lifecycle in the Node suite.
2. Linked comparison, correlation and activity. Checked desktop and emulated mobile interaction.
3. Verified hosted simulation isolation and local live mode. Recorded the walkthrough and updated benchmarks.

## Five live views
1. Keep price navigation and the chart picker. Add keyboard and URL navigation for the four multi-asset views.
2. Share bounded histories across market tabs and compute only the visible analysis. Test missing prices and portfolio edits.
3. Verify browser interaction, switching cost, socket counts, cleanup and hosted build.
Local Chrome verification passed for all three steps. Run node tests/tabs.mjs against a local demo on port 4173 or set DEMO_URL for a hosted check.
