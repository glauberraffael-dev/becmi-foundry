/**
 * Apply deterministic prose repairs to already-normalized compendium data.
 *
 * This is deliberately not a re-extraction: it only touches the free-text
 * fields where the OCR left split words or duplicated tokens. Run it from the
 * `sources` script before the compendium source files are rebuilt.
 *
 * Usage: node tools/repair-compendium-ocr.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { repairProse } from "./normalize.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const path = join(root, "data", "monsters.json");
const monsters = JSON.parse(await readFile(path, "utf8"));
const PROSE_FIELDS = ["description", "special", "notes", "monsterType"];
let repaired = 0;

for (const doc of monsters) {
  for (const field of PROSE_FIELDS) {
    const before = doc.system?.[field];
    if (typeof before !== "string" || !before) continue;
    const after = repairProse(before);
    if (after === before) continue;
    doc.system[field] = after;
    repaired += 1;
  }
}

if (repaired) await writeFile(path, `${JSON.stringify(monsters, null, 2)}\n`);
console.log(`Repaired ${repaired} monster prose field(s).`);
