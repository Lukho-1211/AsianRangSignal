# Asian Range Analyzer

Local trading desk for **Gold**, **US30**, and **US100**. Marks support and resistance from the Asian session high/low, then shows stop loss, three take-profits, risk/reward, re-entry advice, and dollar P/L from your account size and lot size.

## Run

```bash
npm install
npm run dev
```

Open http://localhost:5173

## Features

- Delayed Yahoo Finance candles (`GC=F`, `YM=F`, `NQ=F`) via Vite proxy
- Asian session: **00:00–08:00 UTC** or **Tokyo 00:00–09:00 JST**
- Chart overlays: Asia high / mid / low, SL, TP1–TP3, re-entry
- MT5 CFD risk calculator (account $ + lots + $/point override)

## Note

Educational tool only. Quotes are delayed public data, not your broker feed.
