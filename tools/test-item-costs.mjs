/**
 * Regression tests for derived equipment prices and weights.
 *
 * Usage: node tools/test-item-costs.mjs
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { costInGp } from "./derive-item-costs.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const readJson = async (name) => JSON.parse(await readFile(join(root, "data", name), "utf8"));

assert.equal(costInGp("10 gp"), 10);
assert.equal(costInGp("1 sp"), 0.1);
assert.equal(costInGp("1 gp/ft"), null, "per-unit rates are not a concrete price");

const equipment = await readJson("equipment.json");
const treasure = await readJson("treasure.json");
const byName = new Map(equipment.map((doc) => [doc.name, doc]));

for (const [name, cost, weight] of [
  ["Club", 3, 50], ["Dagger, Normal", 3, 10], ["Sword, Normal", 10, 60],
  ["Arrows", 5, 0.5], ["Leather Armor", 20, 200]
]) {
  const doc = byName.get(name);
  assert.ok(doc, `missing equipment ${name}`);
  assert.equal(costInGp(doc.system.cost), cost, `${name} cost changed`);
  assert.equal(Number(doc.system.weight), weight, `${name} weight changed`);
}

const sword = byName.get("Sword, Normal +1");
assert.equal(sword.system.cost, "3000 gp");
assert.equal(sword.system.weight, 60);
assert.equal(sword.flags.becmi.priceBasis.base, "Sword, Normal");
assert.equal(sword.flags.becmi.priceBasis.costGp, 3000);

const arrows = byName.get("Arrows +1");
assert.equal(arrows.system.weight, 0.5, "magical ammunition should inherit its base weight");
assert.equal(arrows.flags.becmi.priceBasis.base, "Arrows");

const specialSword = byName.get("Sword, Normal +1, +3 vs Undead");
assert.equal(specialSword?.flags.becmi.priceBasis.bonusesAgainstOpponents, 3);

for (const doc of equipment) {
  const basis = doc.flags?.becmi?.priceBasis;
  if (!basis) continue;
  assert.ok(basis.source, `${doc.name}: price basis has no source`);
  assert.ok(basis.base, `${doc.name}: price basis has no base item`);
}

// The RC prints no sale prices for magical treasure. Nothing should be invented.
assert.equal(treasure.every((doc) => doc.system.cost === "" && !doc.system.value), true);

console.log("ok - derived equipment costs and weights");
