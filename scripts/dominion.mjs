/**
 * Pure Rules Cyclopedia stronghold/dominion rules (chapter 12).
 *
 * No Foundry globals are used here so every calculation can be unit-tested
 * with Node. The Foundry-facing procedures call these helpers with explicit
 * rolls and post the returned report to chat. Input objects are never mutated.
 */

const STANDARD_INCOME = 10;
const CONSTRUCTION_PER_DAY = 500;
const RESOURCE_MINIMUM_RATIO = 0.2;

/** RC: a liege receives 10% of the dominion's cash income as tithe. */
export const TITHE_RATE = 0.1;
/** RC: the salt tax is 20% of the collected tax revenue. */
export const SALT_TAX_RATE = 0.2;

export const LOCATION_TYPES = Object.freeze({
  civilized: Object.freeze({
    key: "civilized", name: "Civilized", sides: 10, dice: 10,
    multiplier: 500, formula: "1d10 × 500"
  }),
  borderland: Object.freeze({
    key: "borderland", name: "Borderland", sides: 12, dice: 12,
    multiplier: 100, formula: "1d12 × 100"
  }),
  wilderness: Object.freeze({
    key: "wilderness", name: "Wilderness", sides: 10, dice: 10,
    multiplier: 10, formula: "1d10 × 10"
  })
});

/** Monthly family growth by current population. The last band rolls 1-5%. */
export const POPULATION_GROWTH = Object.freeze([
  Object.freeze({ min: 1, max: 100, percent: 25, rollPercent: false }),
  Object.freeze({ min: 101, max: 200, percent: 20, rollPercent: false }),
  Object.freeze({ min: 201, max: 300, percent: 15, rollPercent: false }),
  Object.freeze({ min: 301, max: 400, percent: 10, rollPercent: false }),
  Object.freeze({ min: 401, max: 500, percent: 5, rollPercent: false }),
  Object.freeze({ min: 501, max: Infinity, percent: null, rollPercent: true, sides: 5 })
]);

export const RESOURCE_TYPES = Object.freeze({
  animal: Object.freeze({ key: "animal", name: "Animals", income: 2, rollMin: 1, rollMax: 3 }),
  vegetable: Object.freeze({ key: "vegetable", name: "Vegetables", income: 1, rollMin: 4, rollMax: 8 }),
  mineral: Object.freeze({ key: "mineral", name: "Minerals", income: 3, rollMin: 9, rollMax: 10 })
});

/** 1d10 per hex: 1 => 1, 2-7 => 2, 8-9 => 3, 10 => 4 resources. */
export const RESOURCE_COUNT = Object.freeze([
  Object.freeze({ min: 1, max: 1, count: 1 }),
  Object.freeze({ min: 2, max: 7, count: 2 }),
  Object.freeze({ min: 8, max: 9, count: 3 }),
  Object.freeze({ min: 10, max: 10, count: 4 })
]);

/** Construction cost in gp for each stronghold part. */
export const FORTIFICATIONS = Object.freeze({
  mound: Object.freeze({ key: "mound", name: "Earth mound", cost: 1000 }),
  palisade: Object.freeze({ key: "palisade", name: "Wooden palisade", cost: 2000 }),
  wall: Object.freeze({ key: "wall", name: "Stone curtain wall", cost: 5000 }),
  gatehouse: Object.freeze({ key: "gatehouse", name: "Gatehouse", cost: 3000 }),
  tower: Object.freeze({ key: "tower", name: "Watch tower", cost: 4000 }),
  moat: Object.freeze({ key: "moat", name: "Moat", cost: 1500 }),
  drawbridge: Object.freeze({ key: "drawbridge", name: "Drawbridge", cost: 1000 }),
  battlement: Object.freeze({ key: "battlement", name: "Battlements", cost: 2000 }),
  dungeon: Object.freeze({ key: "dungeon", name: "Dungeon cells", cost: 2500 })
});

export const CONFIDENCE_LEVELS = Object.freeze([
  Object.freeze({ key: "revolt", label: "Open revolt", min: -Infinity, max: 0 }),
  Object.freeze({ key: "discontent", label: "Discontented", min: 1, max: 3 }),
  Object.freeze({ key: "restless", label: "Restless", min: 4, max: 6 }),
  Object.freeze({ key: "content", label: "Content", min: 7, max: 9 }),
  Object.freeze({ key: "loyal", label: "Loyal", min: 10, max: Infinity })
]);

