/**
 * Foundry-independent behavioural test for every exported dice mechanic.
 *
 * Usage: node tools/test-rolls.mjs
 */
const diceQueue = [];
const chats = [];
const renders = [];
const notices = { info: [], warn: [] };

class FakeRoll {
  constructor(formula) {
    this.formula = String(formula);
    this.total = 0;
    this.dice = [];
  }

  async evaluate() {
    this.total = diceQueue.length ? diceQueue.shift() : 10;
    return this;
  }
}

globalThis.Roll = FakeRoll;
globalThis.foundry = {
  applications: {
    handlebars: {
      renderTemplate: async (path, data) => {
        renders.push({ path, data });
        return `<div>${data.title ?? ""}</div>`;
      }
    }
  },
  utils: { deepClone: (value) => structuredClone(value) }
};
globalThis.game = {
  i18n: {
    localize: (key) => key,
    format: (key, data) => `${key}:${JSON.stringify(data)}`
  },
  settings: { get: (_scope, key) => key === "rollMode" ? "publicroll" : false },
  user: { targets: new Set() },
  combat: null
};
globalThis.ui = {
  notifications: {
    info: (message) => notices.info.push(message),
    warn: (message) => notices.warn.push(message)
  }
};
globalThis.ChatMessage = {
  getSpeaker: ({ actor }) => ({ alias: actor?.name ?? "BECMI" }),
  async create(data) {
    chats.push(data);
    return data;
  }
};

// rollExpression() uses Math.random for its dice; fix it so spell formulas
// resolve to predictable totals (1 per die).
Math.random = () => 0;

const rolls = await import("../scripts/rolls.mjs");
const { SPELL_FORMULA_OVERRIDES, magicMissilesFor } = await import("../scripts/spell-formulas.mjs");

