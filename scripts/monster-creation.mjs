/**
 * Pure Rules Cyclopedia monster creation helpers.
 *
 * This module deliberately avoids Foundry globals so the whole creation flow
 * can be unit-tested with Node. The ApplicationV2 wizard supplies the inputs
 * and applies the resulting Actor updates; every rule number comes from
 * rules-rc.mjs and magic-crafting.mjs.
 */
import {
  RC, MONSTER_SAVE_CATEGORIES, monsterAttackRows, monsterHpFromHitDice,
  monsterHpFormula, monsterSaveTargetsForConfig, monsterThac0, monsterXpValue,
  normalizeMonsterSaveAsValue, normalizeMonsterSaveCategory, parseMonsterHitDice,
  resolveMonsterSaveConfig
} from "./rules-rc.mjs";
import {
  constructChance, constructCost, constructRequirements, craftingAbilityScore
} from "./magic-crafting.mjs";

export const MONSTER_WIZARD_MODES = Object.freeze(["stats", "construct"]);
export const MONSTER_WIZARD_STEPS = Object.freeze({
  stats: ["identity", "hitDice", "saves", "attacks", "review"],
  construct: ["identity", "construct", "saves", "attacks", "review"]
});
export const CONSTRUCT_SPELLS = Object.freeze({
  normal: "create normal monsters",
  magical: "create magical monsters",
  any: "create any monster"
});
export const CONSTRUCT_CLASSES = Object.freeze(["magic-user", "elf", "cleric", "druid"]);

const issue = (code, severity = "error", params = {}) => ({ code, severity, params });
const asText = (value, fallback = "") => String(value ?? fallback).trim();
const asNumber = (value, fallback, min = -Infinity, max = Infinity) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};
const asWhole = (value, fallback, min = 0, max = 1000) =>
  Math.round(asNumber(value, fallback, min, max));

