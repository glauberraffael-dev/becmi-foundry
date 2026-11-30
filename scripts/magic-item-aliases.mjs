/**
 * Shared name normalization for generated RC magical weapons.
 *
 * The generator and the cost-derivation tool must agree on which mundane item
 * a magical entry is based on, otherwise prices and weights drift apart.
 * This module is pure and has no Foundry globals.
 */

export const norm = (value) => String(value ?? "")
  .toLowerCase()
  .replace(/[’']/g, "")
  .replace(/[^a-z0-9]+/g, " ")
  .trim();

/** Remove class codes (M), (S), (C), (DR), (E), (N) from display names. */
export const displayName = (value) => String(value ?? "")
  .replace(/\s*\((?:M|S|C|DR|E|N)(?:\s*,\s*(?:M|S|C|DR|E|N))*\)\s*$/i, "")
  .replace(/\s*\(\d+d\d+\)\s*$/i, "")
  .replace(/\s*\(see Spell Scrolls\)\s*$/i, "")
  .trim();

export const BASE_ALIASES = Object.freeze({
  arrows: "Arrows",
  arrow: "Arrows",
  quarrels: "Quarrels",
  quarrel: "Quarrels",
  "sling stones": "Sling Stones",
  blowgun: "Blowgun, 2'+",
  bola: "Bola",
  "bow short": "Bow, Short",
  "bow long": "Bow, Long",
  "crossbow light": "Crossbow, Light",
  "crossbow heavy": "Crossbow, Heavy",
  sling: "Sling",
  "sword short": "Sword, Short",
  "sword normal": "Sword, Normal",
  "sword bastard": "Sword, Bastard (1H)",
  "sword two handed": "Sword, Two-Handed",
  "axe battle": "Axe, Battle",
  "axe hand": "Axe, Hand",
  dagger: "Dagger, Normal",
  "hammer throwing": "Hammer, Throwing",
  "hammer war": "Hammer, War",
  mace: "Mace",
  polearm: "Polearm",
  "shield horned": "Shield, Horned",
  "shield knife": "Shield, Knife",
  "shield sword": "Shield, Sword",
  "shield tusked": "Shield, Tusked",
  spear: "Spear",
  staff: "Staff"
});

export function baseKey(rowName) {
  let cleaned = String(rowName ?? "");
  cleaned = cleaned.replace(/,\s*\+3\s+vs\s+[^)]*$/i, "");
  cleaned = displayName(cleaned);
  cleaned = cleaned.replace(/\s*\+\d+\s*$/, "");
  return norm(cleaned);
}

export function baseWeaponFor(rowName, weaponByName) {
  const key = baseKey(rowName);
  return weaponByName.get(norm(BASE_ALIASES[key] ?? key)) ?? null;
}

export function magicBonus(rowName) {
  return Number((String(rowName).match(/\+(\d+)/) ?? [])[1] ?? 0);
}
