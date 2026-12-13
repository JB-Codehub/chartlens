# ChartLens implementation report

## Delivered

The existing createChart, setHistory, pushUpdate, resize, destroy, store and scale contracts remain available. The small static starter now supports optional feeds, a chart widget, direct manipulation, historical queries, study overlays, quality markers, selection statistics and finer-timeframe inspection. See [API](API.md) for the expanded interface.

The initial workspace had no Git metadata. Existing sources, demo, serve script, package metadata, ignore rules and README were updated in place. The six existing test cases were retained and formatted. Added modules cover core market processing, viewport math, analysis and indicators, feeds, interaction, navigation, drawings, widget controls, server adapters, live probe, simulation, examples, tests, fixtures and documentation. No framework or runtime library dependency was added to the distributed chart. ws supports the local server only. No publish, merge or deployment was performed.

## Evidence

* Both TypeScript configurations passed. The TypeScript example also type-checked independently. All 18 Node tests passed, including the six starter cases.
* Headless Chromium 158 exercised simulation, switching, wheel, pan, keyboard, context actions, drawing, range drill-down, lower indicators, duplicate injection, disconnect/recovery, replay stepping, mobile sizing, tap, pinch, fullscreen, lifecycle, independent instances and both HTML examples. Smoke actions do not establish pixel-perfect rendering or real-device compatibility.
* Initial credential verification failed with HTTP 401. After local credential update, the provider returned 300 ordered BTC/USD bars, acknowledged the subscription and supplied a normalized price. A separate live Chromium run processed a quote through the loopback proxy. No forced live outage or sustained frequency test was performed. Other pairs depend on entitlements.
* npm pack created chartlens-web-0.1.0.tgz, 30,374 bytes. Its 38 files were limited to dist modules and declarations, package.json and README. Both package entry points imported successfully. The local key was absent from the decompressed archive. The local static server returned 404 for /.env. This is a bounded packaging and behavior check, not a full audit.
* [Final benchmark](BENCHMARKS.md) recorded 76.1 ms to initialize 100k bars with 120 visible. An earlier run recorded 28.7 ms. These are individual cold samples. The final stress run processed 99.94 updates/s. Crosshair inspection caused no main paints. One hundred create/destroy cycles left no chart roots. Heap readings were coarse. Additional profiling is warranted before making sustained throughput or memory guarantees.

## Decisions and limits

The demo starts in labeled simulation to avoid consuming provider credits on page load. Live mode never substitutes generated quotes. Public data access is separated from the local credentialed adapter. Crypto-only continuous UTC avoids unverified exchange calendars. One main plot and one transient surface keep interaction independent. A separate sampled navigator shows retained history. See [architecture](ARCHITECTURE.md), [research](RESEARCH.md) and 13 [decision records](decisions/).

Best-effort active-bar reconciliation is provisional. Coverage counts available bars and cannot establish complete tick capture. Recovery is bounded. Event subscriptions depend on visible analysis and are unsuitable for unattended alerts. Some controls are intentionally narrower than the proposed feature list. Replay starts from the retained tail, comparison and bookmarks are absent, supporting studies share one lower pane, and export covers selected JSON. Advanced session filtering, custom rule composition, extra chart types, advanced pattern and drawing tools, cross-chart linking, persistent workspace and native Flutter work remain deferred. See [tracker](TASKS.md) for next steps.
