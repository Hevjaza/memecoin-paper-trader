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
const autoScanEnabled = document.querySelector("#auto-scan-enabled");
const scanMinLiquidity = document.querySelector("#scan-min-liquidity");
const scanLimit = document.querySelector("#scan-limit");
const sniperEnabled = document.querySelector("#sniper-enabled");
const sniperAge = document.querySelector("#sniper-age");
const scannerStatus = document.querySelector("#scanner-status");
const candidateList = document.querySelector("#candidate-list");
const liveEnabledElement = document.querySelector("#live-enabled");
const liveWarningElement = document.querySelector("#live-warning");
const walletButton = document.querySelector("#wallet-button");
const walletAddressElement = document.querySelector("#wallet-address");
const liveBuyUsdElement = document.querySelector("#live-buy-usd");
const liveSlippageElement = document.querySelector("#live-slippage");
const walletStatusElement = document.querySelector("#wallet-status");
const liveModeElement = document.querySelector("#live-mode");
const liveModeDetailElement = document.querySelector("#live-mode-detail");
const liveLastSignalElement = document.querySelector("#live-last-signal");
const liveLastTimeElement = document.querySelector("#live-last-time");
const liveTxCountElement = document.querySelector("#live-tx-count");
const priceChart = document.querySelector("#price-chart");
const tickerChangeElement = document.querySelector("#ticker-change");
const tickerLowElement = document.querySelector("#ticker-low");
const tickerHighElement = document.querySelector("#ticker-high");
const tickerPointsElement = document.querySelector("#ticker-points");
const chartTitleElement = document.querySelector("#chart-title");
const agentWheel = document.querySelector(".agent-wheel");
const hubScanCountElement = document.querySelector("#hub-scan-count");
const hubScanStatusElement = document.querySelector("#hub-scan-status");
const hubPnlElement = document.querySelector("#hub-pnl");
const hubPnlUsdElement = document.querySelector("#hub-pnl-usd");
const hubTradesElement = document.querySelector("#hub-trades");
const hubSignalsElement = document.querySelector("#hub-signals");
const hubWinsElement = document.querySelector("#hub-wins");
const hubLossesElement = document.querySelector("#hub-losses");
const hubTrafficElement = document.querySelector("#hub-traffic");
const hubPositionSymbolElement = document.querySelector("#hub-position-symbol");
const hubPositionActionElement = document.querySelector("#hub-position-action");
const hubPositionTimeElement = document.querySelector("#hub-position-time");
const hubPositionSizeElement = document.querySelector("#hub-position-size");
const hubPositionMultipleElement = document.querySelector("#hub-position-multiple");
const hubPositionTrackElement = document.querySelector("#hub-position-track");
const hubReturnElement = document.querySelector("#hub-return");
const hubProfitElement = document.querySelector("#hub-profit");
const hubRiskStatusElement = document.querySelector("#hub-risk-status");

const addressPattern = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
let currentRun = null;
let walletConnection = null;
let liveTxCount = 0;
let scannerBusy = false;
let scannerTimer = null;
let autoStarting = false;

