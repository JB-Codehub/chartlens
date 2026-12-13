/** UTC epoch milliseconds at the start of a bar. Updates are complete OHLC snapshots. */
export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}
export interface Domain {
  min: number;
  max: number;
}
