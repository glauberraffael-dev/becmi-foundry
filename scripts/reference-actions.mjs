/**
 * Foundry-facing lookups for static Rules Cyclopedia tables and creation math.
 *
 * All rules stay in rules-rc.mjs and magic-crafting.mjs. This wrapper only
 * formats results and posts read-only chat cards for macros; it never writes
 * to an Actor or changes compendium documents.
 */
import {
  attackInfo, attackRows, attackSpecFor, baseSaves, baseThiefSkills,
  calculateXpAward, getRCClass, levelForXp, monsterSaveTargets, monsterXpValue,
  resolveTurnResult, spellSlotsForLevel, turnUndeadCell, turnUndeadTable, xpForNextLevel
} from "./rules-rc.mjs";
import {
  armorWeaponEnchantmentCost, constructCost, constructRequirements,
  craftingAbilityScore, craftingChance, enchantmentTime, researchCost,
  researchTime, spellEffectCost, spellResearchChance
} from "./magic-crafting.mjs";

const TITLES = Object.freeze({
  attack: "BECMI.reference.attack",
  saves: "BECMI.reference.saves",
  thief: "BECMI.reference.thief",
  turnUndead: "BECMI.reference.turnUndead",
  spellSlots: "BECMI.reference.spellSlots",
  xp: "BECMI.reference.xp",
  monster: "BECMI.reference.monster",
  crafting: "BECMI.reference.crafting"
});
const TITLE_BY_TYPE = Object.freeze({
  attack: TITLES.attack,
  saves: TITLES.saves, savingthrows: TITLES.saves,
  thief: TITLES.thief, thiefskills: TITLES.thief,
  turn: TITLES.turnUndead, turnundead: TITLES.turnUndead,
  spellslots: TITLES.spellSlots,
  xp: TITLES.xp,
  monster: TITLES.monster,
  crafting: TITLES.crafting
});

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function t(key, data) {
  if (data && game.i18n?.format) return game.i18n.format(key, data);
  return game.i18n?.localize?.(key) ?? key;
}

async function postCard(actor, title, lines, { rollMode } = {}) {
  const content = `<div class="becmi-roll-card becmi-reference-card">`
    + `<h3 class="becmi-roll-card__title">${escapeHtml(title)}</h3>`
    + lines.filter((line) => line !== undefined && line !== null && line !== "")
      .map((line) => `<p>${escapeHtml(line)}</p>`).join("")
    + `</div>`;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: title,
    content,
    rollMode: rollMode ?? game.settings?.get?.("core", "rollMode") ?? "publicroll"
  });
  return content;
}

const classNameOf = (input) => String(input?.className ?? input?.class ?? "").trim();
const levelOf = (input) => Math.max(1, Number(input?.level ?? 1) || 1);

/** Attack matrix lookup by class/level or by an explicit attack spec. */
export function attackLookup(input = {}) {
  const level = levelOf(input);
  const spec = input.spec ?? attackSpecFor(classNameOf(input), level, Number(input.xp ?? 0));
  const info = attackInfo(spec, Number(input.ac ?? 9), Number(input.bonus ?? 0));
  return {
    spec,
    ...info,
    ...(input.rows ? { rows: attackRows(spec, Number(input.fromAC ?? 9), Number(input.toAC ?? -10)) } : {})
  };
}

/** Saving throws, thief skills and spell slots are level lookups. */
export function savingThrowLookup(input = {}) {
  return baseSaves(classNameOf(input), levelOf(input));
}

export function thiefSkillLookup(input = {}) {
  return baseThiefSkills(levelOf(input));
}

export function spellSlotLookup(input = {}) {
  return spellSlotsForLevel(classNameOf(input), levelOf(input));
}

export function turnUndeadLookup(input = {}) {
  const level = levelOf(input);
  const table = turnUndeadTable(level);
  if (!input.type) return { table };
  const cell = turnUndeadCell(level, input.type);
  return { table, cell, result: input.roll === undefined ? null : resolveTurnResult(cell, input.roll) };
}

/** XP progression and awards from the RC class tables. */
export function xpLookup(input = {}) {
  const classInfo = getRCClass(classNameOf(input));
  const level = levelOf(input);
  return {
    next: classInfo ? xpForNextLevel(classInfo, level) : null,
    levelForXp: input.xp === undefined ? null : (classInfo ? levelForXp(classInfo, Number(input.xp), level) : null),
    award: calculateXpAward(input)
  };
}

/** Monster save targets are derived from the HD and Save As notation. */
export function monsterLookup(input = {}) {
  return {
    targets: monsterSaveTargets(input.saveAs ?? "", input.hd ?? "1"),
    xp: input.hd ? monsterXpValue(input.hd, Number(input.asterisks ?? 0)) : null
  };
}

/** Expose magic-creation math under one macro namespace. */
export const crafting = Object.freeze({
  abilityScore: craftingAbilityScore,
  chance: craftingChance,
  armorWeaponCost: armorWeaponEnchantmentCost,
  spellEffectCost,
  enchantmentTime,
  constructCost,
  constructRequirements,
  researchCost,
  researchTime,
  researchChance: spellResearchChance
});

/** Resolve one lookup by name and return a plain, JSON-friendly result. */
export function lookup(type, input = {}) {
  switch (String(type).toLowerCase().replace(/\s+/g, "")) {
    case "attack": return attackLookup(input);
    case "saves": case "savingthrows": return savingThrowLookup(input);
    case "thief": case "thiefskills": return thiefSkillLookup(input);
    case "turn": case "turnundead": return turnUndeadLookup(input);
    case "spellslots": return spellSlotLookup(input);
    case "xp": return xpLookup(input);
    case "monster": return monsterLookup(input);
    case "crafting": return { crafting: true, hint: "Use game.becmi.reference.crafting.* for the individual formulas." };
    default: return null;
  }
}

/** Post a static-table lookup to chat. */
export async function showReferenceCard(actor, input = {}, options = {}) {
  const type = String(input.type ?? "attack").toLowerCase().replace(/\s+/g, "");
  const result = lookup(type, input);
  if (!result) {
    ui.notifications?.warn(game.i18n.localize("BECMI.notification.referenceMissing"));
    return null;
  }
  const titleKey = TITLE_BY_TYPE[type] ?? TITLES.attack;
  const content = await postCard(actor, t(titleKey), [
    detail("BECMI.reference.type", type),
    detail("BECMI.reference.result", JSON.stringify(result))
  ], options);
  return { type, result, content };
}

function detail(key, value) {
  return `${t(key)}: ${value}`;
}

/** Macro-friendly API installed during Foundry setup. */
export function registerReferenceApi() {
  game.becmi ??= {};
  game.becmi.reference ??= {};

  Object.assign(game.becmi.reference, {
    attack: attackLookup,
    saves: savingThrowLookup,
    thiefSkills: thiefSkillLookup,
    turnUndead: turnUndeadLookup,
    spellSlots: spellSlotLookup,
    xp: xpLookup,
    monster: monsterLookup,
    lookup,
    crafting,
    card: (actor, input, options) => showReferenceCard(actor, input, options)
  });

  return game.becmi.reference;
}
