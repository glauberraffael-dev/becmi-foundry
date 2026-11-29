/**
 * Copy the curated spell formulas into both the compendium source files and
 * the runtime JSON used by validation, so a spell rolls the same way from a
 * pack, from a world item and from the sheet.
 *
 * Usage: node tools/apply-spell-formulas.mjs
 */
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { SPELL_FORMULA_OVERRIDES } from "../scripts/spell-formulas.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const keyOf = (name) => String(name ?? "").toLocaleLowerCase("en");

function applyFormula(doc) {
  const formula = SPELL_FORMULA_OVERRIDES[keyOf(doc?.name)];
  if (!formula || !doc.system) return false;
  let changed = doc.system.rollFormula !== formula;
  doc.system.rollFormula = formula;
  if (keyOf(doc.name) === "magic missile") {
    const note = "Scales with caster level: 1 missile at levels 1-5, plus 2 missiles every 5 levels; each missile deals 1d6 + 1 damage.";
    if (!String(doc.system.notes ?? "").includes("Scales with caster level:")) {
      doc.system.notes = [doc.system.notes, note].filter(Boolean).join(" ");
      changed = true;
    }
  }
  return changed;
}

const dataPath = join(root, "data", "spells.json");
const spells = JSON.parse(await readFile(dataPath, "utf8"));
let dataChanges = 0;
for (const spell of spells) if (applyFormula(spell)) dataChanges++;
if (dataChanges) await writeFile(dataPath, `${JSON.stringify(spells, null, 2)}\n`);

const sourceDir = join(root, "source", "spells");
let sourceChanges = 0;
for (const name of await readdir(sourceDir)) {
  if (!name.endsWith(".json")) continue;
  const path = join(sourceDir, name);
  const doc = JSON.parse(await readFile(path, "utf8"));
  if (applyFormula(doc)) {
    await writeFile(path, `${JSON.stringify(doc, null, 2)}\n`);
    sourceChanges++;
  }
}

console.log(`Spell formulas synced: ${dataChanges} data records, ${sourceChanges} source documents.`);
