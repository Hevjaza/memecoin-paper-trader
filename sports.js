const STORAGE_KEY = "sports-paper-v1";
const sportSelect = document.querySelector("#sport");
const marketSelect = document.querySelector("#market");
const eventInput = document.querySelector("#event");
const selectionInput = document.querySelector("#selection");
const sourceSelect = document.querySelector("#source");
const oddsInput = document.querySelector("#odds");
const probabilityInput = document.querySelector("#probability");
const minimumEdgeInput = document.querySelector("#minimum-edge");
const startingBankrollInput = document.querySelector("#starting-bankroll");
const resultElement = document.querySelector("#analysis-result");
const betsElement = document.querySelector("#sports-bets");

const markets = {
  football: ["Match Odds", "Över/Under", "Exakt resultat"],
  horse: ["Win", "Place"],
};

function readState() {
  const starting = Number(startingBankrollInput.value);
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return SportsPaperEngine.createState(starting);
  return SportsPaperEngine.restoreState(JSON.parse(saved), starting);
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function formatCurrency(value) {
  return new Intl.NumberFormat("sv-SE", {
    style: "currency",
    currency: "SEK",
    maximumFractionDigits: 2,
  }).format(value);
}

function render(state) {
  const summary = SportsPaperEngine.summary(state);
  document.querySelector("#bankroll").textContent = formatCurrency(summary.bankroll);
  document.querySelector("#net-profit").textContent = formatCurrency(summary.totalProfit);
  document.querySelector("#net-profit").className = summary.totalProfit < 0 ? "negative" : "";
  document.querySelector("#roi").textContent = `ROI ${(summary.roi * 100).toFixed(1)}%`;
  document.querySelector("#daily-risk").textContent =
    `${formatCurrency(summary.dailyRisk)} / ${formatCurrency(summary.dailyRiskLimit)}`;
  document.querySelector("#daily-count").textContent =
    `${state.bets.filter((bet) => bet.day === new Date().toLocaleDateString("sv-SE")).length} paper-spel i dag`;
  document.querySelector("#record").textContent = `${summary.wins}–${summary.losses}`;
  document.querySelector("#pending-count").textContent =
    `${summary.pendingCount} väntar på resultat`;

  betsElement.replaceChildren();
  if (state.bets.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "Dina paper-spel visas här.";
    betsElement.append(empty);
    return;
  }
  for (const bet of state.bets.slice(0, 100)) {
    const row = document.createElement("li");
    const card = document.createElement("div");
    card.className = "sports-bet";
    const description = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = `${bet.sport === "football" ? "Fotboll" : "Häst"} · ${bet.event}`;
    const detail = document.createElement("small");
    detail.textContent =
      `${bet.market} · ${bet.selection} · ${bet.source} · odds ${bet.odds.toFixed(2)} · ` +
      `bedömd chans ${(bet.estimatedProbability * 100).toFixed(1)}% · edge ${(bet.edge * 100).toFixed(1)}%`;
    description.append(title, detail);

    const value = document.createElement("strong");
    value.className = `paper-value ${bet.status}`;
    value.textContent = bet.status === "pending"
      ? `${formatCurrency(bet.stake)} · väntar`
      : `${formatCurrency(bet.profit)} · ${bet.status === "won" ? "vinst" : bet.status === "lost" ? "förlust" : "void"}`;
    card.append(description, value);

    if (bet.status === "pending") {
      const actions = document.createElement("div");
      actions.className = "sports-bet-actions";
      for (const [result, label] of [["won", "Vinst"], ["lost", "Förlust"], ["void", "Void"]]) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.addEventListener("click", () => {
          try {
            const current = readState();
            SportsPaperEngine.settleBet(current, bet.id, result);
            saveState(current);
            render(current);
          } catch (error) {
            resultElement.textContent = error.message;
            resultElement.className = "analysis-result negative";
          }
        });
        actions.append(button);
      }
      card.append(actions);
    }
    row.append(card);
    betsElement.append(row);
  }
}

function updateMarkets() {
  marketSelect.replaceChildren();
  markets[sportSelect.value].forEach((market) => {
    const option = document.createElement("option");
    option.value = market;
    option.textContent = market;
    marketSelect.append(option);
  });
  updateSelectionPlaceholder();
}

function updateSelectionPlaceholder() {
  selectionInput.placeholder = sportSelect.value === "horse"
    ? "Hästens namn"
    : marketSelect.value === "Exakt resultat"
      ? "t.ex. 2–1"
      : "t.ex. Hemmaseger / Över 2,5";
}

sportSelect.addEventListener("change", updateMarkets);
marketSelect.addEventListener("change", updateSelectionPlaceholder);

document.querySelector("#sports-form").addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    const initialBankroll = Number(startingBankrollInput.value);
    const state = readState();
    const analysis = SportsPaperEngine.analyze({
      odds: oddsInput.value,
      probability: Number(probabilityInput.value) / 100,
      minimumEdge: Number(minimumEdgeInput.value) / 100,
    }, initialBankroll);
    const implied = (analysis.impliedProbability * 100).toFixed(1);
    const edge = (analysis.edge * 100).toFixed(1);
    const expected = (analysis.expectedReturnFraction * 100).toFixed(1);
    if (!analysis.qualifies) {
      resultElement.textContent =
        `Ingen paper-insats. Marknaden implicerar ${implied}% chans; din uppskattning ger ` +
        `${edge}% edge och ${expected}% förväntad avkastning per insats. ` +
        `Minimikravet är ${Number(minimumEdgeInput.value).toFixed(1)}% edge.`;
      resultElement.className = "analysis-result negative";
      return;
    }
    const bet = SportsPaperEngine.placePaperBet(state, {
      sport: sportSelect.value,
      market: marketSelect.value,
      event: eventInput.value,
      selection: selectionInput.value,
      source: sourceSelect.value,
      odds: oddsInput.value,
      probability: Number(probabilityInput.value) / 100,
      minimumEdge: Number(minimumEdgeInput.value) / 100,
    });
    saveState(state);
    resultElement.textContent =
      `Paper-spel registrerat: ${formatCurrency(bet.stake)} på ${bet.selection} ` +
      `(${bet.market}, odds ${bet.odds.toFixed(2)}). Marknadschans ${implied}%, ` +
      `din bedömning ${(bet.estimatedProbability * 100).toFixed(1)}%, edge ${edge}%, ` +
      `förväntad avkastning ${expected}%. Inget riktigt spel har lagts.`;
    resultElement.className = "analysis-result positive";
    render(state);
  } catch (error) {
    resultElement.textContent = error.message;
    resultElement.className = "analysis-result negative";
  }
});

document.querySelector("#reset-sports").addEventListener("click", () => {
  if (!window.confirm("Radera all lokal paper-spelhistorik?")) return;
  localStorage.removeItem(STORAGE_KEY);
  try {
    render(SportsPaperEngine.createState(Number(startingBankrollInput.value)));
    resultElement.textContent = "Paper-historiken har nollställts.";
    resultElement.className = "analysis-result";
  } catch (error) {
    resultElement.textContent = error.message;
    resultElement.className = "analysis-result negative";
  }
});

startingBankrollInput.addEventListener("change", () => {
  try {
    render(readState());
  } catch (error) {
    resultElement.textContent = error.message;
    resultElement.className = "analysis-result negative";
  }
});

updateMarkets();
try {
  render(readState());
} catch (error) {
  resultElement.textContent = error.message;
  resultElement.className = "analysis-result negative";
}
