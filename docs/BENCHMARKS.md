# Measured performance

win32 · 10.0.26300 · AMD Ryzen AI 7 350 w/ Radeon 860M · headless Chromium · 158.0.8127.108 · v24.18.0

Static 960 × 480 CSS pixels, 120 requested bars, toolbar off. One cold sample per size. Initialization includes createChart and setHistory before scheduled drawing. Heap is page-wide and approximate.

Bars | Visible | Init ms | Last draw ms | Heap MiB
---|---|---|---|---
1000 | 120 | 2.80 | 0.50 | 8
10000 | 120 | 7.20 | 0.70 | 8
100000 | 120 | 39.20 | 0.50 | 22

10k retained bars. Milliseconds from JS action through the next animation callback after the chart callback. This approximates scheduling and drawing, excluding physical presentation. 45 foreground samples per action except 12 static interval changes and six 1 Hz updates. Two instances share a page. Main paints exclude overlay-only draws.

Action | p50 ms | p95 ms | JS draw p95 ms | Main paints
---|---|---|---|---
pan | 25.00 | 25.30 | 0.60 | 45
zoom | 25.00 | 25.20 | 0.60 | 45
inspect | 25.00 | 25.30 | 0.30 | 0
interval | 25.00 | 26.30 | 1.20 | 12
normal | 0.90 | 1.00 | 0.60 | 7
two | 25.00 | 25.70 | 0.70 | 45

200 snapshot replacements at a requested 100 Hz achieved 99.97 updates/s and 80 main paints.
100 create/destroy cycles took 230.10 ms with 0 chart roots remaining. Page heap moved from 23 to 26 MiB without forced GC. This does not prove absence of leaks.
Concatenated unminified ESM gzip estimate in bytes, excluding declarations and server code. Core 5596, all modules 27447.
Simulated reconnect and overlap to next animation callback took 11.80 ms (one local run, no provider network).
Run npm run benchmark after installing Chromium. No device FPS guarantee or competitor comparison.