function drawPriceChart(prices) {
  if (!priceChart) return;
  const rect = priceChart.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(300, Math.floor(rect.width));
  const height = 220;
  priceChart.width = Math.floor(width * dpr);
  priceChart.height = Math.floor(height * dpr);
  const context = priceChart.getContext("2d");
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, width, height);

  if (prices.length === 0) {
    context.fillStyle = "#7e929e";
    context.font = "600 12px -apple-system, BlinkMacSystemFont, sans-serif";
    context.textAlign = "center";
    context.fillText("Väntar på första prisprovet", width / 2, height / 2);
    tickerChangeElement.textContent = "—";
    tickerChangeElement.className = "";
    tickerLowElement.textContent = "L —";
    tickerHighElement.textContent = "H —";
    tickerPointsElement.textContent = "0 prisprover";
    return;
  }

  const data = prices.slice(-60);
  const low = Math.min(...data);
  const high = Math.max(...data);
  const spread = high - low || high * 0.01 || 1;
  const padX = 12;
  const padTop = 34;
  const padBottom = 28;
  const usableWidth = width - padX * 2;
  const usableHeight = height - padTop - padBottom;
  const pointX = (index) =>
    padX + (data.length === 1 ? usableWidth / 2 : (index / (data.length - 1)) * usableWidth);
  const pointY = (value) =>
    padTop + ((high - value) / (spread * 1.08)) * usableHeight;

  const fill = context.createLinearGradient(0, padTop, 0, height - padBottom);
  fill.addColorStop(0, "rgba(96, 224, 189, 0.38)");
  fill.addColorStop(1, "rgba(96, 224, 189, 0)");
  context.beginPath();
  context.moveTo(pointX(0), height - padBottom);
  data.forEach((value, index) => context.lineTo(pointX(index), pointY(value)));
  context.lineTo(pointX(data.length - 1), height - padBottom);
  context.closePath();
  context.fillStyle = fill;
  context.fill();

  const stroke = context.createLinearGradient(padX, 0, width - padX, 0);
  stroke.addColorStop(0, "#65aaff");
  stroke.addColorStop(0.65, "#60e0bd");
  stroke.addColorStop(1, "#c5ffea");
  context.beginPath();
  data.forEach((value, index) => {
    if (index === 0) context.moveTo(pointX(index), pointY(value));
    else context.lineTo(pointX(index), pointY(value));
  });
  context.lineWidth = 2.5;
  context.lineJoin = "round";
  context.lineCap = "round";
  context.strokeStyle = stroke;
  context.shadowBlur = 10;
  context.shadowColor = "rgba(96, 224, 189, 0.45)";
  context.stroke();
  context.shadowBlur = 0;

  const lastIndex = data.length - 1;
  context.beginPath();
  context.arc(pointX(lastIndex), pointY(data[lastIndex]), 4.5, 0, Math.PI * 2);
  context.fillStyle = "#d7fff4";
  context.shadowBlur = 14;
  context.shadowColor = "#60e0bd";
  context.fill();
  context.shadowBlur = 0;

  const first = data[0];
  const last = data[data.length - 1];
  const change = ((last / first - 1) * 100);
  tickerChangeElement.textContent = `${change >= 0 ? "+" : ""}${change.toFixed(2)}%`;
  tickerChangeElement.className = change < 0 ? "negative" : "";
  tickerLowElement.textContent = `L $${low.toPrecision(7)}`;
  tickerHighElement.textContent = `H $${high.toPrecision(7)}`;
  tickerPointsElement.textContent = `${prices.length} prisprover`;
}

function stateKey(tokenAddress) {
  return `meme-paper-v1:${tokenAddress}`;
}

function normalizeTimestamp(timestamp) {
  const value = Number(timestamp);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return value < 1_000_000_000_000 ? value * 1000 : value;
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
  liveEnabledElement.disabled = running;
  liveBuyUsdElement.disabled = running;
  liveSlippageElement.disabled = running;
  walletButton.disabled = running || !liveEnabledElement.checked;
}

function appendTrade(trade, symbol, mode = "PAPER") {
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
    `${new Date(trade.timestamp).toLocaleString()} · ${mode} ${trade.side} ` +
    `${trade.quantity.toPrecision(6)} ${symbol} at $${trade.price.toPrecision(7)} ` +
    `· avgift $${trade.fee.toFixed(2)} · ${trade.reason}${pnl}`;
  tradeList.prepend(row);
  while (tradeList.children.length > 50) {
    tradeList.lastElementChild.remove();
  }
  hubPositionSymbolElement.textContent = mode === "LIVE" ? symbol : symbol;
  hubPositionActionElement.textContent =
    `${trade.side === "BUY" ? "KÖPT" : "SÅLT"} · ${mode}`;
  hubPositionTimeElement.textContent =
    new Date(trade.timestamp).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
}

