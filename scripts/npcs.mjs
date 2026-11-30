/**
 * Pure Rules Cyclopedia NPC, hireling and retainer rules (chapter 12).
 *
 * No Foundry globals are used here so every calculation can be unit-tested
 * with Node. Callers pass explicit dice results when they need determinism;
 * inputs are never mutated.
 */

/** RC Charisma table: number of retainers, loyalty score and loyalty bonus. */
export const CHARISMA_RETINERS = Object.freeze([
  Object.freeze({ min: 1, max: 1, retainers: 0, loyalty: 3, bonus: 0 }),
  Object.freeze({ min: 2, max: 3, retainers: 1, loyalty: 4, bonus: 0 }),
  Object.freeze({ min: 4, max: 5, retainers: 2, loyalty: 5, bonus: 0 }),
  Object.freeze({ min: 6, max: 8, retainers: 3, loyalty: 6, bonus: 0 }),
  Object.freeze({ min: 9, max: 12, retainers: 4, loyalty: 7, bonus: 0 }),
  Object.freeze({ min: 13, max: 15, retainers: 5, loyalty: 8, bonus: 0 }),
  Object.freeze({ min: 16, max: 17, retainers: 6, loyalty: 9, bonus: 0 }),
  Object.freeze({ min: 18, max: 19, retainers: 7, loyalty: 10, bonus: 0 }),
  Object.freeze({ min: 20, max: 21, retainers: 8, loyalty: 11, bonus: 0 }),
  Object.freeze({ min: 22, max: 23, retainers: 9, loyalty: 12, bonus: 0 }),
  Object.freeze({ min: 24, max: 27, retainers: 10, loyalty: 12, bonus: 1 }),
  Object.freeze({
    min: 28, max: 99, retainers: 10, loyalty: 12, bonus: 1,
    base: 27, retainersPer: 4, bonusPer: 9
  })
]);

/** Specialist monthly wages and availability by settlement size (percent). */
export const SPECIALIST_WAGES = Object.freeze({
  alchemist: Object.freeze({
    key: "alchemist", name: "Alchemist", wage: 100,
    chances: Object.freeze({ city: 30, town: 0, village: 0 })
  }),
  armorer: Object.freeze({
    key: "armorer", name: "Armorer", wage: 40,
    chances: Object.freeze({ city: 70, town: 35, village: 10 })
  }),
  blacksmith: Object.freeze({
    key: "blacksmith", name: "Blacksmith", wage: 20,
    chances: Object.freeze({ city: 90, town: 70, village: 50 })
  }),
  "engineer-architect": Object.freeze({
    key: "engineer-architect", name: "Engineer (Architect)", wage: 100,
    chances: Object.freeze({ city: 40, town: 20, village: 5 })
  }),
  "engineer-artillerist": Object.freeze({
    key: "engineer-artillerist", name: "Engineer (Artillerist)", wage: 80,
    chances: Object.freeze({ city: 30, town: 10, village: 0 })
  }),
  "engineer-sapper": Object.freeze({
    key: "engineer-sapper", name: "Engineer (Sapper)", wage: 60,
    chances: Object.freeze({ city: 50, town: 25, village: 10 })
  }),
  jeweler: Object.freeze({
    key: "jeweler", name: "Jeweler", wage: 60,
    chances: Object.freeze({ city: 60, town: 25, village: 5 })
  }),
  sage: Object.freeze({
    key: "sage", name: "Sage", wage: 100,
    chances: Object.freeze({ city: 25, town: 10, village: 0 })
  }),
  scribe: Object.freeze({
    key: "scribe", name: "Scribe", wage: 30,
    chances: Object.freeze({ city: 80, town: 50, village: 20 })
  }),
  spy: Object.freeze({
    key: "spy", name: "Spy", wage: 100,
    chances: Object.freeze({ city: 40, town: 20, village: 5 })
  }),
  steward: Object.freeze({
    key: "steward", name: "Steward", wage: 40,
    chances: Object.freeze({ city: 60, town: 40, village: 20 })
  })
});

