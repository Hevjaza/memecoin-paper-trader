(function (root, factory) {
  const engine = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = engine;
  }
  root.PaperEngine = engine;
})(globalThis, function () {
  const STRATEGY = Object.freeze({
    fastWindow: 5,
    slowWindow: 20,
    feeBps: 100,
    slippageBps: 50,
    maxPositionFraction: 0.25,
    stopLossFraction: 0.2,
  });

  function createPortfolio(tokenAddress, initialCash) {
    if (!Number.isFinite(initialCash) || initialCash <= 0) {
      throw new Error("Startsaldo måste vara ett positivt tal.");
    }
    return {
      version: 1,
      tokenAddress,
      initialCash,
      config: { ...STRATEGY },
      cash: initialCash,
      prices: [],
      quantity: 0,
      entryPrice: 0,
      entryCost: 0,
      lastPrice: 0,
      symbol: tokenAddress.slice(0, 6),
      liquidityUsd: 0,
      trades: [],
    };
  }

  function restorePortfolio(saved, tokenAddress, initialCash) {
    if (!Array.isArray(saved.prices) || !Array.isArray(saved.trades)) {
      throw new Error("Sparat paper-konto innehåller ogiltiga värden.");
    }
    if (saved.version !== 1) {
      throw new Error("Paper-kontot har ett format som inte stöds.");
    }
    if (saved.tokenAddress !== tokenAddress) {
      throw new Error("Sparat paper-konto tillhör en annan token.");
    }
    if (saved.initialCash !== initialCash || JSON.stringify(saved.config) !== JSON.stringify(STRATEGY)) {
      throw new Error("Ett paper-konto finns med andra inställningar. Ange samma startsaldo eller nollställ kontot.");
    }
    const numbers = [
      saved.cash,
      saved.quantity,
      saved.entryPrice,
      saved.entryCost,
      saved.lastPrice,
      ...saved.prices,
    ];
    if (
      numbers.some((number) => !Number.isFinite(number) || number < 0) ||
      (saved.quantity > 0 && (saved.entryPrice <= 0 || saved.entryCost <= 0))
    ) {
      throw new Error("Sparat paper-konto innehåller ogiltiga värden.");
    }
    return saved;
  }

  function movingAverageCross(prices, fastWindow, slowWindow) {
    if (prices.length < slowWindow + 1) {
      return null;
    }
    const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
    const previousFast = average(prices.slice(-fastWindow - 1, -1));
    const previousSlow = average(prices.slice(-slowWindow - 1, -1));
    const currentFast = average(prices.slice(-fastWindow));
    const currentSlow = average(prices.slice(-slowWindow));
    if (previousFast <= previousSlow && currentFast > currentSlow) {
      return "buy";
    }
    if (previousFast >= previousSlow && currentFast < currentSlow) {
      return "sell";
    }
    return null;
  }

  function updatePortfolio(portfolio, price, timestamp) {
    if (!Number.isFinite(price) || price <= 0) {
      throw new Error("Marknadspriset måste vara positivt.");
    }
    portfolio.prices.push(price);
    portfolio.prices = portfolio.prices.slice(-(STRATEGY.slowWindow + 1));
    portfolio.lastPrice = price;

    const feeRate = STRATEGY.feeBps / 10_000;
    const slippageRate = STRATEGY.slippageBps / 10_000;
    const signal = movingAverageCross(
      portfolio.prices,
      STRATEGY.fastWindow,
      STRATEGY.slowWindow,
    );
    let trade = null;

    if (portfolio.quantity > 0) {
      const stopped = price <= portfolio.entryPrice * (1 - STRATEGY.stopLossFraction);
      if (!stopped && signal !== "sell") {
        return null;
      }
      const fillPrice = price * (1 - slippageRate);
      const gross = portfolio.quantity * fillPrice;
      const fee = gross * feeRate;
      const realizedPnl = gross - fee - portfolio.entryCost;
      trade = {
        timestamp,
        side: "SELL",
        price: fillPrice,
        quantity: portfolio.quantity,
        fee,
        realizedPnl,
        reason: stopped ? "stop-loss" : "moving-average cross",
      };
      portfolio.cash += gross - fee;
      portfolio.quantity = 0;
      portfolio.entryPrice = 0;
      portfolio.entryCost = 0;
    } else {
      if (signal !== "buy") {
        return null;
      }
      const fillPrice = price * (1 + slippageRate);
      const budget = portfolio.cash * STRATEGY.maxPositionFraction;
      const quantity = budget / (fillPrice * (1 + feeRate));
      const gross = quantity * fillPrice;
      const fee = gross * feeRate;
      trade = {
        timestamp,
        side: "BUY",
        price: fillPrice,
        quantity,
        fee,
        realizedPnl: null,
        reason: "moving-average cross",
      };
      portfolio.cash -= gross + fee;
      portfolio.quantity = quantity;
      portfolio.entryPrice = fillPrice;
      portfolio.entryCost = gross + fee;
    }

    portfolio.trades.push(trade);
    return trade;
  }

  return {
    STRATEGY,
    createPortfolio,
    restorePortfolio,
    movingAverageCross,
    updatePortfolio,
  };
});
