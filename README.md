# ChartLens

A dependency-free TypeScript chart for static candles and live quotes. The optional development server connects to Twelve Data. The npm archive contains ESM and declarations for the library.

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
