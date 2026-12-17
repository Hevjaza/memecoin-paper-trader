const form = document.querySelector("#settings-form");
const tokenInput = document.querySelector("#token-address");
const cashInput = document.querySelector("#starting-cash");
const liquidityInput = document.querySelector("#min-liquidity");
const intervalInput = document.querySelector("#poll-interval");
const startButton = document.querySelector("#start-button");
const stopButton = document.querySelector("#stop-button");
const resetButton = document.querySelector("#reset-button");
const statusElement = document.querySelector("#status");
const priceElement = document.querySelector("#price");
const symbolElement = document.querySelector("#token-symbol");
const equityElement = document.querySelector("#equity");
const returnElement = document.querySelector("#return");
const cashElement = document.querySelector("#cash");
const positionElement = document.querySelector("#position");
const liquidityElement = document.querySelector("#pool-liquidity");
const warmupElement = document.querySelector("#warmup");
const tradeList = document.querySelector("#trade-list");

const addressPattern = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
let currentRun = null;

function stateKey(tokenAddress) {
  return `meme-paper-v1:${tokenAddress}`;
}

function setStatus(text, mode = "") {
  statusElement.textContent = text;
  statusElement.className = `status ${mode}`.trim();
}

function setControlsRunning(running) {
  startButton.disabled = running;
  stopButton.disabled = !running;
  resetButton.disabled = running;
  tokenInput.disabled = running;
  cashInput.disabled = running;
  liquidityInput.disabled = running;
  intervalInput.disabled = running;
}

function appendTrade(trade, symbol) {
  const empty = tradeList.querySelector(".empty");
  if (empty) {
    empty.remove();
  }
  const row = document.createElement("li");
  row.className = trade.side.toLowerCase();
  const pnl = trade.realizedPnl === null
    ? ""
    : ` · P/L ${trade.realizedPnl >= 0 ? "+" : ""}$${trade.realizedPnl.toFixed(2)}`;
  row.textContent =
    `${new Date(trade.timestamp).toLocaleString()} · PAPER ${trade.side} ` +
    `${trade.quantity.toPrecision(6)} ${symbol} at $${trade.price.toPrecision(7)} ` +
    `· avgift $${trade.fee.toFixed(2)} · ${trade.reason}${pnl}`;
  tradeList.prepend(row);
  while (tradeList.children.length > 50) {
    tradeList.lastElementChild.remove();
  }
}

