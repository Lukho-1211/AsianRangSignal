import type { AsianRange } from "./asianRange";
import type { Instrument } from "./instruments";

export type Bias = "long" | "short" | "wait";

export interface TradePlan {
  bias: Bias;
  entry: number;
  stop: number;
  tp1: number;
  tp2: number;
  tp3: number;
  rr1: number;
  rr2: number;
  rr3: number;
  nearLevel: "high" | "low" | "mid" | "none";
  farFromLevels: boolean;
  reentryPrice: number | null;
  reentryReason: string;
  summary: string;
}

const NEAR_THRESHOLD = 0.35; // fraction of Asian range

function riskReward(entry: number, stop: number, target: number): number {
  const risk = Math.abs(entry - stop);
  if (risk < 1e-9) return 0;
  return Math.abs(target - entry) / risk;
}

function stopBuffer(asia: AsianRange, instrument: Instrument): number {
  return Math.max(asia.range * 0.1, instrument.minStopBuffer);
}

/**
 * Build a trade plan from Asian high/low and current price.
 * Far-from-levels: price > 35% of range from nearest high/low,
 * or already through mid toward the opposite side without a clean retest setup.
 */
export function buildTradePlan(
  asia: AsianRange,
  price: number,
  instrument: Instrument,
): TradePlan {
  const buffer = stopBuffer(asia, instrument);
  const distToLow = Math.abs(price - asia.low);
  const distToHigh = Math.abs(price - asia.high);
  const nearDist = asia.range * NEAR_THRESHOLD;

  const nearLow = distToLow <= nearDist;
  const nearHigh = distToHigh <= nearDist;
  const aboveMid = price > asia.mid;
  const belowMid = price < asia.mid;

  // Broken levels: price beyond range
  const brokeHigh = price > asia.high;
  const brokeLow = price < asia.low;

  let bias: Bias = "wait";
  let farFromLevels = false;
  let nearLevel: TradePlan["nearLevel"] = "none";
  let entry = price;
  let stop = price;
  let tp1 = asia.mid;
  let tp2 = asia.high;
  let tp3 = asia.high + asia.range;
  let reentryPrice: number | null = null;
  let reentryReason = "";
  let summary = "";

  if (brokeHigh) {
    // Prefer retest of broken high as support
    farFromLevels = price - asia.high > nearDist;
    bias = "wait";
    nearLevel = "high";
    reentryPrice = asia.high;
    reentryReason =
      "Price broke Asian high. Wait for a retest of the broken high as support before longing. Do not chase.";
    summary = "Breakout above Asian high — wait for retest.";
    entry = asia.high;
    stop = asia.high - buffer;
    tp1 = asia.high + asia.range * 0.5;
    tp2 = asia.high + asia.range;
    tp3 = asia.high + asia.range * 1.5;
  } else if (brokeLow) {
    farFromLevels = asia.low - price > nearDist;
    bias = "wait";
    nearLevel = "low";
    reentryPrice = asia.low;
    reentryReason =
      "Price broke Asian low. Wait for a retest of the broken low as resistance before shorting. Do not chase.";
    summary = "Breakdown below Asian low — wait for retest.";
    entry = asia.low;
    stop = asia.low + buffer;
    tp1 = asia.low - asia.range * 0.5;
    tp2 = asia.low - asia.range;
    tp3 = asia.low - asia.range * 1.5;
  } else if (nearLow && !aboveMid) {
    bias = "long";
    nearLevel = "low";
    entry = price;
    stop = asia.low - buffer;
    tp1 = asia.mid;
    tp2 = asia.high;
    tp3 = asia.high + asia.range;
    summary = "Price is near Asian low (support). Long setup.";
    reentryReason = "Entry zone is valid at support. Scale in near the low if needed.";
  } else if (nearHigh && !belowMid) {
    bias = "short";
    nearLevel = "high";
    entry = price;
    stop = asia.high + buffer;
    tp1 = asia.mid;
    tp2 = asia.low;
    tp3 = asia.low - asia.range;
    summary = "Price is near Asian high (resistance). Short setup.";
    reentryReason = "Entry zone is valid at resistance. Scale in near the high if needed.";
  } else {
    // Mid-range or far from both edges
    farFromLevels = true;
    bias = "wait";
    if (distToLow <= distToHigh) {
      nearLevel = "low";
      reentryPrice = asia.low;
      reentryReason =
        "Price is too far from Asian low to chase a long. Place a limit near support, or wait for a pullback to mid then low.";
      entry = asia.low;
      stop = asia.low - buffer;
      tp1 = asia.mid;
      tp2 = asia.high;
      tp3 = asia.high + asia.range;
    } else {
      nearLevel = "high";
      reentryPrice = asia.high;
      reentryReason =
        "Price is too far from Asian high to chase a short. Place a limit near resistance, or wait for a bounce to mid then high.";
      entry = asia.high;
      stop = asia.high + buffer;
      tp1 = asia.mid;
      tp2 = asia.low;
      tp3 = asia.low - asia.range;
    }
    // Prefer mid as first pullback if price is past mid away from nearest edge
    const distToMid = Math.abs(price - asia.mid);
    if (distToMid < Math.min(distToLow, distToHigh) && Math.min(distToLow, distToHigh) > nearDist) {
      reentryPrice = asia.mid;
      nearLevel = "mid";
      reentryReason =
        "Price sits in the middle of the Asian range. Wait for a pullback to mid (or the nearer edge) before entering. Do not market-chase.";
      entry = asia.mid;
      if (price > asia.mid) {
        // Suggest short from mid toward low
        stop = asia.high + buffer;
        tp1 = asia.low + asia.range * 0.25;
        tp2 = asia.low;
        tp3 = asia.low - asia.range * 0.5;
      } else {
        stop = asia.low - buffer;
        tp1 = asia.high - asia.range * 0.25;
        tp2 = asia.high;
        tp3 = asia.high + asia.range * 0.5;
      }
    }
    summary = "Far from Asian high/low — wait for a better re-entry.";
  }

  const rr1 = riskReward(entry, stop, tp1);
  const rr2 = riskReward(entry, stop, tp2);
  const rr3 = riskReward(entry, stop, tp3);

  return {
    bias,
    entry,
    stop,
    tp1,
    tp2,
    tp3,
    rr1,
    rr2,
    rr3,
    nearLevel,
    farFromLevels,
    reentryPrice,
    reentryReason,
    summary,
  };
}

export function formatRr(rr: number): string {
  if (!Number.isFinite(rr) || rr <= 0) return "—";
  return `1 : ${rr.toFixed(2)}`;
}
