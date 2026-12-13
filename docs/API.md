# API and interaction guide

Import createChart, proxyFeed and the Candle, ChartOptions, ChartApi and Feed types from @chartlens/web. Import SeriesStore, CandleAggregator, PriceScale, TimeScale, intervals, aggregate, analyze, events, Average and IndicatorState from @chartlens/web/core. See generated declarations for signatures.

## Mount and data

Create a chart in a sized HTML element. Toolbar defaults off. Omitting width and height enables container observation. Defaults are 800 by 400 when unsized, 60 visible bars, one minute and 10,000 retained candles. Use capacity for larger stores. Set theme to light or dark. Call resize(width,height) for explicit sizing.

setHistory copies and sorts UTC epoch millisecond OHLC snapshots, with optional nonnegative interval volume. Last input wins for duplicate times. pushUpdate replaces or inserts a **complete snapshot**. prependHistory keeps existing overlaps. Oldest bars are evicted first. Invalid input throws. getVisibleData, getDataInRange({from,to}), getCandleAtTime and getNearestCandle return copies. Range endpoints include candle start times. Use aligned candle timestamps for analyzeRange. Never retain a disposed instance.

```ts
import {createChart, proxyFeed} from '@chartlens/web'
const chart = createChart(host, {
  toolbar: true, timeframe: '5m', symbol: 'BTC/USD',
  symbols: ['BTC/USD', 'ETH/USD', 'BTC/EUR'],
  feeds: {Live: proxyFeed()}
})
const remove = chart.addIndicator('EMA',{period:20})
chart.setAnalysisRules({window:20, breakouts:true, movePercent:1, cooldownMs:300000})
const off = chart.subscribe('marketEvent', console.log)
// Later call remove(), off(), chart.destroy()
```

A Feed supplies history(symbol, period, AbortSignal, end?, limit?, fresh?) returning ascending snapshots and subscribe(symbol, tick, status) returning a disposer. Send connected after acknowledgement, reconnecting during interruptions. Feed instances own transports. The chart owns individual subscriptions and cancels pending requests. pause stops the active subscription. resume reloads. recover requests fresh overlap. Changing symbol requires a configured list. setTimeframe accepts 1m, 5m, 15m, 30m, 1h and 1D. With static data, the host supplies corresponding new bars. Static timeframe UI is disabled. Source changes clear old data.

## Controls

* setSeries({type}) or setChartType accepts candlestick, line, area or ohlc. setPriceScale supports linear, log and percentage. Percentage uses first visible open. Invalid log or zero-base percentage shows a linear fallback. setTheme changes palette.
* zoomIn, zoomOut, panBy(horizontal pixels), goToTime, setVisibleRange, getVisibleRange, fitContent, resetViewport and scrollToLive use time coordinates. Positive pan moves toward newer bars. User exploration detaches follow. ALL fits retained history. 1M means 30 days. Go to accepts UTC. Gaps retain elapsed space.
* Drag the price axis to lock its range. Auto or double-click resets it. Drag the bottom time axis to zoom, wheel around the pointer, Shift-wheel to scale prices. Touch supports pan, pinch, long press and double tap. Scroll compact toolbars horizontally on narrow screens.
* Focus the plot for +/−, arrows, Home, End, R reset, F fullscreen, C crosshair, T trend, H horizontal, V vertical, M measure, Escape, Delete and Ctrl/Cmd-Z with Shift for redo. Drag to draw. Use edit near an endpoint or level to reposition. Up to 100 drawings and 30 undo states. addPriceLine accepts price, label and color.
* addIndicator returns a remover. SMA, EMA and Bollinger can share the price plot with bar VWAP. RSI, MACD, ATR and Volume share one lower pane, with the latest choice replacing the prior one. Period applies except to Volume, VWAP and fixed MACD. Indicator warmup uses retained history.
* subscribe returns an unsubscribe function. ready has no payload. dataUpdated carries count, candleClosed carries a snapshot, crosshairMoved a point or undefined, viewportChanged and rangeSelected a range, timeframeChanged an interval, drawingCreated and drawingUpdated drawing details, marketEvent a provisional observation, dataIntegrityChanged a time and quality, connectionChanged status text, historyRequested end and limit, and error a paging error. diagnostics(true) includes cached gap counts, queue depth during active feeds, and a performance snapshot. The snapshot exposes recent timing percentiles, arrival and processing rates, and the last rendered event trace. See [timing conventions](PERFORMANCE.md).
* destroy is idempotent. Dispose before removing the container. The demo owns its diagnostics interval and disposes it separately.

## Local endpoints

GET /api/health reports configuration presence and defaults. GET /api/symbols lists allowed pairs. GET /api/history accepts symbol, interval (1min, 5min, 15min, 30min, 1h, 1day), limit (1–5000), optional inclusive end in milliseconds and fresh=1. WS /ws/market?symbol=BTC%2FUSD publishes state, error or normalized price objects for that pair. Demo quotas are eight uncached history calls and 40 socket upgrades per minute, with up to 12 local subscribers. Provider limits may be stricter.

## Inactive views

Use `chart.setRenderingEnabled(false)` to stop scheduling chart draws while the container is hidden. Quotes and studies remain connected to the same store. After revealing the container call `chart.setRenderingEnabled(true)` to resize and draw the latest viewport. Use pause instead to stop ingesting events. Call destroy before removing the host.

## Comparison helpers

Import minuteWindow, indexed and returnCorrelation from @chartlens/web/core. minuteWindow(bars, end, minutes) returns minutes + 1 slots ending at the supplied UTC minute boundary. Missing or nonpositive prices produce null. indexed(slots) rebases a positive first close to 100. returnCorrelation(left, right, minimum = 30) expects equal-length aligned windows ending at the last completed minute and returns {count, value}. A null value indicates insufficient observations or zero variance.