function renderPortfolio(portfolio, price, symbol, liquidityUsd) {
  const equity = portfolio.cash + portfolio.quantity * price;
  const returnPercent = (equity / portfolio.initialCash - 1) * 100;
  const profit = equity - portfolio.initialCash;
  priceElement.textContent = `$${price.toPrecision(8)}`;
  symbolElement.textContent = symbol;
  document.querySelector("#bot-title").textContent = `PAPER BOT · $${symbol}`;
  document.querySelector("#bot-meta").textContent = "MARKNADSPOLL · SIMULERADE AFFÄRER";
  equityElement.textContent = `$${equity.toFixed(2)}`;
  returnElement.textContent = `${returnPercent >= 0 ? "+" : ""}${returnPercent.toFixed(2)}%`;
  cashElement.textContent = `$${portfolio.cash.toFixed(2)}`;
  positionElement.textContent = `${portfolio.quantity.toPrecision(6)} ${symbol}`;
  liquidityElement.textContent = `Pool $${liquidityUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  warmupElement.textContent =
    `Prisprover ${Math.min(portfolio.prices.length, portfolio.config.slowWindow + 1)}/` +
    `${portfolio.config.slowWindow + 1}`;
  drawPriceChart(portfolio.prices);
  chartTitleElement.textContent = `${symbol} · PAPER-PRIS`;
  hubScanStatusElement.textContent = "PAPER-AKTIV";
  agentWheel?.classList.add("active");
  hubPnlElement.textContent =
    `${profit >= 0 ? "+" : "−"}$${Math.abs(profit).toFixed(2)}`;
  hubPnlUsdElement.textContent = "Paper-resultat · USD";
  hubTradesElement.textContent = String(portfolio.trades.length);
  hubSignalsElement.textContent = String(portfolio.trades.filter((trade) => trade.side === "BUY").length);
  hubWinsElement.textContent = String(portfolio.trades.filter((trade) =>
    trade.realizedPnl !== null && trade.realizedPnl > 0
  ).length);
  hubLossesElement.textContent = String(portfolio.trades.filter((trade) =>
    trade.realizedPnl !== null && trade.realizedPnl <= 0
  ).length);
  hubTrafficElement.textContent = String(portfolio.prices.length);
  hubPositionSymbolElement.textContent =
    portfolio.quantity > 0 ? symbol : "Ingen position";
  hubPositionActionElement.textContent =
    portfolio.quantity > 0 ? "LÅNG · PAPER" : "Väntar";
  hubPositionTimeElement.textContent =
    portfolio.quantity > 0 ? "Position aktiv" : "Ingen signal";
  hubPositionSizeElement.textContent =
    `${portfolio.quantity.toPrecision(6)} tokens`;
  const multiple = portfolio.quantity > 0 && portfolio.entryPrice > 0
    ? price / portfolio.entryPrice
    : 0;
  hubPositionMultipleElement.textContent = `×${multiple.toFixed(2)}`;
  hubPositionTrackElement.style.width =
    `${Math.max(5, Math.min(100, 50 + returnPercent * 2))}%`;
  hubReturnElement.textContent =
    `${returnPercent >= 0 ? "+" : ""}${returnPercent.toFixed(1)}%`;
  hubProfitElement.textContent =
    `${profit >= 0 ? "+" : "−"}$${Math.abs(profit).toFixed(2)}`;
  hubRiskStatusElement.textContent =
    portfolio.tradePaused ? "TRADING PAUSAT" : "RISK OK";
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
  const liveBuyUsd = Number(liveBuyUsdElement.value);
  const liveSlippage = Number(liveSlippageElement.value);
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
  if (liveEnabledElement.checked) {
    if (!walletConnection) {
      throw new Error("Anslut Phantom innan live-läge startas.");
    }
    if (!Number.isFinite(liveBuyUsd) || liveBuyUsd < 1) {
      throw new Error("Live-köpbeloppet måste vara minst 1 USDC.");
    }
    if (!Number.isInteger(liveSlippage) || liveSlippage < 1 || liveSlippage > 5000) {
      throw new Error("Live-slippage måste vara mellan 1 och 5000 bps.");
    }
  }
  return {
    tokenAddress,
    initialCash,
    minLiquidityUsd,
    intervalSeconds,
    liveEnabled: liveEnabledElement.checked,
    liveBuyUsd,
    liveSlippage,
  };
}

async function fetchPumpCandidates(limit) {
  try {
    const response = await fetch(
      `https://frontend-api.pump.fun/coins?offset=0&limit=${limit}&sort=created_timestamp&order=DESC&includeNsfw=false`,
      { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(12_000) },
    );
    if (!response.ok) return [];
    const data = await response.json();
    if (!Array.isArray(data)) return [];
    return data.flatMap((coin) => {
      const mint = coin?.mint;
      if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint || "")) return [];
      return [{
        mint,
        symbol: String(coin.symbol || coin.name || mint.slice(0, 6)).slice(0, 12),
        source: "Pump.fun",
        createdAt: Number(coin.created_timestamp || 0),
        liquidityUsd: 0,
        priceUsd: 0,
      }];
    });
  } catch {
    return [];
  }
}