function reset() {
  diceQueue.length = 0;
  chats.length = 0;
  renders.length = 0;
  notices.info.length = 0;
  notices.warn.length = 0;
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

// --- attackRoll: explicit AC, ability/item bonuses, combined damage ---------
const hero = {
  name: "Hero",
  system: {
    abilities: { str: { value: 16, bonus: 2 } },
    attributes: { thac0: 10, attackBonus: 1, damageBonus: 2 }
  }
};
const sword = { name: "Sword", system: { damage: "1d8", attackBonus: 1, magicBonus: 1, damageBonus: 1 } };

diceQueue.push(15, 7);
const attack = await rolls.attackRoll(hero, sword, { targetAC: 6 });
check(attack.hit === true && attack.targetAC === 6, "attackRoll must resolve the explicit AC");
check(chats.length === 2, "the main attack must roll attack and damage together");
check(renders[0].data.formula === "1d20 + 5", `unexpected attack formula: ${renders[0].data.formula}`);
check(renders[1].data.formula === "1d8 + 5", `unexpected damage formula: ${renders[1].data.formula}`);
check(notices.info.length === 0, "an explicit target must not assume AC 9");

reset();
diceQueue.push(15);
await rolls.attackRoll(hero, sword, { targetAC: 6, mode: "attack" });
check(chats.length === 1, "attack-only mode must not roll damage");

reset();
diceQueue.push(1, 20);
const naturalOne = await rolls.attackRoll(hero, sword, { targetAC: -20 });
check(naturalOne.hit === false && chats.length === 1,
  "a natural 1 must miss and must not trigger the damage roll");

reset();
diceQueue.push(20, 8);
const naturalTwenty = await rolls.attackRoll(hero, sword, { targetAC: -20, mode: "both" });
check(naturalTwenty.hit === true && chats.length === 2,
  "a natural 20 must hit and roll damage even against a very high AC");

reset();
game.user.targets.add({ actor: { system: { attributes: { ac: { value: 2 } } } } });
const targeted = await rolls.attackRoll(hero, sword, {});
check(targeted.targetAC === 2 && notices.info.length === 0, "a targeted token must supply its AC");
game.user.targets.clear();

reset();
const assumed = await rolls.attackRoll(hero, sword, {});
check(assumed.targetAC === 9 && notices.info.length === 1, "without a target, AC 9 is assumed once");
console.log("attackRoll modes, target AC and natural rolls OK.");

// --- damageRoll: actor and item bonuses -------------------------------------
reset();
diceQueue.push(12);
const damage = await rolls.damageRoll(hero, sword, { bonusDamage: 3 });
check(String(damage.formula) === "1d8 + 8", `unexpected boosted damage formula: ${damage.formula}`);
console.log("damageRoll bonuses OK.");

// --- monster attacks: combined, attack-only, damage-only, invalid index ----
const monster = {
  name: "Bugbear",
  items: [],
  system: { attackRows: [{ name: "Club", damage: "1d8", count: 1 }] }
};
reset();
diceQueue.push(14, 6);
await rolls.monsterAttackRoll(monster, 0, { targetAC: 9 });
check(chats.length === 2, "monsterAttackRoll defaults to attack + damage");

reset();
diceQueue.push(14);
await rolls.monsterAttackRoll(monster, 0, { targetAC: 9, mode: "attack" });
check(chats.length === 1, "monster attack-only mode must skip damage");

reset();
diceQueue.push(6);
await rolls.monsterAttackRoll(monster, 0, { mode: "damage" });
check(chats.length === 1 && renders[0].data.title === "BECMI.rolls.damage",
  "monster damage-only mode must roll damage directly");

reset();
check(await rolls.monsterAttackRoll(monster, 5) === null && notices.warn.length === 1,
  "an unknown monster attack index must warn and return null");
console.log("monsterAttackRoll modes OK.");

// --- itemFormulaRoll: @level and @missiles resolve for the caster ----------
reset();
const missileSpell = { name: "Magic Missile", system: { rollFormula: SPELL_FORMULA_OVERRIDES["magic missile"] } };
await rolls.itemFormulaRoll({ name: "Mage", system: { attributes: { level: 6 } } }, missileSpell);
check(renders.at(-1).data.flavor === "Mage — 3 d6 + 3",
  `Magic Missile at level 6 must roll 3 missiles, got ${renders.at(-1)?.data?.flavor}`);
check(magicMissilesFor(1) === 1 && magicMissilesFor(5) === 1
  && magicMissilesFor(6) === 3 && magicMissilesFor(11) === 5 && magicMissilesFor(20) === 7,
  "Magic Missile must add two missiles every five levels");

reset();
await rolls.itemFormulaRoll({ name: "Mage", system: { level: 11 } }, missileSpell);
check(renders.at(-1).data.flavor === "Mage — 5 d6 + 5", "level 11 must create five missiles");

reset();
const fireball = { name: "Fireball", system: { rollFormula: "@level d6" } };
await rolls.itemFormulaRoll({ name: "Mage", system: { attributes: { level: 9 } } }, fireball);
check(renders.at(-1).data.flavor === "Mage — 9 d6", "@level must scale by caster level");

reset();
check(await rolls.itemFormulaRoll(hero, { name: "Empty", system: {} }) === null
  && notices.warn.length === 1, "a missing formula must warn and return null");
console.log("itemFormulaRoll scaling and guards OK.");

// --- savingThrow: alias mapping and success/failure -------------------------
reset();
const saver = {
  name: "Cleric",
  system: { saves: { deathRay: 12, magicWand: 11, paralysis: 10, breath: 13, spells: 9 } }
};
diceQueue.push(12, 11, 10, 13, 8);
for (const [type, key] of [["poison", "deathRay"], ["wands", "magicWand"],
  ["stone", "paralysis"], ["breath", "breath"], ["spells", "spells"]]) {
  const result = await rolls.savingThrow(saver, type);
  const expectedSuccess = type !== "spells";
  check(result.target === saver.system.saves[key] && result.success === expectedSuccess,
    `savingThrow(${type}) must use ${key}`);
}
console.log("savingThrow aliases and outcome OK.");

// --- rollAllSaves: one card for the whole saving throw row -------------------
reset();
diceQueue.push(12, 8, 14, 15, 11);
const allSaves = await rolls.rollAllSaves(saver);
check(allSaves.length === 5 && chats.length === 1 && renders.length === 1,
  "rollAllSaves must post a single chat card with five saves");
check(chats[0].rolls.length === 5 && chats[0].flavor === "BECMI.rolls.allSaves",
  "rollAllSaves must attach every roll to the shared card");
check(renders[0].path === "systems/becmi/templates/chat/saves.hbs"
  && renders[0].data.rows.length === 5
  && renders[0].data.rows.map((row) => row.success).join(",") === "true,false,true,true,true",
  "rollAllSaves must resolve all five targets and outcomes");
console.log("rollAllSaves single-card roll OK.");

// --- abilityCheck / initiative / morale -------------------------------------
reset();
diceQueue.push(9);
const ability = await rolls.abilityCheck(hero, "str");
check(ability.success === true, "abilityCheck must compare against score + bonus");

reset();
diceQueue.push(5);
const initiativeCalls = [];
game.combat = {
  round: 2,
  combatants: [{ id: "c1", actor: hero }],
  async setInitiative(id, value) { initiativeCalls.push([id, value]); }
};
await rolls.initiativeRoll(hero);
check(initiativeCalls.length === 1 && initiativeCalls[0][1] === 5,
  "initiativeRoll must set the combatant initiative");
game.combat = null;

reset();
diceQueue.push(8);
const morale = await rolls.moraleCheck({ name: "Orc", system: { morale: { value: 7 }, attributes: { moraleBonus: 1 } } });
check(morale.success === true, "moraleBonus must make the check easier");
console.log("abilityCheck, initiativeRoll and moraleCheck OK.");

// --- monster hit points and hit dice ----------------------------------------
reset();
diceQueue.push(9);
const hpUpdates = [];
const rollingMonster = {
  name: "Orc",
  system: { hd: "1+1" },
  async update(data) { hpUpdates.push(data); }
};
const rolledHp = await rolls.monsterHpRoll(rollingMonster);
check(rolledHp.hp === 9 && hpUpdates[0]["system.attributes.hp.value"] === 9
  && hpUpdates[0]["flags.becmi.exactHp"] === true,
  "monsterHpRoll must apply the result to both HP fields and flag it");

reset();
diceQueue.push(9);
await rolls.monsterHpRoll(rollingMonster, { apply: false });
check(hpUpdates.length === 1, "monsterHpRoll apply:false must not update the actor");

reset();
diceQueue.push(6);
await rolls.hitDiceRoll({ name: "Orc", system: { hd: "1" } });
check(renders.at(-1).data.result === "6 HP", "hitDiceRoll must report the rolled HP");
console.log("hitDiceRoll and monsterHpRoll OK.");

// --- free rolls, thief skills and general skills ----------------------------
reset();
await rolls.freeRoll(hero, "2d6 + 3");
check(renders.at(-1).data.flavor === "Hero — 2d6 + 3", "freeRoll must keep the expression in chat");
reset();
check(await rolls.freeRoll(hero, "nonsense") === null && notices.warn.length === 1,
  "freeRoll must reject invalid expressions");

reset();
diceQueue.push(25, 40);
const thief = { name: "Thief", system: { thiefSkills: { pickPockets: 30 } } };
check((await rolls.thiefSkillRoll(thief, "pickPockets")).success === true, "d100 <= chance succeeds");
check((await rolls.thiefSkillRoll(thief, "pickPockets")).success === false, "d100 > chance fails");

reset();
diceQueue.push(1, 20, 10);
const skilled = {
  name: "Scout",
  system: {
    abilities: { dex: { value: 14 } },
    generalSkills: { rows: { stealth: { trained: true, modifier: 2 } } }
  }
};
check((await rolls.generalSkillRoll(skilled, "stealth")).success === true, "natural 1 auto-succeeds");
check((await rolls.generalSkillRoll(skilled, "stealth")).success === false, "natural 20 auto-fails");
check((await rolls.generalSkillRoll(skilled, "stealth")).success === true, "10 <= 14 + 2 succeeds");
reset();
check(await rolls.generalSkillRoll(skilled, "unknown") === null, "unknown skills return null");
check(await rolls.generalSkillRoll({ name: "Untrained" }, "stealth") === null
  && notices.warn.length === 1, "untrained skills must warn");
console.log("freeRoll, thiefSkillRoll and generalSkillRoll OK.");

// --- turn undead and detect evil --------------------------------------------
reset();
diceQueue.push(12, 7);
const turned = await rolls.turnUndeadRoll({ name: "Cleric", system: { attributes: { level: 3 } } },
  "skeleton", { control: true });
check(turned.level === 3 && chats.length === 1, "turnUndeadRoll must use the effective level");
check(renders.at(-1).data.result.includes("BECMI.rolls.controlUndead"),
  "control undead must add its extra turn duration to the card");

reset();
game.combat = { round: 4 };
await rolls.detectEvilRoll(hero);
check(chats.at(-1).content.includes("4"), "detectEvilRoll must report the current combat round");
game.combat = null;
console.log("turnUndeadRoll and detectEvilRoll OK.");

console.log("All roll mechanics passed.");
