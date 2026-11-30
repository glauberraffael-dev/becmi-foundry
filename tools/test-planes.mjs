/**
 * Foundry-independent tests for the RC planar cosmology rules.
 *
 * Usage: node tools/test-planes.mjs
 */
import assert from "node:assert/strict";
import {
  PLANES, adjacentPlanes, planeEncounter, planeHazards, planeInfo, planarTravel
} from "../scripts/planes.mjs";

const check = (name, fn) => {
  fn();
  console.log(`ok - ${name}`);
};

check("plane table covers the RC cosmology with frozen entries", () => {
  assert.ok(PLANES.length >= 15);
  assert.ok(Object.isFrozen(PLANES));
  for (const plane of PLANES) {
    assert.ok(Object.isFrozen(plane) && Object.isFrozen(plane.traits));
    assert.equal(typeof plane.key, "string");
    assert.equal(typeof plane.name, "string");
    assert.equal(typeof plane.category, "string");
    assert.ok(plane.traits.length > 0);
    assert.ok(Number.isFinite(plane.travelDifficulty));
  }
  const keys = PLANES.map((plane) => plane.key);
  assert.deepEqual(keys.slice(0, 3), ["prime", "ethereal", "astral"]);
  for (const key of ["elemental-air", "elemental-earth", "elemental-fire", "elemental-water"]) {
    assert.ok(keys.includes(key));
  }
  for (const key of ["sphere-matter", "sphere-energy", "sphere-time", "sphere-space", "sphere-thought"]) {
    assert.ok(keys.includes(key));
  }
  for (const key of ["dimension-of-time", "vortex", "nightmare"]) assert.ok(keys.includes(key));
});

check("plane info resolves keys and names and rejects unknowns", () => {
  assert.equal(planeInfo("prime").name, "Prime Material Plane");
  assert.equal(planeInfo("Elemental Fire").key, "elemental-fire");
  assert.equal(planeInfo("Nightmare Dimension").key, "nightmare");
  assert.equal(planeInfo("not-a-plane"), null);
  assert.ok(Object.isFrozen(planeInfo("astral")));
});

check("adjacency follows the Prime / Ethereal / Astral / wormhole layout", () => {
  const prime = adjacentPlanes("prime");
  assert.ok(prime.includes("ethereal") && prime.includes("astral"));
  assert.ok(prime.includes("elemental-fire"));
  assert.ok(adjacentPlanes("ethereal").includes("prime"));
  assert.ok(adjacentPlanes("elemental-air").includes("vortex"));
  assert.ok(adjacentPlanes("astral").includes("sphere-thought"));
  assert.deepEqual(adjacentPlanes("unknown"), []);
  prime.push("nightmare");
  assert.ok(!adjacentPlanes("prime").includes("nightmare"));
});

check("planar travel uses d20 + modifiers against a plane/method target", () => {
  const spell = planarTravel({ from: "prime", to: "astral", method: "spell", roll: 10 });
  assert.equal(spell.target, 13);
  assert.deepEqual(spell.modifiers.map((entry) => entry.value), [2, 1]);
  assert.equal(spell.total, 13);
  assert.equal(spell.success, true);
  assert.equal(planarTravel({ from: "prime", to: "astral", method: "spell", roll: 9 }).success, false);

  const distant = planarTravel({ from: "prime", to: "sphere-matter", method: "spell", roll: 20 });
  assert.equal(distant.target, 15);
  assert.equal(distant.total, 17);
  assert.equal(distant.success, true);
  assert.equal(planarTravel({ from: "prime", to: "sphere-matter", method: "spell", roll: 17 }).success, false);

  const wormhole = planarTravel({ from: "prime", to: "elemental-fire", method: "wormhole", roll: 7 });
  assert.equal(wormhole.target, 11);
  assert.deepEqual(wormhole.modifiers.map((entry) => entry.value), [2, -1, 3]);
  assert.equal(wormhole.success, true);
  assert.equal(planarTravel({ from: "prime", to: "elemental-fire", method: "wormhole", roll: 6 }).success, false);

  const portal = planarTravel({ from: "ethereal", to: "prime", method: "portal", roll: 7 });
  assert.equal(portal.target, 10);
  assert.equal(portal.success, true);
  assert.equal(planarTravel({ from: "ethereal", to: "prime", method: "portal", roll: 6 }).success, false);

  assert.equal(planarTravel({ from: "prime", to: "nightmare", method: "portal", roll: 20 }).success, true);
  assert.equal(planarTravel({ from: "prime", to: "nightmare", method: "portal", roll: 19 }).success, false);
  assert.equal(planarTravel({ from: "prime", to: "prime", method: "spell", roll: 6 }).success, true);
});

