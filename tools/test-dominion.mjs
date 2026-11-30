/**
 * Foundry-independent tests for the stronghold and dominion rules.
 *
 * Usage: node tools/test-dominion.mjs
 */
import assert from "node:assert/strict";
import {
  CONFIDENCE_LEVELS, FORTIFICATIONS, LOCATION_TYPES, POPULATION_GROWTH,
  RESOURCE_COUNT, RESOURCE_TYPES, SALT_TAX_RATE, TITHE_RATE,
  confidenceAdjustment, confidenceFor, constructionDays, dominionIncome,
  dominionMonth, fortificationCost, monthlyUpkeep, populationGrowth,
  rollResources, startingFamilies
} from "../scripts/dominion.mjs";

const check = (name, fn) => {
  fn();
  console.log(`ok - ${name}`);
};

check("RC tables are frozen and use the published rates", () => {
  assert.equal(Object.isFrozen(LOCATION_TYPES), true);
  assert.equal(Object.isFrozen(POPULATION_GROWTH), true);
  assert.equal(Object.isFrozen(POPULATION_GROWTH[0]), true);
  assert.equal(Object.isFrozen(RESOURCE_TYPES), true);
  assert.equal(Object.isFrozen(RESOURCE_COUNT), true);
  assert.equal(Object.isFrozen(FORTIFICATIONS), true);
  assert.equal(Object.isFrozen(CONFIDENCE_LEVELS), true);
  assert.equal(TITHE_RATE, 0.1);
  assert.equal(SALT_TAX_RATE, 0.2);
  assert.equal(RESOURCE_TYPES.animal.income, 2);
  assert.equal(RESOURCE_TYPES.vegetable.income, 1);
  assert.equal(RESOURCE_TYPES.mineral.income, 3);
});

check("starting families follow the location dice and multiplier", () => {
  assert.equal(startingFamilies("civilized", () => 0, 10), 5000);
  assert.equal(startingFamilies("borderland", () => 0, 12), 1200);
  assert.equal(startingFamilies("wilderness", () => 0, 1), 10);
  assert.equal(startingFamilies("unknown", () => 0), 0);
  assert.equal(startingFamilies({ key: "civilized" }, () => 0, 7), 3500);
  assert.equal(LOCATION_TYPES.wilderness.formula, "1d10 × 10");
});

check("population growth uses the RC bands and rolls 1-5% above 500", () => {
  assert.equal(populationGrowth(100, () => 0), 125);
  assert.equal(populationGrowth(101, () => 0), 122);
  assert.equal(populationGrowth(201, () => 0), 232);
  assert.equal(populationGrowth(300, () => 0), 345);
  assert.equal(populationGrowth(301, () => 0), 332);
  assert.equal(populationGrowth(400, () => 0), 440);
  assert.equal(populationGrowth(401, () => 0), 422);
  assert.equal(populationGrowth(500, () => 0), 525);
  assert.equal(populationGrowth(501, () => 0, 3), 517);
  assert.equal(populationGrowth(1000, () => 0.99), 1050);
  assert.equal(populationGrowth(0, () => 0), 0);
});

check("resource rolls use 1d10 counts and 1d10 types per hex", () => {
  const high = rollResources(2, () => 0.99);
  assert.equal(high.length, 8, "a roll of 10 produces four resources per hex");
  assert.ok(high.every((site) => site.type === "mineral"), "a roll of 10 is mineral");
  assert.deepEqual(high.map((site) => site.hex), [1, 1, 1, 1, 2, 2, 2, 2]);

  const explicit = rollResources(2, () => 0, { count: [1, 10], type: [1, 4] });
  assert.deepEqual(explicit.map((site) => site.type), ["animal", "vegetable", "animal", "animal", "animal"]);
  assert.equal(rollResources(0, () => 0).length, 0);
});

check("dominion income separates cash, salt tax, tithe and XP", () => {
  const income = dominionIncome({
    families: 100,
    resources: [{ type: "animal" }],
    assignments: { animal: 20 }
  });
  assert.equal(income.standard, 1000, "standard services are worth 10 gp per family");
  assert.equal(income.tax, 100);
  assert.deepEqual(income.resources, [{
    type: "animal", sites: 1, families: 20, required: 20,
    perFamily: 2, active: true, income: 40
  }]);
  assert.equal(income.resourceTotal, 40);
  assert.equal(income.saltTax, 20);
  assert.equal(income.cashTotal, 160);
  assert.equal(income.tithe, 16);
  assert.equal(income.netCash, 144);
  assert.equal(income.xp, 140, "non-cash standard income grants no XP");
});

check("resource income requires 20% of families per site", () => {
  const short = dominionIncome({ families: 100, resources: ["animal"], assignments: { animal: 19 } });
  assert.equal(short.resources[0].active, false);
  assert.equal(short.resourceTotal, 0);
  assert.equal(short.xp, 100);

  const shared = dominionIncome({ families: 100, resources: { animal: 2 }, assignments: { animal: 50 } });
  assert.equal(shared.resources[0].sites, 2);
  assert.equal(shared.resources[0].required, 40);
  assert.equal(shared.resourceTotal, 100, "25 families work each of the two sites");

  const indexed = dominionIncome({
    families: 100, resources: ["animal", "mineral"], assignments: [20, 20]
  });
  assert.equal(indexed.resourceTotal, 100, "2 gp + 3 gp per assigned family");
});

