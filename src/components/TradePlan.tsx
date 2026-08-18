import { formatRr, type TradePlan } from "../lib/tradePlan";
import type { Instrument } from "../lib/instruments";
import type { AsianRange } from "../lib/asianRange";
import {
  ArrowUp,
  ArrowDown,
  PauseCircle,
} from "@phosphor-icons/react";

interface TradePlanPanelProps {
  plan: TradePlan | null;
  asia: AsianRange | null;
  instrument: Instrument;
  price: number | null;
}

function fmt(n: number, decimals: number): string {
  return n.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function TradePlanPanel({
  plan,
  asia,
  instrument,
  price,
}: TradePlanPanelProps) {
  const d = instrument.priceDecimals;

  if (!plan || !asia) {
    return (
      <section className="rounded-lg border border-border bg-ink-elevated p-4">
        <h2 className="text-sm font-semibold text-fg">Trade plan</h2>
        <p className="mt-2 text-sm text-fg-muted">
          Waiting for Asian range data…
        </p>
      </section>
    );
  }

  const BiasIcon =
    plan.bias === "long"
      ? ArrowUp
      : plan.bias === "short"
        ? ArrowDown
        : PauseCircle;
  const biasColor =
    plan.bias === "long"
      ? "text-bull"
      : plan.bias === "short"
        ? "text-bear"
        : "text-gold";
  const biasBg =
    plan.bias === "long"
      ? "bg-bull/15"
      : plan.bias === "short"
        ? "bg-bear/15"
        : "bg-gold/15";

  return (
    <section className="rounded-lg border border-border bg-ink-elevated p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-fg">Trade plan</h2>
        <span
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-xs font-semibold uppercase tracking-wide ${biasBg} ${biasColor}`}
        >
          <BiasIcon size={16} weight="bold" />
          {plan.bias}
        </span>
      </div>

      <p className="mt-2 text-sm text-fg-muted">{plan.summary}</p>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-fg-muted">
            Live
          </dt>
          <dd className="font-mono text-fg">
            {price != null ? fmt(price, d) : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-fg-muted">
            Entry
          </dt>
          <dd className="font-mono text-fg">{fmt(plan.entry, d)}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-fg-muted">
            Stop loss
          </dt>
          <dd className="font-mono text-bear">{fmt(plan.stop, d)}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-fg-muted">
            Asia range
          </dt>
          <dd className="font-mono text-fg">{fmt(asia.range, d)}</dd>
        </div>
      </dl>

      <div className="mt-4 overflow-hidden rounded-md border border-border">
        <table className="w-full text-left text-sm">
          <thead className="bg-ink-muted text-[11px] uppercase tracking-wide text-fg-muted">
            <tr>
              <th className="px-3 py-2 font-medium">Level</th>
              <th className="px-3 py-2 font-medium">Price</th>
              <th className="px-3 py-2 font-medium">R:R</th>
            </tr>
          </thead>
          <tbody className="font-mono divide-y divide-border">
            <tr>
              <td className="px-3 py-2.5 text-bull">TP1</td>
              <td className="px-3 py-2.5">{fmt(plan.tp1, d)}</td>
              <td className="px-3 py-2.5">{formatRr(plan.rr1)}</td>
            </tr>
            <tr>
              <td className="px-3 py-2.5 text-bull">TP2</td>
              <td className="px-3 py-2.5">{fmt(plan.tp2, d)}</td>
              <td className="px-3 py-2.5">{formatRr(plan.rr2)}</td>
            </tr>
            <tr>
              <td className="px-3 py-2.5 text-bull">TP3</td>
              <td className="px-3 py-2.5">{fmt(plan.tp3, d)}</td>
              <td className="px-3 py-2.5">{formatRr(plan.rr3)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
        <div className="rounded border border-border px-2 py-1.5">
          <dt className="text-fg-muted">Asia H</dt>
          <dd className="font-mono text-gold">{fmt(asia.high, d)}</dd>
        </div>
        <div className="rounded border border-border px-2 py-1.5">
          <dt className="text-fg-muted">Asia M</dt>
          <dd className="font-mono text-gold">{fmt(asia.mid, d)}</dd>
        </div>
        <div className="rounded border border-border px-2 py-1.5">
          <dt className="text-fg-muted">Asia L</dt>
          <dd className="font-mono text-gold">{fmt(asia.low, d)}</dd>
        </div>
      </dl>
    </section>
  );
}
