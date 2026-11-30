/**
 * Generates usable compendium documents for the RC magical armor subtables.
 *
 * The main treasure table has an "Armor or shield" result, but the four
 * armor subtables are procedural (size, type, bonus and special property), so
 * no concrete documents existed for that category. This script creates every
 * size/type/bonus combination as an equippable armor document and records the
 * twelve special properties as treasure rules for the roll procedure.
 *
 * Usage: node tools/generate-magic-armor.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MAGIC_ITEM_SUBTABLES } from "../scripts/rules-rc.mjs";
import { sortDocuments } from "./pack-layout.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const readJson = async (name) => JSON.parse(await readFile(join(root, "data", name), "utf8"));
const writeJson = async (name, value) => writeFile(join(root, "data", name), `${JSON.stringify(value, null, 2)}\n`);

const range = (row) => `${String(row.min).padStart(2, "0")}-${String(row.max).padStart(2, "0")}`;

/** RC armor subtable row -> one or more existing nonmagical equipment entries. */
const BASE_ARMOR = {
  "Leather armor": ["Leather Armor"],
  "Scale mail": ["Scale Mail"],
  "Chain mail": ["Chain Mail"],
  "Banded mail": ["Banded Mail"],
  "Plate mail": ["Plate Mail"],
  "Suit armor": ["Suit Armor"],
  "Shield": ["Shield"],
  "Scale & shield": ["Scale Mail", "Shield"],
  "Chain & shield": ["Chain Mail", "Shield"],
  "Banded & shield": ["Banded Mail", "Shield"],
  "Plate & shield": ["Plate Mail", "Shield"]
};

const displayArmor = (name) => name.replace(/&/g, "and");

function numericCost(value) {
  const match = String(value ?? "").match(/([\d,]+(?:\.\d+)?)\s*gp/i);
  return match ? Number(match[1].replace(/,/g, "")) : 0;
}

function makeMagicArmor(size, armorType, bonus, bases) {
  const label = displayArmor(armorType.name);
  const bonusValue = Number(bonus.name.replace("+", ""));
  const ac = bases.reduce((total, base) => total + Number(base.system?.ac ?? 9), 0);
  const weight = bases.reduce((total, base) => total + Number(base.system?.weight ?? 0), 0);
  const baseCost = bases.reduce((total, base) => total + numericCost(base.system?.cost), 0);
  const specialRolls = MAGIC_ITEM_SUBTABLES.armorSpecial
    .map((row) => `${range(row)} ${row.name}`)
    .join(", ");
  return {
    name: `Magic ${label} +${bonusValue} (${size.name})`,
    type: "armor",
    flags: {
      becmi: {
        source: "Rules Cyclopedia",
        generated: true,
        notes: "Magical item Table 10",
        group: "armor"
      }
    },
    system: {
      description: `Magical ${label.toLowerCase()} for a ${size.name.toLowerCase()}. -${bonusValue} to AC (d100 ${range(bonus)} on Table 10). Roll on magical item Table 11 for the special property: ${specialRolls}.`,
      source: "Rules Cyclopedia",
      page: 0,
      notes: "Magical item Table 10",
      equipped: false,
      ac,
      acBonus: bonusValue,
      armorType: label,
      cost: baseCost ? `${baseCost} gp` : "",
      weight
    }
  };
}

function makeSpecialRule(row) {
  return {
    name: `Magic Armor Special: ${row.name}`,
    type: "feature",
    flags: {
      becmi: {
        source: "Rules Cyclopedia",
        generated: true,
        category: "Magic Item Enchantment Rules",
        group: "rules",
        kind: "rule"
      }
    },
    system: {
      treasureType: "Magic Item Enchantment Rules",
      value: 0,
      quantity: 1,
      cost: "",
      weight: 0,
      description: `Magical armor Table 11 (d100 ${range(row)}): ${row.name}. Apply this property when the result is rolled for magical armor.`,
      source: "Rules Cyclopedia",
      page: 0,
      notes: "Magic Item Enchantment Rules"
    }
  };
}

const equipment = await readJson("equipment.json");
const treasure = await readJson("treasure.json");
const byName = new Map(equipment.map((doc) => [doc.name, doc]));
const treasureByName = new Map(treasure.map((doc) => [doc.name, doc]));
const added = [];

for (const size of MAGIC_ITEM_SUBTABLES.armorSizes) {
  for (const armorType of MAGIC_ITEM_SUBTABLES.armorTypes) {
    const baseNames = BASE_ARMOR[armorType.name];
    if (!baseNames) throw new Error(`No base equipment mapping for ${armorType.name}`);
    const bases = baseNames.map((name) => {
      const doc = byName.get(name);
      if (!doc) throw new Error(`Base equipment not found: ${name}`);
      return doc;
    });
    for (const bonus of MAGIC_ITEM_SUBTABLES.armorAc) {
      const doc = makeMagicArmor(size, armorType, bonus, bases);
      const existing = byName.get(doc.name);
      if (existing) {
        Object.assign(existing.system, doc.system);
        continue;
      }
      equipment.push(doc);
      byName.set(doc.name, doc);
      added.push(doc.name);
    }
  }
}

let ruleCount = 0;
for (const row of MAGIC_ITEM_SUBTABLES.armorSpecial) {
  const doc = makeSpecialRule(row);
  if (treasureByName.has(doc.name)) continue;
  treasure.push(doc);
  treasureByName.set(doc.name, doc);
  ruleCount += 1;
}

await writeJson("equipment.json", sortDocuments("equipment", equipment));
await writeJson("treasure.json", sortDocuments("treasure", treasure));
console.log(`Added ${added.length} magical armor documents and ${ruleCount} special-property rules.`);
console.log(`Totals: equipment ${equipment.length}, treasure ${treasure.length}.`);
