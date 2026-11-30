/**
 * Pure RC planar cosmology rules (Rules Cyclopedia chapter 18).
 *
 * No Foundry globals are used here so the planar tables can be unit-tested
 * with Node. `rng` is injected for optional dice, rolls are passed explicitly,
 * tables are frozen, and no input object is modified by these helpers.
 */

function number(value, fallback = 0) {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, number(value, min)));
}

function keyOf(value) {
  return String(value ?? "").trim().toLowerCase().replace(/[\s_-]+/g, "");
}

function freezeEntries(entries) {
  return Object.freeze(entries.map((entry) => Object.freeze({
    ...entry,
    traits: Object.freeze([...entry.traits])
  })));
}

/* ------------------------------------------------------------------ *
 * Planes                                                              *
 * ------------------------------------------------------------------ */

/**
 * `travelDifficulty` feeds the d20 target for planar travel; `travelModifier`
 * is the inherent bonus or penalty contributed by that plane. The Prime is the
 * balanced home world, the Ethereal overlays it, Elemental planes attach by
 * wormholes, the Astral surrounds the Prime and opens onto the Outer spheres
 * where the Immortals dwell, and the Vortex/Nightmare/Dimension of Time sit
 * beyond the ordinary routes.
 */
export const PLANES = freezeEntries([
  {
    key: "prime", name: "Prime Material Plane", category: "prime",
    traits: ["balanced home of mortals", "natural laws prevail", "gateway to Ethereal and Astral"],
    travelDifficulty: 0, travelModifier: 0
  },
  {
    key: "ethereal", name: "Ethereal Plane", category: "ethereal",
    traits: ["overlays the Prime", "ghostly and intangible", "invisible to normal sight"],
    travelDifficulty: 1, travelModifier: 1
  },
  {
    key: "astral", name: "Astral Plane", category: "astral",
    traits: ["silver cord anchors projections", "realm of thought", "road to the Outer spheres"],
    travelDifficulty: 2, travelModifier: 1
  },
  {
    key: "elemental-air", name: "Plane of Elemental Air", category: "elemental",
    traits: ["endless sky", "no solid ground", "violent currents"],
    travelDifficulty: 3, travelModifier: -1
  },
  {
    key: "elemental-earth", name: "Plane of Elemental Earth", category: "elemental",
    traits: ["solid stone everywhere", "buried caverns", "slow, crushing motion"],
    travelDifficulty: 3, travelModifier: -1
  },
  {
    key: "elemental-fire", name: "Plane of Elemental Fire", category: "elemental",
    traits: ["seas of flame", "intense heat", "hostile to unprotected mortals"],
    travelDifficulty: 3, travelModifier: -1
  },
  {
    key: "elemental-water", name: "Plane of Elemental Water", category: "elemental",
    traits: ["boundless ocean", "crushing depths", "buoyant but airless"],
    travelDifficulty: 3, travelModifier: -1
  },
  {
    key: "sphere-matter", name: "Sphere of Matter", category: "outer",
    traits: ["dwelling of Matter Immortals", "stable and solid", "aligned with form"],
    travelDifficulty: 4, travelModifier: -2
  },
  {
    key: "sphere-energy", name: "Sphere of Energy", category: "outer",
    traits: ["dwelling of Energy Immortals", "searing power", "aligned with change"],
    travelDifficulty: 4, travelModifier: -2
  },
  {
    key: "sphere-time", name: "Sphere of Time", category: "outer",
    traits: ["dwelling of Time Immortals", "nonlinear flow", "aligned with consequence"],
    travelDifficulty: 4, travelModifier: -2
  },
  {
    key: "sphere-space", name: "Sphere of Space", category: "outer",
    traits: ["dwelling of Space Immortals", "folding distances", "aligned with travel"],
    travelDifficulty: 4, travelModifier: -2
  },
  {
    key: "sphere-thought", name: "Sphere of Thought", category: "outer",
    traits: ["dwelling of Thought Immortals", "landscape of dreams", "aligned with mind"],
    travelDifficulty: 4, travelModifier: -2
  },
  {
    key: "dimension-of-time", name: "Dimension of Time", category: "dimension",
    traits: ["past and future are places", "time dilation", "rare portal from the Astral"],
    travelDifficulty: 4, travelModifier: -2
  },
  {
    key: "vortex", name: "The Vortex", category: "vortex",
    traits: ["swirling transit between planes", "disorienting currents", "unstable exits"],
    travelDifficulty: 5, travelModifier: -3
  },
  {
    key: "nightmare", name: "Nightmare Dimension", category: "nightmare",
    traits: ["realm of Entropy", "dream logic and fear", "home of nightmares"],
    travelDifficulty: 5, travelModifier: -3
  }
]);

