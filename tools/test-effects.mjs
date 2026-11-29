/**
 * Foundry-independent behavioural test for BECMI spell maths and conditions.
 *
 * Usage: node tools/test-effects.mjs
 */
globalThis.game = { i18n: { localize: (key) => key } };
globalThis.foundry = { utils: { deepClone: (value) => structuredClone(value) } };

const {
  BECMI_CONDITIONS, SPELL_EFFECTS, applyCondition, applySpellEffect,
  conditionEffectData, conditionKeyForSpell, durationRoundsFromText, removeCondition
} = await import("../scripts/effects.mjs");
const {
  SPELL_FORMULA_OVERRIDES, expandSpellFormula, magicMissilesFor,
  spellFormula, spellFormulaFor, spellScalingSummary
} = await import("../scripts/spell-formulas.mjs");

function check(condition, message) {
  if (!condition) throw new Error(message);
}

// --- Curated formulas must be complete and use only supported placeholders --
check(SPELL_FORMULA_OVERRIDES["magic missile"] === "@missiles d6 + @missiles",
  "Magic Missile must store the scaling placeholder");
check(magicMissilesFor(1) === 1 && magicMissilesFor(5) === 1 && magicMissilesFor(6) === 3
  && magicMissilesFor(10) === 3 && magicMissilesFor(11) === 5 && magicMissilesFor(16) === 7,
  "Magic Missile progression must be 1 + 2 missiles every five levels");
check(expandSpellFormula("@missiles d6 + @missiles", 6) === "3 d6 + 3",
  "expandSpellFormula must resolve @missiles before rolling");
check(expandSpellFormula("@level d6", 9) === "9 d6", "expandSpellFormula must resolve @level");
check(expandSpellFormula("1d6 + 1", 0) === "1d6 + 1", "formulas without placeholders are unchanged");
check(spellFormula("Magic Missile") === SPELL_FORMULA_OVERRIDES["magic missile"],
  "spellFormula must be case-insensitive");
check(spellFormulaFor("Fireball", 12) === "12 d6", "spellFormulaFor must resolve the caster level");
check(spellFormulaFor("Unknown Spell", 12) === "", "unknown spells have no formula");
check(spellScalingSummary("Magic Missile", 11).includes("5 missiles"),
  "the spell sheet must explain the missile count at the current level");
console.log("Spell formula map and level scaling OK.");

// --- Conditions are native ActiveEffects with BECMI descending AC -----------
const shield = BECMI_CONDITIONS.shielded;
check(shield.changes.some((change) => change.key === "system.attributes.acOverride"
  && change.mode === 5 && change.value === "4"), "Shield must override AC to 4");
check(shield.changes.some((change) => change.key === "system.attributes.acVsMissiles"
  && change.value === "2"), "Shield must override missile AC to 2");
check(BECMI_CONDITIONS.protectedEvil.changes.some((change) =>
  change.key === "system.attributes.acBonus" && change.value === "1"),
  "Protection from Evil must lower the numeric AC by one");
check(BECMI_CONDITIONS.blinded.changes.some((change) =>
  change.key === "system.attributes.acBonus" && change.value === "-4"),
  "Blinded must raise the numeric AC by four");
check(BECMI_CONDITIONS.blessed.changes.some((change) =>
  change.key === "system.attributes.attackBonus" && change.value === "1"),
  "Bless must add +1 to attacks");
check(BECMI_CONDITIONS.hasted.flags.movementMultiplier === 2
  && BECMI_CONDITIONS.slowed.flags.movementMultiplier === 0.5,
  "Haste and Slow must carry movement multipliers for prepareDerivedData");

const data = conditionEffectData("shielded", { rounds: 20, name: "Shield", source: "spell:Shield" });
check(data.name === "Shield" && data.flags.becmi.condition === "shielded"
  && data.flags.becmi.source === "spell:Shield", "conditionEffectData must flag spell effects");
check(data.duration.rounds === 20 && data.duration.seconds === 1200,
  "one BECMI turn is 10 rounds / 600 seconds");
check(Array.isArray(data.statuses), "conditions must expose a statuses array for Foundry");
check(conditionEffectData("unknown") === null, "unknown conditions return null");
console.log("BECMI condition definitions and effect payloads OK.");

// --- Creating, refreshing and removing effects ------------------------------
const creates = [];
const updates = [];
const deletes = [];
const effects = [];
const actor = {
  effects,
  async createEmbeddedDocuments(type, documents) {
    creates.push([type, documents]);
    const effect = {
      ...documents[0],
      id: `effect-${creates.length}`,
      async update(data) { updates.push(data); },
      async delete() { deletes.push(this.id); effects.splice(effects.indexOf(this), 1); }
    };
    effects.push(effect);
    return [effect];
  }
};

const created = await applyCondition(actor, "hasted", { rounds: 30 });
check(created && creates.length === 1 && creates[0][0] === "ActiveEffect"
  && creates[0][1][0].flags.becmi.condition === "hasted",
  "applyCondition must create one flagged ActiveEffect");
await applyCondition(actor, "hasted", { rounds: 40 });
check(creates.length === 1 && updates.length === 1 && updates[0]["duration.rounds"] === 40,
  "reapplying a condition must refresh its duration instead of stacking it");
check(await removeCondition(actor, "hasted") === true && deletes.length === 1 && effects.length === 0,
  "removeCondition must delete the matching effect");
check(await removeCondition(actor, "hasted") === false, "removing a missing condition is a no-op");
console.log("applyCondition / removeCondition OK.");

// --- Spells map to conditions and durations ---------------------------------
check(conditionKeyForSpell("Shield") === "shielded", "Shield must map to the shielded condition");
check(conditionKeyForSpell("Haste") === "hasted" && conditionKeyForSpell("Slow") === "slowed",
  "Haste and Slow must map to their conditions");
check(conditionKeyForSpell("Not a spell") === "", "unknown spells apply no effect");
check(Object.values(SPELL_EFFECTS).every((key) => key in BECMI_CONDITIONS),
  "every mapped spell effect must have a condition definition");
check(durationRoundsFromText("2 turns") === 20 && durationRoundsFromText("3 rounds") === 3
  && durationRoundsFromText("5 turns per level") === 50
  && durationRoundsFromText("turns per level") === 10 && durationRoundsFromText("") === 0,
  "printed durations must convert to BECMI rounds");

const spell = { name: "Shield", system: { duration: "2 turns" } };
const applied = await applySpellEffect(actor, spell);
check(applied?.name === "Shield" && applied.duration.rounds === 20
  && applied.flags.becmi.source === "spell:Shield",
  "applySpellEffect must use the spell's name and printed duration");
console.log("Spell-to-condition mapping and durations OK.");

console.log("All spell formula and effect checks passed.");