async function fetchDexCandidates(limit, extraMints = []) {
  try {
    const endpoints = [
      "https://api.dexscreener.com/token-profiles/latest/v1",
      "https://api.dexscreener.com/token-boosts/latest/v1",
      "https://api.dexscreener.com/token-boosts/top/v1",
    ];
    const responses = await Promise.all(endpoints.map(async (url) => {
      try {
        const response = await fetch(url, {
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: AbortSignal.timeout(12_000),
        });
        return response.ok ? response.json() : [];
      } catch {
        return [];
      }
    }));
    const mints = new Map(extraMints.map((candidate) => [
      candidate.mint,
      {
        ...candidate,
        liquidityUsd: 0,
        priceUsd: 0,
      },
    ]));
    for (const response of responses) {
      const entries = Array.isArray(response) ? response : [];
      for (const entry of entries) {
        const mint = entry?.tokenAddress;
        if (entry?.chainId === "solana" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint || "")) {
          mints.set(mint, {
            mint,
            symbol: mint.slice(0, 6),
            source: "DexScreener",
            createdAt: 0,
            liquidityUsd: 0,
            priceUsd: 0,
          });
        }
      }
    }
    const addresses = [...mints.keys()].slice(0, Math.min(limit, 30));
    if (addresses.length === 0) return [];
    const pairsResponse = await fetch(
      `https://api.dexscreener.com/tokens/v1/solana/${addresses.join(",")}`,
      { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(12_000) },
    );
    if (!pairsResponse.ok) return [...mints.values()];
    const pairs = await pairsResponse.json();
    if (!Array.isArray(pairs)) return [...mints.values()];
    for (const pair of pairs) {
      const item = mints.get(pair?.baseToken?.address);
      if (!item || pair.chainId !== "solana") continue;
      const liquidity = Number(pair.liquidity?.usd || 0);
      if (liquidity > item.liquidityUsd) {
        item.symbol = String(pair.baseToken.symbol || item.symbol).slice(0, 12);
        item.createdAt = Number(pair.pairCreatedAt || 0);
        item.liquidityUsd = liquidity;
        item.priceUsd = Number(pair.priceUsd || 0);
      }
    }
    return [...mints.values()];
  } catch {
    return [];
  }
}

