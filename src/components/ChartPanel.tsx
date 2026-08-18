import { useEffect, useRef } from "react";
import {
  createChart,
  CandlestickSeries,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type CandlestickData,
  type Time,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type IPriceLine,
} from "lightweight-charts";
import type { Candle } from "../lib/candles";
import type { AsianRange } from "../lib/asianRange";
import type { TradePlan } from "../lib/tradePlan";

interface ChartPanelProps {
  candles: Candle[];
  asia: AsianRange | null;
  plan: TradePlan | null;
  priceDecimals: number;
  /** Live mid/last from MT5 tick; optional last-price line. */
  livePrice?: number | null;
}

function toCandleData(c: Candle): CandlestickData<Time> {
  return {
    time: c.time as Time,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
  };
}

export function ChartPanel({
  candles,
  asia,
  plan,
  priceDecimals,
  livePrice = null,
}: ChartPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);
  const liveLineRef = useRef<IPriceLine | null>(null);
  const fittedKeyRef = useRef<string | null>(null);
  const lastFullLenRef = useRef(0);

  useEffect(() => {
    if (!containerRef.current) return;

    const chart = createChart(containerRef.current, {
      layout: {
        background: { color: "#12141A" },
        textColor: "#8B919E",
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.04)" },
        horzLines: { color: "rgba(255,255,255,0.04)" },
      },
      crosshair: {
        vertLine: {
          color: "rgba(196,163,90,0.4)",
          labelBackgroundColor: "#C4A35A",
        },
        horzLine: {
          color: "rgba(196,163,90,0.4)",
          labelBackgroundColor: "#C4A35A",
        },
      },
      rightPriceScale: {
        borderColor: "rgba(255,255,255,0.08)",
        scaleMargins: { top: 0.08, bottom: 0.08 },
      },
      timeScale: {
        borderColor: "rgba(255,255,255,0.08)",
        timeVisible: true,
        secondsVisible: false,
      },
      autoSize: true,
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#3D9A7A",
      downColor: "#C45C4A",
      borderUpColor: "#3D9A7A",
      borderDownColor: "#C45C4A",
      wickUpColor: "#3D9A7A",
      wickDownColor: "#C45C4A",
      priceFormat: {
        type: "price",
        precision: priceDecimals,
        minMove: Math.pow(10, -priceDecimals),
      },
    });

    markersRef.current = createSeriesMarkers(series, []);
    chartRef.current = chart;
    seriesRef.current = series;
    fittedKeyRef.current = null;
    lastFullLenRef.current = 0;

    const onResize = () => {
      if (containerRef.current) {
        chart.applyOptions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };
    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("resize", onResize);
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      markersRef.current = null;
      liveLineRef.current = null;
      priceLinesRef.current = [];
    };
  }, [priceDecimals]);

  // Full / incremental candle updates — fitContent only on first load or instrument reset
  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;
    if (!series || !chart || candles.length === 0) return;

    const firstTime = candles[0].time;
    const fitKey = `${firstTime}:${priceDecimals}`;
    const shouldFit = fittedKeyRef.current !== fitKey;
    const len = candles.length;
    const prevLen = lastFullLenRef.current;

    if (shouldFit || len < prevLen - 2 || Math.abs(len - prevLen) > 5) {
      series.setData(candles.map(toCandleData));
      chart.timeScale().fitContent();
      fittedKeyRef.current = fitKey;
    } else {
      // Update last 1–2 bars only to avoid resetting zoom
      const start = Math.max(0, len - 2);
      for (let i = start; i < len; i++) {
        series.update(toCandleData(candles[i]));
      }
    }
    lastFullLenRef.current = len;

    for (const line of priceLinesRef.current) {
      try {
        series.removePriceLine(line);
      } catch {
        /* already removed */
      }
    }
    priceLinesRef.current = [];

    const addLine = (
      price: number,
      color: string,
      title: string,
      lineStyle: 0 | 1 | 2 | 3 | 4 = 2,
    ) => {
      const line = series.createPriceLine({
        price,
        color,
        lineWidth: 1,
        lineStyle,
        axisLabelVisible: true,
        title,
      });
      priceLinesRef.current.push(line);
    };

    if (asia) {
      addLine(asia.high, "#C4A35A", "Asia H", 0);
      addLine(asia.mid, "rgba(196,163,90,0.55)", "Asia M", 2);
      addLine(asia.low, "#C4A35A", "Asia L", 0);
    }

    if (plan) {
      addLine(plan.stop, "#C45C4A", "SL", 0);
      addLine(plan.tp1, "#3D9A7A", "TP1", 2);
      addLine(plan.tp2, "#3D9A7A", "TP2", 2);
      addLine(plan.tp3, "#3D9A7A", "TP3", 2);
      if (plan.reentryPrice != null && plan.farFromLevels) {
        addLine(plan.reentryPrice, "#6B8FBF", "Re-entry", 1);
      }
    }

    const markers: SeriesMarker<Time>[] = [];
    if (asia && candles.length > 0) {
      const startCandle = candles.find((c) => c.time >= asia.startUnix);
      if (startCandle) {
        markers.push({
          time: startCandle.time as Time,
          position: "aboveBar",
          color: "#C4A35A",
          shape: "arrowDown",
          text: asia.forming ? "Asia forming" : "Asia open",
        });
      }
    }
    markersRef.current?.setMarkers(markers);
  }, [candles, asia, plan, priceDecimals]);

  // Live last-price line from tick mid
  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;

    if (liveLineRef.current) {
      try {
        series.removePriceLine(liveLineRef.current);
      } catch {
        /* ignore */
      }
      liveLineRef.current = null;
    }

    if (livePrice == null || !Number.isFinite(livePrice)) return;

    liveLineRef.current = series.createPriceLine({
      price: livePrice,
      color: "rgba(232,234,239,0.55)",
      lineWidth: 1,
      lineStyle: 2,
      axisLabelVisible: true,
      title: "Last",
    });
  }, [livePrice]);

  return (
    <div className="relative h-full min-h-[320px] w-full overflow-hidden rounded-lg border border-border bg-ink">
      <div ref={containerRef} className="absolute inset-0" />
      {asia && (
        <div className="pointer-events-none absolute left-3 top-3 z-10 rounded border border-border bg-ink-elevated/90 px-2.5 py-1.5 text-[11px] text-fg-muted backdrop-blur-sm">
          <span className="font-medium text-gold">{asia.label}</span>
          {asia.forming && (
            <span className="ml-2 rounded bg-gold/15 px-1.5 py-0.5 text-gold">
              Forming
            </span>
          )}
          {!asia.forming && (
            <span className="ml-2 rounded bg-fg-muted/15 px-1.5 py-0.5">
              Locked
            </span>
          )}
        </div>
      )}
    </div>
  );
}
