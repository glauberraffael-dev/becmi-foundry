/**
 * Foundry-independent tests for the pure monster creation rules.
 *
 * Usage: node tools/test-monster-creation.mjs
 */
import assert from "node:assert/strict";
import {
  CONSTRUCT_CLASSES, MONSTER_WIZARD_MODES, MONSTER_WIZARD_STEPS,
  buildMonsterPlan, constructCostWithAsterisks, constructSpellTier,
  monsterAsterisks, normalizeMonsterHitDice, toMonsterUpdates
} from "../scripts/monster-creation.mjs";
import { monsterHpFromHitDice, monsterThac0 } from "../scripts/rules-rc.mjs";

const check = (name, fn) => { fn(); console.log(`  ok ${name}`); };

check("wizard modes and steps", () => {
  assert.deepEqual([...MONSTER_WIZARD_MODES], ["stats", "construct"]);
  assert.deepEqual([...MONSTER_WIZARD_STEPS.stats], ["identity", "hitDice", "saves", "attacks", "review"]);
  assert.deepEqual([...MONSTER_WIZARD_STEPS.construct], ["identity", "construct", "saves", "attacks", "review"]);
  assert.deepEqual([...CONSTRUCT_CLASSES], ["magic-user", "elf", "cleric", "druid"]);
});

check("asterisks are counted separately from Hit Dice", () => {
  assert.equal(normalizeMonsterHitDice("4**"), "4");
  assert.equal(normalizeMonsterHitDice("3+1* (M)"), "3+1 (M)");
  assert.equal(monsterAsterisks({ hd: "4**" }), 2);
  assert.equal(monsterAsterisks({ hd: "4**", asterisks: 0 }), 0);
  assert.equal(monsterAsterisks({ hd: "4", asterisks: 3 }), 3);
});

check("XP adds the row's asterisk bonus", () => {
  const one = buildMonsterPlan({ name: "Test", hd: "1", asterisks: 0 });
  const two = buildMonsterPlan({ name: "Test", hd: "1", asterisks: 2 });
  assert.equal(one.preview.xp.row, "1");
  assert.equal(one.preview.xp.base, 10);
  assert.equal(one.preview.xp.bonusPerAsterisk, 3);
  assert.equal(one.preview.xp.xp, 10);
  assert.equal(two.preview.xp.xp, 16);

  const stars = buildMonsterPlan({ name: "Test", hd: "4**", asterisks: undefined });
  assert.equal(stars.preview.asterisks, 2);
  assert.equal(stars.preview.xp.xp, 175);
  assert.equal(stars.changes["system.hd"], "4");
  assert.equal(stars.changes["flags.becmi.asterisks"], 2);
});

check("Hit Dice drive HP and THAC0 previews", () => {
  const plan = buildMonsterPlan({ name: "Test", hd: "3+1" });
  assert.equal(plan.preview.hp, monsterHpFromHitDice("3+1"));
  assert.equal(plan.preview.hp, 15);
  assert.equal(plan.preview.thac0, monsterThac0("3+1"));
  assert.equal(plan.preview.hdFormula, "3d8+1");
  assert.equal(plan.changes["system.attributes.hp.value"], 15);
  assert.equal(plan.changes["flags.becmi.exactHp"], false);
});

check("rolled or manually edited HP is flagged as exact so repairs keep it", () => {
  const rolled = buildMonsterPlan({ name: "Test", hd: "4", hpMode: "rolled", hp: 27 });
  assert.equal(rolled.changes["system.hp"], 27);
  assert.equal(rolled.changes["flags.becmi.exactHp"], true);
  assert.equal(rolled.changes["flags.becmi.monsterWizard"].hpMode, "rolled");

  const manual = buildMonsterPlan({ name: "Test", hd: "4", hp: 27, hpManual: true });
  assert.equal(manual.preview.hpMode, "average");
  assert.equal(manual.changes["flags.becmi.exactHp"], true);
});

