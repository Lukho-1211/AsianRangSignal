"""
Local XM / MetaTrader 5 candle feed for the Asian Range Analyzer.

Attach to a running, logged-in MT5 terminal and serve OHLC + ticks over HTTP.
"""

from __future__ import annotations

import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import parse_qs, urlparse

try:
    import MetaTrader5 as mt5
except ImportError as exc:  # pragma: no cover
    raise SystemExit(
        "MetaTrader5 package not installed. Run: pip install -r feed/requirements.txt"
    ) from exc

HOST = "127.0.0.1"
PORT = 8765

INSTRUMENT_CANDIDATES: dict[str, list[str]] = {
    "gold": ["GOLD", "GOLD24-7", "XAUUSD", "XAUUSDm", "GOLDm"],
    "us30": ["US30", "US30Cash", "DJ30", "WS30", "US30m"],
    "us100": ["US100", "NAS100", "USTEC", "US100Cash", "US100m", "NAS100Cash"],
}

INTERVAL_MAP = {
    "1m": (mt5.TIMEFRAME_M1, 8000),
    "5m": (mt5.TIMEFRAME_M5, 2000),
    "15m": (mt5.TIMEFRAME_M15, 800),
}

_lock = threading.Lock()
_state: dict[str, Any] = {
    "connected": False,
    "server": None,
    "login": None,
    "symbols": {},
    "time_offset": 0,  # broker_server_unix - utc_unix (approx)
    "error": None,
}


def _json_response(handler: BaseHTTPRequestHandler, status: int, payload: Any) -> None:
    body = json.dumps(payload).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json")
    handler.send_header("Content-Length", str(len(body)))
    handler.send_header("Access-Control-Allow-Origin", "*")
    handler.end_headers()
    handler.wfile.write(body)


def _symbol_exists(name: str) -> bool:
    info = mt5.symbol_info(name)
    return info is not None


def _find_symbol(candidates: list[str]) -> str | None:
    for name in candidates:
        if _symbol_exists(name):
            return name

    # Suffix / prefix scan against Market Watch + available symbols
    all_symbols = mt5.symbols_get()
    if not all_symbols:
        return None

    names = [s.name for s in all_symbols]
    upper_index = {n.upper(): n for n in names}

    for cand in candidates:
        key = cand.upper()
        if key in upper_index:
            return upper_index[key]
        # e.g. GOLD., GOLDm, GOLD#
        for n in names:
            nu = n.upper()
            if nu.startswith(key) and len(nu) <= len(key) + 3:
                return n
            if nu.endswith(key) and len(nu) <= len(key) + 3:
                return n
    return None


def _measure_time_offset(symbol: str) -> int:
    """
    MT5 copy_rates times are broker server time (often GMT+2/+3).
    Estimate offset = broker_unix - wall_utc so we can convert bars to UTC.
    """
    tick = mt5.symbol_info_tick(symbol)
    rates = mt5.copy_rates_from_pos(symbol, mt5.TIMEFRAME_M1, 0, 1)
    if tick is None or rates is None or len(rates) == 0:
        return 0

    wall_utc = int(time.time())
    # Prefer tick.time (server time of last quote) vs wall clock
    broker_now = int(tick.time)
    # Sanity: if tick.time is close to wall, offset ~0 (already UTC-ish)
    offset = broker_now - wall_utc
    # Clamp absurd values (clock skew / closed market)
    if abs(offset) > 24 * 3600:
        # Fall back: compare forming M1 open to wall floor minute
        bar_time = int(rates[0]["time"])
        offset = bar_time - (wall_utc - (wall_utc % 60))
        if abs(offset) > 24 * 3600:
            return 0
    return offset


def connect() -> bool:
    with _lock:
        if not mt5.initialize():
            err = mt5.last_error()
            _state["connected"] = False
            _state["error"] = f"mt5.initialize failed: {err}"
            _state["symbols"] = {}
            return False

        account = mt5.account_info()
        symbols: dict[str, str] = {}
        for instrument, candidates in INSTRUMENT_CANDIDATES.items():
            found = _find_symbol(candidates)
            if found:
                mt5.symbol_select(found, True)
                symbols[instrument] = found

        offset = 0
        probe = next(iter(symbols.values()), None)
        if probe:
            offset = _measure_time_offset(probe)

        _state["connected"] = True
        _state["server"] = account.server if account else None
        _state["login"] = account.login if account else None
        _state["symbols"] = symbols
        _state["time_offset"] = offset
        _state["error"] = None if symbols else "No GOLD/US30/US100 symbols found in Market Watch"
        return True


def ensure_connected() -> bool:
    with _lock:
        if _state["connected"]:
            # Soft ping
            if mt5.terminal_info() is not None:
                return True
            _state["connected"] = False
    return connect()


def resolve_symbol(instrument: str) -> str | None:
    with _lock:
        return _state["symbols"].get(instrument)


