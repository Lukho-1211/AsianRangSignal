import type { Candle } from "./candles";
import type { InstrumentId, Interval } from "./instruments";

export type { Candle } from "./candles";

export type DataSource = "xm-mt5" | "yahoo";

export interface Mt5Health {
  ok: boolean;
  connected: boolean;
  server: string | null;
  login: number | null;
  symbols: Partial<Record<InstrumentId, string>>;
  time_offset: number;
  error: string | null;
  source: string;
}

export interface Mt5Tick {
  source: string;
  instrument: string;
  symbol: string;
  bid: number;
  ask: number;
  last: number;
  mid: number;
  time: number;
  time_msc: number;
}

export interface Mt5CandlesResponse {
  source: string;
  instrument: string;
  symbol: string;
  interval: string;
  candles: Candle[];
}

export async function fetchHealth(signal?: AbortSignal): Promise<Mt5Health | null> {
  try {
    const res = await fetch("/api/mt5/health", { signal });
    if (!res.ok) return null;
    return (await res.json()) as Mt5Health;
  } catch {
    return null;
  }
}

export async function fetchMt5Candles(
  instrument: InstrumentId,
  interval: Interval,
  options?: { count?: number; signal?: AbortSignal },
): Promise<Candle[]> {
  const params = new URLSearchParams({
    instrument,
    interval,
  });
  if (options?.count != null) {
    params.set("count", String(options.count));
  }

  const res = await fetch(`/api/mt5/candles?${params}`, {
    signal: options?.signal,
  });
  if (!res.ok) {
    let detail = `MT5 request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) detail = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }

  const data = (await res.json()) as Mt5CandlesResponse;
  if (!data.candles?.length) {
    throw new Error("No candle data from MT5");
  }
  return data.candles;
}

export async function fetchMt5Tick(
  instrument: InstrumentId,
  signal?: AbortSignal,
): Promise<Mt5Tick> {
  const params = new URLSearchParams({ instrument });
  const res = await fetch(`/api/mt5/tick?${params}`, { signal });
  if (!res.ok) {
    let detail = `MT5 tick failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) detail = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  return (await res.json()) as Mt5Tick;
}