const CONFIDENCE_EVENTS = Object.freeze({
  goodharvest: 1, bumpercrop: 1, festival: 1, victory: 2, taxcut: 1,
  badharvest: -1, famine: -2, bandits: -2, raid: -2, defeat: -2,
  plague: -3, revolt: -3, dragon: -3
});

/* ------------------------------------------------------------------ *
 * Small numeric and dice helpers                                      *
 * ------------------------------------------------------------------ */

function numeric(value, fallback = 0) {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
}

function whole(value, fallback = 0) {
  return Math.floor(numeric(value, fallback));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function round2(value) {
  return Math.round(numeric(value) * 100) / 100;
}

function randomFor(rng) {
  return typeof rng === "function" ? rng : Math.random;
}

/** One die, with an optional explicit result supplied by the caller. */
function die(sides, rng = Math.random, roll) {
  const faces = Math.max(1, whole(sides, 1));
  if (Array.isArray(roll)) return clamp(whole(roll[0], 1), 1, faces);
  if (typeof roll === "function") return clamp(whole(roll(), 1), 1, faces);
  if (roll !== undefined && roll !== null && Number.isFinite(Number(roll))) {
    return clamp(whole(roll, 1), 1, faces);
  }
  const value = numeric(randomFor(rng)(), 0.5);
  return clamp(1 + Math.floor(value * faces), 1, faces);
}

function locationFor(location) {
  if (location && typeof location === "object") {
    return LOCATION_TYPES[location.key] ?? LOCATION_TYPES[String(location.name ?? "").toLowerCase()] ?? null;
  }
  return LOCATION_TYPES[String(location ?? "").toLowerCase()] ?? null;
}

function resourceKey(value) {
  const key = String(value ?? "").toLowerCase().trim();
  const alias = ({ animals: "animal", livestock: "animal", crops: "vegetable", plants: "vegetable", minerals: "mineral", ore: "mineral" })[key];
  const normalized = alias ?? key;
  return RESOURCE_TYPES[normalized] ? normalized : key;
}

/* ------------------------------------------------------------------ *
 * Population and resources                                            *
 * ------------------------------------------------------------------ */

/** RC starting families: civilized 1d10x500, borderland 1d12x100, wild 1d10x10. */
export function startingFamilies(location, rng = Math.random, roll) {
  const type = locationFor(location);
  if (!type) return 0;
  return die(type.sides, rng, roll) * Math.max(0, whole(type.multiplier));
}

/** RC monthly growth; `roll` is the explicit 1-5 roll for a 500+ dominion. */
export function populationGrowth(families, rng = Math.random, roll) {
  const current = Math.max(0, whole(families));
  const band = POPULATION_GROWTH.find((entry) => current >= entry.min && current <= entry.max)
    ?? POPULATION_GROWTH[POPULATION_GROWTH.length - 1];
  const percent = band.rollPercent ? die(band.sides, rng, roll) : band.percent;
  return current + Math.ceil(current * percent / 100);
}

/** Roll one resource site per 1d10 result for each hex. */
export function rollResources(hexCount, rng = Math.random, rolls = {}) {
  const countRolls = Array.isArray(rolls?.count) ? rolls.count : [];
  const typeRolls = Array.isArray(rolls?.type) ? rolls.type : [];
  const sites = [];
  for (let hex = 1; hex <= Math.max(0, whole(hexCount)); hex++) {
    const countRoll = countRolls[hex - 1] ?? rolls?.count;
    const value = die(10, rng, countRoll);
    const countBand = RESOURCE_COUNT.find((entry) => value >= entry.min && value <= entry.max);
    const count = countBand?.count ?? 1;
    for (let site = 0; site < count; site++) {
      const typeRoll = typeRolls[sites.length] ?? rolls?.type;
      const rolled = die(10, rng, typeRoll);
      const type = Object.values(RESOURCE_TYPES).find((entry) => rolled >= entry.rollMin && rolled <= entry.rollMax);
      sites.push(Object.freeze({
        type: type?.key ?? "unknown",
        hex,
        site: site + 1,
        income: type?.income ?? 0
      }));
    }
  }
  return sites;
}

/* ------------------------------------------------------------------ *
 * Income, tithe and confidence                                        *
 * ------------------------------------------------------------------ */

function normalizeSites(resources) {
  if (Array.isArray(resources)) {
    return resources.flatMap((entry, index) => {
      const count = typeof entry === "string" ? 1 : Math.max(1, whole(entry?.count, 1));
      const type = resourceKey(typeof entry === "string" ? entry : entry?.type ?? entry?.key);
      return Array.from({ length: count }, (_, site) => ({ index, site, type }));
    });
  }
  if (resources && typeof resources === "object") {
    return Object.entries(resources).flatMap(([type, count], index) =>
      Array.from({ length: Math.max(0, whole(count)) }, (_, site) => ({ index, site, type: resourceKey(type) }))
    );
  }
  return [];
}

function normalizeAssignments(assignments) {
  const byIndex = new Map();
  const byType = new Map();
  if (Array.isArray(assignments)) {
    assignments.forEach((value, index) => byIndex.set(index, Math.max(0, numeric(value))));
  } else if (assignments && typeof assignments === "object") {
    for (const [key, value] of Object.entries(assignments)) {
      if (/^\d+$/.test(key)) byIndex.set(Number(key), Math.max(0, numeric(value)));
      else byType.set(resourceKey(key), Math.max(0, numeric(value)));
    }
  }
  return { byIndex, byType };
}

/**
 * RC monthly dominion income. Standard services are worth 10 gp per family
 * but are not cash; taxes and resource labour are cash and grant XP.
 * Each resource site needs at least 20% of the dominion's families assigned.
 */
export function dominionIncome({
  families, resources = [], assignments = {}, taxRate = 1, tithe = true, liege = true
} = {}) {
  const familyCount = Math.max(0, whole(families));
  const rate = Math.max(0, numeric(taxRate, 1));
  const standard = familyCount * STANDARD_INCOME;
  const tax = round2(familyCount * rate);
  const saltTax = round2(tax * SALT_TAX_RATE);
  const requiredPerSite = Math.ceil(familyCount * RESOURCE_MINIMUM_RATIO);
  const { byIndex, byType } = normalizeAssignments(assignments);

  const groups = new Map();
  for (const site of normalizeSites(resources)) {
    if (!groups.has(site.type)) groups.set(site.type, []);
    groups.get(site.type).push(site);
  }

  const details = [];
  let resourceTotal = 0;
  for (const [type, sites] of groups) {
    const perFamily = RESOURCE_TYPES[type]?.income ?? 0;
    const totals = sites.map((site) => {
      if (byIndex.has(site.index)) return byIndex.get(site.index);
      const shared = byType.get(type);
      return shared === undefined ? 0 : shared / sites.length;
    });
    const activeFamilies = totals.reduce((sum, assigned, index) =>
      sum + (assigned >= requiredPerSite ? assigned : 0), 0);
    const active = totals.every((assigned) => assigned >= requiredPerSite);
    const income = round2(activeFamilies * perFamily);
    resourceTotal += income;
    details.push({
      type,
      sites: sites.length,
      families: round2(activeFamilies),
      required: requiredPerSite * sites.length,
      perFamily,
      active,
      income
    });
  }
  resourceTotal = round2(resourceTotal);

  const cashTotal = round2(tax + resourceTotal + saltTax);
  const titheValue = tithe === true && liege === true ? round2(cashTotal * TITHE_RATE) : 0;
  return {
    families: familyCount,
    taxRate: rate,
    standard,
    tax,
    resources: details,
    resourceTotal,
    cashTotal,
    saltTax,
    tithe: titheValue,
    netCash: round2(cashTotal - titheValue),
    xp: round2(tax + resourceTotal)
  };
}

/** RC confidence bands; any whole number is accepted. */
export function confidenceFor(value) {
  const score = whole(value, 6);
  return CONFIDENCE_LEVELS.find((band) => score >= band.min && score <= band.max)
    ?? CONFIDENCE_LEVELS[0];
}

function eventDelta(event) {
  if (typeof event === "number") return numeric(event);
  if (typeof event === "string") return CONFIDENCE_EVENTS[event.toLowerCase().trim()] ?? 0;
  if (event && typeof event === "object") return numeric(event.delta ?? event.value);
  return 0;
}

/**
 * Deterministic confidence change from the tax rate and a list of events.
 * Adventuring away has no fixed RC penalty; callers may add an explicit event.
 */
export function confidenceAdjustment({ taxRate = 1, events = [], adventuring, Adventuring } = {}) {
  const rate = numeric(taxRate, 1);
  let adjustment = 0;
  if (rate > 1) adjustment -= Math.ceil((rate - 1) * 2);
  else if (rate < 1) adjustment += Math.ceil((1 - rate) * 2);
  for (const event of Array.isArray(events) ? events : []) adjustment += eventDelta(event);
  const away = adventuring ?? Adventuring;
  if (away === true) adjustment += 0;
  return adjustment;
}

/* ------------------------------------------------------------------ *
 * Fortification construction and upkeep                               *
 * ------------------------------------------------------------------ */

function fortificationCostOf(part) {
  if (typeof part === "string") return numeric(FORTIFICATIONS[part.toLowerCase().trim()]?.cost);
  if (part && typeof part === "object") {
    const entry = FORTIFICATIONS[resourceKey(part.key ?? part.name)] ?? part;
    return numeric(entry.cost) * Math.max(1, whole(part.count, 1));
  }
  return 0;
}

export function fortificationCost(parts) {
  if (Array.isArray(parts)) return parts.reduce((sum, part) => sum + fortificationCostOf(part), 0);
  if (parts && typeof parts === "object") {
    return Object.entries(parts).reduce((sum, [key, count]) =>
      sum + numeric(FORTIFICATIONS[key.toLowerCase().trim()]?.cost) * Math.max(0, whole(count, 1)), 0);
  }
  return fortificationCostOf(parts);
}

/** RC: 500 gp of construction progress per day. */
export function constructionDays(cost) {
  return Math.ceil(Math.max(0, numeric(cost)) / CONSTRUCTION_PER_DAY);
}

/** 5% of construction cost per year, paid monthly, plus staff wages. */
export function monthlyUpkeep(cost, staffCost = 0) {
  return round2(Math.max(0, numeric(cost)) * 0.05 / 12 + numeric(staffCost));
}

/* ------------------------------------------------------------------ *
 * Monthly turn                                                        *
 * ------------------------------------------------------------------ */

/** Apply one RC dominion month without mutating the supplied state. */
export function dominionMonth(state = {}, input = {}, rng = Math.random) {
  const familiesBefore = Math.max(0, whole(state.families));
  const families = populationGrowth(familiesBefore, rng, input.growthRoll);
  const taxRate = numeric(input.taxRate ?? state.taxRate, 1);
  const resources = input.resources ?? state.resources ?? [];
  const assignments = input.assignments ?? state.assignments ?? {};
  const income = dominionIncome({
    families,
    resources,
    assignments,
    taxRate,
    tithe: input.tithe ?? state.tithe ?? true,
    liege: input.liege ?? state.liege ?? true
  });
  const confidenceBefore = whole(state.confidence, 6);
  const delta = confidenceAdjustment({
    taxRate,
    events: input.events ?? [],
    adventuring: input.adventuring ?? state.adventuring ?? false
  });
  const confidence = confidenceBefore + delta;
  const upkeep = monthlyUpkeep(input.constructionCost ?? state.constructionCost ?? 0,
    input.staffCost ?? state.staffCost ?? 0);
  const expenses = round2(upkeep + numeric(input.expenses));
  const treasuryBefore = numeric(state.treasury);
  const treasury = round2(treasuryBefore + income.netCash - expenses);
  const xpBefore = numeric(state.xp);
  const xp = Math.max(0, Math.floor(xpBefore + income.xp));
  const month = whole(state.month) + 1;

  return {
    state: {
      ...state,
      families,
      confidence,
      treasury,
      xp,
      month,
      taxRate,
      resources,
      assignments
    },
    report: {
      month,
      familiesBefore,
      familiesAfter: families,
      growth: families - familiesBefore,
      income,
      confidenceBefore,
      confidenceAdjustment: delta,
      confidenceAfter: confidence,
      confidenceLevel: confidenceFor(confidence).key,
      treasuryBefore,
      treasuryAfter: treasury,
      upkeep,
      expenses,
      xpGained: income.xp,
      xpBefore,
      xpAfter: xp
    }
  };
}
