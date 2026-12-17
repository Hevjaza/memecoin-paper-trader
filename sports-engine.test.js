const assert = require("node:assert/strict");
const test = require("node:test");
const Engine = require("./sports-engine.js");

test("calculates implied probability, edge, and expected return", () => {
  const result = Engine.analyze({ odds: 2, probability: 0.6 }, 1000);
  assert.equal(result.impliedProbability, 0.5);
  assert.ok(Math.abs(result.edge - 0.1) < 1e-12);
  assert.ok(Math.abs(result.expectedReturnFraction - 0.2) < 1e-12);
  assert.equal(result.qualifies, true);
  assert.equal(result.stake, 10);
});

test("does not qualify a negative-value selection", () => {
  const result = Engine.analyze({ odds: 2, probability: 0.45 }, 1000);
  assert.equal(result.qualifies, false);
});

test("caps accumulated daily paper risk at three percent", () => {
  const state = Engine.createState(1000);
  const input = {
    sport: "football",
    market: "Match Odds",
    event: "Home-Away",
    selection: "Home",
    odds: 3,
    probability: 0.5,
    minimumEdge: 0.03,
  };
  const now = new Date(2026, 0, 2, 12).getTime();
  Engine.placePaperBet(state, input, now);
  Engine.placePaperBet(state, input, now + 1);
  Engine.placePaperBet(state, input, now + 2);
  assert.throws(() => Engine.placePaperBet(state, input, now + 3), /3%/);
});

test("settles wins, losses, and voids once", () => {
  const state = Engine.createState(1000);
  const bet = Engine.placePaperBet(state, {
    sport: "horse",
    market: "Win",
    event: "Race",
    selection: "Runner",
    odds: 3,
    probability: 0.5,
    minimumEdge: 0.03,
  });
  Engine.settleBet(state, bet.id, "won");
  assert.equal(bet.profit, 20);
  assert.throws(() => Engine.settleBet(state, bet.id, "lost"), /redan/);
  assert.equal(Engine.summary(state).bankroll, 1020);
});
