/**
 * Foundry-facing smoke tests for the campaign chat procedures.
 *
 * Usage: node tools/test-campaign-actions.mjs
 */
import assert from "node:assert/strict";

const messages = [];

globalThis.Roll = class FakeRoll {
  constructor(formula) {
    this.formula = formula;
    this.total = 0;
  }

  async evaluate() {
    this.total = this.formula === "2d6" ? 9 : this.formula === "1d20" ? 14 : 65;
    return this;
  }
};

globalThis.ChatMessage = {
  getSpeaker: ({ actor }) => ({ alias: actor?.name ?? "BECMI" }),
  async create(data) {
    messages.push(data);
    return data;
  }
};

globalThis.game = {
  i18n: {
    localize: (key) => key,
    format: (key) => key
  },
  settings: { get: () => "publicroll" }
};

const {
  registerCampaignApi, rollDominionIncome, rollHireReaction, rollImmortalAdvance,
  rollPlanarTravel, rollCampaignEvent, showCampaignMonth
} = await import("../scripts/campaign-actions.mjs");

const actor = { name: "Chronicle" };

async function checkCard(result, key) {
  assert(messages.at(-1).content.includes(`BECMI.campaign.${key}`), `chat card is missing ${key}`);
  assert.equal(messages.at(-1).rollMode, "publicroll");
  assert.equal(typeof result.content, "string");
}

const income = await rollDominionIncome(actor, {
  families: 100,
  resources: [{ type: "animal" }],
  assignments: { animal: 100 }
});
assert.equal(income.income.tax, 100);
await checkCard(income, "income");

const hire = await rollHireReaction(actor, { cha: 16, roll: 11 });
assert.equal(hire.reaction.roll, 11);
assert.equal(messages.at(-1).rolls.length, 0, "an explicit die result does not create a Roll document");
await checkCard(hire, "hireReaction");

const advance = await rollImmortalAdvance(actor, {
  rank: "Initiate", pp: 500, sponsorApproved: true, contestWon: true
});
assert.equal(typeof advance.advancement.ok, "boolean");
await checkCard(advance, "advancement");

const travel = await rollPlanarTravel(actor, { from: "prime", to: "ethereal", roll: 14 });
assert.equal(travel.travel.roll, 14);
await checkCard(travel, "planarTravel");

const event = await rollCampaignEvent(actor, { roll: 65 });
assert.equal(event.event.roll, 65);
await checkCard(event, "event");

const month = await showCampaignMonth(actor, { factions: [], events: [], realmChanges: [] });
assert(Array.isArray(month.summary.factionShifts ?? month.summary.factions ?? []));
await checkCard(month, "month");

const api = registerCampaignApi();
for (const key of ["dominion", "npc", "immortal", "planes", "campaign"]) {
  assert.equal(typeof api[key], "object");
  assert.equal(typeof game.becmi[key], "object", `game.becmi.${key} was not installed`);
}
assert.equal(typeof api.dominion.monthCard, "function");
assert.equal(typeof api.npc.reactionCard, "function");
assert.equal(typeof api.immortal.progressCard, "function");
assert.equal(typeof api.planes.travelCard, "function");
assert.equal(typeof api.campaign.eventCard, "function");

console.log("ok - campaign rules chat cards and macro API");
