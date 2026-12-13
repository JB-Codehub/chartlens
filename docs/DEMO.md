# Five-minute demonstration

* 0:00–0:35 — Open examples/vanilla/index.html via the demo server. Show createChart and the static array. Open the demo and select Live. Check connection state, timestamp and quote. A rejected request should be presented as an error. Switch explicitly to Simulated if needed.
* 0:35–1:15 — Pan, wheel around a candle, drag the price axis and press End. Switch to 5m. Hover OHLC and compare the selected price to the current price label.
* 1:15–2:00 — Add EMA 20 and RSI under Studies. Drag a trend line, right-click a threshold, enable 20-bar breaks and browse matching observations.
* 2:00–2:55 — Shift-drag several bars. Read coverage and drawdown, then Inspect 1m. Close the nested chart and show that the original viewport stayed in place.
* 2:55–3:50 — Choose Simulated and 1m. Open diagnostics. Disconnect for four seconds and reconnect. Check Integrity and recovered bars. Explain why gaps remain unpriced until history supplies evidence.
* 3:50–4:25 — Use Replay, Step and Exit replay. Destroy and create the chart. Show the core ESM exports and DOM-free compilation.
* 4:25–5:00 — Present BENCHMARKS.md, including the short sampling window and teardown counts. Explain why continuous UTC makes coverage visible and why session markets await a calendar.
