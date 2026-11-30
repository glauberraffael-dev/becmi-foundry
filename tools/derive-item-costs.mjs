/**
 * Fill only the item prices and weights that can be derived from curated RC data.
 *
 * This is a deterministic post-processing step, not a re-extraction. Existing
 * values are never overwritten. Every derived value records its basis in
 * `flags.becmi.priceBasis`, so a reader can tell a printed price from a
 * creation-cost formula. Treasure entries have no printed sale prices in the
 * RC; they are only filled when they exactly match a priced mundane item.
 *
 * Usage: node tools/derive-item-costs.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { BASIC_WEAPONS } from "./mastery-data.mjs";
import { PURCHASE_ITEMS } from "../scripts/character-creation.mjs";
import { armorWeaponEnchantmentCost } from "../scripts/magic-crafting.mjs";
import {
  BASE_ALIASES, baseKey, magicBonus, norm
} from "../scripts/magic-item-aliases.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const readJson = async (name) => JSON.parse(await readFile(join(root, "data", name), "utf8"));
const writeJson = async (name, value) => writeFile(
  join(root, "data", name), `${JSON.stringify(value, null, 2)}\n`
);

const EXTRA_ALIASES = Object.freeze({
  "arrow silver": "Arrows",
  "arrows silver": "Arrows",
  "quarrel silver": "Quarrels",
  "quarrels silver": "Quarrels",
  "dagger silver": "Dagger, Silver",
  "silver dagger": "Dagger, Silver"
});

const isBlankCost = (value) => value === undefined || value === null || value === "" || Number(value) === 0;
const isBlankWeight = (value) => !Number.isFinite(Number(value)) || Number(value) === 0;

/** Parse a printed cost string into gp. Variable rates are not derivable. */
export function costInGp(value) {
  const text = String(value ?? "").trim();
  if (!text || text === "-" || text.includes("/")) return null;
  const match = text.match(/(\d[\d,]*(?:\.\d+)?)\s*(gp|sp|ep|cp|pp)?\b/i);
  if (!match) return null;
  const amount = Number(match[1].replace(/,/g, ""));
  if (!Number.isFinite(amount)) return null;
  const rates = { pp: 10, gp: 1, ep: 0.5, sp: 0.1, cp: 0.01 };
  return amount * (rates[(match[2] ?? "gp").toLowerCase()] ?? 1);
}

/** Curated mundane prices, keyed by the exact compendium name. */
function curatedPrices() {
  const prices = new Map();
  for (const [name, , , cost, weight] of BASIC_WEAPONS) {
    const gp = costInGp(cost);
    const cn = Number(weight);
    if (gp !== null || Number.isFinite(cn)) {
      prices.set(norm(name), { name, costGp: gp, weightCn: Number.isFinite(cn) ? cn : null });
    }
  }
  for (const item of PURCHASE_ITEMS) {
    const key = norm(item.name);
    const previous = prices.get(key) ?? {};
    prices.set(key, {
      name: item.name,
      costGp: item.cost === undefined ? previous.costGp ?? null : Number(item.cost),
      weightCn: item.weight === undefined ? previous.weightCn ?? null : Number(item.weight)
    });
  }
  return prices;
}

function setBasis(doc, basis) {
  doc.flags ??= {};
  doc.flags.becmi ??= {};
  doc.flags.becmi.priceBasis = { ...(doc.flags.becmi.priceBasis ?? {}), ...basis };
}

function applyCurated(doc, price) {
  let changed = false;
  if (isBlankCost(doc.system.cost) && price.costGp !== null) {
    doc.system.cost = `${price.costGp} gp`;
    setBasis(doc, {
      source: "Rules Cyclopedia equipment tables",
      base: price.name,
      costGp: price.costGp
    });
    changed = true;
  }
  if (isBlankWeight(doc.system.weight) && price.weightCn !== null) {
    doc.system.weight = price.weightCn;
    setBasis(doc, {
      source: "Rules Cyclopedia equipment tables",
      base: price.name,
      weightCn: price.weightCn
    });
    changed = true;
  }
  return changed;
}

