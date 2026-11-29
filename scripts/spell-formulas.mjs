/**
 * Curated, rollable spell maths shared by the runtime, the compendium builder
 * and the validator.
 *
 * Formulas use `@level` for the caster level and `@missiles` for the BECMI
 * Magic Missile progression (one missile plus two more every five levels).
 * Keeping the map here means data/spells.json, source/spells and the live sheet
 * can never disagree about how a spell is rolled.
 */
export const SPELL_FORMULA_OVERRIDES = Object.freeze({
  // Core damaging and healing spells.
  sleep: "2d8",
  "snake charm": "1d4 + 1",
  "cure disease": "2d12",
  barrier: "7d10",
  "holy word": "2d10",
  restore: "2d10",
  "mirror image": "1d4",
  "hold monster": "1d4",
  "lower water": "1d12 + 20",
  "power word blind": "1d4",
  gate: "1d10 * 10",
  timestop: "1d4 + 1",
  fireball: "@level d6",
  "lightning bolt": "@level d6",
  "cure serious wounds": "2d6 + 2",
  "cure critical wounds": "3d6 + 3",
  "sticks to snakes": "2d8",
  "call lightning": "8d6",
  web: "2d4",
  "wall of stone": "10d10",
  "death spell": "4d8",
  "power word stun": "2d6",

  // Spells whose printed dice were not carried by the original extraction.
  "magic missile": "@missiles d6 + @missiles",
  striking: "1d6",
  "hold portal": "2d6",
  fly: "1d6 + @level",
  "charm monster": "3d6",
  confusion: "2d6",
  "ice storm/wall of ice": "@level d6",
  "wall of fire": "1d6",
  cureall: "1d6",
  heal: "1d6",
  "delayed blast fireball": "@level d6",
  "protection from lightning": "@level d6",
  sword: "1d10",
  "meteor swarm": "8d6 + 8d6",
  maze: "1d6",
  "create normal animals": "1d6",
  dissolve: "3d6",
  lore: "1d4",
  "raise dead": "3d10",
  "raise dead fully": "6d10",
  "animate objects": "2d8",
  "phantasmal force": "1d4",
  "conjure elemental": "3d8",
  teleport: "1d100",
  reincarnation: "1d8",
  "wall of iron": "10d10",
  "reverse gravity": "8d6",
  symbol: "1d10 + 10",
  "power word kill": "1d4",
  clone: "1d100"
});

/** BECMI Magic Missile: 1 missile at levels 1-5, +2 every five levels. */
export function magicMissilesFor(level) {
  const value = Math.max(1, Number(level) || 1);
  return 1 + 2 * Math.floor((value - 1) / 5);
}

/** Replace the curated placeholders with values for the current caster. */
export function expandSpellFormula(formula, level = 1) {
  if (!formula) return "";
  return String(formula)
    .replace(/@missiles\b/gi, String(magicMissilesFor(level)))
    .replace(/@level\b/gi, String(Math.max(1, Number(level) || 1)));
}

/** Raw formula stored on a spell document, with placeholders intact. */
export function spellFormula(name) {
  return SPELL_FORMULA_OVERRIDES[String(name ?? "").toLocaleLowerCase("en")] ?? "";
}

/** Formula resolved for a particular caster level. */
export function spellFormulaFor(name, level = 1) {
  return expandSpellFormula(spellFormula(name), level);
}

/** Short human-readable explanation shown on spell sheets. */
export function spellScalingSummary(name, level = 1) {
  const raw = spellFormula(name);
  if (!raw) return "";
  const resolved = spellFormulaFor(name, level);
  if (/@missiles/i.test(raw)) {
    const missiles = magicMissilesFor(level);
    return `Level ${level}: ${missiles} missile${missiles === 1 ? "" : "s"} · ${resolved}`;
  }
  if (/@level/i.test(raw)) return `Level ${level}: ${resolved}`;
  return resolved;
}
