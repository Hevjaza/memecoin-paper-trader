# Meme Paper Trader

Static Safari PWA for Solana paper trading. It scans public Pump.fun and DexScreener discovery feeds, ranks eligible Solana pools by liquidity, and can automatically paper-track the highest-ranked candidate. It reads public prices and stores simulated balances in browser storage. It never submits transactions.

## Publish

Publish this folder as the root of a GitHub Pages site (branch `main`, folder `/`). Open the resulting HTTPS URL in Safari on iPhone, then choose **Share → Add to Home Screen**.

The app only scans and polls while open. Discovery refreshes every minute; the selected token price refreshes every 15 seconds by default. The 5/20 moving-average strategy needs 21 price samples before a first possible signal. Candidate availability depends on the public APIs and the liquidity/age filters.

## MT5 demo EA

The `mt5/` folder contains a separate demo-only MQL5 Expert Advisor that automatically buys and sells from M5/M15 signals with strict risk limits. It runs in MetaTrader 5 desktop/VPS, not on iPhone, and refuses live accounts. See [`mt5/README.md`](./mt5/README.md) for install instructions.
