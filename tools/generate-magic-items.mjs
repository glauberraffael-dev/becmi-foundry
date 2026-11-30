/**
 * Generates usable compendium documents from the RC magical item subtables.
 *
 * The OCR extractor only captured the item descriptions that had prose
 * headings. The d100 tables in scripts/rules-rc.mjs also list dozens of items
 * that were never turned into documents. This script fills those gaps without
 * re-running the OCR extraction.
 *
 * Usage: node tools/generate-magic-items.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MAGIC_ITEM_SUBTABLES } from "../scripts/rules-rc.mjs";
import { sortDocuments } from "./pack-layout.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const readJson = async (name) => JSON.parse(await readFile(join(root, "data", name), "utf8"));
const writeJson = async (name, value) => writeFile(join(root, "data", name), `${JSON.stringify(value, null, 2)}\n`);

const norm = (value) => String(value ?? "")
  .toLowerCase()
  .replace(/[’']/g, "")
  .replace(/[^a-z0-9]+/g, " ")
  .trim();

/** Remove class codes (M), (S), (C), (DR), (E), (N) from display names. */
const displayName = (value) => String(value ?? "")
  .replace(/\s*\((?:M|S|C|DR|E|N)(?:\s*,\s*(?:M|S|C|DR|E|N))*\)\s*$/i, "")
  .replace(/\s*\(\d+d\d+\)\s*$/i, "")
  .replace(/\s*\(see Spell Scrolls\)\s*$/i, "")
  .trim();

const treasureConfig = {
  potions: { folder: "Potions", label: "Potion", table: 1, prefix: "" },
  scrolls: { folder: "Scrolls", label: "Scroll", table: 2, prefix: "Scroll of " },
  wands: { folder: "Wands, Staves and Rods", label: "Magical item", table: 3, prefix: "" },
  rings: { folder: "Rings", label: "Ring", table: 4, prefix: "Ring of " },
  miscellaneous: { folder: "Miscellaneous Magical Items", label: "Magical item", table: 5, prefix: "" },
  missileTalents: { folder: "Missile Talents", label: "Missile talent", table: 6, prefix: "" }
};

const weaponConfig = {
  missileGeneration: { label: "Magical missile", table: 7 },
  swords: { label: "Magic sword", table: 8 },
  miscWeapons: { label: "Magic weapon", table: 9 }
};

const BASE_ALIASES = {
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
};

const range = (row) => `${String(row.min).padStart(2, "0")}-${String(row.max).padStart(2, "0")}`;

const SMALL_WORDS = new Set(["of", "and", "the", "vs", "with"]);
const titleName = (value) => String(value ?? "")
  .split(/\s+/)
  .map((word, index) => {
    const bare = word.replace(/[^A-Za-z]/g, "").toLowerCase();
    if (index > 0 && SMALL_WORDS.has(bare)) return word.toLowerCase();
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  })
  .join(" ");

function treasureName(config, rowName) {
  const clean = displayName(rowName);
  // Two talents collide with potion names already in the pack.
  if (config.folder === "Missile Talents" && ["Climbing", "Flying"].includes(clean)) {
    return `Missile Talent: ${clean}`;
  }
  return `${config.prefix}${clean}`;
}

function treasureDescription(config, rowName, rowRange) {
  const clean = displayName(rowName);
  const source = `Rules Cyclopedia magical item Table ${config.table} (d100 ${rowRange}).`;
  const usage = {
    Potions: "Drink to apply the effect.",
    Scrolls: "Read to activate; the scroll is then consumed.",
    "Wands, Staves and Rods": "Activated by command word and limited by charges.",
    Rings: "Worn to grant the listed effect.",
    "Miscellaneous Magical Items": "A magical item with the listed effect.",
    "Missile Talents": "A magical missile with the listed talent."
  }[config.folder];
  return `${config.label}: ${clean}. ${source} ${usage}`;
}

function makeTreasureDoc(config, row) {
  const rowRange = range(row);
  const name = treasureName(config, row.name);
  return {
    name,
    type: "equipment",
    flags: {
      becmi: {
        source: "Rules Cyclopedia",
        generated: true,
        category: config.folder,
        group: config.folder === "Potions" ? "potions"
          : config.folder === "Scrolls" ? "scrolls"
            : config.folder === "Rings" ? "rings"
              : config.folder === "Missile Talents" ? "talents" : "items",
        kind: "item"
      }
    },
    system: {
      treasureType: config.folder,
      value: 0,
      quantity: 1,
      cost: "",
      weight: 0,
      description: treasureDescription(config, row.name, rowRange),
      source: "Rules Cyclopedia",
      page: 0,
      notes: config.folder
    }
  };
}

function baseKey(rowName) {
  let cleaned = String(rowName ?? "");
  cleaned = cleaned.replace(/,\s*\+3\s+vs\s+[^)]*$/i, "");
  cleaned = displayName(cleaned);
  cleaned = cleaned.replace(/\s*\+\d+\s*$/, "");
  return norm(cleaned);
}

function baseWeaponFor(rowName, weaponByName) {
  const key = baseKey(rowName);
  return weaponByName.get(norm(BASE_ALIASES[key] ?? key)) ?? null;
}