check("tax rate changes cash but not the standard value", () => {
  const high = dominionIncome({ families: 100, taxRate: 2 });
  assert.equal(high.standard, 1000);
  assert.equal(high.tax, 200);
  assert.equal(high.saltTax, 40);
  assert.equal(high.cashTotal, 240);
  assert.equal(high.tithe, 24);
  assert.equal(high.netCash, 216);

  const noLiege = dominionIncome({ families: 100, liege: false });
  assert.equal(noLiege.tithe, 0);
  assert.equal(noLiege.netCash, 120);
  const noTithe = dominionIncome({ families: 100, tithe: false });
  assert.equal(noTithe.tithe, 0);
});

check("confidence bands and adjustments are deterministic", () => {
  assert.equal(confidenceFor(-4).key, "revolt");
  assert.equal(confidenceFor(0).key, "revolt");
  assert.equal(confidenceFor(1).key, "discontent");
  assert.equal(confidenceFor(3).key, "discontent");
  assert.equal(confidenceFor(4).key, "restless");
  assert.equal(confidenceFor(6).key, "restless");
  assert.equal(confidenceFor(7).key, "content");
  assert.equal(confidenceFor(9).key, "content");
  assert.equal(confidenceFor(10).key, "loyal");

  assert.equal(confidenceAdjustment({ taxRate: 1 }), 0);
  assert.equal(confidenceAdjustment({ taxRate: 2 }), -2);
  assert.equal(confidenceAdjustment({ taxRate: 0.5 }), 1);
  assert.equal(confidenceAdjustment({
    taxRate: 2, events: [{ delta: 1 }, "bandits"], adventuring: true
  }), -3);
  assert.equal(confidenceAdjustment({ taxRate: 1, events: ["goodHarvest", "victory", "unknown"] }), 3);
});

check("fortification costs, construction days and upkeep follow RC rates", () => {
  const cost = FORTIFICATIONS.tower.cost + FORTIFICATIONS.gatehouse.cost * 2;
  assert.equal(fortificationCost({ tower: 1, gatehouse: 2 }), cost);
  assert.equal(fortificationCost(["wall", "tower"]), FORTIFICATIONS.wall.cost + FORTIFICATIONS.tower.cost);
  assert.equal(fortificationCost("moat"), FORTIFICATIONS.moat.cost);
  assert.equal(fortificationCost("nonexistent"), 0);
  assert.equal(constructionDays(1000), 2);
  assert.equal(constructionDays(0), 0);
  assert.equal(monthlyUpkeep(12000, 100), 150, "5% per year plus 100 gp staff");
  assert.equal(monthlyUpkeep(12000), 50);
});

check("a dominion month returns a new state with a full report", () => {
  const state = {
    families: 100, confidence: 6, treasury: 50, xp: 10, month: 2,
    resources: [{ type: "animal" }], assignments: { animal: 25 }, taxRate: 1
  };
  const before = structuredClone(state);
  const result = dominionMonth(state, {}, () => 0);
  assert.deepEqual(state, before, "dominionMonth must not mutate its state");

  assert.equal(result.state.families, 125, "100 families grow by 25%");
  assert.equal(result.state.confidence, 6);
  assert.equal(result.state.treasury, 230, "180 gp net cash added to 50 gp");
  assert.equal(result.state.xp, 185);
  assert.equal(result.state.month, 3);
  assert.equal(result.report.familiesBefore, 100);
  assert.equal(result.report.growth, 25);
  assert.equal(result.report.income.tax, 125);
  assert.equal(result.report.income.resourceTotal, 50);
  assert.equal(result.report.income.netCash, 180);
  assert.equal(result.report.confidenceLevel, "restless");
  assert.equal(result.report.upkeep, 0);
  assert.equal(result.report.expenses, 0);
  assert.equal(result.report.xpGained, 175);
});

check("dominion month applies events, upkeep and explicit rolls", () => {
  const state = { families: 600, confidence: 8, treasury: 0, xp: 0, constructionCost: 12000 };
  const result = dominionMonth(state, {
    growthRoll: 5, taxRate: 2, events: ["badHarvest"], staffCost: 100, expenses: 10
  });
  assert.equal(result.state.families, 630, "600 + 5% = 630");
  assert.equal(result.report.confidenceAdjustment, -3, "high tax -2 and bad harvest -1");
  assert.equal(result.state.confidence, 5);
  assert.equal(result.report.expenses, 160, "150 gp upkeep plus 10 gp expenses");
  assert.equal(result.state.treasury, 1200.8, "1360.8 gp net cash minus 160 gp expenses");
  assert.equal(result.state.xp, 1260);
});
