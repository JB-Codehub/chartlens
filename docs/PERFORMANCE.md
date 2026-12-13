# ChartLens performance audit

Measured on 13 December 2026 with headless Chrome 158 at 1360 × 840 on Windows. The hosted demo uses generated data. All provider measurements below came from the local loopback server.

## Two-tab update

The following before-and-after tests predate the two-tab layout. The current hosted page starts with one generated WebSocket stream. The gallery subscribes to the other USD instruments on demand. The chart continues to ingest quotes while hidden, but suppresses draws and excludes hidden updates from receipt-to-draw samples. Returning to the chart removes gallery-only subscriptions. Local Live mode still uses Twelve Data. The public transport does not require provider credentials.

On the public build, a forced browser WebSocket close produced one reconnect and processing resumed. The socket count went from one to three in the gallery and returned to one on the chart. While hidden the processed count rose from four to seven and the main paint count stayed at eight. After destroy, all four sockets created during the test, including the original disconnected socket, were closed and no canvases remained. This was a short Chromium test.

## Railway workload

The before column is the public build at 81b05ce. The after column is the first optimized Railway deployment (6a098061), before the follow-up cleanup, quote identity and recovery changes. These are paired lab samples, not population-wide field metrics.

| Measurement | Before | After |
|---|---:|---:|
| First HTML byte | 702 ms | 703 ms |
| First price text at an animation callback | 3,000 ms | 1,200 ms |
| Resource entries by first price | 26 | 3 |
| Comparison hover, browser task time over 100 moves | 264 ms | 122 ms |
| Comparison hover, layout count | 204 | 57 |
| Comparison hover, frame P50 / P95 / P99 / max | 25 / 25.4 / 25.7 / 144.5 ms | 24.9 / 25.7 / 26.1 / 65 ms |
| Main hover, browser task time over 100 moves | 214 ms | 182 ms |
| Main hover, frame P50 / P95 / P99 / max | 25 / 25.5 / 25.9 / 26.5 ms | 25 / 25.2 / 25.7 / 26.4 ms |
| Median generation time for 300 daily candles, five runs | 288.5 ms | 131 ms |
| Long tasks observed during the workload | 2 | 0 |

The final Railway deployment (caa6ff4b) repeated this workload with the cleanup and recovery changes. First price appeared at 1,241 ms (673 ms to first HTML byte) with three resource entries. Comparison hover took 132 ms of browser task time and 57 layouts. The P95 frame interval was 25.6 ms and the maximum was 131.8 ms. Main hover took 187 ms with P95 25.1 ms. Daily history median was 183 ms. One 78 ms long task remained. This variability is why single-run maxima should be treated cautiously. At 390 CSS pixels the page fit the viewport. Destroying the demo removed all canvases, and recreating it restarted updates.

The baseline ran five daily generations in a single JavaScript task lasting 1,438 ms. An individual switch required 276–297 ms of generation. Generation now reuses the previous close, checks its time budget every 2,048 iterations, yields after roughly 5 ms of work and observes cancellation. Elapsed time includes yielding. Hover intervals include display scheduling. Median frame intervals stayed around 25 ms on this machine. The clearest gains were startup, main-thread work and worst-case stalls. Network and host load can change these numbers.

The Docker build bundles the demo entry with esbuild and serves compressed static assets. The health request starts alongside the modules and provides the supported symbol list. The library remains unbundled ESM with no production dependencies. The main plot schedules the next animation frame immediately. Market cards coalesce data changes over 200 ms and reuse cached comparisons for cursor movement. The correlation calculation uses completed minutes and reruns after rollover, correction, reload or connection changes.

## Hosted interaction stress check

With EMA 20 and RSI active, diagnostics open and the simulator at 10×, a pointer sweep plus approximately 15 seconds of streaming processed 300 price events. The simulator produces bursts of 20 observations per second at this setting. Receipt to draw over the most recent 256 events was 1.8 ms P50, 17.2 ms P95, 17.5 ms P99 and 17.5 ms maximum. The sampled chart and comparison queue depths were zero, with zero reported overflows. The most recent interaction callback rate was 40 FPS. Over 109 frame measurements, JavaScript draw time was 0.2 ms P50, 1.7 ms P95, 3 ms P99 and 8.4 ms maximum. Render scheduling over the full session peaked at 83 ms, including startup. Several events can share one frame.