const ADJACENCY = Object.freeze({
  prime: Object.freeze(["ethereal", "astral", "elemental-air", "elemental-earth", "elemental-fire", "elemental-water"]),
  ethereal: Object.freeze(["prime", "astral"]),
  astral: Object.freeze([
    "prime", "ethereal", "sphere-matter", "sphere-energy", "sphere-time",
    "sphere-space", "sphere-thought", "dimension-of-time", "vortex"
  ]),
  "elemental-air": Object.freeze(["prime", "elemental-earth", "elemental-fire", "elemental-water", "vortex"]),
  "elemental-earth": Object.freeze(["prime", "elemental-air", "elemental-fire", "elemental-water"]),
  "elemental-fire": Object.freeze(["prime", "elemental-air", "elemental-earth", "elemental-water", "vortex"]),
  "elemental-water": Object.freeze(["prime", "elemental-air", "elemental-earth", "elemental-fire"]),
  "sphere-matter": Object.freeze(["astral", "dimension-of-time"]),
  "sphere-energy": Object.freeze(["astral", "dimension-of-time"]),
  "sphere-time": Object.freeze(["astral", "dimension-of-time", "nightmare"]),
  "sphere-space": Object.freeze(["astral", "vortex", "nightmare"]),
  "sphere-thought": Object.freeze(["astral", "nightmare"]),
  "dimension-of-time": Object.freeze(["astral", "prime", "vortex", "sphere-time", "sphere-space"]),
  vortex: Object.freeze(["astral", "dimension-of-time", "elemental-air", "elemental-fire", "nightmare"]),
  nightmare: Object.freeze(["vortex", "sphere-thought", "sphere-space", "sphere-time"])
});

const METHODS = Object.freeze({
  spell: Object.freeze({ value: 2, label: "Plane shift spell" }),
  portal: Object.freeze({ value: 0, label: "Standing portal" }),
  wormhole: Object.freeze({ value: -1, label: "Elemental wormhole" }),
  natural: Object.freeze({ value: 1, label: "Natural crossing" })
});

export function planeInfo(key) {
  const normalized = keyOf(key);
  return PLANES.find((plane) => keyOf(plane.key) === normalized
    || keyOf(plane.name) === normalized) ?? null;
}

export function adjacentPlanes(key) {
  const plane = planeInfo(key);
  return plane ? [...(ADJACENCY[plane.key] ?? [])] : [];
}

/* ------------------------------------------------------------------ *
 * Travel                                                             *
 * ------------------------------------------------------------------ */

/** One d20 planar journey check: d20 + modifiers >= target. */
export function planarTravel({ from, to, method, roll, rng = Math.random } = {}) {
  const origin = planeInfo(from);
  const destination = planeInfo(to);
  if (!origin || !destination) {
    return Object.freeze({
      success: false, roll: null, target: null, modifiers: Object.freeze([]),
      reason: "Both origin and destination must be known planes"
    });
  }

  const travelMethod = METHODS[keyOf(method)] ?? Object.freeze({ value: 0, label: "Unknown method" });
  const target = clamp(9 + origin.travelDifficulty + destination.travelDifficulty + travelMethod.value, 2, 20);

  const modifiers = [];
  if (origin.key === destination.key) {
    modifiers.push({ label: "Same plane", value: 5 });
  } else if (adjacentPlanes(origin.key).includes(destination.key)) {
    modifiers.push({ label: "Adjacent planes", value: 2 });
  } else {
    modifiers.push({ label: "Distant destination", value: -1 });
  }
  if (origin.travelModifier) modifiers.push({ label: origin.name, value: origin.travelModifier });
  if (destination.travelModifier) modifiers.push({ label: destination.name, value: destination.travelModifier });
  if (keyOf(method) === "wormhole" && destination.category === "elemental") {
    modifiers.push({ label: "Wormhole to an Elemental plane", value: 3 });
  }
  if (origin.category === "nightmare" || destination.category === "nightmare") {
    modifiers.push({ label: "Nightmare resistance", value: -2 });
  }

  const totalModifier = modifiers.reduce((sum, entry) => sum + entry.value, 0);
  const die = roll === undefined
    ? Math.floor(clamp(number(rng(), 0.5), 0, 0.999999) * 20) + 1
    : clamp(Math.floor(number(roll, 1)), 1, 20);

  return Object.freeze({
    success: die + totalModifier >= target,
    roll: die,
    target,
    modifiers: Object.freeze(modifiers.map((entry) => Object.freeze({ ...entry }))),
    total: die + totalModifier,
    from: origin.key,
    to: destination.key,
    method: travelMethod.label
  });
}