/** Find the mundane item behind a generated magical weapon. */
function baseWeaponForDoc(doc, weaponByName) {
  const fromDescription = String(doc.system?.description ?? "").match(/\bAs ([^.]+)\.\s*$/i);
  if (fromDescription) {
    const direct = weaponByName.get(norm(fromDescription[1]));
    if (direct) return direct;
  }
  const cleaned = String(doc.name ?? "")
    .replace(/,?\s*\+\d+\s+vs\s+.*$/i, "")
    .replace(/\s*\+\d+\b/g, "");
  const key = baseKey(cleaned);
  const alias = BASE_ALIASES[key] ?? EXTRA_ALIASES[key]
    ?? BASE_ALIASES[key.replace(/\s+silver$/, "")] ?? key;
  return weaponByName.get(norm(alias)) ?? null;
}

/** RC pp. 251-252 creation cost for a generated magical weapon. */
function enchantmentFor(doc, base) {
  const priceGp = costInGp(base.system?.cost);
  const encumbranceCn = Number(base.system?.weight) || 0;
  if (priceGp === null || encumbranceCn <= 0) return null;
  const bonus = Math.max(1, magicBonus(doc.name) || Number(doc.system?.magicBonus) || 0);
  const opponentMatch = String(doc.name ?? "").match(/\+(\d+)\s+vs\s+/i);
  const bonusesAgainstOpponents = opponentMatch ? Number(opponentMatch[1]) : 0;
  const cost = armorWeaponEnchantmentCost({
    kind: "weapon",
    priceGp,
    encumbranceCn,
    bonuses: bonus,
    bonusesAgainstOpponents
  });
  return { cost, bonus, bonusesAgainstOpponents };
}

async function main() {
  const equipment = await readJson("equipment.json");
  const treasure = await readJson("treasure.json");
  const prices = curatedPrices();
  const weaponByName = new Map(equipment
    .filter((doc) => doc.type === "weapon" && !isBlankCost(doc.system?.cost))
    .map((doc) => [norm(doc.name), doc]));
  let equipmentCosts = 0;
  let equipmentWeights = 0;

  for (const doc of equipment) {
    const curated = prices.get(norm(doc.name));
    if (curated && applyCurated(doc, curated)) {
      if (curated.costGp !== null) equipmentCosts += 1;
      if (curated.weightCn !== null) equipmentWeights += 1;
    }

    if (doc.type !== "weapon" || !String(doc.flags?.becmi?.notes ?? "").startsWith("Magical item Table")
      || !isBlankCost(doc.system?.cost)) continue;
    const base = baseWeaponForDoc(doc, weaponByName);
    if (!base) continue;
    if (isBlankWeight(doc.system?.weight)) {
      doc.system.weight = Number(base.system?.weight) || 0;
      equipmentWeights += 1;
    }
    const enchanted = enchantmentFor(doc, base);
    if (!enchanted) continue;
    const gp = enchanted.cost.totalInitialGp;
    doc.system.cost = `${gp} gp`;
    setBasis(doc, {
      source: "Rules Cyclopedia magic creation (pp. 251-252)",
      base: base.name,
      baseCostGp: costInGp(base.system?.cost),
      bonus: enchanted.bonus,
      bonusesAgainstOpponents: enchanted.bonusesAgainstOpponents,
      costGp: gp
    });
    equipmentCosts += 1;
  }

  let treasureValues = 0;
  for (const doc of treasure) {
    const priced = prices.get(norm(doc.name));
    if (!priced) continue;
    if (isBlankCost(doc.system?.cost) && priced.costGp !== null) {
      doc.system.cost = `${priced.costGp} gp`;
      treasureValues += 1;
    }
    if (Number(doc.system?.value) === 0 && priced.costGp !== null) {
      doc.system.value = priced.costGp;
      setBasis(doc, {
        source: "Rules Cyclopedia equipment tables",
        base: priced.name,
        valueGp: priced.costGp
      });
    }
    if (isBlankWeight(doc.system?.weight) && priced.weightCn !== null) {
      doc.system.weight = priced.weightCn;
    }
  }

  if (equipmentCosts || equipmentWeights || treasureValues) {
    await writeJson("equipment.json", equipment);
    await writeJson("treasure.json", treasure);
  }
  console.log(`Derived ${equipmentCosts} equipment cost(s), ${equipmentWeights} weight(s) and ${treasureValues} treasure value(s).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
