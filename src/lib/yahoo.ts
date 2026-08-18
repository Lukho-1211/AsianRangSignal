import type { Interval } from "./instruments";

export interface Candle {
  time: number; // unix seconds UTC
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface YahooChartResult {
  chart: {
    result: Array<{
      timestamp: number[];
      indicators: {
        quote: Array<{
          open: (number | null)[];
          high: (number | null)[];
          low: (number | null)[];
          close: (number | null)[];
          volume: (number | null)[];
        }>;
      };
    }> | null;
    error: { code: string; description: string } | null;
  };
}

const RANGE_BY_INTERVAL: Record<Interval, string> = {
  "1m": "5d",
  "5m": "5d",
  "15m": "5d",
};

export async function fetchCandles(
  yahooSymbol: string,
  interval: Interval,
  signal?: AbortSignal,
): Promise<Candle[]> {
  const range = RANGE_BY_INTERVAL[interval];
  const url = `/api/yahoo/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=${interval}&range=${range}`;

  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Yahoo request failed (${res.status})`);
  }

  const data = (await res.json()) as YahooChartResult;
  if (data.chart.error) {
    throw new Error(data.chart.error.description || data.chart.error.code);
  }

  const result = data.chart.result?.[0];
  if (!result?.timestamp?.length) {
    throw new Error("No candle data returned");
  }

  const quote = result.indicators.quote[0];
  const candles: Candle[] = [];

  for (let i = 0; i < result.timestamp.length; i++) {
    const open = quote.open[i];
    const high = quote.high[i];
    const low = quote.low[i];
    const close = quote.close[i];
    if (
      open == null ||
      high == null ||
      low == null ||
      close == null ||
      !Number.isFinite(open) ||
      !Number.isFinite(high) ||
      !Number.isFinite(low) ||
      !Number.isFinite(close)
    ) {
      continue;
    }
    candles.push({
      time: result.timestamp[i],
      open,
      high,
      low,
      close,
      volume: quote.volume[i] ?? 0,
    });
  }

  return candles;
}