/** 2d6 hire reaction bands used for offer acceptance and loyalty bonuses. */
export const REACTION_BANDS = Object.freeze([
  Object.freeze({ key: "ill-will", min: -Infinity, max: 2, label: "Ill will", accepted: false, loyaltyBonus: 0, reroll: false }),
  Object.freeze({ key: "refusal", min: 3, max: 5, label: "Refusal", accepted: false, loyaltyBonus: 0, reroll: false }),
  Object.freeze({ key: "negotiate", min: 6, max: 8, label: "Negotiate / reroll", accepted: false, loyaltyBonus: 0, reroll: true }),
  Object.freeze({ key: "accept", min: 9, max: 11, label: "Accepts", accepted: true, loyaltyBonus: 0, reroll: false }),
  Object.freeze({ key: "accept-loyal", min: 12, max: Infinity, label: "Accepts gladly", accepted: true, loyaltyBonus: 1, reroll: false })
]);

/** Interpretation of loyalty scores used by retainers and hirelings. */
export const LOYALTY_BANDS = Object.freeze([
  Object.freeze({ key: "traitorous", label: "Traitorous", min: -Infinity, max: 3 }),
  Object.freeze({ key: "unreliable", label: "Unreliable", min: 4, max: 6 }),
  Object.freeze({ key: "average", label: "Average", min: 7, max: 9 }),
  Object.freeze({ key: "loyal", label: "Loyal", min: 10, max: 12 }),
  Object.freeze({ key: "devoted", label: "Devoted", min: 13, max: Infinity })
]);

const RETAINER_CLASSES = Object.freeze([
  Object.freeze({ key: "fighter", name: "Fighter", wage: 10, xpShare: 0.5 }),
  Object.freeze({ key: "cleric", name: "Cleric", wage: 12, xpShare: 0.5 }),
  Object.freeze({ key: "magic-user", name: "Magic-User", wage: 15, xpShare: 0.5 }),
  Object.freeze({ key: "thief", name: "Thief", wage: 12, xpShare: 0.5 }),
  Object.freeze({ key: "dwarf", name: "Dwarf", wage: 10, xpShare: 0.5 }),
  Object.freeze({ key: "elf", name: "Elf", wage: 10, xpShare: 0.5 }),
  Object.freeze({ key: "halfling", name: "Halfling", wage: 8, xpShare: 0.5 }),
  Object.freeze({ key: "mystic", name: "Mystic", wage: 8, xpShare: 0.5 }),
  Object.freeze({ key: "normal-man", name: "Normal Man", wage: 5, xpShare: 1 })
]);

const CLASS_ALIASES = Object.freeze({
  warrior: "fighter", mage: "magic-user", wizard: "magic-user", rogue: "thief", monk: "mystic",
  normal: "normal-man", hireling: "normal-man", "normal man": "normal-man"
});

/* ------------------------------------------------------------------ *
 * Small numeric, dice and band helpers                                *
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

function randomFor(rng) {
  return typeof rng === "function" ? rng : Math.random;
}

function die(sides, rng = Math.random, roll) {
  const faces = Math.max(1, whole(sides, 1));
  if (Array.isArray(roll)) return clamp(whole(roll[0], 1), 1, faces);
  if (typeof roll === "function") return clamp(whole(roll(), 1), 1, faces);
  if (roll !== undefined && roll !== null && Number.isFinite(Number(roll))) {
    return clamp(whole(roll, 1), 1, faces);
  }
  return clamp(1 + Math.floor(numeric(randomFor(rng)(), 0.5) * faces), 1, faces);
}

/** Accept a 2d6 total, a pair of dice, a function, or let rng roll both dice. */
function twoDice(rng = Math.random, roll) {
  if (Array.isArray(roll)) {
    const dice = [die(6, rng, roll[0]), die(6, rng, roll[1])];
    return { roll: dice[0] + dice[1], dice };
  }
  if (typeof roll === "function") return { roll: clamp(whole(roll(), 2), 2, 12), dice: null };
  if (roll !== undefined && roll !== null && Number.isFinite(Number(roll))) {
    return { roll: clamp(whole(roll, 2), 2, 12), dice: null };
  }
  const dice = [die(6, rng), die(6, rng)];
  return { roll: dice[0] + dice[1], dice };
}