check("travel dice can come from an injected rng and bounds are clamped", () => {
  const high = planarTravel({ from: "prime", to: "astral", method: "spell", rng: () => 0.99 });
  assert.equal(high.roll, 20);
  assert.equal(high.success, true);
  const low = planarTravel({ from: "prime", to: "astral", method: "spell", rng: () => 0 });
  assert.equal(low.roll, 1);
  assert.equal(low.success, false);
  assert.equal(planarTravel({ from: "prime", to: "astral", method: "spell", roll: 100 }).roll, 20);
  assert.equal(planarTravel({ from: "prime", to: "astral", method: "spell", roll: -5 }).roll, 1);
});

check("travel validates planes, freezes its result and does not mutate inputs", () => {
  const bad = planarTravel({ from: "prime", to: "unknown", method: "spell", roll: 20 });
  assert.equal(bad.success, false);
  assert.equal(bad.target, null);
  const input = { from: "prime", to: "astral", method: "spell", roll: 15 };
  const before = JSON.stringify(input);
  const result = planarTravel(input);
  assert.equal(JSON.stringify(input), before);
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.modifiers));
});

check("hazards include damage and power modifiers by plane and category", () => {
  assert.equal(planeHazards("prime").length, 1);
  assert.equal(planeHazards("prime")[0].powerModifier, 0);
  const fire = planeHazards("elemental-fire");
  assert.ok(fire.some((entry) => entry.key === "infernal-heat" && entry.damage === "3d6 hp"));
  assert.ok(fire.some((entry) => entry.powerModifier === -2));
  assert.ok(planeHazards("outer-or-any-sphere").length === 0);
  assert.ok(planeHazards("sphere-energy").some((entry) => entry.key === "power-attenuation"));
  assert.ok(planeHazards("nightmare").some((entry) => entry.key === "entropy" && entry.powerModifier === -3));
  assert.ok(planeHazards("dimension-of-time").some((entry) => entry.key === "time-dilation"));
  assert.ok(planeHazards("vortex").some((entry) => entry.key === "temporal-shear"));
  const hazards = planeHazards("astral");
  hazards[0].name = "changed";
  assert.notEqual(planeHazards("astral")[0].name, "changed");
});

check("encounter bands are deterministic per plane category", () => {
  assert.equal(planeEncounter({ plane: "prime", roll: 1 }).key, "travelers");
  assert.equal(planeEncounter({ plane: "prime", roll: 25 }).key, "travelers");
  assert.equal(planeEncounter({ plane: "prime", roll: 26 }).key, "wildlife");
  assert.equal(planeEncounter({ plane: "prime", roll: 50 }).key, "wildlife");
  assert.equal(planeEncounter({ plane: "prime", roll: 51 }).key, "hostiles");
  assert.equal(planeEncounter({ plane: "prime", roll: 76 }).key, "authority");
  assert.equal(planeEncounter({ plane: "prime", roll: 100 }).key, "authority");
  assert.equal(planeEncounter({ plane: "astral", roll: 90 }).key, "sphere-agents");
  assert.equal(planeEncounter({ plane: "elemental-fire", roll: 1 }).key, "elemental-kins");
  assert.equal(planeEncounter({ plane: "elemental-water", roll: 80 }).key, "wormhole-travelers");
  assert.equal(planeEncounter({ plane: "nightmare", roll: 90 }).key, "avatar");
  assert.equal(planeEncounter({ plane: "vortex", roll: 30 }).key, "currents");
  assert.equal(planeEncounter({ plane: "prime", roll: 0 }).roll, 1);
  assert.equal(planeEncounter({ plane: "prime", roll: 200 }).roll, 100);
  assert.equal(planeEncounter({ plane: "prime", roll: 100 }).category, "prime");
});

check("encounters accept an injected rng and reject unknown planes", () => {
  assert.equal(planeEncounter({ plane: "prime", rng: () => 0.99 }).roll, 100);
  assert.equal(planeEncounter({ plane: "prime", rng: () => 0 }).roll, 1);
  assert.equal(planeEncounter({ plane: "unknown", roll: 50 }), null);
  assert.ok(Object.isFrozen(planeEncounter({ plane: "prime", roll: 50 })));
});
