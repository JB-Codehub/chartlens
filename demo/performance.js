export function plot(canvas, series, colors, selected, slot, dollars = false) {
  const ctx = canvas.getContext("2d"),
    w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = devicePixelRatio;
  if (!w || !h) return;
  if (
    canvas.width !== Math.round(w * dpr) ||
    canvas.height !== Math.round(h * dpr)
  ) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const values = series.flatMap((s, i) =>
    selected.has(i) ? s.filter((v) => v != null) : [],
  );

  const center =
    dollars && values.length
      ? (Math.max(...values) + Math.min(...values)) / 2
      : dollars
        ? 0
        : 100;
  const extent =
    Math.max(dollars ? 0.01 : 0.1, ...values.map((v) => Math.abs(v - center))) *
    1.08;
  const pad = dollars ? 108 : 60;
  const x = (i) => 4 + ((w - pad) * i) / (series[0].length - 1),
    y = (v) => h / 2 - ((v - center) * (h / 2 - 12)) / extent;
  ctx.font = "11px system-ui";
  ctx.fillStyle = "#99abc4";
  ctx.textBaseline = "middle";
  for (const v of [center - extent, center, center + extent]) {
    ctx.strokeStyle = v === center ? "#475c75" : "#223146";
    ctx.beginPath();
    ctx.moveTo(0, y(v));
    ctx.lineTo(w - pad + 10, y(v));
    ctx.stroke();
    ctx.fillText(
      (dollars ? "$" : "") + v.toFixed(2),
      w - pad + 15,
      y(v),
      pad - 16,
    );
  }
  if (slot != null) {
    ctx.beginPath();
    ctx.moveTo(x(slot), 0);
    ctx.lineTo(x(slot), h);
    ctx.strokeStyle = "#a0b1c8";
    ctx.stroke();
  }
  series.forEach((s, i) => {
    if (!selected.has(i)) return;
    ctx.beginPath();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = colors[i];
    ctx.setLineDash([[], [7, 3], [2, 2]][i]);
    s.forEach((v, j) => {
      if (v != null) {
        if (s[j - 1] == null) ctx.moveTo(x(j), y(v));
        else ctx.lineTo(x(j), y(v));
      }
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
    const j = slot ?? s.length - 1;
    if (s[j] != null) {
      ctx.fillStyle = colors[i];
      ctx.beginPath();
      ctx.arc(x(j), y(s[j]), 3.4, 0, 2 * Math.PI);
      ctx.fill();
    }
  });
}