/* ------------------------------------------------------------------ *
 * Hazards and encounters                                              *
 * ------------------------------------------------------------------ */

const hazard = (key, name, effect, damage, powerModifier) => Object.freeze({
  key, name, effect, damage, powerModifier
});

const HAZARDS_BY_CATEGORY = Object.freeze({
  prime: Object.freeze([
    hazard("balanced-environment", "Balanced environment", "Mortal senses, magic and time behave normally.", null, 0)
  ]),
  ethereal: Object.freeze([
    hazard("ethereal-occlusion", "Ethereal occlusion", "Ethereal travelers cannot interact with the Prime unless they return.", null, -1),
    hazard("ethereal-drift", "Ethereal drift", "An unanchored traveler drifts away from the Prime.", "1d4 hp per hour", 0)
  ]),
  astral: Object.freeze([
    hazard("silver-cord", "Silver cord", "A projected traveler is tethered to the body; a severed cord is fatal.", "1d6 hp if cut", 0),
    hazard("thought-forms", "Thought forms", "Strong thoughts take shape and assail visitors.", "1d4 mental damage", -1)
  ]),
  outer: Object.freeze([
    hazard("sphere-pressure", "Sphere pressure", "The sphere's alignment presses on alien minds.", "1d4 mental damage", -1),
    hazard("power-attenuation", "Power attenuation", "Magic not attuned to the sphere is weakened.", null, -2)
  ]),
  dimension: Object.freeze([
    hazard("time-dilation", "Time dilation", "Time passes at a different rate than on the Prime.", null, -1),
    hazard("aging-surge", "Aging surge", "A traveler may age abruptly.", "1d10 years of aging", -1)
  ]),
  vortex: Object.freeze([
    hazard("temporal-shear", "Temporal shear", "Contradictory currents tear at the traveler.", "2d6 hp", -2),
    hazard("unstable-exit", "Unstable exit", "The exit may deposit the traveler in a different plane.", null, -1)
  ]),
  nightmare: Object.freeze([
    hazard("entropy", "Entropy", "The Nightmare gnaws at body and power.", "1d10 hp", -3),
    hazard("madness", "Madness", "Dream logic unsettles the mind.", "1d6 mental damage", -2)
  ])
});

const HAZARDS_BY_PLANE = Object.freeze({
  "elemental-air": Object.freeze([
    hazard("suffocating-void", "Suffocating void", "There is no breathable air and no ground.", "1d6 hp per round", 0),
    hazard("violent-storms", "Violent storms", "Elemental gales batter the traveler.", "2d6 hp", -1)
  ]),
  "elemental-earth": Object.freeze([
    hazard("crushing-stone", "Crushing stone", "Solid earth surrounds the traveler.", "2d6 hp", 0),
    hazard("buried-alive", "Buried alive", "Unprotected travelers can be trapped within the rock.", "1d6 hp per round", -1)
  ]),
  "elemental-fire": Object.freeze([
    hazard("infernal-heat", "Infernal heat", "The plane burns unprotected flesh.", "3d6 hp", 0),
    hazard("conflagration", "Conflagration", "Seas of flame surge without warning.", "2d10 hp", -2)
  ]),
  "elemental-water": Object.freeze([
    hazard("drowning", "Drowning", "There is no air above the endless ocean.", "1d6 hp per round", 0),
    hazard("crushing-depths", "Crushing depths", "Pressure grows with depth.", "2d6 hp", -1)
  ])
});

export function planeHazards(plane) {
  const info = planeInfo(plane);
  if (!info) return [];
  const entries = HAZARDS_BY_PLANE[info.key] ?? HAZARDS_BY_CATEGORY[info.category] ?? [];
  return entries.map((entry) => ({ ...entry }));
}

const band = (min, max, key, title, description) => Object.freeze({
  min, max, key, title, description
});