async function scanMarketCandidates() {
  if (!autoScanEnabled?.checked || scannerBusy) return [];
  scannerBusy = true;
  const minimum = Number(scanMinLiquidity.value);
  const limit = Number(scanLimit.value);
  const sniper = sniperEnabled.checked;
  scannerStatus.textContent = "Skannar…";
  hubScanStatusElement.textContent = "SKANNAR";
  agentWheel?.classList.add("scanning");
  let candidates = [];
  try {
  const pump = await fetchPumpCandidates(sniper ? limit * 3 : limit);
  const dex = await fetchDexCandidates(limit * 3, pump);
  const now = Date.now();
  const ageLimitMs = Number(sniperAge.value) * 60_000;
  const merged = new Map();
  for (const candidate of [...dex, ...pump]) {
    const existing = merged.get(candidate.mint);
    if (existing) {
      existing.sources = `${existing.sources}, ${candidate.source}`;
      existing.liquidityUsd = Math.max(existing.liquidityUsd, candidate.liquidityUsd);
      existing.priceUsd = existing.priceUsd || candidate.priceUsd;
      existing.createdAt = existing.createdAt || candidate.createdAt;
    } else {
      merged.set(candidate.mint, { ...candidate, sources: candidate.source });
    }
  }
  candidates = [...merged.values()]
    .filter((candidate) => candidate.liquidityUsd >= minimum)
    .filter((candidate) => {
      const createdAt = normalizeTimestamp(candidate.createdAt);
      return !sniper || !createdAt || now - createdAt <= ageLimitMs;
    })
    .filter((candidate) => Number.isFinite(candidate.priceUsd) && candidate.priceUsd >= 0)
    .sort((left, right) => right.liquidityUsd - left.liquidityUsd)
    .slice(0, limit);

  candidateList.replaceChildren();
  if (candidates.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "Inga kandidater klarade filtren. Skanningen försöker igen automatiskt.";
    candidateList.append(empty);
  } else {
    candidates.forEach((candidate) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "candidate";
      const identity = document.createElement("span");
      const symbol = document.createElement("strong");
      symbol.textContent = candidate.symbol;
      const source = document.createElement("small");
      source.textContent = candidate.sources;
      identity.append(symbol, source);
      const market = document.createElement("span");
      const liquidity = document.createElement("strong");
      liquidity.textContent =
        `$${candidate.liquidityUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
      const mint = document.createElement("small");
      mint.textContent = `${candidate.mint.slice(0, 5)}…${candidate.mint.slice(-5)}`;
      market.append(liquidity, mint);
      card.append(identity, market);
      card.addEventListener("click", () => {
        tokenInput.value = candidate.mint;
        candidateList.querySelectorAll(".candidate").forEach((item) => item.classList.remove("selected"));
        card.classList.add("selected");
        warmupElement.textContent = `${candidate.symbol} vald. Startar paper-bevakning.`;
        if (!currentRun) form.requestSubmit();
      });
      candidateList.append(card);
    });
  }
  scannerStatus.textContent =
    `${candidates.length} kandidat${candidates.length === 1 ? "" : "er"} · ${sniper ? "Sniper" : "Standard"}`;
  hubScanCountElement.textContent =
    `${candidates.length} tokens · ${new Set(candidates.flatMap((item) => item.sources.split(", "))).size} källor`;
  hubScanStatusElement.textContent = currentRun ? "PAPER-AKTIV" : "SKANNING AKTIV";
  if (!currentRun && !autoStarting && candidates.length > 0) {
    autoStarting = true;
    const best = candidates[0];
    tokenInput.value = best.mint;
    warmupElement.textContent = `Automatiskt vald: ${best.symbol} · $${best.liquidityUsd.toLocaleString()} likviditet.`;
    form.requestSubmit();
    autoStarting = false;
  }
  return candidates;
  } finally {
    scannerBusy = false;
    agentWheel?.classList.remove("scanning");
  }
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
  const liquiditySorted = [...candidates].sort((left, right) => right.liquidityUsd - left.liquidityUsd);
  const highest = liquiditySorted[0];
  const prices = candidates.map((candidate) => candidate.price).sort((left, right) => left - right);
  const median = prices[Math.floor(prices.length / 2)];
  if (candidates.length >= 2 && Math.abs(highest.price / median - 1) > 0.15) {
    throw new Error("Priset avvek mer än 15% mellan likvida Solana-pooler. Bevakningen pausades.");
  }
  return { ...highest, price: median };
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
        liveLastSignalElement.textContent = trade.side;
        liveLastTimeElement.textContent =
          new Date(trade.timestamp).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          });
        if (run.settings.liveEnabled && walletConnection) {
          try {
            setStatus("Skapar säker live-offert…", "running");
            let preview;
            if (trade.side === "BUY") {
              preview = await PhantomLiveTrading.previewBuy(
                run.settings.tokenAddress,
                run.settings.liveBuyUsd,
                run.settings.liveSlippage,
              );
            } else {
              preview = await PhantomLiveTrading.previewSell(
                run.settings.tokenAddress,
                run.settings.liveBuyUsd,
                run.settings.liveSlippage,
              );
            }
            warmupElement.textContent =
              `Live-offert ${preview.side} skapad · ingen swap skickad · ${preview.securityNotice}`;
            liveTxCountElement.textContent = "0";
            setStatus("Säker live-offert", "running");
          } catch (error) {
            warmupElement.textContent = `Live-swap avbröts eller misslyckades: ${error.message}`;
            setStatus("Live-fel", "error");
          }
        }
      }
      setStatus("Kör paper", "running");
      hubScanStatusElement.textContent = "PAPER-AKTIV";
      hubScanCountElement.textContent =
        `1 token · ${run.portfolio.prices.length} prisprover`;
      agentWheel?.classList.add("active");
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

liveEnabledElement.addEventListener("change", () => {
  if (liveEnabledElement.checked) {
    const accepted = window.confirm(
      "AKTIVERA SÄKER LIVE-OFFERTFÖRHANDSVISNING?\n\nAppen blockerar riktiga swappar i detta läge och skickar ingen transaktion.",
    );
    if (!accepted) {
      liveEnabledElement.checked = false;
    }
  }
  liveWarningElement.hidden = !liveEnabledElement.checked;
  walletButton.disabled = !liveEnabledElement.checked;
  liveModeElement.textContent = liveEnabledElement.checked ? "LIVE" : "PAPER";
  liveModeDetailElement.textContent = liveEnabledElement.checked
    ? "Kräver Phantom-godkännande"
    : "Inga riktiga swappar";
  walletStatusElement.textContent = liveEnabledElement.checked
    ? "Live-läge är aktiverat men ingen swap körs förrän en signal uppstår och Phantom godkänner."
    : "Live-läge är avstängt.";
});

walletButton.addEventListener("click", async () => {
  try {
    walletButton.disabled = true;
    walletStatusElement.textContent = "Öppnar Phantom-anslutning…";
    walletConnection = await PhantomLiveTrading.connect();
    walletAddressElement.value =
      `${walletConnection.publicKey.slice(0, 5)}…${walletConnection.publicKey.slice(-5)}`;
    walletStatusElement.textContent =
      `Phantom ansluten: ${walletConnection.publicKey}`;
    liveModeDetailElement.textContent = "Phantom ansluten · godkännande krävs";
  } catch (error) {
    walletConnection = null;
    walletAddressElement.value = "";
    walletStatusElement.textContent = error.message;
  } finally {
    walletButton.disabled = !liveEnabledElement.checked;
  }
});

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
  liveLastSignalElement.textContent = "Väntar";
  liveLastTimeElement.textContent = "Ingen signal ännu";
  liveTxCount = 0;
  liveTxCountElement.textContent = "0";
  setStatus("Stoppad");
});

drawPriceChart([]);
scanMarketCandidates();
scannerTimer = window.setInterval(() => {
  if (autoScanEnabled.checked) {
    scanMarketCandidates();
  }
}, 60_000);

autoScanEnabled.addEventListener("change", () => {
  if (autoScanEnabled.checked) {
    scanMarketCandidates();
  } else {
    scannerStatus.textContent = "Pausad";
    hubScanStatusElement.textContent = currentRun ? "PAPER-AKTIV" : "PAUSAD";
  }
});

window.addEventListener("resize", () => {
  const tokenAddress = tokenInput.value.trim();
  if (!addressPattern.test(tokenAddress)) {
    drawPriceChart([]);
    return;
  }
  const saved = localStorage.getItem(stateKey(tokenAddress));
  if (!saved) {
    drawPriceChart([]);
    return;
  }
  try {
    drawPriceChart(JSON.parse(saved).prices || []);
  } catch {
    drawPriceChart([]);
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (sessionStorage.getItem("paper-app-updated") !== "7") {
        sessionStorage.setItem("paper-app-updated", "7");
        window.location.reload();
      }
    });
    navigator.serviceWorker.register("./sw.js").then((registration) => {
      registration.update();
    }).catch(() => {
      warmupElement.textContent = "Offline-cache kunde inte aktiveras; appen fungerar medan sidan är öppen.";
    });
  });
}
