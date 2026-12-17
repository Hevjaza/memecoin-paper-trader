(function (root, factory) {
  root.PhantomLiveTrading = factory();
})(globalThis, function () {
  const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  const JUPITER_QUOTE_URL = "https://lite-api.jup.ag/swap/v1/quote";
  let previewCount = 0;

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
      throw new Error("Phantom hittades inte i den här webbläsaren.");
    }
    const response = await provider.connect();
    const publicKey = response?.publicKey || provider.publicKey;
    if (!publicKey) {
      throw new Error("Phantom returnerade ingen publik adress.");
    }
    return { provider, publicKey: publicKey.toString() };
  }

  function baseUnits(amount, decimals) {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Beloppet måste vara ett positivt tal.");
    }
    const [whole = "0", fraction = ""] = String(amount).split(".");
    const padded = (fraction + "0".repeat(decimals)).slice(0, decimals);
    return (BigInt(whole || "0") * 10n ** BigInt(decimals) + BigInt(padded || "0")).toString();
  }

  async function getQuote(inputMint, outputMint, amount, slippageBps) {
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(inputMint) ||
        !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(outputMint)) {
      throw new Error("Mint-adressen är ogiltig.");
    }
    if (!Number.isInteger(slippageBps) || slippageBps < 1 || slippageBps > 500) {
      throw new Error("Slippage måste vara mellan 1 och 500 bps.");
    }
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
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new Error(`Jupiter kunde inte skapa en offert (HTTP ${response.status}).`);
    }
    const quote = await response.json();
    if (!quote?.routePlan?.length || !quote?.inputMint || !quote?.outputMint) {
      throw new Error("Jupiter returnerade ingen giltig swapoffert.");
    }
    if (quote.inputMint !== inputMint || quote.outputMint !== outputMint) {
      throw new Error("Offerten avvek från den begärda mintväxlingen.");
    }
    return quote;
  }

  async function previewBuy(tokenMint, usdAmount, slippageBps) {
    const amount = baseUnits(usdAmount, 6);
    const quote = await getQuote(USDC_MINT, tokenMint, amount, slippageBps);
    previewCount += 1;
    return {
      previewId: previewCount,
      side: "BUY",
      inputMint: USDC_MINT,
      outputMint: tokenMint,
      amount,
      quote,
      canSend: false,
      securityNotice: "Riktig transaktion är låst tills ett lokalt transaktionsvalideringslager har granskats.",
    };
  }

  async function previewSell(tokenMint, usdAmount, slippageBps) {
    if (!Number.isFinite(usdAmount) || usdAmount <= 0) {
      throw new Error("Säljbeloppet måste vara ett positivt tal.");
    }
    const amount = baseUnits(usdAmount, 6);
    const quote = await getQuote(tokenMint, USDC_MINT, amount, slippageBps);
    previewCount += 1;
    return {
      previewId: previewCount,
      side: "SELL",
      inputMint: tokenMint,
      outputMint: USDC_MINT,
      amount,
      quote,
      canSend: false,
      securityNotice: "Ingen automatisk full balansförsäljning är tillåten i detta läge.",
    };
  }

  return {
    USDC_MINT,
    getProvider,
    connect,
    previewBuy,
    previewSell,
  };
});
