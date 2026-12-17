const assert = require("node:assert/strict");
const test = require("node:test");
const Engine = require("./paper-engine.js");

test("simulates a crossover buy and respects the position cap", () => {
  const portfolio = Engine.createPortfolio("MINT", 1000);
  const prices = Array(20).fill(10).concat([11, 12, 13, 14, 15, 16, 7]);
  const trades = [];
  for (const [index, price] of prices.entries()) {
    const trade = Engine.updatePortfolio(portfolio, price, String(index));
    if (trade) {
      trades.push(trade);
    }
  }
  assert.equal(trades[0].side, "BUY");
  assert.ok(trades[0].quantity * trades[0].price <= 250);
  assert.equal(trades.at(-1).side, "SELL");
  assert.equal(portfolio.quantity, 0);
});

test("stop-loss closes the paper position", () => {
  const portfolio = Engine.createPortfolio("MINT", 1000);
  const prices = Array(20).fill(10).concat([11, 12, 8]);
  const trades = [];
  for (const [index, price] of prices.entries()) {
    const trade = Engine.updatePortfolio(portfolio, price, String(index));
    if (trade) {
      trades.push(trade);
    }
  }
  assert.deepEqual(trades.map((trade) => trade.side), ["BUY", "SELL"]);
  assert.equal(trades.at(-1).reason, "stop-loss");
  assert.equal(portfolio.quantity, 0);
});

test("saved state cannot silently change token or starting balance", () => {
  const portfolio = Engine.createPortfolio("MINT", 1000);
  assert.throws(() => Engine.restorePortfolio(portfolio, "OTHER", 1000), /annan token/);
  assert.throws(() => Engine.restorePortfolio(portfolio, "MINT", 500), /andra inställningar/);
});

test("trailing stop and take-profit close a paper position", () => {
  const portfolio = Engine.createPortfolio("MINT", 1000);
  const prices = Array(21).fill(10).concat([11, 13, 16, 14, 12]);
  const trades = [];
  for (const [index, price] of prices.entries()) {
    const trade = Engine.updatePortfolio(portfolio, price, String(index));
    if (trade) trades.push(trade);
  }
  assert.ok(trades.some((trade) => trade.side === "SELL"));
  assert.equal(portfolio.quantity, 0);
});