## Local BTC/USD live sample

Two 12-second windows are too small for reliable tail guarantees. In the first instrumented window, browser receipt to drawing had a 2.7 ms median and a 17.6 ms maximum over seven processed events. The table shows a follow-up window after sharing requests and correcting quote identity. The chart received nine messages and applied six updates. Three repeats were suppressed. All queues were empty at sampling. One upstream served three downstream subscriptions, with one initial history request per symbol. Before sharing there were four sockets and four initial history requests for three symbols.

| Stage in ms | n | P50 | P95 | P99 | Max |
|---|---:|---:|---:|---:|---:|
| Provider timestamp age at server, estimate | 9 | 15534.764 | 20331.655 | 20331.655 | 20331.655 |
| Server receive to send preparation | 9 | 0.065 | 0.135 | 0.135 | 0.135 |
| Server to browser delivery, estimate | 9 | 8.397 | 8.851 | 8.851 | 8.851 |
| Aggregation including lookup | 9 | 0.1 | 0.2 | 0.2 | 0.2 |
| Browser processing | 6 | 0.1 | 0.5 | 0.5 | 0.5 |
| Render wait, all frames | 8 | 0.4 | 71.8 | 71.8 | 71.8 |
| Chart frame | 8 | 0.5 | 1.1 | 1.1 | 1.1 |
| Browser receipt to draw completion | 6 | 1 | 2.5 | 2.5 | 2.5 |
| Provider timestamp to draw, estimate | 6 | 14339.992 | 18346.492 | 18346.492 | 18346.492 |

History took 574 ms. Frame statistics include startup and non-quote work. Only applied quotes are counted in receipt-to-draw timing. Stages overlap and their percentiles cannot be added.

A separate 30-second sample returned 28 quotes with only two distinct timestamps, all on minute boundaries. Eight were consecutive repeats, and four returned to a previously observed price after an intervening change. Deduplicating every timestamp/price pair lost these reversals. The adapter now assigns a local run ID per symbol and change. Consecutive identical timestamp/price messages share the ID. A return to the original price gets a new ID. This describes delivery order, not exchange sequence. Without provider IDs, retransmission and an actual reversal can be ambiguous.

## Reading Diagnostics

Open **Diagnostics & simulation tests**. The panel refreshes twice per second while open. The latency chart is a second ChartLens instance with up to 120 one-second samples. Closing the panel releases the chart and stops polling. The local server supplies aggregate transport counters every two seconds. The hosted build disables both the transport and the metrics endpoint.

- Percentiles use nearest rank over the last 256 samples per stage. Rates use up to five one-second buckets. Interaction FPS estimates the most recent chart callback cadence during pointer or keyboard input. It does not measure physical display presentation.
- A WebSocket clock echo estimates server offset from the browser round-trip midpoint. The sampled RTT was 19.3 ms. Asymmetric delivery and queueing affect the estimate. Provider time is supplied as integer seconds, sometimes much coarser in practice. No provider clock correction is available. Timestamp age cannot establish actual feed delay.
- The timing snapshot contains epoch milliseconds for provider and server timestamps. Browser marks use the monotonic performance clock. A scheduled callback may already be pending when a quote arrives. Clock-sensitive fields are unavailable in simulation. Browser heap is approximate, page-wide and optional.
- Incoming financial observations are processed before coalescing visual work. Queue overflow aborts the pending snapshot, reports an overflow and requests fresh history. The bounded overlap cannot guarantee recovery of every tick. A downstream socket over 64 KiB of queued data is disconnected and counted. The client resubscribes and reconciles history.
- Unchanged recovery bars skip store writes. A correction affecting committed studies or retention eviction invalidates rolling state once per recovery. The active candle is previewed independently. Affected historical studies still rebuild from retained history.

## Reproduce

After installing dependencies, building, and installing Playwright Chromium or setting CHART_BROWSER, run these commands. Start the local demo in another terminal before the local live check. The last command consumes provider credits.

```sh
npm test
npm run benchmark
node tests/pipeline.mjs https://chartlens-production-9721c896.up.railway.app/demo/index.html
node tests/pipeline.mjs http://localhost:4173/demo/index.html --live
```

See [rendering benchmarks](BENCHMARKS.md) for static history, pan, zoom, hover, burst ingestion and teardown. No sustained soak or physical-device performance guarantee is implied.
