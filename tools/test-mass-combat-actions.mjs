/**
 * Foundry-facing smoke tests for the War Machine chat procedures.
 *
 * Usage: node tools/test-mass-combat-actions.mjs
 */
import assert from "node:assert/strict";

const messages = [];
const rollQueue = [77, 23];

globalThis.Roll = class FakeRoll {
  constructor(formula) {
    this.formula = formula;
    this.total = 0;
  }

  async evaluate() {
    this.total = rollQueue.length ? rollQueue.shift() : 50;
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
  registerMassCombatApi, rollMassCombatBattle, rollMassCombatForce
} = await import("../scripts/mass-combat-actions.mjs");

const actor = { name: "Commander" };

const force = await rollMassCombatForce(actor, {
  name: "Elven Guard",
  troops: 200,
  officerCount: 5,
  averageOfficerLevel: 5,
  averageTroopLevel: 5,
  leaderLevel: 9,
  weaponQuality: "good",
  race: "elf"
});
assert.equal(force.rating.bfr, 9 + 15 + 10 + 10 + 15);
assert(messages.at(-1).content.includes("BECMI.massCombat.forceTitle"), "force card has no title");
assert(messages.at(-1).content.includes(`BECMI.massCombat.bfr ${force.rating.bfr}`), "force card omits the BFR");
assert.equal(messages.at(-1).rollMode, "publicroll");

const battle = await rollMassCombatBattle(actor, {
  attacker: { name: "North", troops: 100, bfr: 100, troopClass: "Good" },
  defender: { name: "South", troops: 100, bfr: 100, troopClass: "Good" }
});
assert.equal(battle.result.rolls.attacker, 77);
assert.equal(battle.result.rolls.defender, 23);
assert.equal(battle.result.winner, "attacker");
assert(messages.at(-1).content.includes("BECMI.massCombat.battleTitle"), "battle card has no title");
assert(messages.at(-1).content.includes("BECMI.massCombat.winner"), "battle card omits the winner");
assert.equal(messages.at(-1).rolls.length, 2);

const api = registerMassCombatApi();
assert.equal(typeof api.forceRating, "function");
assert.equal(typeof api.battle, "function");
assert.equal(typeof api.resolve, "function");
assert.equal(typeof game.becmi.massCombat.battle, "function");

console.log("ok - War Machine chat cards and macro API");