function magicBonus(rowName) {
  return Number((String(rowName).match(/\+(\d+)/) ?? [])[1] ?? 0);
}

function weaponDescription(config, row, base) {
  const bonus = magicBonus(row.name);
  const special = String(row.name).match(/\+\d+\s+vs\s+([^)]+)/i);
  const dice = String(row.name).match(/(\d+d\d+)/);
  const parts = [
    `${config.label}: ${titleName(displayName(row.name))}.`,
    `Rules Cyclopedia magical item Table ${config.table} (d100 ${range(row)}).`
  ];
  if (bonus) parts.push(`Magic bonus +${bonus}: +${bonus} to attack and damage rolls.`);
  if (special) parts.push(`Special: +3 vs ${special[1].trim()}.`);
  if (dice) parts.push(`Determined by ${dice[1]}.`);
  if (base) parts.push(`As ${base.name}.`);
  return parts.join(" ");
}

function makeWeaponDoc(config, row, weaponByName) {
  const bonus = magicBonus(row.name);
  const base = baseWeaponFor(row.name, weaponByName);
  return {
    name: titleName(displayName(row.name)),
    type: "weapon",
    flags: {
      becmi: {
        source: "Rules Cyclopedia",
        generated: true,
        notes: `Magical item Table ${config.table}`,
        group: "weapons"
      }
    },
    system: {
      description: weaponDescription(config, row, base),
      source: "Rules Cyclopedia",
      page: 0,
      notes: `Magical item Table ${config.table}`,
      equipped: false,
      acBonus: 0,
      damage: base?.system?.damage ?? "1d6",
      damageBonus: bonus,
      attackBonus: 0,
      magicBonus: bonus,
      range: base?.system?.range ?? 0,
      ranges: base?.system?.ranges ?? "-",
      rate: base?.system?.rate ?? 1,
      hands: base?.system?.hands ?? 1,
      weaponType: base?.system?.weaponType ?? "missile",
      attackAbility: base?.system?.attackAbility ?? "dex",
      cost: "",
      weight: base?.system?.weight ?? 0
    }
  };
}

function makeAmmunitionDoc(row) {
  return {
    name: row.name === "Sling stones" ? "Sling Stones" : row.name,
    type: "weapon",
    flags: {
      becmi: {
        source: "Rules Cyclopedia",
        generated: true,
        notes: "Ammunition",
        group: "weapons"
      }
    },
    system: {
      description: `${displayName(row.name)}. Rules Cyclopedia missile Table 7 (d100 ${range(row)}). Ammunition for the corresponding missile weapon.`,
      source: "Rules Cyclopedia",
      page: 0,
      notes: "Ammunition",
      equipped: false,
      acBonus: 0,
      damage: row.name === "Sling stones" ? "1d4" : "1d6",
      damageBonus: 0,
      attackBonus: 0,
      magicBonus: 0,
      range: 0,
      ranges: "-",
      rate: 1,
      hands: 1,
      weaponType: "missile",
      attackAbility: "dex",
      cost: "",
      weight: 0
    }
  };
}

const treasure = await readJson("treasure.json");
const equipment = await readJson("equipment.json");
const treasureNames = new Set(treasure.map((doc) => norm(doc.name)));
const equipmentNames = new Set(equipment.map((doc) => norm(doc.name)));
const weaponByName = new Map(equipment.filter((doc) => doc.type === "weapon").map((doc) => [norm(doc.name), doc]));

const addedTreasure = [];
for (const [key, config] of Object.entries(treasureConfig)) {
  for (const row of MAGIC_ITEM_SUBTABLES[key] ?? []) {
    const doc = makeTreasureDoc(config, row);
    if (treasureNames.has(norm(doc.name))) continue;
    treasure.push(doc);
    treasureNames.add(norm(doc.name));
    addedTreasure.push(doc.name);
  }
}

const addedEquipment = [];
const AMMUNITION_NAMES = new Set(["Arrows", "Quarrels", "Sling stones"]);
for (const row of MAGIC_ITEM_SUBTABLES.missiles ?? []) {
  if (!AMMUNITION_NAMES.has(row.name)) continue;
  const doc = makeAmmunitionDoc(row);
  if (equipmentNames.has(norm(doc.name))) continue;
  equipment.push(doc);
  equipmentNames.add(norm(doc.name));
  weaponByName.set(norm(doc.name), doc);
  addedEquipment.push(doc.name);
}
for (const [key, config] of Object.entries(weaponConfig)) {
  for (const row of MAGIC_ITEM_SUBTABLES[key] ?? []) {
    const doc = makeWeaponDoc(config, row, weaponByName);
    if (equipmentNames.has(norm(doc.name))) continue;
    equipment.push(doc);
    equipmentNames.add(norm(doc.name));
    addedEquipment.push(doc.name);
  }
}

await writeJson("treasure.json", sortDocuments("treasure", treasure));
await writeJson("equipment.json", sortDocuments("equipment", equipment));

console.log(`Generated ${addedTreasure.length} treasure items and ${addedEquipment.length} equipment items.`);
console.log(`Totals: treasure ${treasure.length}, equipment ${equipment.length}.`);
