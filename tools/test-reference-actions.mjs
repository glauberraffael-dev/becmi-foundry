/**
 * Foundry-facing smoke tests for static RC lookups and chat cards.
 *
 * Usage: node tools/test-reference-actions.mjs
 */
import assert from "node:assert/strict";

const messages = [];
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
  attackLookup, savingThrowLookup, thiefSkillLookup, spellSlotLookup,
  turnUndeadLookup, xpLookup, monsterLookup, crafting, lookup,
  showReferenceCard, registerReferenceApi
} = await import("../scripts/reference-actions.mjs");

const attack = attackLookup({ className: "Fighter", level: 5, ac: 2, bonus: 1 });
assert.equal(typeof attack.needed, "number");
assert.equal(attack.bonus, 1);
assert(attackLookup({ className: "Fighter", level: 5, ac: 0, rows: true }).rows.length > 0);

const saves = savingThrowLookup({ className: "Fighter", level: 5 });
assert.equal(saves.deathRay, 10);
assert.equal(thiefSkillLookup({ level: 5 }).hearNoise, 50);
assert.equal(spellSlotLookup({ className: "Magic-User", level: 1 }).length, 9);
assert(spellSlotLookup({ className: "Magic-User", level: 1 })[0] > 0);

const turn = turnUndeadLookup({ level: 5, type: "Skeleton", roll: 10 });
assert.equal(turn.table.length, 17);
assert.equal(turn.cell, "D");
assert.equal(turn.result.kind, "destroy");
assert.equal(xpLookup({ className: "Fighter", level: 5 }).next, 32000);
assert(monsterLookup({ saveAs: "F1", hd: "1" }).targets);
assert.equal(crafting.armorWeaponCost({ kind: "weapon", priceGp: 10, encumbranceCn: 60, bonuses: 1 }).initialGp, 3000);
assert.equal(lookup("saves", { className: "Fighter", level: 5 }).deathRay, 10);
assert.equal(lookup("unknown", {}), null);

const card = await showReferenceCard({ name: "Rules" }, { type: "saves", className: "Fighter", level: 5 });
assert(card.content.includes("BECMI.reference.saves"));
assert.equal(messages.length, 1);

const api = registerReferenceApi();
assert.equal(typeof game.becmi.reference, "object", "game.becmi.reference was not installed");
for (const key of ["attack", "saves", "thiefSkills", "turnUndead", "spellSlots", "xp", "monster", "lookup", "card"]) {
  assert.equal(typeof api[key], "function", `reference.${key} is missing`);
}
assert.equal(typeof api.crafting.spellEffectCost, "function");

console.log("ok - static rules lookups and chat card");
