export interface Candle {
  time: number; // unix seconds UTC
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}
