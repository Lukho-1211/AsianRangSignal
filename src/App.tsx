import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowsClockwise,
  WarningCircle,
  ChartLine,
} from "@phosphor-icons/react";
import {
  INSTRUMENTS,
  INTERVALS,
  type InstrumentId,
  type Interval,
} from "./lib/instruments";
import type { Candle } from "./lib/candles";
import { fetchCandles as fetchYahooCandles } from "./lib/yahoo";
import {
  fetchHealth,
  fetchMt5Candles,
  fetchMt5Tick,
  type DataSource,
  type Mt5Health,
} from "./lib/mt5";
import { computeAsianRange, type SessionMode } from "./lib/asianRange";
import { buildTradePlan } from "./lib/tradePlan";
import { ChartPanel } from "./components/ChartPanel";
import { TradePlanPanel } from "./components/TradePlan";
import { ReentryCard } from "./components/ReentryCard";
import { RiskCalculator } from "./components/RiskCalculator";

const YAHOO_REFRESH_MS = 45_000;
const MT5_POLL_MS = 1_000;

function mergeTail(prev: Candle[], tail: Candle[]): Candle[] {
  if (tail.length === 0) return prev;
  if (prev.length === 0) return tail;

  const byTime = new Map<number, Candle>();
  for (const c of prev) byTime.set(c.time, c);
  for (const c of tail) byTime.set(c.time, c);

  const merged = Array.from(byTime.values()).sort((a, b) => a.time - b.time);

  // Apply live tick into forming bar if provided via last close override in App
  return merged;
}

function applyTickToLast(candles: Candle[], mid: number): Candle[] {
  if (candles.length === 0 || !Number.isFinite(mid)) return candles;
  const next = candles.slice();
  const last = { ...next[next.length - 1] };
  last.close = mid;
  last.high = Math.max(last.high, mid);
  last.low = Math.min(last.low, mid);
  next[next.length - 1] = last;
  return next;
}