function bandFor(bands, total) {
  return bands.find((band) => total >= band.min && total <= band.max) ?? bands[0];
}

function normalizeModifiers(modifiers) {
  const list = Array.isArray(modifiers) ? modifiers : [modifiers];
  return list.reduce((sum, modifier) => sum + numeric(
    modifier && typeof modifier === "object" ? modifier.value ?? modifier.delta : modifier
  ), 0);
}

/** Charisma reaction modifier for hire reaction rolls. */
function charismaReactionAdjustment(cha) {
  const value = whole(cha, 12);
  if (value <= 3) return -3;
  if (value <= 5) return -2;
  if (value <= 8) return -1;
  if (value <= 12) return 0;
  if (value <= 15) return 1;
  if (value <= 17) return 2;
  if (value <= 18) return 3;
  if (value <= 22) return 4;
  if (value <= 25) return 5;
  return 6;
}

function payAdjustment(payOffer, standardPay) {
  const offer = numeric(payOffer, standardPay);
  if (offer <= 0) return -3;
  if (offer < standardPay * 0.5) return -2;
  if (offer < standardPay) return -1;
  if (offer >= standardPay * 2) return 2;
  if (offer >= standardPay * 1.5) return 1;
  return 0;
}

function classFor(value, rng = Math.random) {
  if (value && typeof value === "object" && value.key) return classFor(value.key, rng);
  const key = String(value ?? "").toLowerCase().trim();
  const normalized = CLASS_ALIASES[key] ?? key;
  const found = RETAINER_CLASSES.find((entry) => entry.key === normalized);
  if (found) return found;
  if (Number.isFinite(Number(value))) {
    return RETAINER_CLASSES[die(RETAINER_CLASSES.length, rng, value) - 1];
  }
  return RETAINER_CLASSES[die(RETAINER_CLASSES.length, rng) - 1];
}

/* ------------------------------------------------------------------ *
 * Charisma, reactions and checks                                      *
 * ------------------------------------------------------------------ */

/** RC retainers and loyalty by Charisma, extended to 28-99 by +1/4 and +1/9. */
export function charismaRetainers(cha) {
  const value = clamp(whole(cha, 1), 1, 99);
  const band = bandFor(CHARISMA_RETINERS, value);
  const extra = Math.max(0, value - (band.base ?? band.max));
  return {
    retainers: band.retainers + (band.retainersPer ? Math.floor(extra / band.retainersPer) : 0),
    loyalty: band.loyalty,
    bonus: band.bonus + (band.bonusPer ? Math.floor(extra / band.bonusPer) : 0)
  };
}

/**
 * 2d6 hire reaction: Charisma, pay, reputation and risk modify the roll.
 * `roll` may be a total, a [die, die] pair or a function.
 */
export function hireReaction({
  cha, charisma, payOffer, standardPay = 10, reputation = 0, risk = 0, roll
} = {}, rng = Math.random) {
  const drawn = twoDice(rng, roll);
  const modifiers = {
    charisma: charismaReactionAdjustment(cha ?? charisma ?? 12),
    pay: payAdjustment(payOffer, Math.max(1, numeric(standardPay, 10))),
    reputation: numeric(reputation),
    risk: numeric(risk)
  };
  const total = drawn.roll + Object.values(modifiers).reduce((sum, value) => sum + value, 0);
  const band = bandFor(REACTION_BANDS, total);
  return {
    roll: drawn.roll,
    dice: drawn.dice,
    total,
    band,
    modifiers,
    accepted: band.accepted,
    loyaltyBonus: band.loyaltyBonus
  };
}

