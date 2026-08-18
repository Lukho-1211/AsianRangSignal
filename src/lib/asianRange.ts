import type { Candle } from "./candles";

export type SessionMode = "utc" | "tokyo";

export interface AsianRange {
  high: number;
  low: number;
  mid: number;
  range: number;
  startUnix: number;
  endUnix: number;
  forming: boolean;
  mode: SessionMode;
  label: string;
}

/** Session window in UTC minutes from midnight. */
function sessionWindowUtc(mode: SessionMode): { startMin: number; endMin: number } {
  if (mode === "tokyo") {
    // Tokyo 00:00–09:00 JST = 15:00–24:00 UTC previous calendar day (UTC+9)
    // Represented as 15:00–24:00 UTC (same calendar day in UTC for the JST night).
    // Actually: JST 00:00 = UTC 15:00 (prev day). JST 09:00 = UTC 00:00.
    // For a given "Tokyo session" ending at JST 09:00 on day D:
    // start = UTC 15:00 on day D-1, end = UTC 00:00 on day D.
    return { startMin: 15 * 60, endMin: 24 * 60 }; // handled specially below
  }
  // ICT-style Asia: 00:00–08:00 UTC
  return { startMin: 0, endMin: 8 * 60 };
}

function utcDayStart(unixSec: number): number {
  const d = new Date(unixSec * 1000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 1000;
}

function minutesOfDayUtc(unixSec: number): number {
  const d = new Date(unixSec * 1000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

/**
 * Resolve the Asian session that is currently forming or the last completed one.
 * For Tokyo mode: session is JST 00:00–09:00 = UTC 15:00 (D-1) to 00:00 (D).
 */
export function resolveSessionBounds(
  nowUnix: number,
  mode: SessionMode,
): { startUnix: number; endUnix: number; forming: boolean } {
  if (mode === "utc") {
    const dayStart = utcDayStart(nowUnix);
    const startUnix = dayStart;
    const endUnix = dayStart + 8 * 3600;
    if (nowUnix < endUnix) {
      // Still in or before today's Asia window
      if (nowUnix >= startUnix) {
        return { startUnix, endUnix, forming: true };
      }
      // Before today's open: use yesterday's completed range
      return {
        startUnix: startUnix - 86400,
        endUnix: endUnix - 86400,
        forming: false,
      };
    }
    // After today's Asia close: use today's completed range
    return { startUnix, endUnix, forming: false };
  }

  // Tokyo: JST midnight to 09:00.
  // Current UTC time maps to a Tokyo calendar day via +9h offset.
  const jstOffset = 9 * 3600;
  const jstNow = nowUnix + jstOffset;
  const jstDayStart = utcDayStart(jstNow); // midnight JST as unix of that UTC midnight label
  // jstDayStart is Date.UTC of the JST calendar date components wrongly as UTC —
  // easier: take (now + 9h) floor to day, then subtract 9h for UTC of JST midnight.
  const jstMidnightUtc = jstDayStart - jstOffset;
  const sessionStart = jstMidnightUtc; // 00:00 JST
  const sessionEnd = jstMidnightUtc + 9 * 3600; // 09:00 JST

  if (nowUnix < sessionEnd) {
    if (nowUnix >= sessionStart) {
      return { startUnix: sessionStart, endUnix: sessionEnd, forming: true };
    }
    // Before today's Tokyo open: previous session
    return {
      startUnix: sessionStart - 86400,
      endUnix: sessionEnd - 86400,
      forming: false,
    };
  }
  return { startUnix: sessionStart, endUnix: sessionEnd, forming: false };
}

export function computeAsianRange(
  candles: Candle[],
  mode: SessionMode,
  nowUnix: number = Math.floor(Date.now() / 1000),
): AsianRange | null {
  const bounds = resolveSessionBounds(nowUnix, mode);
  const inSession = candles.filter(
    (c) => c.time >= bounds.startUnix && c.time < bounds.endUnix,
  );

  if (inSession.length === 0) {
    // Fallback: scan recent days for any session with data
    for (let dayOffset = 0; dayOffset < 5; dayOffset++) {
      const shift = dayOffset * 86400;
      const start = bounds.startUnix - shift;
      const end = bounds.endUnix - shift;
      const slice = candles.filter((c) => c.time >= start && c.time < end);
      if (slice.length > 0) {
        return buildRange(slice, start, end, false, mode);
      }
    }
    return null;
  }

  return buildRange(
    inSession,
    bounds.startUnix,
    bounds.endUnix,
    bounds.forming,
    mode,
  );
}

function buildRange(
  candles: Candle[],
  startUnix: number,
  endUnix: number,
  forming: boolean,
  mode: SessionMode,
): AsianRange {
  let high = -Infinity;
  let low = Infinity;
  for (const c of candles) {
    if (c.high > high) high = c.high;
    if (c.low < low) low = c.low;
  }
  const range = high - low;
  return {
    high,
    low,
    mid: (high + low) / 2,
    range,
    startUnix,
    endUnix,
    forming,
    mode,
    label: mode === "utc" ? "Asia 00:00–08:00 UTC" : "Tokyo 00:00–09:00 JST",
  };
}

/** Unused helper kept for clarity of session window concept. */
export function isInAsianSession(unixSec: number, mode: SessionMode): boolean {
  if (mode === "utc") {
    const m = minutesOfDayUtc(unixSec);
    const { startMin, endMin } = sessionWindowUtc(mode);
    return m >= startMin && m < endMin;
  }
  const bounds = resolveSessionBounds(unixSec, mode);
  return unixSec >= bounds.startUnix && unixSec < bounds.endUnix && bounds.forming;
}