/** d100 encounter bands, shared by every plane in a category. */
const ENCOUNTER_BANDS = Object.freeze({
  prime: Object.freeze([
    band(1, 25, "travelers", "Mortal travelers", "Traders, pilgrims or patrols on the home world."),
    band(26, 50, "wildlife", "Wildlife", "Local fauna drawn to the party."),
    band(51, 75, "hostiles", "Hostiles", "Bandits, monsters or rival adventurers."),
    band(76, 100, "authority", "Authority", "Guards, nobles or agents of a local power.")
  ]),
  ethereal: Object.freeze([
    band(1, 25, "echos", "Ethereal echoes", "Impressions of events on the adjacent Prime."),
    band(26, 50, "wanderers", "Ethereal wanderers", "Lost ethereal travelers."),
    band(51, 75, "nightshades", "Nightshades", "Predators that hunt in the overlay."),
    band(76, 100, "astral-crossing", "Astral crossing", "Travelers bound for the Astral or Prime.")
  ]),
  astral: Object.freeze([
    band(1, 25, "projectors", "Astral projectors", "Other minds traveling by projection."),
    band(26, 50, "thought-forms", "Thought forms", "Tangible dreams and Ideals."),
    band(51, 75, "guides", "Astral guides", "Beings offering passage to an Outer sphere."),
    band(76, 100, "sphere-agents", "Sphere agents", "Immortal servants patrolling the road to the spheres.")
  ]),
  elemental: Object.freeze([
    band(1, 25, "elemental-kins", "Elemental kindred", "Minor elementals native to the plane."),
    band(26, 50, "elemental-lords", "Elemental lords", "Rulers of the elemental plane."),
    band(51, 75, "hostile-elements", "Hostile elements", "Surges of raw element that attack intruders."),
    band(76, 100, "wormhole-travelers", "Wormhole travelers", "Visitors arriving from the Prime or the Vortex.")
  ]),
  outer: Object.freeze([
    band(1, 25, "sphere-dwellers", "Sphere dwellers", "Natives aligned with the Immortal's sphere."),
    band(26, 50, "supplicants", "Supplicants", "Mortals seeking an Immortal's favor."),
    band(51, 75, "rival-agents", "Rival agents", "Servants of an opposing sphere."),
    band(76, 100, "immortal", "Immortal audience", "An Immortal or Hierarch takes notice.")
  ]),
  dimension: Object.freeze([
    band(1, 25, "time-echoes", "Time echoes", "Echoes of past and future events."),
    band(26, 50, "chrononauts", "Chrononauts", "Travelers studying the flow of time."),
    band(51, 75, "paradoxes", "Paradoxes", "Contradictions made flesh."),
    band(76, 100, "time-guardians", "Time guardians", "Beings enforcing the shape of history.")
  ]),
  vortex: Object.freeze([
    band(1, 25, "drifters", "Drifters", "Travelers swept between planes."),
    band(26, 50, "currents", "Living currents", "Animated vortex streams."),
    band(51, 75, "predators", "Vortex predators", "Creatures that stalk the transit lanes."),
    band(76, 100, "lost-portals", "Lost portals", "Unstable portals to unexpected destinations.")
  ]),
  nightmare: Object.freeze([
    band(1, 25, "dream-shades", "Dream shades", "Fragments of sleeping minds."),
    band(26, 50, "nightmares", "Nightmares", "Creatures born of fear."),
    band(51, 75, "entropy-servants", "Servants of Entropy", "Agents that undermine the spheres."),
    band(76, 100, "avatar", "Nightmare avatar", "A powerful incarnation of Entropy.")
  ])
});

export function planeEncounter({ plane, roll, rng = Math.random } = {}) {
  const info = planeInfo(plane);
  if (!info) return null;
  const die = roll === undefined
    ? Math.floor(clamp(number(rng(), 0.5), 0, 0.999999) * 100) + 1
    : clamp(Math.floor(number(roll, 1)), 1, 100);
  const categoryBands = ENCOUNTER_BANDS[info.category] ?? ENCOUNTER_BANDS.prime;
  const selected = categoryBands.find((entry) => die >= entry.min && die <= entry.max)
    ?? categoryBands[categoryBands.length - 1];
  return Object.freeze({
    plane: info.key,
    category: info.category,
    roll: die,
    key: selected.key,
    title: selected.title,
    description: selected.description,
    min: selected.min,
    max: selected.max
  });
}
