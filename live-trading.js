(function (root, factory) {
  root.PhantomLiveTrading = factory();
})(globalThis, function () {
  const SOL_MINT = "So11111111111111111111111111111111111111112";
  const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  const JUPITER_QUOTE_URL = "https://lite-api.jup.ag/swap/v1/quote";
  const JUPITER_SWAP_URL = "https://lite-api.jup.ag/swap/v1/swap";

  function getProvider() {
    if (window.phantom?.solana?.isPhantom) {
      return window.phantom.solana;
    }
    if (window.solana?.isPhantom) {
      return window.solana;
    }
    return null;
  }

  async function connect() {
    const provider = getProvider();
    if (!provider) {
      throw new Error(
        "Phantom hittades inte. Öppna appen i Phantom's webbläsare eller från en Safari-flik med Phantom-tillägget/anslutningen aktiverad.",
      );
    }
    const response = await provider.connect();
    const publicKey = response?.publicKey || provider.publicKey;
    if (!publicKey) {
      throw new Error("Phantom anslöts men returnerade ingen publik adress.");
    }
    return { provider, publicKey: publicKey.toString() };
  }

  function baseUnits(amount, decimals) {
    const [whole = "0", fraction = ""] = String(amount).split(".");
    const padded = (fraction + "0".repeat(decimals)).slice(0, decimals);
    return (BigInt(whole || "0") * 10n ** BigInt(decimals) + BigInt(padded || "0")).toString();
  }

  async function fetchTokenBalance(publicKey, mint) {
    const web3 = await import("https://esm.sh/@solana/web3.js@1.98.4");
    const connection = new web3.Connection("https://api.mainnet-beta.solana.com", "confirmed");
    const owner = new web3.PublicKey(publicKey);
    const mintKey = new web3.PublicKey(mint);
    const accounts = await connection.getParsedTokenAccountsByOwner(owner, { mint: mintKey });
    let total = 0;
    let decimals = null;
    for (const account of accounts.value) {
      const parsed = account.account.data.parsed?.info?.tokenAmount;
      if (!parsed) continue;
      total += Number(parsed.uiAmount || 0);
      if (decimals === null) decimals = Number(parsed.decimals);
    }
    if (decimals === null) {
      throw new Error("Ingen tokenbalance hittades i Phantom för denna mint.");
    }
    return { amount: total, decimals };
  }

  async function getQuote(inputMint, outputMint, amount, slippageBps) {
    const params = new URLSearchParams({
      inputMint,
      outputMint,
      amount: String(amount),
      slippageBps: String(slippageBps),
      restrictIntermediateTokens: "true",
    });
    const response = await fetch(`${JUPITER_QUOTE_URL}?${params}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`Jupiter kunde inte skapa en offert (HTTP ${response.status}).`);
    }
    const quote = await response.json();
    if (!quote?.routePlan?.length) {
      throw new Error("Jupiter hittade ingen likvid swapväg.");
    }
    return quote;
  }

  async function buildAndSignSwap(provider, publicKey, quote) {
    const response = await fetch(JUPITER_SWAP_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        quoteResponse: quote,
        userPublicKey: publicKey,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
        prioritizationFeeLamports: "auto",
      }),
    });
    if (!response.ok) {
      throw new Error(`Jupiter kunde inte bygga transaktionen (HTTP ${response.status}).`);
    }
    const data = await response.json();
    if (!data?.swapTransaction) {
      throw new Error("Jupiter returnerade ingen signerbar transaktion.");
    }

    const web3 = await import("https://esm.sh/@solana/web3.js@1.98.4");
    const binary = atob(data.swapTransaction);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    const transaction = web3.Transaction.from(bytes);
    const signed = await provider.signAndSendTransaction(transaction);
    return typeof signed === "string" ? signed : signed?.signature;
  }

  async function buy(provider, publicKey, tokenMint, usdAmount, slippageBps) {
    if (!Number.isFinite(usdAmount) || usdAmount <= 0) {
      throw new Error("Live-köpbeloppet måste vara större än noll.");
    }
    const amount = baseUnits(usdAmount, 6);
    const quote = await getQuote(USDC_MINT, tokenMint, amount, slippageBps);
    const signature = await buildAndSignSwap(provider, publicKey, quote);
    if (!signature) {
      throw new Error("Phantom returnerade ingen transaktionssignatur.");
    }
    return { signature, quote, amount };
  }

  async function sell(provider, publicKey, tokenMint, slippageBps) {
    const balance = await fetchTokenBalance(publicKey, tokenMint);
    if (balance.amount <= 0) {
      throw new Error("Ingen memecoin-token fanns i Phantom att sälja.");
    }
    const amount = baseUnits(balance.amount, balance.decimals);
    if (BigInt(amount) <= 0n) {
      throw new Error("Memecoin-balansen är för liten att sälja.");
    }
    const quote = await getQuote(tokenMint, USDC_MINT, amount, slippageBps);
    const signature = await buildAndSignSwap(provider, publicKey, quote);
    if (!signature) {
      throw new Error("Phantom returnerade ingen transaktionssignatur.");
    }
    return { signature, quote, amount };
  }

  return {
    SOL_MINT,
    USDC_MINT,
    getProvider,
    connect,
    buy,
    sell,
  };
});
