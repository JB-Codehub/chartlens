import { line, fmt, type Point, type Geometry } from "./canvas-renderer.js";
export type Drawing = {
  type: string;
  a: Point;
  b: Point;
  label?: string;
  color?: string;
};
export class Sketch {
  items: Drawing[] = [];
  past: Drawing[][] = [];
  future: Drawing[][] = [];
  preview?: Drawing;
  selected = -1;
  hidden = false;
  locked = false;
  commit(next: Drawing[]) {
    this.past.push(this.items);
    if (this.past.length > 30) this.past.shift();
    this.future = [];
    this.items = next.slice(-100);
    this.selected = this.items.length - 1;
  }
  undo() {
    if (this.past.length) {
      this.future.push(this.items);
      this.items = this.past.pop()!;
      this.selected = -1;
    }
  }
  redo() {
    if (this.future.length) {
      this.past.push(this.items);
      this.items = this.future.pop()!;
      this.selected = -1;
    }
  }
  hit(g: Geometry, p: Point) {
    if (this.hidden || this.locked) return -1;
    const { x, y } = g;
    return this.items.findIndex((d) => {
      if (d.type === "horizontal")
        return Math.abs(y.map(d.a.price) - y.map(p.price)) < 8;
      if (d.type === "vertical")
        return Math.abs(x.map(d.a.time) - x.map(p.time)) < 8;
      return [d.a, d.b].some(
        (q) =>
          Math.hypot(
            x.map(p.time) - x.map(q.time),
            y.map(p.price) - y.map(q.price),
          ) < 12,
      );
    });
  }
  paint(c: CanvasRenderingContext2D, g: Geometry) {
    if (this.hidden) return;
    const { x, y, w, h } = g;
    for (const [i, d] of [...this.items, this.preview].entries()) {
      if (!d) continue;
      const u = x.map(d.a.time),
        v = y.map(d.a.price),
        a = x.map(d.b.time),
        b = y.map(d.b.price),
        color = d.color ?? "#e9ac48";
      c.fillStyle = color;
      c.lineWidth = i === this.selected ? 2 : 1;
      if (d.type === "horizontal") {
        line(c, 0, v, w, v, color);
        c.fillText((d.label ?? "Level") + " " + fmt(d.a.price), 8, v - 5);
      } else if (d.type === "vertical") line(c, u, 0, u, h, color);
      else if (d.type === "range" || d.type === "measure") {
        c.fillStyle = "#578dff33";
        c.fillRect(
          u,
          d.type === "range" ? 0 : v,
          a - u,
          d.type === "range" ? h : b - v,
        );
      } else {
        line(c, u, v, a, b, color);
        for (const [px, py] of [
          [u, v],
          [a, b],
        ])
          c.fillRect(px - 3, py - 3, 6, 6);
      }
    }
    c.lineWidth = 1;
  }
}
