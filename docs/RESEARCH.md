# Design review
Documentation review, not side-by-side performance testing. No vendor implementation is included.

* [TradingView datafeed troubleshooting](https://www.tradingview.com/charting-library-docs/latest/connecting_data/Datafeed-Issues/) documents old-bar time violations and repeated history requests. Separate corrections from appends, guard paging, and keep unsupported market calendars out of the demo.
* [Lightweight Charts real-time example](https://tradingview.github.io/lightweight-charts/examples/data/realtime-updates) separates initial data and updates with explicit fit and scroll. Preserve that distinction and let historical exploration suspend following. Generated example ticks do not test reconnect ordering.
* [Highcharts Stock grouping](https://www.highcharts.com/docs/stock/data-grouping) relates grouping to pixel density. Reduce geometry at paint time only so a selected period always queries original bars.
* [amCharts stock](https://docs.amcharts.com/v5/charts/stock/) combines indicators, drawings and comparisons. Group tools in the chart but avoid requiring a stock widget to embed a static series.
* [ECharts renderer guidance](https://echarts.apache.org/handbook/en/best-practices/canvas-vs-svg/) notes Canvas throughput and SVG memory benefits on mobile. Use two DPR-aware surfaces and release both on disposal.
* [uPlot](https://github.com/leeoniya/uPlot) documents streaming and ambiguity between selection and drag scrolling. Give drag to pan, Shift or an explicit touch tool to selection.
* [D3 linear scales](https://d3js.org/d3-scale/linear) illustrate invertible numeric mappings. Implement independent transforms for time and price so touch and mouse anchors survive zoom.
* [Twelve Data streaming](https://support.twelvedata.com/en/articles/5620516-how-to-stream-the-data) describes acknowledgements, ten-second heartbeats and daily volume. Ignore cumulative volume. [REST](https://twelvedata.com/docs/) supports UTC intraday data. Restrict to continuous crypto pairs.

Combine coverage evidence with selection and finer history so users can check whether an apparent move spans absent observations without resetting the viewport. This is a workflow choice, not a claim of exclusivity.