export default function App() {
  const [instrumentId, setInstrumentId] = useState<InstrumentId>("gold");
  const [interval, setInterval] = useState<Interval>("1m");
  const [sessionMode, setSessionMode] = useState<SessionMode>("utc");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [accountBalance, setAccountBalance] = useState(10_000);
  const [lots, setLots] = useState(0.1);
  const [source, setSource] = useState<DataSource>("yahoo");
  const [mt5Health, setMt5Health] = useState<Mt5Health | null>(null);
  const [livePrice, setLivePrice] = useState<number | null>(null);
  const [dollarsPerPoint, setDollarsPerPoint] = useState(
    INSTRUMENTS.gold.dollarsPerPointPerLot,
  );

  const instrument = INSTRUMENTS[instrumentId];
  const sourceRef = useRef<DataSource>("yahoo");

  useEffect(() => {
    setDollarsPerPoint(instrument.dollarsPerPointPerLot);
  }, [instrument.dollarsPerPointPerLot]);

  useEffect(() => {
    sourceRef.current = source;
  }, [source]);

  const loadFull = useCallback(
    async (silent = false, signal?: AbortSignal) => {
      if (!silent) setLoading(true);
      if (!silent) setError(null);

      try {
        const health = await fetchHealth(signal);
        if (signal?.aborted) return;

        if (health?.ok && health.connected && health.symbols?.[instrumentId]) {
          const data = await fetchMt5Candles(instrumentId, interval, { signal });
          if (signal?.aborted) return;
          setCandles(data);
          setSource("xm-mt5");
          setMt5Health(health);
          setLastUpdated(new Date());
          setError(null);
          const last = data[data.length - 1];
          if (last) setLivePrice(last.close);
          return;
        }

        // Fallback to Yahoo
        setMt5Health(health);
        const data = await fetchYahooCandles(
          instrument.yahooSymbol,
          interval,
          signal,
        );
        if (signal?.aborted) return;
        setCandles(data);
        setSource("yahoo");
        setLivePrice(data.length ? data[data.length - 1].close : null);
        setLastUpdated(new Date());
        setError(
          health?.error
            ? `MT5 offline (${health.error}). Using delayed Yahoo.`
            : "MT5 offline — using delayed Yahoo quotes.",
        );
      } catch (e) {
        if (signal?.aborted) return;
        if (e instanceof DOMException && e.name === "AbortError") return;

        // If MT5 path threw, try Yahoo once
        try {
          const data = await fetchYahooCandles(
            instrument.yahooSymbol,
            interval,
            signal,
          );
          if (signal?.aborted) return;
          setCandles(data);
          setSource("yahoo");
          setLivePrice(data.length ? data[data.length - 1].close : null);
          setLastUpdated(new Date());
          const msg = e instanceof Error ? e.message : "MT5 failed";
          setError(`MT5 unavailable (${msg}). Using delayed Yahoo.`);
        } catch (yahooErr) {
          if (signal?.aborted) return;
          const msg =
            yahooErr instanceof Error
              ? yahooErr.message
              : "Failed to load market data";
          setError(msg);
        }
      } finally {
        if (!silent && !signal?.aborted) setLoading(false);
      }
    },
    [instrument.yahooSymbol, instrumentId, interval],
  );

  // Full reload when instrument / interval changes
  useEffect(() => {
    const controller = new AbortController();
    void loadFull(false, controller.signal);
    return () => controller.abort();
  }, [instrumentId, interval]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live poll: MT5 every 1s; Yahoo every 45s when fallback
  useEffect(() => {
    let cancelled = false;

    const pollMt5 = async () => {
      try {
        const health = await fetchHealth();
        if (cancelled) return;

        if (!health?.ok || !health.symbols?.[instrumentId]) {
          if (sourceRef.current === "xm-mt5") {
            setSource("yahoo");
            setError("MT5 disconnected — falling back to Yahoo.");
            void loadFull(true);
          }
          setMt5Health(health);
          return;
        }

        setMt5Health(health);
        const [tail, tick] = await Promise.all([
          fetchMt5Candles(instrumentId, interval, { count: 2 }),
          fetchMt5Tick(instrumentId),
        ]);
        if (cancelled) return;

        setSource("xm-mt5");
        setLivePrice(tick.mid);
        setCandles((prev) => applyTickToLast(mergeTail(prev, tail), tick.mid));
        setLastUpdated(new Date());
        setError(null);
      } catch (e) {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : "MT5 poll failed";
        // Keep showing last data; banner only
        setError(`Refresh failed: ${msg}`);
      }
    };

    const pollYahoo = async () => {
      try {
        const data = await fetchYahooCandles(instrument.yahooSymbol, interval);
        if (cancelled) return;
        setCandles(data);
        setLivePrice(data.length ? data[data.length - 1].close : null);
        setLastUpdated(new Date());
      } catch (e) {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : "Yahoo refresh failed";
        setError(`Refresh failed: ${msg}. Showing last known data.`);
      }
    };

    const id = window.setInterval(() => {
      if (sourceRef.current === "xm-mt5") {
        void pollMt5();
      } else {
        // Opportunistically re-check MT5 while on Yahoo
        void (async () => {
          const health = await fetchHealth();
          if (cancelled) return;
          if (health?.ok && health.symbols?.[instrumentId]) {
            void loadFull(true);
            return;
          }
          void pollYahoo();
        })();
      }
    }, source === "xm-mt5" ? MT5_POLL_MS : YAHOO_REFRESH_MS);

    // Immediate first poll shortly after mount when MT5
    const kick =
      source === "xm-mt5"
        ? window.setTimeout(() => void pollMt5(), 400)
        : undefined;

    return () => {
      cancelled = true;
      window.clearInterval(id);
      if (kick != null) window.clearTimeout(kick);
    };
  }, [source, instrumentId, interval, instrument.yahooSymbol, loadFull]);

  const asia = useMemo(
    () => (candles.length ? computeAsianRange(candles, sessionMode) : null),
    [candles, sessionMode],
  );

  const price =
    livePrice != null
      ? livePrice
      : candles.length
        ? candles[candles.length - 1].close
        : null;

  const plan = useMemo(() => {
    if (!asia || price == null) return null;
    return buildTradePlan(asia, price, instrument);
  }, [asia, price, instrument]);

  const priceFmt =
    price != null
      ? price.toLocaleString(undefined, {
          minimumFractionDigits: instrument.priceDecimals,
          maximumFractionDigits: instrument.priceDecimals,
        })
      : "—";

  const mt5Symbol = mt5Health?.symbols?.[instrumentId];
  const statusLine =
    source === "xm-mt5"
      ? `XM live · ${mt5Symbol ?? instrument.label}${
          mt5Health?.server ? ` · ${mt5Health.server}` : ""
        }`
      : `Yahoo delayed (${instrument.yahooSymbol}) — MT5 offline. Educational levels only.`;

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <header className="border-b border-border bg-ink-elevated">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3">
          <div className="flex items-center gap-2">
            <ChartLine size={22} weight="bold" className="text-gold" />
            <div>
              <h1 className="text-sm font-semibold leading-tight text-fg">
                Asian Range Analyzer
              </h1>
              <p className="text-[11px] text-fg-muted">
                Gold · US30 · US100 support / resistance desk
              </p>
            </div>
          </div>

          <div
            className="flex flex-wrap gap-1"
            role="group"
            aria-label="Instrument"
          >
            {(Object.keys(INSTRUMENTS) as InstrumentId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setInstrumentId(id)}
                className={`min-h-11 cursor-pointer rounded-md px-3 text-sm font-medium transition-colors ${
                  instrumentId === id
                    ? "bg-gold text-ink"
                    : "bg-ink-muted text-fg-muted hover:text-fg"
                }`}
              >
                {INSTRUMENTS[id].label}
              </button>
            ))}
          </div>

          <div
            className="flex flex-wrap gap-1"
            role="group"
            aria-label="Interval"
          >
            {INTERVALS.map((iv) => (
              <button
                key={iv.id}
                type="button"
                onClick={() => setInterval(iv.id)}
                className={`min-h-11 cursor-pointer rounded-md px-3 text-sm font-medium transition-colors ${
                  interval === iv.id
                    ? "bg-ink-muted text-gold ring-1 ring-gold/50"
                    : "bg-ink text-fg-muted hover:text-fg"
                }`}
              >
                {iv.label}
              </button>
            ))}
          </div>

          <div
            className="flex flex-wrap gap-1"
            role="group"
            aria-label="Asian session"
          >
            <button
              type="button"
              onClick={() => setSessionMode("utc")}
              className={`min-h-11 cursor-pointer rounded-md px-3 text-sm font-medium transition-colors ${
                sessionMode === "utc"
                  ? "bg-ink-muted text-gold ring-1 ring-gold/50"
                  : "bg-ink text-fg-muted hover:text-fg"
              }`}
            >
              Asia UTC
            </button>
            <button
              type="button"
              onClick={() => setSessionMode("tokyo")}
              className={`min-h-11 cursor-pointer rounded-md px-3 text-sm font-medium transition-colors ${
                sessionMode === "tokyo"
                  ? "bg-ink-muted text-gold ring-1 ring-gold/50"
                  : "bg-ink text-fg-muted hover:text-fg"
              }`}
            >
              Tokyo
            </button>
          </div>

          <div className="ml-auto flex items-center gap-3">
            <div className="text-right">
              <div className="text-[11px] uppercase tracking-wide text-fg-muted">
                {instrument.label}
                {source === "xm-mt5" && (
                  <span className="ml-1.5 rounded bg-bull/20 px-1 py-0.5 text-[10px] normal-case text-bull">
                    Live
                  </span>
                )}
              </div>
              <div className="font-mono text-lg font-semibold text-fg">
                {priceFmt}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadFull(false)}
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md border border-border bg-ink text-fg-muted transition-colors hover:text-gold"
              aria-label="Refresh data"
              title="Refresh"
            >
              <ArrowsClockwise
                size={18}
                className={loading ? "animate-spin" : undefined}
              />
            </button>
          </div>
        </div>

        <div className="border-t border-border bg-ink px-4 py-2 text-[11px] text-fg-muted">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-1">
            <span
              className={
                source === "xm-mt5" ? "text-bull" : "text-fg-muted"
              }
            >
              {statusLine}
            </span>
            {lastUpdated && (
              <span className="font-mono">
                Updated {lastUpdated.toLocaleTimeString()}
              </span>
            )}
            {asia?.forming && (
              <span className="rounded bg-gold/15 px-1.5 py-0.5 text-gold">
                Asian session forming
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-[1fr_380px]">
        <div className="flex min-h-[420px] flex-col gap-3 lg:min-h-0">
          {error && candles.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-lg border border-bear/40 bg-bear/10 p-8 text-center">
              <WarningCircle size={32} weight="fill" className="text-bear" />
              <p className="text-sm font-medium text-fg">Could not load chart</p>
              <p className="max-w-md text-sm text-fg-muted">{error}</p>
              <button
                type="button"
                onClick={() => void loadFull(false)}
                className="mt-2 min-h-11 cursor-pointer rounded-md bg-gold px-4 text-sm font-semibold text-ink"
              >
                Retry
              </button>
            </div>
          ) : loading && candles.length === 0 ? (
            <div className="flex flex-1 flex-col justify-center gap-3 rounded-lg border border-border bg-ink-elevated p-6">
              <div className="h-4 w-40 animate-pulse rounded bg-ink-muted" />
              <div className="h-64 animate-pulse rounded bg-ink-muted" />
              <div className="h-3 w-64 animate-pulse rounded bg-ink-muted" />
            </div>
          ) : (
            <>
              {error && (
                <div className="flex items-center gap-2 rounded-md border border-bear/30 bg-bear/10 px-3 py-2 text-sm text-bear">
                  <WarningCircle size={16} weight="fill" />
                  <span>{error}</span>
                </div>
              )}
              <div className="min-h-[420px] flex-1 lg:min-h-[560px]">
                <ChartPanel
                  candles={candles}
                  asia={asia}
                  plan={plan}
                  priceDecimals={instrument.priceDecimals}
                  livePrice={source === "xm-mt5" ? livePrice : null}
                />
              </div>
            </>
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <TradePlanPanel
            plan={plan}
            asia={asia}
            instrument={instrument}
            price={price}
          />
          <ReentryCard plan={plan} instrument={instrument} />
          <RiskCalculator
            plan={plan}
            instrument={instrument}
            accountBalance={accountBalance}
            lots={lots}
            dollarsPerPoint={dollarsPerPoint}
            onAccountChange={setAccountBalance}
            onLotsChange={setLots}
            onDollarsPerPointChange={setDollarsPerPoint}
          />
        </aside>
      </main>

      <footer className="border-t border-border px-4 py-3 text-center text-[11px] text-fg-muted">
        Not financial advice. Levels from Asian session high/low. Verify
        contract specs with your broker before risking capital.
      </footer>
    </div>
  );
}
