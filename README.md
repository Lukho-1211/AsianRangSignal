# Asian Range Analyzer

Local trading desk for **Gold**, **US30**, and **US100**. Marks support and resistance from the Asian session high/low, then shows stop loss, three take-profits, risk/reward, re-entry advice, and dollar P/L from your account size and lot size.

## Live feed (XM MetaTrader 5)

Quotes come from your **logged-in XM MT5 terminal** via a small local Python server. Yahoo Finance is only used as a delayed fallback if MT5 is closed.

### 1. Open XM MT5

- Log into your XM account
- Add **GOLD**, **US30**, and **US100** (or your broker’s equivalents) to Market Watch

### 2. Start the MT5 feed

```bash
pip install -r feed/requirements.txt
npm run feed
```

Leave that process running (`http://127.0.0.1:8765`).

### 3. Start the app

```bash
npm install
npm run dev
```

Open http://localhost:5173

Status bar shows `XM live · GOLD · <server>` when connected, or a Yahoo delayed banner if MT5 is offline.

## Features

- Live XM candles via MetaTrader 5 (`GOLD` / `US30` / `US100` auto-mapped)
- Delayed Yahoo Finance fallback (`GC=F`, `YM=F`, `NQ=F`) via Vite proxy
- Asian session: **00:00–08:00 UTC** or **Tokyo 00:00–09:00 JST**
- Chart overlays: Asia high / mid / low, SL, TP1–TP3, re-entry
- MT5 CFD risk calculator (account $ + lots + $/point override)

## Note

Educational tool only. Prefer the XM live feed for levels that match the account you trade.
