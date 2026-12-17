# SafeScalpEA for MetaTrader 5

This is a demo-only MQL5 Expert Advisor. It refuses to initialize on real-money accounts. It uses a closed-bar M5 EMA(9/21) trend and RSI(14) cross, filtered by M15 EMA(50), ATR-based stops, and spread-to-ATR checks.

## Risk controls

- 0.25% account-equity risk per trade, sized with `OrderCalcProfit`.
- At most three simultaneous EA positions across charts using the same magic number.
- Hard parameter ceilings: maximum 0.5% risk per trade, 2% daily loss, and 5% peak-to-current account drawdown.
- 2% daily loss lock and 5% account drawdown lock prevent new entries; the EA attempts to close its own open position when its risk lock trips.
- Maximum 12 entry deals per symbol, magic number, and server day.
- One position per symbol. It will not open into a symbol position it cannot identify as its own.
- ATR stop and target, break-even stop, ATR trailing stop, and time-based exit after 12 M5 bars.
- No martingale, grid, averaging down, or recovery sizing.

Risk locks and equity baselines use MT5 terminal global variables. The daily baseline is the account equity when the first EA instance starts that server day. Peak equity persists across restarts; reaching the account drawdown limit locks the EA until its `SafeScalp.*.ACCOUNT_LOCK` variable is reset deliberately. Removing terminal global variables can reset these protections; do not clear them while trading.

## Install and test

MT5 Expert Advisors run in the desktop MetaTrader 5 terminal or on an MT5 VPS, not inside the iPhone app.

1. In MT5 desktop, sign in to a broker **demo** account and open **File → Open Data Folder**.
2. Copy `SafeScalpEA.mq5` into `MQL5/Experts/`.
3. Open it in MetaEditor, compile, then refresh **Navigator → Expert Advisors** in MT5.
4. Attach one copy to each desired instrument chart, allow algorithmic trading, and verify the account name says **Demo**.
5. Run it in Strategy Tester and on demo for an extended period before considering any other use.

Use the broker's exact symbol names and ensure the chart has M5 and M15 history. Scalping is highly sensitive to spread, latency, fills, and broker execution. The safeguards reduce exposure but cannot guarantee profits or prevent gaps, rejection, platform failures, or losses.

The EA source is provided for review; it has not been compiled or run in MetaEditor in this Linux environment. It has no news-calendar filter. Keep it demo-only.
