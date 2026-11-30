/**
 * Foundry-facing smoke tests for mastery, special-effect and passage cards.
 *
 * Usage: node tools/test-mastery-actions.mjs
 */
import assert from "node:assert/strict";

const messages = [];
globalThis.Roll = class FakeRoll {};
globalThis.ChatMessage = {
  getSpeaker: ({ actor }) => ({ alias: actor?.name ?? "BECMI" }),
  async create(data) {
    messages.push(data);
    return data;
  }
};
globalThis.game = {
  i18n: { localize: (key) => key, format: (key) => key },
  settings: { get: () => "publicroll" }
};

const {
  masteryGrade, masteryReferenceFor, specialEffectsFor, specialEffectsTable,
  passageFare, showMasteryCard, showSpecialEffectsCard, showPassageCard,
  registerMasteryApi
} = await import("../scripts/mastery-actions.mjs");

assert.equal(masteryGrade("Skilled"), "habil");
assert.equal(masteryGrade("Grand Master"), "gm");

const row = masteryReferenceFor("Sword, Normal", "expert");
assert.equal(row?.name, "Sword, Normal");
assert.equal(row?.grade, "esp");
assert(row.damage);

const blackjack = specialEffectsFor(4, "blackjack");
assert.equal(blackjack.range, "3+1 to 6 HD");
assert.equal(blackjack.save, "+2");
assert(blackjack.effects.some((effect) => effect.includes("stun")));

const basic = specialEffectsFor(20, "basic");
assert.equal(basic.range, "12+ HD");
assert.equal(specialEffectsTable("whip").length, 7);
assert.equal(specialEffectsFor(3, "unknown"), null);

assert.deepEqual(
  { rate: passageFare("first").milesPerSp, min: passageFare("first").minimumSp },
  { rate: 1, min: 35 }
);
assert.equal(passageFare("First class", 10).fareSp, 35);
assert.equal(passageFare("third class", 100).fareSp, 5);
assert.equal(passageFare("third class", -1), null);

const actor = { name: "Quartermaster" };
const masteryCard = await showMasteryCard(actor, { weapon: "Sword, Normal", grade: "expert" });
assert(masteryCard.content.includes("BECMI.mastery.weapon"));
const effectsCard = await showSpecialEffectsCard(actor, { hitDice: "4", kind: "blackjack" });
assert(effectsCard.content.includes("BECMI.specialEffects.save"));
const passageCard = await showPassageCard(actor, { travelClass: "second", miles: 20 });
assert(passageCard.content.includes("BECMI.passage.fare"));
assert.equal(messages.length, 3);
assert(messages.every((message) => message.rollMode === "publicroll"));

const api = registerMasteryApi();
for (const key of ["mastery", "specialEffects", "passage"]) {
  assert.equal(typeof api[key], "object");
  assert.equal(typeof game.becmi[key], "object", `game.becmi.${key} was not installed`);
}
assert.equal(typeof api.mastery.card, "function");
assert.equal(typeof api.specialEffects.lookup, "function");
assert.equal(typeof api.passage.fare, "function");

console.log("ok - weapon mastery, special effects and passage cards");
