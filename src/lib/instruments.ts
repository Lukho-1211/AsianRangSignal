export type InstrumentId = "gold" | "us30" | "us100";

export type Interval = "1m" | "5m" | "15m";

export interface Instrument {
  id: InstrumentId;
  label: string;
  yahooSymbol: string;
  /** Dollars per 1.0 point move at 1.00 lot (MT5 CFD default). */
  dollarsPerPointPerLot: number;
  /** Minimum stop buffer in price units. */
  minStopBuffer: number;
  priceDecimals: number;
  description: string;
}

export const INSTRUMENTS: Record<InstrumentId, Instrument> = {
  gold: {
    id: "gold",
    label: "Gold",
    yahooSymbol: "GC=F",
    dollarsPerPointPerLot: 100,
    minStopBuffer: 0.5,
    priceDecimals: 2,
    description: "XM GOLD / XAUUSD CFD (Yahoo fallback: GC=F)",
  },
  us30: {
    id: "us30",
    label: "US30",
    yahooSymbol: "YM=F",
    dollarsPerPointPerLot: 1,
    minStopBuffer: 5,
    priceDecimals: 1,
    description: "XM US30 CFD (Yahoo fallback: YM=F)",
  },
  us100: {
    id: "us100",
    label: "US100",
    yahooSymbol: "NQ=F",
    dollarsPerPointPerLot: 1,
    minStopBuffer: 5,
    priceDecimals: 1,
    description: "XM US100 / NAS100 CFD (Yahoo fallback: NQ=F)",
  },
};

export const INTERVALS: { id: Interval; label: string }[] = [
  { id: "1m", label: "1m" },
  { id: "5m", label: "5m" },
  { id: "15m", label: "15m" },
];
