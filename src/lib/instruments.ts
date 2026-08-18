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
    description: "XAUUSD CFD via GC=F (100 oz / lot)",
  },
  us30: {
    id: "us30",
    label: "US30",
    yahooSymbol: "YM=F",
    dollarsPerPointPerLot: 1,
    minStopBuffer: 5,
    priceDecimals: 1,
    description: "Dow CFD via YM=F ($1 / point / lot)",
  },
  us100: {
    id: "us100",
    label: "US100",
    yahooSymbol: "NQ=F",
    dollarsPerPointPerLot: 1,
    minStopBuffer: 5,
    priceDecimals: 1,
    description: "Nasdaq CFD via NQ=F ($1 / point / lot)",
  },
};

export const INTERVALS: { id: Interval; label: string }[] = [
  { id: "1m", label: "1m" },
  { id: "5m", label: "5m" },
  { id: "15m", label: "15m" },
];
