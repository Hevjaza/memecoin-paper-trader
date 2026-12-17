# Meme Paper Trader

Static Safari PWA for Solana paper trading. It reads public DexScreener prices and stores simulated balances in browser storage. It never connects to a wallet or submits transactions.

## Publish

Publish this folder as the root of a GitHub Pages site (branch `main`, folder `/`). Open the resulting HTTPS URL in Safari on iPhone, then choose **Share → Add to Home Screen**.

The app only polls while open, and the 5/20 moving-average strategy needs 21 price samples before a first possible signal.
