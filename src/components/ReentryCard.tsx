import { WarningCircle, ArrowBendUpLeft } from "@phosphor-icons/react";
import type { TradePlan } from "../lib/tradePlan";
import type { Instrument } from "../lib/instruments";

interface ReentryCardProps {
  plan: TradePlan | null;
  instrument: Instrument;
}

export function ReentryCard({ plan, instrument }: ReentryCardProps) {
  if (!plan) return null;

  const showWait = plan.bias === "wait" || plan.farFromLevels;
  if (!showWait && !plan.reentryReason) return null;

  const d = instrument.priceDecimals;

  return (
    <section
      className={`rounded-lg border p-4 ${
        plan.farFromLevels || plan.bias === "wait"
          ? "border-gold/40 bg-gold/10"
          : "border-border bg-ink-elevated"
      }`}
    >
      <div className="flex items-start gap-2">
        {plan.farFromLevels || plan.bias === "wait" ? (
          <WarningCircle
            size={20}
            weight="fill"
            className="mt-0.5 shrink-0 text-gold"
          />
        ) : (
          <ArrowBendUpLeft
            size={20}
            weight="bold"
            className="mt-0.5 shrink-0 text-fg-muted"
          />
        )}
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-fg">
            {plan.farFromLevels || plan.bias === "wait"
              ? "Do not chase — re-entry"
              : "Entry note"}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-fg-muted">
            {plan.reentryReason}
          </p>
          {plan.reentryPrice != null && (
            <p className="mt-3 font-mono text-sm text-gold">
              Suggested level:{" "}
              {plan.reentryPrice.toLocaleString(undefined, {
                minimumFractionDigits: d,
                maximumFractionDigits: d,
              })}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
