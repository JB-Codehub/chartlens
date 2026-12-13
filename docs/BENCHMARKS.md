# Measured performance

win32 · 10.0.26300 · AMD Ryzen AI 7 350 w/ Radeon 860M · headless Chromium · 158.0.8127.18 · v24.18.0

Static 960 × 480 CSS pixels, 120 requested bars, toolbar off. One cold sample per size. Initialization includes createChart and setHistory before scheduled drawing. Heap is page-wide and approximate.

Bars | Visible | Init ms | Last draw ms | Heap MiB
---|---|---|---|---
1000 | 120 | 3.30 | 0.90 | 10
10000 | 120 | 15.60 | 0.70 | 10
100000 | 120 | 76.10 | 0.90 | 10

10k retained bars. Milliseconds from JS action through the next animation callback after the chart callback. This approximates scheduling and drawing, excluding physical presentation. 45 foreground samples per action except 12 static interval changes and six 1 Hz updates. Two instances share a page. Main paints exclude overlay-only draws.

Action | p50 ms | p95 ms | JS draw p95 ms | Main paints
---|---|---|---|---
pan | 16.60 | 18.20 | 1.20 | 45
zoom | 16.70 | 18.00 | 1.10 | 45
inspect | 16.90 | 17.90 | 0.70 | 0
interval | 16.60 | 17.70 | 1.40 | 12
normal | 1.50 | 2.20 | 1.50 | 7
two | 16.70 | 18.40 | 1.30 | 45

200 snapshot replacements at a requested 100 Hz achieved 99.94 updates/s and 120 main paints.
100 create/destroy cycles took 227.40 ms with 0 chart roots remaining. Page heap moved from 10 to 10 MiB without forced GC. This does not prove absence of leaks.
Concatenated unminified ESM gzip estimate in bytes, excluding declarations and server code. Core 4806, all modules 23500.
Simulated reconnect and overlap to next animation callback took 8.10 ms (one local run, no provider network).
Run npm run benchmark after installing Chromium. No device FPS guarantee or competitor comparison.
