# ChartLens

A dependency-free TypeScript chart for static candles and live quotes. The optional development server connects to Twelve Data. The npm archive contains ESM and declarations for the library.

[Open the hosted demo](https://chartlens-production-9721c896.up.railway.app) · [Desktop preview](docs/desktop-preview.png) · [Mobile preview](docs/mobile-preview.png)

The hosted **Demo WS** source delivers a generated price every second over a WebSocket. Its deterministic historical candles follow the same price path. Choose **Simulated** for the accelerated clock and fault tests. **Live** uses Twelve Data on loopback with your own server key. The public container has no provider credentials.

## Check performance

Open **Diagnostics & simulation tests** to inspect feed rates, queue depth, timing percentiles and the latency history chart. See the [production performance audit](docs/PERFORMANCE.md) for measurements and clock limitations.

## Compare USD markets

Use **Price** for candle inspection, pan, zoom and range analysis. Choose Chart types below the plot for line, area and OHLC. The other four tabs share one-minute BTC, ETH and SOL candles independent of the Price timeframe.

- **Relative performance** starts at 100. Choose 15 minutes through four hours, move across the plot for aligned changes, and toggle lines in the legend.
- **Return correlation** measures co-movement over the last 60 completed minutes. Hover for the observation count or choose a pair to isolate its lines in Compare. A dash means insufficient data or no variation.
- **Market activity** compares the latest close with the selected starting close. Select a tile to load the instrument in the main chart. Pending means an endpoint is missing.

- **Portfolio** values editable hypothetical quantities in USD at each minute close. Missing quotes for held assets leave gaps. Changes are measured from the selected window start.

In Live mode the comparison requests three USD subscriptions alongside the main chart. The server shares upstream subscriptions by symbol. Entitlements and data limits apply. Returning to Price releases comparison subscriptions. The main chart continues to ingest events while hidden and resumes drawing on return. Pause or replay suspends the comparison.

## Run locally

Use Node 24 and npm. From the project root run

```sh
npm install
npm run build
npm test
npm run dev
```

Open [the demo](http://127.0.0.1:4173). The original npm run demo command still works. Simulated mode uses generated prices and advances one market minute per second. Choose **Live** for real data. Keep an existing .env or copy .env.example to .env and set TWELVE_DATA_API_KEY locally. Restart the server after changes. No key is required for simulation or static embedding. The server only listens on loopback. Keep it private.

Use the **Range** tool or Shift-drag. Try **Inspect 1m** from a 5m selection. **Integrity** explains coverage and backfills. Right-click to place a price threshold. **Studies** includes moving averages, lower indicators, and event browsing. The bottom overview pans and resizes the time window. Use **Replay** to step through loaded bars and **Exit replay** to reconnect.

## Embed

```ts
import { createChart } from '@chartlens/web'

const chart = createChart(document.getElementById('chart')!, {
  width: 800, height: 400, toolbar: true
})
chart.setHistory([{time:1700000040000,open:100,high:105,low:98,close:103}])
chart.pushUpdate({time:1700000040000,open:100,high:106,low:98,close:104})
// Call chart.destroy() when the host is removed.
```

Run `npm pack` and install the generated archive in a consumer project. See [API](docs/API.md), [vanilla JS](examples/vanilla/index.html), [TypeScript](examples/typescript/index.ts) and [iframe](examples/embedded/index.html).

## Verify

```sh
npx playwright install chromium
npm run test:browser
npm run benchmark
npm run probe
npm run test:browser -- --live
```

CHART_BROWSER can select an existing Chromium executable. Only the last two commands need a key and provider credits. The test server runs on port 43179. The benchmark rewrites [measured results](docs/BENCHMARKS.md).

## Engineering notes

Read the [implementation report](docs/REPORT.md), [scope and tracker](docs/TASKS.md), [research](docs/RESEARCH.md), [design](docs/ARCHITECTURE.md), [portability](docs/PORTABILITY.md), and [five-minute walkthrough](docs/DEMO.md). Advanced market calendars, persistent workspaces and arbitrary analytical rule combinations are outside the current implementation.
