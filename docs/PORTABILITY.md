# Portability

The core compiles with ES2022 alone. TypeScript does not execute natively in Flutter. Reimplement the algorithms with the same ordering, retention and warmup policies.

| Current responsibility | Dart or Flutter |
|---|---|
| Candle and PriceEvent | Immutable typed models with integer UTC milliseconds |
| SeriesStore, bucket, Average, IndicatorState | Ordered Dart lists, maps, integer floor and double math |
| Chart controller | Dart state controller with explicit snapshots and notifications |
| Canvas 2D geometry | Canvas and Path commands in CustomPainter |
| Price and time inverses | Double precision domain and range functions |
| Pointer capture and shortcuts | Listener, GestureDetector and Focus |
| ResizeObserver and DPR | LayoutBuilder and MediaQuery |
| Animation frame invalidation | SchedulerBinding with one pending frame |
| Text measurement | TextPainter |
| Feed cancellation and lifetime | StreamSubscription, cancellation tokens, dispose |

Run tests/fixtures/parity.json against both ports. The Node reference is tests/parity.test.mjs. Feed ordered time and price pairs into a 60,000 ms bucket, replace the second snapshot at 120,000, and measure the inclusive range. Use exact timestamp, missing count and warmup null equality. Allow 1e-9 absolute error for fixture prices and ratios, 1e-6 logical pixels for mapping. Compare gesture anchor values before raster rounding. No Dart runtime or device parity test was performed.
