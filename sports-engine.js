(function (root, factory) {
  const engine = factory();
  if (typeof module === "object" && module.exports) module.exports = engine;
  root.SportsPaperEngine = engine;
})(globalThis, function () {
  const DAILY_RISK_LIMIT = 0.03;
  const BET_RISK_FRACTION = 0.01;
  const MIN_EDGE = 0.03;

  function localDay(timestamp) {
    const date = new Date(timestamp);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function analyze(input, bankroll) {
    const odds = Number(input.odds);
    const probability = Number(input.probability);
    const minimumEdge = Number(input.minimumEdge ?? MIN_EDGE);
    if (!Number.isFinite(odds) || odds <= 1) {
      throw new Error("Decimalodds måste vara större än 1.00.");
    }
    if (!Number.isFinite(probability) || probability <= 0 || probability >= 1) {
      throw new Error("Sannolikheten måste vara mellan 0 och 100 procent.");
    }
    if (!Number.isFinite(bankroll) || bankroll <= 0) {
      throw new Error("Paper-kassan måste vara större än noll.");
    }
    if (!Number.isFinite(minimumEdge) || minimumEdge < 0 || minimumEdge >= 1) {
      throw new Error("Minimikrav på edge måste vara mellan 0 och 100 procent.");
    }
    const impliedProbability = 1 / odds;
    const edge = probability - impliedProbability;
    const expectedReturnFraction = probability * odds - 1;
    return {
      odds,
      probability,
      impliedProbability,
      edge,
      expectedReturnFraction,
      qualifies: edge >= minimumEdge && expectedReturnFraction > 0,
      stake: bankroll * BET_RISK_FRACTION,
    };
  }

  function placePaperBet(state, input, now = Date.now()) {
    const analysis = analyze(input, state.initialBankroll);
    if (!analysis.qualifies) {
      throw new Error("Ingen paper-insats: värdet når inte minimikravet.");
    }
    if (!["football", "horse"].includes(input.sport)) {
      throw new Error("Välj fotboll eller trav/häst.");
    }
    if (
      typeof input.market !== "string" ||
      !input.market.trim() ||
      typeof input.event !== "string" ||
      !input.event.trim() ||
      typeof input.selection !== "string" ||
      !input.selection.trim()
    ) {
      throw new Error("Ange marknad, match/lopp och utfall/häst.");
    }
    const today = localDay(now);
    const riskUsed = state.bets
      .filter((bet) => bet.day === today)
      .reduce((sum, bet) => sum + bet.stake, 0);
    const dailyCap = state.initialBankroll * DAILY_RISK_LIMIT;
    if (riskUsed + analysis.stake > dailyCap + 1e-8) {
      throw new Error("Dagsgränsen på 3% paper-risk är nådd.");
    }
    const bet = {
      id: `${now}-${state.bets.length}`,
      timestamp: new Date(now).toISOString(),
      day: today,
      sport: input.sport,
      market: input.market,
      source: typeof input.source === "string" ? input.source : "Manuell",
      event: input.event.trim(),
      selection: input.selection.trim(),
      odds: analysis.odds,
      estimatedProbability: analysis.probability,
      impliedProbability: analysis.impliedProbability,
      edge: analysis.edge,
      expectedReturnFraction: analysis.expectedReturnFraction,
      stake: analysis.stake,
      status: "pending",
      profit: null,
    };
    state.bets.unshift(bet);
    return bet;
  }

  function settleBet(state, betId, result) {
    if (!["won", "lost", "void"].includes(result)) {
      throw new Error("Ogiltigt resultat.");
    }
    const bet = state.bets.find((item) => item.id === betId);
    if (!bet) throw new Error("Paper-spelet hittades inte.");
    if (bet.status !== "pending") throw new Error("Paper-spelet är redan avgjort.");
    bet.status = result;
    bet.profit = result === "won"
      ? bet.stake * (bet.odds - 1)
      : result === "lost"
        ? -bet.stake
        : 0;
    return bet;
  }

  function summary(state, now = Date.now()) {
    const today = localDay(now);
    const todaysBets = state.bets.filter((bet) => bet.day === today);
    const settled = state.bets.filter((bet) => bet.profit !== null);
    const totalProfit = settled.reduce((sum, bet) => sum + bet.profit, 0);
    const dailyRisk = todaysBets.reduce((sum, bet) => sum + bet.stake, 0);
    const dailyProfit = todaysBets.reduce((sum, bet) => sum + (bet.profit ?? 0), 0);
    return {
      bankroll: state.initialBankroll + totalProfit,
      totalProfit,
      dailyRisk,
      dailyProfit,
      dailyRiskLimit: state.initialBankroll * DAILY_RISK_LIMIT,
      settledCount: settled.length,
      pendingCount: state.bets.filter((bet) => bet.status === "pending").length,
      wins: settled.filter((bet) => bet.status === "won").length,
      losses: settled.filter((bet) => bet.status === "lost").length,
      roi: settled.length
        ? totalProfit / settled.reduce((sum, bet) => sum + bet.stake, 0)
        : 0,
    };
  }

  function createState(initialBankroll) {
    if (!Number.isFinite(initialBankroll) || initialBankroll <= 0) {
      throw new Error("Paper-kassan måste vara större än noll.");
    }
    return { version: 1, initialBankroll, bets: [] };
  }

  function restoreState(state, initialBankroll) {
    if (
      !state ||
      state.version !== 1 ||
      state.initialBankroll !== initialBankroll ||
      !Array.isArray(state.bets)
    ) {
      throw new Error("Sparad paper-historik har ogiltigt format eller annan startkassa.");
    }
    for (const bet of state.bets) {
      if (
        !bet ||
        typeof bet.id !== "string" ||
        !["football", "horse"].includes(bet.sport) ||
        typeof bet.market !== "string" ||
        typeof bet.source !== "string" ||
        typeof bet.event !== "string" ||
        typeof bet.selection !== "string" ||
        !Number.isFinite(bet.odds) ||
        bet.odds <= 1 ||
        !Number.isFinite(bet.stake) ||
        bet.stake <= 0 ||
        !["pending", "won", "lost", "void"].includes(bet.status) ||
        (bet.profit !== null && !Number.isFinite(bet.profit))
      ) {
        throw new Error("Sparad paper-historik innehåller ogiltiga värden.");
      }
    }
    return state;
  }

  return {
    DAILY_RISK_LIMIT,
    BET_RISK_FRACTION,
    MIN_EDGE,
    analyze,
    createState,
    placePaperBet,
    settleBet,
    summary,
    restoreState,
  };
});
