import { useMemo } from "react";
import { Warning } from "@phosphor-icons/react";
import type { TradePlan } from "../lib/tradePlan";
import type { Instrument } from "../lib/instruments";
import { computePnl, formatMoney } from "../lib/pnl";

interface RiskCalculatorProps {
  plan: TradePlan | null;
  instrument: Instrument;
  accountBalance: number;
  lots: number;
  dollarsPerPoint: number;
  onAccountChange: (v: number) => void;
  onLotsChange: (v: number) => void;
  onDollarsPerPointChange: (v: number) => void;
}

export function RiskCalculator({
  plan,
  instrument,
  accountBalance,
  lots,
  dollarsPerPoint,
  onAccountChange,
  onLotsChange,
  onDollarsPerPointChange,
}: RiskCalculatorProps) {
  const pnl = useMemo(() => {
    if (!plan) return null;
    return computePnl({
      entry: plan.entry,
      stop: plan.stop,
      tp1: plan.tp1,
      tp2: plan.tp2,
      tp3: plan.tp3,
      lots,
      dollarsPerPointPerLot: dollarsPerPoint,
      accountBalance,
    });
  }, [plan, lots, dollarsPerPoint, accountBalance]);

  return (
    <section className="rounded-lg border border-border bg-ink-elevated p-4">
      <h2 className="text-sm font-semibold text-fg">Account & risk</h2>
      <p className="mt-1 text-[11px] text-fg-muted">
        MT5 CFD math. Default: {instrument.description}. Override $/point if
        your broker differs.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <label className="block text-sm">
          <span className="mb-1.5 block text-[11px] uppercase tracking-wide text-fg-muted">
            Account (USD)
          </span>
          <input
            type="number"
            min={0}
            step={100}
            value={accountBalance}
            onChange={(e) => onAccountChange(Number(e.target.value) || 0)}
            className="min-h-11 w-full rounded-md border border-border bg-ink px-3 font-mono text-fg outline-none focus:border-gold"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block text-[11px] uppercase tracking-wide text-fg-muted">
            Lot size
          </span>
          <input
            type="number"
            min={0.01}
            step={0.01}
            value={lots}
            onChange={(e) => onLotsChange(Number(e.target.value) || 0)}
            className="min-h-11 w-full rounded-md border border-border bg-ink px-3 font-mono text-fg outline-none focus:border-gold"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block text-[11px] uppercase tracking-wide text-fg-muted">
            $ / point / 1.00 lot
          </span>
          <input
            type="number"
            min={0.01}
            step={0.01}
            value={dollarsPerPoint}
            onChange={(e) =>
              onDollarsPerPointChange(Number(e.target.value) || 0)
            }
            className="min-h-11 w-full rounded-md border border-border bg-ink px-3 font-mono text-fg outline-none focus:border-gold"
          />
        </label>
      </div>

      {pnl && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-ink px-3 py-3">
            <div>
              <div className="text-[11px] uppercase tracking-wide text-fg-muted">
                Risk at SL
              </div>
              <div className="font-mono text-lg text-bear">
                {formatMoney(pnl.riskDollars)}
              </div>
            </div>
            <div className="h-8 w-px bg-border" />
            <div>
              <div className="text-[11px] uppercase tracking-wide text-fg-muted">
                Of account
              </div>
              <div
                className={`font-mono text-lg ${
                  pnl.overRisk ? "text-bear" : "text-fg"
                }`}
              >
                {pnl.riskPercent.toFixed(2)}%
              </div>
            </div>
            {pnl.overRisk && (
              <div className="flex items-center gap-1.5 text-xs text-bear">
                <Warning size={16} weight="fill" />
                Over 2% risk
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 text-sm">
            <div className="rounded-md border border-border px-3 py-2.5">
              <div className="text-[11px] text-fg-muted">Win @ TP1</div>
              <div className="font-mono text-bull">
                {formatMoney(pnl.win1)}
              </div>
            </div>
            <div className="rounded-md border border-border px-3 py-2.5">
              <div className="text-[11px] text-fg-muted">Win @ TP2</div>
              <div className="font-mono text-bull">
                {formatMoney(pnl.win2)}
              </div>
            </div>
            <div className="rounded-md border border-border px-3 py-2.5">
              <div className="text-[11px] text-fg-muted">Win @ TP3</div>
              <div className="font-mono text-bull">
                {formatMoney(pnl.win3)}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