check("Save As and category overrides resolve to five targets", () => {
  const plain = buildMonsterPlan({ name: "Test", hd: "4", saveAs: "F3" });
  assert.equal(plain.preview.saveConfig.classKey, "fighter");
  assert.equal(plain.preview.saveConfig.level, 3);
  assert.equal(plain.preview.saveRows.length, 5);
  assert.ok(plain.preview.saveRows.every((row) => Number.isFinite(row.target)));

  const override = buildMonsterPlan({
    name: "Test", hd: "6", saveAs: "F3", saveCategory: "cleric"
  });
  assert.equal(override.preview.saveConfig.classKey, "cleric");
  assert.equal(override.preview.saveConfig.level, 6);
  assert.equal(override.changes["system.saveCategory"], "cleric");
  assert.equal(override.changes["system.saveLevel"], null);
});

check("attack notation is expanded for macro rows", () => {
  const plan = buildMonsterPlan({ name: "Orc", hd: "1", attacks: "2 claws/bite", damage: "1d4/1d4/1d8" });
  assert.equal(plan.preview.attackRows.length, 3);
  assert.equal(plan.preview.attackRows[0].damage, "1d4");
  assert.equal(plan.preview.attackRows[2].damage, "1d8");
});

check("construct mode uses gp, chance, spell tiers and clerical limits", () => {
  const base = {
    name: "Construct", mode: "construct", hd: "9", asterisks: 2,
    casterClass: "magic-user", casterLevel: 18, casterAbility: 18
  };
  const plan = buildMonsterPlan(base);
  const construct = plan.preview.construct;
  assert.equal(construct.cost.hitDiceGp, 18000);
  assert.equal(construct.cost.asteriskGp, 10000);
  assert.equal(construct.cost.totalGp, 28000);
  assert.equal(construct.chance, 61);
  assert.equal(construct.requiredSpell, "create magical monsters");
  assert.equal(construct.requiredLevel, 18);
  assert.equal(construct.clericAllowed, true);
  assert.equal(construct.overMaximum, false);
  assert.equal(plan.blocking, false);
  assert.match(plan.changes["system.notes"], /Magical construct \(RC pp\. 251-253\)/);
  assert.match(plan.changes["system.notes"], /28000 gp/);

  const cleric = buildMonsterPlan({ ...base, casterClass: "cleric", asterisks: 4 });
  assert.equal(cleric.preview.construct.requiredSpell, "create any monster");
  assert.equal(cleric.preview.construct.clericAllowed, false);
  assert.equal(cleric.preview.construct.doubledCost, true);
  assert.equal(cleric.preview.construct.cost.totalGp, 76000);
  assert.equal(cleric.blocking, true);
  assert.ok(cleric.issues.some((entry) => entry.code === "clericNotAllowed"));

  const huge = buildMonsterPlan({ ...base, hd: "37" });
  assert.equal(huge.preview.construct.overMaximum, true);
  assert.ok(huge.blocking);
  assert.ok(huge.issues.some((entry) => entry.code === "overMaximumConstruct"));
});

check("spell tiers follow zero, 1-2 and 3+ asterisks", () => {
  assert.equal(constructSpellTier(0), "normal");
  assert.equal(constructSpellTier(2), "magical");
  assert.equal(constructSpellTier(3), "any");
  assert.equal(constructCostWithAsterisks({ hitDice: 1, asterisks: 4 }).totalGp, 44000);
});

check("derived fields and save internals are never written", () => {
  const plan = buildMonsterPlan({ name: "Test", hd: "4", saveAs: "F4" });
  for (const key of [
    "system.attributes.thac0", "system.saves", "system.saveDetail",
    "system.attributes.hp.max", "system.attributes.acBonus", "system.attributes.acOverride"
  ]) {
    assert.equal(Object.hasOwn(plan.changes, key), false, `${key} must stay derived`);
  }
  assert.deepEqual(toMonsterUpdates(plan), plan.changes);
});

check("validation separates warnings from blocking errors", () => {
  const unnamed = buildMonsterPlan({ hd: "1" });
  assert.equal(unnamed.blocking, false);
  assert.ok(unnamed.issues.some((entry) => entry.code === "missingName" && entry.severity === "warning"));

  const broken = buildMonsterPlan({ name: "Broken", hd: "nonsense" });
  assert.equal(broken.blocking, true);
  assert.ok(broken.issues.some((entry) => entry.code === "invalidHitDice"));
});

console.log("monster creation rules OK");
