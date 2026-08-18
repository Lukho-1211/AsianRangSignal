export interface PnlInput {
  entry: number;
  stop: number;
  tp1: number;
  tp2: number;
  tp3: number;
  lots: number;
  dollarsPerPointPerLot: number;
  accountBalance: number;
}

export interface PnlResult {
  riskDollars: number;
  riskPercent: number;
  win1: number;
  win2: number;
  win3: number;
  overRisk: boolean;
}

export function computePnl(input: PnlInput): PnlResult {
  const {
    entry,
    stop,
    tp1,
    tp2,
    tp3,
    lots,
    dollarsPerPointPerLot,
    accountBalance,
  } = input;

  const pointValue = dollarsPerPointPerLot * lots;
  const riskDollars = Math.abs(entry - stop) * pointValue;
  const win1 = Math.abs(tp1 - entry) * pointValue;
  const win2 = Math.abs(tp2 - entry) * pointValue;
  const win3 = Math.abs(tp3 - entry) * pointValue;
  const riskPercent =
    accountBalance > 0 ? (riskDollars / accountBalance) * 100 : 0;

  return {
    riskDollars,
    riskPercent,
    win1,
    win2,
    win3,
    overRisk: riskPercent > 2,
  };
}

export function formatMoney(n: number, decimals = 2): string {
  const sign = n < 0 ? "-" : "";
  return `${sign}$${Math.abs(n).toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}
