/**
 * Turns the Equipment Tables journal pages into usable equipment documents.
 *
 * Only the Ammunition, Barding and Nets tables need new documents. Armor,
 * Siege Weapons and Siege Equipment already have documents; their journal
 * statistics are copied into cost, weight and description so the entries are
 * complete in the compendium.
 *
 * Usage: node tools/generate-equipment-tables.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { sortDocuments } from "./pack-layout.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const readJson = async (name) => JSON.parse(await readFile(join(root, "data", name), "utf8"));
const writeJson = async (name, value) => writeFile(join(root, "data", name), `${JSON.stringify(value, null, 2)}\n`);

const clean = (value) => String(value ?? "")
  .replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&")
  .replace(/&gt;/g, ">")
  .replace(/&lt;/g, "<")
  .replace(/\s+/g, " ")
  .trim();

function tableRows(content) {
  return [...String(content ?? "").matchAll(/<tr>([\s\S]*?)<\/tr>/g)]
    .map((row) => [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((cell) => clean(cell[1])))
    .filter((cells) => cells.length >= 2);
}

const journals = await readJson("journals.json");
const equipmentJournal = journals.find((doc) => doc.name === "Equipment Tables");
if (!equipmentJournal) throw new Error("Equipment Tables journal not found");
const pages = new Map(equipmentJournal.pages.map((page) => [page.name, page.text?.content ?? ""]));

const equipment = await readJson("equipment.json");
const byName = new Map(equipment.map((doc) => [doc.name, doc]));
const added = [];
const updated = [];

function setField(doc, field, value) {
  if (value === undefined || value === null || value === "") return;
  if (doc.system[field] === value) return;
  doc.system[field] = value;
  updated.push(`${doc.name}.${field}`);
}

function number(value) {
  const match = String(value ?? "").replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : undefined;
}

const gp = (value) => {
  const match = String(value ?? "").match(/([\d,]+(?:\.\d+)?)\s*gp/i);
  return match ? `${match[1]} gp` : undefined;
};

function makeAmmunition(name, detail, damage, description) {
  const quantity = number((detail.match(/(\d+)\s+shots/) ?? [])[1]);
  const shotsPerCn = number((detail.match(/(\d+)\s+shots\/cn/) ?? [])[1]);
  return {
    name,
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
      description: `${description} ${quantity ? `${quantity} shots. ` : ""}${detail}`,
      source: "Rules Cyclopedia",
      page: 0,
      notes: "Ammunition",
      equipped: false,
      acBonus: 0,
      damage,
      damageBonus: 0,
      attackBonus: 0,
      magicBonus: 0,
      range: 0,
      ranges: "-",
      rate: 1,
      hands: 1,
      weaponType: "missile",
      attackAbility: "dex",
      cost: gp(detail) ?? "",
      weight: shotsPerCn ? Number((1 / shotsPerCn).toFixed(2)) : 0
    }
  };
}

const AMMO = {
  "Blowgun dart": { name: "Blowgun Dart", damage: "Nil", description: "Ammunition for a blowgun; usually carries poison." },
  "Bow arrow": { name: "Arrows", damage: "1d6", description: "Ammunition for a bow." },
  "Silver-tipped arrow": { name: "Silver-Tipped Arrow", damage: "1d6", description: "Silver-tipped ammunition for a bow." },
  "Crossbow quarrel": { name: "Quarrels", damage: "1d6", description: "Ammunition for a crossbow." },
  "Silver-tipped quarrel": { name: "Silver-Tipped Quarrel", damage: "1d6", description: "Silver-tipped ammunition for a crossbow." },
  "Sling stone or pellet": { name: "Sling Stones", damage: "1d4", description: "Ammunition for a sling." },
  "Silver pellet": { name: "Silver Pellet", damage: "1d4", description: "Silver ammunition for a sling." }
};

for (const [rowName, detail] of tableRows(pages.get("Ammunition"))) {
  const spec = AMMO[rowName];
  if (!spec) continue;
  const existing = byName.get(spec.name);
  if (existing) {
    setField(existing, "cost", gp(detail));
    const shotsPerCn = number((detail.match(/(\d+)\s+shots\/cn/) ?? [])[1]);
    if (shotsPerCn) setField(existing, "weight", Number((1 / shotsPerCn).toFixed(2)));
    setField(existing, "description", `${spec.description} ${detail}`);
    continue;
  }
  const doc = makeAmmunition(spec.name, detail, spec.damage, spec.description);
  equipment.push(doc);
  byName.set(doc.name, doc);
  added.push(doc.name);
}

function makeBarding(name, detail) {
  const ac = number((detail.match(/AC\s*(-?\d+)/i) ?? [])[1]);
  return {
    name: `Barding, ${name}`,
    type: "armor",
    flags: {
      becmi: {
        source: "Rules Cyclopedia",
        generated: true,
        notes: "Barding",
        group: "armor"
      }
    },
    system: {
      description: `${name} barding for a mount. ${detail} Multiply cost and weight by the creature's size multiplier.`,
      source: "Rules Cyclopedia",
      page: 0,
      notes: "Barding",
      equipped: false,
      acBonus: 0,
      ac: ac ?? 9,
      cost: gp(detail) ?? "",
      weight: number((detail.match(/([\d,]+)\s*cn/i) ?? [])[1]) ?? 0,
      armorType: `Barding, ${name}`
    }
  };
}

for (const [name, detail] of tableRows(pages.get("Barding"))) {
  const docName = `Barding, ${name}`;
  if (byName.has(docName)) continue;
  const doc = makeBarding(name, detail);
  equipment.push(doc);
  byName.set(doc.name, doc);
  added.push(doc.name);
}

function makeNet(victimSize, netSize) {
  const dimensions = String(netSize).match(/(\d+)'\s*x\s*(\d+)'/);
  const area = dimensions ? Number(dimensions[1]) * Number(dimensions[2]) : 0;
  return {
    name: `Net, ${victimSize}`,
    type: "equipment",
    flags: {
      becmi: {
        source: "Rules Cyclopedia",
        generated: true,
        notes: "Nets",
        group: "adventuring"
      }
    },
    system: {
      description: `Net for ${victimSize.toLowerCase()} victims: ${netSize}.`,
      source: "Rules Cyclopedia",
      page: 0,
      notes: "Nets",
      quantity: 1,
      cost: area ? `${area} sp` : "",
      weight: area
    }
  };
}

for (const [victimSize, netSize] of tableRows(pages.get("Nets"))) {
  const docName = `Net, ${victimSize}`;
  const existing = byName.get(docName);
  if (existing) {
    const dimensions = String(netSize).match(/(\d+)'\s*x\s*(\d+)'/);
    const area = dimensions ? Number(dimensions[1]) * Number(dimensions[2]) : 0;
    setField(existing, "description", `Net for ${victimSize.toLowerCase()} victims: ${netSize}.`);
    setField(existing, "cost", area ? `${area} sp` : undefined);
    setField(existing, "weight", area || undefined);
    continue;
  }
  const doc = makeNet(victimSize, netSize);
  equipment.push(doc);
  byName.set(doc.name, doc);
  added.push(doc.name);
}

for (const [name, detail] of tableRows(pages.get("Armor"))) {
  const doc = byName.get(name);
  if (!doc) continue;
  setField(doc, "description", `${detail}.`);
  setField(doc, "cost", gp(detail));
  setField(doc, "weight", number((detail.match(/([\d,]+)\s*cn/i) ?? [])[1]));
}

const SIEGE_STATS = ["cost", "weight", "ac", "hp", "crew", "range", "damage", "rate"];
for (const [name, detail] of [...tableRows(pages.get("Siege Weapons")), ...tableRows(pages.get("Siege Equipment"))]) {
  const doc = byName.get(name);
  if (!doc) continue;
  const stats = detail.split(/,\s*/);
  setField(doc, "description", `${detail}.`);
  setField(doc, "cost", stats[0] && /gp/i.test(stats[0]) ? stats[0] : undefined);
  const weight = number(stats[1]);
  if (weight !== undefined && !/gp/i.test(stats[1])) setField(doc, "weight", weight);
  if (SIEGE_STATS.some((stat) => new RegExp(`\\b${stat}\\b`, "i").test(detail))) {
    setField(doc, "notes", `Transportation / siege equipment; ${detail}`);
  }
}

await writeJson("equipment.json", sortDocuments("equipment", equipment));
console.log(`Added ${added.length} documents: ${added.join(", ") || "(none)"}`);
console.log(`Updated ${updated.length} fields; equipment total ${equipment.length}.`);