function renderPortfolio(portfolio, price, symbol, liquidityUsd) {
  const equity = portfolio.cash + portfolio.quantity * price;
  const returnPercent = (equity / portfolio.initialCash - 1) * 100;
  priceElement.textContent = `$${price.toPrecision(8)}`;
  symbolElement.textContent = symbol;
  equityElement.textContent = `$${equity.toFixed(2)}`;
  returnElement.textContent = `${returnPercent >= 0 ? "+" : ""}${returnPercent.toFixed(2)}%`;
  cashElement.textContent = `$${portfolio.cash.toFixed(2)}`;
  positionElement.textContent = `${portfolio.quantity.toPrecision(6)} ${symbol}`;
  liquidityElement.textContent = `Pool $${liquidityUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  warmupElement.textContent =
    `Prisprover ${Math.min(portfolio.prices.length, portfolio.config.slowWindow + 1)}/` +
    `${portfolio.config.slowWindow + 1}`;
}

function loadPortfolio(tokenAddress, initialCash) {
  const stored = localStorage.getItem(stateKey(tokenAddress));
  if (!stored) {
    return PaperEngine.createPortfolio(tokenAddress, initialCash);
  }
  return PaperEngine.restorePortfolio(JSON.parse(stored), tokenAddress, initialCash);
}

function validateSettings() {
  const tokenAddress = tokenInput.value.trim();
  const initialCash = Number(cashInput.value);
  const minLiquidityUsd = Number(liquidityInput.value);
  const intervalSeconds = Number(intervalInput.value);
  if (!addressPattern.test(tokenAddress)) {
    throw new Error("Ange en giltig Solana mint-adress i Base58-format.");
  }
  if (!Number.isFinite(initialCash) || initialCash <= 0) {
    throw new Error("Startsaldo måste vara större än noll.");
  }
  if (!Number.isFinite(minLiquidityUsd) || minLiquidityUsd <= 0) {
    throw new Error("Minsta pool-likviditet måste vara större än noll.");
  }
  if (!Number.isInteger(intervalSeconds) || intervalSeconds < 5) {
    throw new Error("Intervall måste vara minst 5 sekunder.");
  }
  return { tokenAddress, initialCash, minLiquidityUsd, intervalSeconds };
}

async function fetchSolanaPrice(tokenAddress, minLiquidityUsd, signal) {
  const url = `https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(tokenAddress)}`;
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    throw new Error(`Prisleverantören svarade med HTTP ${response.status}.`);
  }
  const payload = await response.json();
  if (!payload || !Array.isArray(payload.pairs)) {
    throw new Error("Prisleverantören returnerade ett oväntat svar.");
  }
  const candidates = payload.pairs
    .filter((pair) =>
      pair &&
      pair.chainId === "solana" &&
      pair.baseToken &&
      pair.baseToken.address === tokenAddress &&
      pair.liquidity,
    )
    .map((pair) => ({
      price: Number(pair.priceUsd),
      liquidityUsd: Number(pair.liquidity.usd),
      symbol: String(pair.baseToken.symbol || tokenAddress.slice(0, 6)),
    }))
    .filter((pair) =>
      Number.isFinite(pair.price) &&
      pair.price > 0 &&
      Number.isFinite(pair.liquidityUsd) &&
      pair.liquidityUsd >= minLiquidityUsd,
    )
    .sort((left, right) => right.liquidityUsd - left.liquidityUsd);

  if (candidates.length === 0) {
    throw new Error(
      `Ingen Solana-pool hittades med minst $${minLiquidityUsd.toLocaleString()} i likviditet. ` +
      "Kontrollera mint-adressen eller sänk likviditetsgränsen.",
    );
  }
  return candidates[0];
}

function waitForNextPoll(run, milliseconds) {
  return new Promise((resolve) => {
    run.wake = resolve;
    run.timer = window.setTimeout(resolve, milliseconds);
  });
}

async function pollLoop(run) {
  try {
    while (run.active) {
      const controller = new AbortController();
      run.controller = controller;
      const timeout = window.setTimeout(() => controller.abort(), 15_000);
      let market;
      try {
        market = await fetchSolanaPrice(
          run.settings.tokenAddress,
          run.settings.minLiquidityUsd,
          controller.signal,
        );
      } catch (error) {
        if (!run.active) {
          break;
        }
        if (error.name === "AbortError") {
          throw new Error("Prisförfrågan tog för lång tid (15 sekunder).");
        }
        throw error;
      } finally {
        window.clearTimeout(timeout);
        run.controller = null;
      }
      if (!run.active) {
        break;
      }

      const timestamp = new Date().toISOString();
      run.portfolio.symbol = market.symbol;
      run.portfolio.liquidityUsd = market.liquidityUsd;
      const trade = PaperEngine.updatePortfolio(run.portfolio, market.price, timestamp);
      localStorage.setItem(stateKey(run.settings.tokenAddress), JSON.stringify(run.portfolio));
      renderPortfolio(run.portfolio, market.price, market.symbol, market.liquidityUsd);
      if (trade) {
        appendTrade(trade, market.symbol);
      }
      setStatus("Kör paper", "running");
      await waitForNextPoll(run, run.settings.intervalSeconds * 1000);
    }
  } catch (error) {
    if (run.active) {
      run.failed = true;
      setStatus("Fel", "error");
      warmupElement.textContent = error.message || "Okänt fel vid prisuppdatering.";
    }
  } finally {
    if (currentRun === run) {
      currentRun = null;
      setControlsRunning(false);
      if (!run.failed) {
        setStatus("Stoppad");
      }
    }
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (currentRun) {
    return;
  }
  try {
    const settings = validateSettings();
    const portfolio = loadPortfolio(settings.tokenAddress, settings.initialCash);
    tradeList.replaceChildren();
    const savedTrades = portfolio.trades.slice(-50);
    for (const trade of savedTrades) {
      appendTrade(trade, portfolio.symbol);
    }
    if (savedTrades.length === 0) {
      const empty = document.createElement("li");
      empty.className = "empty";
      empty.textContent = "Inga affärer ännu. Strategin värmer upp med prisdata.";
      tradeList.append(empty);
    }
    if (portfolio.lastPrice > 0) {
      renderPortfolio(
        portfolio,
        portfolio.lastPrice,
        portfolio.symbol,
        portfolio.liquidityUsd,
      );
    } else {
      symbolElement.textContent = portfolio.symbol;
      equityElement.textContent = `$${portfolio.cash.toFixed(2)}`;
      cashElement.textContent = `$${portfolio.cash.toFixed(2)}`;
      positionElement.textContent = `${portfolio.quantity.toPrecision(6)} ${portfolio.symbol}`;
    }
    const run = { settings, portfolio, active: true, failed: false };
    currentRun = run;
    setControlsRunning(true);
    setStatus("Ansluter…", "running");
    pollLoop(run);
  } catch (error) {
    setStatus("Fel", "error");
    warmupElement.textContent = error.message || "Kontot kunde inte startas.";
  }
});

stopButton.addEventListener("click", () => {
  if (!currentRun) {
    return;
  }
  currentRun.active = false;
  currentRun.controller?.abort();
  if (currentRun.timer) {
    window.clearTimeout(currentRun.timer);
  }
  currentRun.wake?.();
  setStatus("Stoppar…");
});

resetButton.addEventListener("click", () => {
  if (currentRun) {
    return;
  }
  const tokenAddress = tokenInput.value.trim();
  if (!addressPattern.test(tokenAddress)) {
    setStatus("Ange en giltig mint först.", "error");
    return;
  }
  if (!window.confirm(`Nollställa det lokala paper-kontot för ${tokenAddress}?`)) {
    return;
  }
  localStorage.removeItem(stateKey(tokenAddress));
  tradeList.replaceChildren();
  const empty = document.createElement("li");
  empty.className = "empty";
  empty.textContent = "Dina simulerade affärer visas här.";
  tradeList.append(empty);
  priceElement.textContent = "$—";
  symbolElement.textContent = "Ingen prisdata";
  equityElement.textContent = `$${Number(cashInput.value || 1000).toFixed(2)}`;
  returnElement.textContent = "+0.00%";
  cashElement.textContent = equityElement.textContent;
  positionElement.textContent = "0";
  liquidityElement.textContent = "Ingen prisdata";
  warmupElement.textContent = "Paper-kontot nollställt";
  setStatus("Stoppad");
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      warmupElement.textContent = "Offline-cache kunde inte aktiveras; appen fungerar medan sidan är öppen.";
    });
  });
}