/** Keep the stored HD plain; asterisks live in their own durable field. */
export function normalizeMonsterHitDice(value) {
  const raw = String(value ?? "")
    .replace(/\*+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return raw || "1";
}

/** RC: one asterisk per special ability; an explicit count always wins. */
export function monsterAsterisks(input = {}) {
  const explicit = Number(input.asterisks);
  if (Number.isFinite(explicit)) return Math.max(0, Math.min(30, Math.floor(explicit)));
  return (String(input.hd ?? "").match(/\*/g) ?? []).length;
}

/** RC p. 253: four or more asterisks double the construct's gp cost. */
export function constructCostWithAsterisks({ hitDice = 1, asterisks = 0 } = {}) {
  const base = constructCost({ hitDice, asterisks });
  const doubled = base.asterisks >= 4;
  return { ...base, doubled, totalGp: base.totalGp * (doubled ? 2 : 1) };
}

/** RC spell tiers: 0 stars = normal, 1-2 = magical, 3+ = any monster. */
export function constructSpellTier(asterisks = 0) {
  if (asterisks >= 3) return "any";
  if (asterisks >= 1) return "magical";
  return "normal";
}

/**
 * Build the complete, reviewable monster plan. Derived combat values are
 * previewed but never written: MonsterData recomputes THAC0, AC modifiers and
 * saving throws from the stored fields on every prepare.
 */
export function buildMonsterPlan(input = {}) {
  const mode = MONSTER_WIZARD_MODES.includes(input.mode) ? input.mode : "stats";
  const hd = normalizeMonsterHitDice(input.hd);
  const parsed = parseMonsterHitDice(hd);
  const hitDice = Math.max(1, Math.floor(parsed.count || 1));
  const asterisks = monsterAsterisks(input);
  const hpMode = input.hpMode === "rolled" || input.hpMode === "manual"
    ? input.hpMode : "average";
  const hpManual = input.hpManual === true;
  const hp = Math.max(1, asWhole(input.hp, parsed.hp, 1, 9999));

  const xp = monsterXpValue(hd, asterisks);
  const saveAs = normalizeMonsterSaveAsValue(input.saveAs);
  const saveCategory = normalizeMonsterSaveCategory(input.saveCategory) ?? "";
  const saveLevelRaw = input.saveLevel === null || input.saveLevel === undefined
    || input.saveLevel === "" ? null : Number(input.saveLevel);
  const saveLevel = Number.isFinite(saveLevelRaw)
    ? Math.min(36, Math.max(1, Math.round(saveLevelRaw))) : null;
  const saveConfig = resolveMonsterSaveConfig({ saveAs, hd, saveCategory, saveLevel });
  const targets = monsterSaveTargetsForConfig(saveConfig) ?? {};
  const saveRows = RC.saveIds.map((key) => ({
    key, label: `BECMI.saves.${key}`, target: Number(targets[key] ?? 10)
  }));
  const attackRows = monsterAttackRows({
    attacks: asText(input.attacks),
    damage: asText(input.damage),
    attackRows: Array.isArray(input.attackRows) ? input.attackRows : []
  });

  const casterClass = asText(input.casterClass, "magic-user").toLowerCase();
  const casterLevel = asWhole(input.casterLevel, 18, 1, 36);
  const ability = craftingAbilityScore(casterClass, {
    int: input.casterAbility, wis: input.casterAbility
  });
  const casterAbility = ability?.value ?? null;
  const requirements = constructRequirements({ classKey: casterClass, hitDice, asterisks });
  const tier = constructSpellTier(asterisks);
  const construct = {
    classKey: casterClass,
    level: casterLevel,
    abilityKey: ability?.key ?? "int",
    abilityLabel: ability?.label ?? "Intelligence",
    abilityScore: casterAbility,
    cost: constructCostWithAsterisks({ hitDice, asterisks }),
    chance: constructChance({
      abilityScore: casterAbility, level: casterLevel, hitDice, asterisks
    }),
    requiredLevel: requirements.requiredLevel,
    requiredSpell: CONSTRUCT_SPELLS[tier],
    clericAllowed: requirements.clericAllowed,
    overMaximum: requirements.overMaximum,
    doubledCost: asterisks >= 4
  };

  const issues = [];
  if (!asText(input.name)) issues.push(issue("missingName", "warning"));
  if (asText(input.hd) && parsed.kind === "unknown") issues.push(issue("invalidHitDice", "error"));
  if (!saveConfig) issues.push(issue("missingSave", "warning"));
  if (!attackRows.length) issues.push(issue("noAttacks", "warning"));
  if (mode === "construct") {
    if (construct.overMaximum) issues.push(issue("overMaximumConstruct", "error"));
    if (!construct.clericAllowed) issues.push(issue("clericNotAllowed", "error"));
    if (casterLevel < construct.requiredLevel) {
      issues.push(issue("lowCasterLevel", "warning", { level: construct.requiredLevel }));
    }
    if (casterAbility === null) issues.push(issue("missingAbility", "warning"));
  }

  const noteMarker = "Magical construct (RC pp. 251-253)";
  let notes = asText(input.notes);
  if (mode === "construct" && !notes.includes(noteMarker)) {
    const lines = [
      noteMarker,
      `HD ${hd}; ${asterisks} asterisk${asterisks === 1 ? "" : "s"}.`,
      `Cost: ${construct.cost.totalGp} gp; required spell: ${construct.requiredSpell}; minimum level ${construct.requiredLevel}.`,
      construct.chance === null ? "" : `Creation chance: ${construct.chance}% on d100.`
    ].filter(Boolean);
    notes = [notes, lines.join("\n")].filter(Boolean).join("\n\n");
  }

  const changes = {
    name: asText(input.name),
    "system.ac": asWhole(input.ac, 9, -20, 30),
    "system.hd": hd,
    "system.hp": hp,
    "system.attributes.hp.value": hp,
    "system.move.dungeon": asWhole(input.moveDungeon, 120, 0, 9999),
    "system.move.outdoor": asWhole(input.moveOutdoor, 360, 0, 9999),
    "system.appearing": asText(input.appearing),
    "system.saveAs": saveAs,
    "system.saveCategory": saveCategory,
    "system.saveLevel": saveLevel,
    "system.morale": asWhole(input.morale, 7, 2, 12),
    "system.treasure": asText(input.treasure),
    "system.intelligence": asWhole(input.intelligence, 5, 0, 20),
    "system.alignment": asText(input.alignment, "Neutral"),
    "system.xpValue": xp.xp,
    "system.monsterType": asText(input.monsterType),
    "system.terrain": asText(input.terrain),
    "system.attacks": asText(input.attacks),
    "system.damage": asText(input.damage),
    "system.attackRows": Array.isArray(input.attackRows) ? input.attackRows : [],
    "system.special": asText(input.special),
    "system.description": asText(input.description),
    "system.notes": notes,
    "system.source": asText(input.source, "Rules Cyclopedia"),
    "system.page": asWhole(input.page, 0, 0, 9999),
    "flags.becmi.asterisks": asterisks,
    "flags.becmi.exactHp": hpMode !== "average" || hpManual,
    "flags.becmi.monsterWizard": {
      mode,
      hpMode,
      construct: mode === "construct"
        ? { classKey: casterClass, level: casterLevel, abilityScore: casterAbility }
        : null
    }
  };

  const preview = {
    mode, hd, hdDisplay: `${hd}${asterisks ? "*".repeat(asterisks) : ""}`,
    hdFormula: monsterHpFormula(hd),
    parsed, hitDice, asterisks,
    hp, hpMode, hpManual, ac: changes["system.ac"], morale: changes["system.morale"],
    thac0: monsterThac0(hd),
    xp: { ...xp, row: xp.row },
    saveConfig, saveRows, attackRows, construct,
    name: changes.name
  };

  return { mode, preview, changes, issues, blocking: issues.some((entry) => entry.severity === "error") };
}

/** Same convention as the character wizard: the plan owns the final update. */
export function toMonsterUpdates(plan) {
  return { ...(plan?.changes ?? {}) };
}
