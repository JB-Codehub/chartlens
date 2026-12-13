import { createChart, type Candle } from "@chartlens/web";
export function mount(el: HTMLElement, history: Candle[]) {
  const chart = createChart(el, { toolbar: true });
  chart.setHistory(history);
  const unsubscribe = chart.subscribe("rangeSelected", (range) =>
    console.log(chart.analyzeRange(range)),
  );
  return () => {
    unsubscribe();
    chart.destroy();
  };
}