/** 2d6 <= loyalty + modifiers: a retainer stays loyal. */
export function loyaltyCheck({ loyalty, modifiers = [], roll } = {}, rng = Math.random) {
  const drawn = twoDice(rng, roll);
  const target = numeric(loyalty) + normalizeModifiers(modifiers);
  return { roll: drawn.roll, dice: drawn.dice, total: drawn.roll, target, success: drawn.roll <= target };
}

/** 2d6 <= morale + modifiers: an NPC or monster holds. */
export function moraleCheck({ morale, modifiers = [], roll } = {}, rng = Math.random) {
  const drawn = twoDice(rng, roll);
  const target = numeric(morale) + normalizeModifiers(modifiers);
  return { roll: drawn.roll, dice: drawn.dice, total: drawn.roll, target, success: drawn.roll <= target };
}

/* ------------------------------------------------------------------ *
 * Specialists, retainer generation and shares                         *
 * ------------------------------------------------------------------ */

function specialistKey(value) {
  const key = String(value ?? "").toLowerCase().trim().replace(/\s+/g, "-");
  const alias = ({ "engineer_architect": "engineer-architect", architect: "engineer-architect",
    artillerist: "engineer-artillerist", sapper: "engineer-sapper",
    "engineer_architectural": "engineer-architect" })[key];
  return alias ?? key;
}

/** Percent chance of finding a specialist in a city, town or village. */
export function specialistAvailability(specialist, settlement) {
  const entry = SPECIALIST_WAGES[specialistKey(specialist)];
  const size = String(settlement ?? "").toLowerCase().trim();
  const chance = entry?.chances?.[size] ?? 0;
  return { available: chance > 0, chance };
}

/** Generate a nameless retainer with deterministic, injected dice. */
export function generateRetainer(input = {}, rng = Math.random) {
  const rolls = input.rolls ?? {};
  const cha = input.cha ?? input.charisma ?? 12;
  const reaction = hireReaction({
    cha,
    payOffer: input.payOffer,
    standardPay: input.standardPay ?? 10,
    reputation: input.reputation,
    risk: input.risk,
    roll: rolls.reaction ?? input.reactionRoll
  }, rng);
  const charisma = charismaRetainers(cha);
  const entry = classFor(input.class ?? input.classKey ?? rolls.class, rng);
  const maxLevel = Math.max(1, whole(input.maxLevel, 6));
  const level = clamp(whole(input.level ?? rolls.level ?? die(6, rng)), 1, maxLevel);
  const loyalty = charisma.loyalty + charisma.bonus + reaction.loyaltyBonus
    + numeric(input.loyaltyBonus) + numeric(input.loyalty);
  const wage = Math.max(0, whole(input.wage ?? entry.wage * level));
  const morale = clamp(whole(input.morale ?? 6 + Math.floor(loyalty / 3), 6), 3, 12);
  const xpShare = clamp(numeric(input.xpShare ?? entry.xpShare), 0, 1);
  return {
    class: entry.key,
    className: entry.name,
    level,
    loyalty,
    loyaltyBand: bandFor(LOYALTY_BANDS, loyalty).key,
    reaction,
    wage,
    morale,
    xpShare
  };
}

/**
 * Divide XP or treasure by fractional shares, keeping the whole total by
 * largest-remainder rounding. Ties go to the earlier share.
 */
export function retainerShare(totalXp, shares) {
  const total = Math.max(0, whole(totalXp));
  const list = Array.isArray(shares) ? shares : [shares];
  const weights = list.map((entry) => Math.max(0, numeric(
    typeof entry === "number" ? entry : entry?.xpShare ?? entry?.share
  )));
  const sum = weights.reduce((value, weight) => value + weight, 0);
  if (sum <= 0) return weights.map(() => 0);
  const exact = weights.map((weight) => total * weight / sum);
  const result = exact.map(Math.floor);
  const order = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  let remaining = total - result.reduce((value, share) => value + share, 0);
  for (let position = 0; remaining > 0; position++, remaining--) {
    result[order[position % order.length].index]++;
  }
  return result;
}