def rates_to_candles(rates: Any, offset: int) -> list[dict[str, float | int]]:
    candles: list[dict[str, float | int]] = []
    for row in rates:
        candles.append(
            {
                "time": int(row["time"]) - offset,
                "open": float(row["open"]),
                "high": float(row["high"]),
                "low": float(row["low"]),
                "close": float(row["close"]),
                "volume": float(row["tick_volume"]),
            }
        )
    return candles


def get_candles(instrument: str, interval: str, count: int | None = None) -> list[dict[str, float | int]]:
    if not ensure_connected():
        raise RuntimeError(_state.get("error") or "MT5 not connected")

    symbol = resolve_symbol(instrument)
    if not symbol:
        raise RuntimeError(f"Symbol not mapped for instrument={instrument}")

    if interval not in INTERVAL_MAP:
        raise RuntimeError(f"Unsupported interval={interval}")

    timeframe, default_count = INTERVAL_MAP[interval]
    n = count if count is not None else default_count
    n = max(1, min(n, default_count))

    rates = mt5.copy_rates_from_pos(symbol, timeframe, 0, n)
    if rates is None or len(rates) == 0:
        err = mt5.last_error()
        raise RuntimeError(f"copy_rates failed for {symbol}: {err}")

    with _lock:
        offset = int(_state["time_offset"])

    return rates_to_candles(rates, offset)


def get_tick(instrument: str) -> dict[str, Any]:
    if not ensure_connected():
        raise RuntimeError(_state.get("error") or "MT5 not connected")

    symbol = resolve_symbol(instrument)
    if not symbol:
        raise RuntimeError(f"Symbol not mapped for instrument={instrument}")

    tick = mt5.symbol_info_tick(symbol)
    if tick is None:
        err = mt5.last_error()
        raise RuntimeError(f"symbol_info_tick failed for {symbol}: {err}")

    with _lock:
        offset = int(_state["time_offset"])

    bid = float(tick.bid)
    ask = float(tick.ask)
    last = float(tick.last) if tick.last else (bid + ask) / 2
    mid = (bid + ask) / 2 if bid and ask else last

    return {
        "symbol": symbol,
        "bid": bid,
        "ask": ask,
        "last": last,
        "mid": mid,
        "time": int(tick.time) - offset,
        "time_msc": int(tick.time_msc),
    }


def health_payload() -> dict[str, Any]:
    ensure_connected()
    with _lock:
        return {
            "ok": bool(_state["connected"] and _state["symbols"]),
            "connected": bool(_state["connected"]),
            "server": _state["server"],
            "login": _state["login"],
            "symbols": dict(_state["symbols"]),
            "time_offset": _state["time_offset"],
            "error": _state["error"],
            "source": "xm-mt5",
        }


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt: str, *args: Any) -> None:  # quieter console
        print(f"[mt5-feed] {self.address_string()} - {fmt % args}")

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        qs = parse_qs(parsed.query)

        try:
            if path == "/health":
                _json_response(self, 200, health_payload())
                return

            if path == "/candles":
                instrument = (qs.get("instrument") or ["gold"])[0].lower()
                interval = (qs.get("interval") or ["1m"])[0]
                count_raw = (qs.get("count") or [None])[0]
                count = int(count_raw) if count_raw else None
                candles = get_candles(instrument, interval, count)
                with _lock:
                    symbol = _state["symbols"].get(instrument)
                _json_response(
                    self,
                    200,
                    {
                        "source": "xm-mt5",
                        "instrument": instrument,
                        "symbol": symbol,
                        "interval": interval,
                        "candles": candles,
                    },
                )
                return

            if path == "/tick":
                instrument = (qs.get("instrument") or ["gold"])[0].lower()
                tick = get_tick(instrument)
                _json_response(
                    self,
                    200,
                    {"source": "xm-mt5", "instrument": instrument, **tick},
                )
                return

            _json_response(self, 404, {"error": "not found", "path": path})
        except Exception as exc:  # noqa: BLE001
            _json_response(self, 503, {"error": str(exc)})


def main() -> None:
    print(f"[mt5-feed] Starting on http://{HOST}:{PORT}")
    print("[mt5-feed] Ensure XM MetaTrader 5 is open and logged in.")
    if connect():
        with _lock:
            print(f"[mt5-feed] Connected to {_state['server']} login={_state['login']}")
            print(f"[mt5-feed] Symbols: {_state['symbols']}")
            print(f"[mt5-feed] time_offset={_state['time_offset']}s (broker - UTC)")
    else:
        print(f"[mt5-feed] WARNING: {_state['error']}")
        print("[mt5-feed] Server will keep trying on each request.")

    httpd = ThreadingHTTPServer((HOST, PORT), Handler)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n[mt5-feed] Shutting down")
    finally:
        mt5.shutdown()
        httpd.server_close()


if __name__ == "__main__":
    main()
