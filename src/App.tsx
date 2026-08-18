import { useCallback, useEffect, useMemo, useState } from "react";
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
import { fetchCandles, type Candle } from "./lib/yahoo";
import { computeAsianRange, type SessionMode } from "./lib/asianRange";
import { buildTradePlan } from "./lib/tradePlan";
import { ChartPanel } from "./components/ChartPanel";
import { TradePlanPanel } from "./components/TradePlan";
import { ReentryCard } from "./components/ReentryCard";
import { RiskCalculator } from "./components/RiskCalculator";

const REFRESH_MS = 45_000;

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
  const [dollarsPerPoint, setDollarsPerPoint] = useState(
    INSTRUMENTS.gold.dollarsPerPointPerLot,
  );

  const instrument = INSTRUMENTS[instrumentId];

  useEffect(() => {
    setDollarsPerPoint(instrument.dollarsPerPointPerLot);
  }, [instrument.dollarsPerPointPerLot]);

  const load = useCallback(
    async (silent = false, signal?: AbortSignal) => {
      if (!silent) setLoading(true);
      if (!silent) setError(null);
      try {
        const data = await fetchCandles(
          instrument.yahooSymbol,
          interval,
          signal,
        );
        if (signal?.aborted) return;
        setCandles(data);
        setLastUpdated(new Date());
        setError(null);
      } catch (e) {
        if (signal?.aborted) return;
        if (e instanceof DOMException && e.name === "AbortError") return;
        const msg =
          e instanceof Error ? e.message : "Failed to load market data";
        setError(msg);
      } finally {
        if (!silent && !signal?.aborted) setLoading(false);
      }
    },
    [instrument.yahooSymbol, interval],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(false, controller.signal);
    const id = window.setInterval(() => {
      void load(true);
    }, REFRESH_MS);
    return () => {
      controller.abort();
      window.clearInterval(id);
    };
  }, [load]);

  const asia = useMemo(
    () => (candles.length ? computeAsianRange(candles, sessionMode) : null),
    [candles, sessionMode],
  );

  const price = candles.length ? candles[candles.length - 1].close : null;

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
              </div>
              <div className="font-mono text-lg font-semibold text-fg">
                {priceFmt}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void load(false)}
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
            <span>
              Delayed public Yahoo quotes ({instrument.yahooSymbol}) — not your
              broker feed. Educational levels only.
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
                onClick={() => void load(false)}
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
                  <span>
                    Refresh failed: {error}. Showing last known data.
                  </span>
                </div>
              )}
              <div className="min-h-[420px] flex-1 lg:min-h-[560px]">
                <ChartPanel
                  candles={candles}
                  asia={asia}
                  plan={plan}
                  priceDecimals={instrument.priceDecimals}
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
