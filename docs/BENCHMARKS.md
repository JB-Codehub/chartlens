# Measured performance

win32 · 10.0.26300 · AMD Ryzen AI 7 350 w/ Radeon 860M · headless Chromium · 158.0.8127.108 · v24.18.0

Static 960 × 480 CSS pixels, 120 requested bars, toolbar off. One cold sample per size. Initialization includes createChart and setHistory before scheduled drawing. Heap is page-wide and approximate.

Bars | Visible | Init ms | Last draw ms | Heap MiB
---|---|---|---|---
1000 | 120 | 6.10 | 1.70 | 6
10000 | 120 | 10.00 | 2.20 | 7
100000 | 120 | 111.20 | 1.50 | 33

10k retained bars. Milliseconds from JS action through the next animation callback after the chart callback. This approximates scheduling and drawing, excluding physical presentation. 45 foreground samples per action except 12 static interval changes and six 1 Hz updates. Two instances share a page. Main paints exclude overlay-only draws.

Action | p50 ms | p95 ms | JS draw p95 ms | Main paints
---|---|---|---|---
pan | 25.00 | 26.30 | 2.50 | 45
zoom | 24.90 | 26.40 | 2.50 | 45
inspect | 25.00 | 26.10 | 1.40 | 0
interval | 25.10 | 26.70 | 3.10 | 12
normal | 2.00 | 7.20 | 1.90 | 7
two | 24.80 | 26.40 | 2.60 | 45

200 snapshot replacements at a requested 100 Hz achieved 99.96 updates/s and 80 main paints.
100 create/destroy cycles took 489.00 ms with 0 chart roots remaining. Page heap moved from 19 to 22 MiB without forced GC. This does not prove absence of leaks.
Concatenated unminified ESM gzip estimate in bytes, excluding declarations and server code. Core 5365, all modules 24053.
Simulated reconnect and overlap to next animation callback took 12.30 ms (one local run, no provider network).
Run npm run benchmark after installing Chromium. No device FPS guarantee or competitor comparison.
