# Security review summary

## Resolved controls

- Runtime CDN imports of `@solana/web3.js` are removed.
- Live swap signing and sending are disabled. The PWA can only construct and validate offers in its current secure mode.
- Full wallet mint balances are not sold automatically.
- A strict Content Security Policy blocks third-party scripts and wallet-draining third-party frames.
- Live slippage is capped below 500 basis points.
- Real swaps require future local transaction parsing and allowlisting before signing can be enabled.

## Remaining deployment controls

- Deploy only over HTTPS.
- Prefer public, pinned API endpoints and independent on-chain or secondary price validation.
- Keep live signing disabled until transaction instructions are independently parsed and allowlisted.
- Do not store private keys, seed phrases, or secret environment values in browser storage or source.
