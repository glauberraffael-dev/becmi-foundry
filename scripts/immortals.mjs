/**
 * Pure BECMI / Rules Cyclopedia immortal rules (Wrath of the Immortals).
 *
 * No Foundry globals are used here so every calculation can be unit-tested
 * with Node. The tables follow WotI where it prints a value; gaps (intermediate
 * saving throws, the Initiate progress rate and the later rank thresholds) are
 * interpolated and flagged in the notes. Inputs are never mutated, all dice
 * are passed in explicitly, and `rng` is injected for the optional contest die.
 */

const XP_PER_PP = 10000;

function number(value, fallback = 0) {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, number(value, min)));
}

function round2(value) {
  return Math.round(number(value) * 100) / 100;
}

function keyOf(value) {
  return String(value ?? "").trim().toLowerCase().replace(/[\s_-]+/g, "");
}

function freezeEntries(entries, nested = {}) {
  return Object.freeze(entries.map((entry) => {
    const frozen = { ...entry };
    for (const [field, wrap] of Object.entries(nested)) {
      frozen[field] = wrap(entry[field]);
    }
    return Object.freeze(frozen);
  }));
}

const freezeObject = (value) => Object.freeze({ ...value });
const freezeList = (value) => Object.freeze([...value]);

/* ------------------------------------------------------------------ *
 * Core tables                                                         *
 * ------------------------------------------------------------------ */

/** The five WotI spheres. Entropy is a compatibility alias, not a sixth sphere. */
export const IMMORTAL_SPHERES = freezeEntries([
  { key: "matter", name: "Matter", note: "Solidity, form, minerals and the physical world." },
  { key: "energy", name: "Energy", note: "Fire, lightning, motion and raw power." },
  { key: "time", name: "Time", note: "Duration, aging, prophecy and cause and effect." },
  { key: "space", name: "Space", note: "Distance, location, portals and the Astral." },
  { key: "thought", name: "Thought", note: "Mind, illusion, dreams and the Nightmare." },
  {
    key: "entropy", name: "Entropy", aliasOf: "time",
    note: "Not a sixth sphere in WotI: Entropy is the destructive force opposed by the five spheres. Kept as an alias of Time for bookkeeping; GMs may map it to Void instead."
  }
]);

/** Paths and their WotI-style entrance requirements. */
export const IMMORTAL_PATHS = freezeEntries([
  {
    key: "dynamism", name: "Dynamism", patron: "Odin",
    patronAliases: ["odin", "dynamism", "change"], level: 36,
    abilities: { strength: 20, dexterity: 20, constitution: 20 },
    quests: ["Prove mastery over a mighty mortal foe", "Change the fate of a realm through direct action"],
    tasks: ["Win a contest of champions", "Bring a new dominion into being"]
  },
  {
    key: "hierarchy", name: "Hierarchy", patron: "Hel",
    patronAliases: ["hel", "hierarchy", "order"], level: 36,
    abilities: { intelligence: 20, wisdom: 20, charisma: 20 },
    quests: ["Establish or restore lawful rule over a dominion", "Defeat the agents of Entropy"],
    tasks: ["Win a contest of wills", "Set down a code of law that outlives you"]
  },
  {
    key: "void", name: "Void", patron: "the Void",
    patronAliases: ["void", "thevoid", "nightmare"], level: 36,
    abilities: { intelligence: 20, wisdom: 20, dexterity: 20 },
    quests: ["Enter the Nightmare Dimension and return", "Sever a mortal tie that binds a realm"],
    tasks: ["Win a contest of endurance", "Destroy a artifact of opposing power"]
  }
], {
  abilities: freezeObject,
  quests: freezeList,
  tasks: freezeList,
  patronAliases: freezeList
});

/**
 * Rank progression. WotI fixes the Initiate saves (Physical 15 / Power 17),
 * the Hierarch saves (Mental 5 / Power 4) and the four rate-of-progress
 * figures below; the remaining saves and thresholds are interpolated. `minPP`
 * is measured in Power Points, so 100 PP is 1,000,000 XP at the WotI rate.
 */
export const IMMORTAL_RANKS = freezeEntries([
  {
    key: "initiate", name: "Initiate", minPP: 0,
    savingThrows: { physical: 15, mental: 13, power: 17 },
    maxAbility: 20, abilityCostPerPoint: 1000, contestTarget: 11, rateOfProgress: 8
  },
  {
    key: "temporal", name: "Temporal", minPP: 100,
    savingThrows: { physical: 13, mental: 11, power: 15 },
    maxAbility: 22, abilityCostPerPoint: 2000, contestTarget: 12, rateOfProgress: 44
  },
  {
    key: "celestial", name: "Celestial", minPP: 200,
    savingThrows: { physical: 11, mental: 9, power: 12 },
    maxAbility: 24, abilityCostPerPoint: 4000, contestTarget: 13, rateOfProgress: 180
  },
  {
    key: "empyreal", name: "Empyreal", minPP: 400,
    savingThrows: { physical: 9, mental: 7, power: 9 },
    maxAbility: 26, abilityCostPerPoint: 8000, contestTarget: 14, rateOfProgress: 340
  },
  {
    key: "eternal", name: "Eternal", minPP: 800,
    savingThrows: { physical: 7, mental: 6, power: 6 },
    maxAbility: 28, abilityCostPerPoint: 16000, contestTarget: 15, rateOfProgress: 680
  },
  {
    key: "hierarch", name: "Hierarch", minPP: 1600,
    savingThrows: { physical: 5, mental: 5, power: 4 },
    maxAbility: 30, abilityCostPerPoint: 32000, contestTarget: 16, rateOfProgress: 680
  }
], { savingThrows: freezeObject });

/** WotI conversion: one Power Point per 10,000 XP. */
export const PP_PER_XP = Object.freeze({
  xpPerPP: XP_PER_PP,
  ppPerXp: 1 / XP_PER_PP,
  note: "1 PP = 10,000 XP (Wrath of the Immortals)."
});

/* ------------------------------------------------------------------ *
 * Helpers                                                             *
 * ------------------------------------------------------------------ */

const ABILITY_ALIASES = Object.freeze({
  strength: ["strength", "str"],
  dexterity: ["dexterity", "dex"],
  constitution: ["constitution", "con"],
  intelligence: ["intelligence", "int"],
  wisdom: ["wisdom", "wis"],
  charisma: ["charisma", "cha"]
});

function abilityScore(abilities, ability) {
  const source = abilities && typeof abilities === "object" ? abilities : {};
  const names = ABILITY_ALIASES[ability] ?? [ability];
  for (const name of names) {
    if (source[name] !== undefined) return Number(source[name]);
  }
  return Number.NaN;
}

function rankEntry(rank) {
  if (rank && typeof rank === "object") {
    return IMMORTAL_RANKS.find((entry) => entry.key === rank.key || entry.name === rank.name)
      ?? IMMORTAL_RANKS[0];
  }
  const key = keyOf(rank);
  return IMMORTAL_RANKS.find((entry) => keyOf(entry.key) === key || keyOf(entry.name) === key)
    ?? IMMORTAL_RANKS[0];
}

function titleCase(word) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/* ------------------------------------------------------------------ *
 * Conversion, rank and qualification                                  *
 * ------------------------------------------------------------------ */

export function xpToPowerPoints(xp) {
  return Math.max(0, Math.floor(number(xp) / XP_PER_PP));
}

export function powerPointsToXp(pp) {
  return Math.max(0, Math.floor(number(pp))) * XP_PER_PP;
}

export function immortalRankFor(pp) {
  const points = Math.max(0, number(pp));
  let found = IMMORTAL_RANKS[0];
  for (const entry of IMMORTAL_RANKS) {
    if (points >= entry.minPP) found = entry;
  }
  return found;
}

export function pathRequirements(path) {
  const key = keyOf(path);
  return IMMORTAL_PATHS.find((entry) => keyOf(entry.key) === key
    || keyOf(entry.name) === key
    || entry.patronAliases.some((alias) => keyOf(alias) === key)) ?? null;
}

/**
 * Check the WotI mortal-to-Initiate gateway. `rank`, when supplied, must name
 * an Initiate; without it the rank implied by XP is reported in `rank`.
 */
export function immortalQualification({ level, xp, abilities, patron, path, questComplete, rank } = {}) {
  const reasons = [];
  const pp = xpToPowerPoints(xp);
  const derivedRank = immortalRankFor(pp);
  const requirement = pathRequirements(path);

  const levelValue = Number(level);
  if (!Number.isFinite(levelValue) || levelValue < 36) {
    reasons.push("Must be at least 36th level");
  }

  if (!requirement) {
    reasons.push(`Unknown immortal path: ${String(path ?? "")}`);
  } else {
    const patronKey = keyOf(patron);
    if (!patronKey) {
      reasons.push(`A patron is required for the path of ${requirement.name}`);
    } else if (!requirement.patronAliases.some((alias) => keyOf(alias) === patronKey)) {
      reasons.push(`Patron must be ${requirement.patron} for the path of ${requirement.name}`);
    }
    for (const [ability, minimum] of Object.entries(requirement.abilities)) {
      const score = abilityScore(abilities, ability);
      if (!Number.isFinite(score) || score < minimum) {
        reasons.push(`${titleCase(ability)} must be at least ${minimum}`);
      }
    }
    if (!questComplete) reasons.push(`Complete the quest and task of ${requirement.name}`);
  }

  const namedRank = rank === undefined || rank === null ? null : rankEntry(rank);
  if (rank !== undefined && rank !== null && !namedRank) {
    reasons.push(`Unknown rank: ${String(rank)}`);
  } else if (namedRank && namedRank.key !== "initiate") {
    reasons.push("Only Initiates may take an immortal path");
  } else if (!namedRank && derivedRank.key !== "initiate") {
    reasons.push("Only Initiates may take an immortal path");
  }

  return Object.freeze({
    qualified: reasons.length === 0,
    reasons: Object.freeze([...reasons]),
    pp,
    rank: derivedRank
  });
}

export function savingThrowsFor(rank) {
  return { ...rankEntry(rank).savingThrows };
}

/**
 * PP needed to raise one ability score. Scores above a rank's maximum cannot
 * be bought (Infinity); lowering a score costs nothing. Cost per point doubles
 * with each rank, so advancement also makes improvement more expensive.
 */
export function abilityIncreaseCost(rank, currentScore, targetScore) {
  const entry = rankEntry(rank);
  const current = Number(currentScore);
  const target = Number(targetScore);
  if (!Number.isFinite(current) || !Number.isFinite(target)) return Infinity;
  if (target <= current) return 0;
  if (current < 0 || target > entry.maxAbility) return Infinity;
  return Math.ceil(target - current) * entry.abilityCostPerPoint;
}

/**
 * Rank advancement needs both a sponsoring Hierarch and a won contest, plus
 * the PP threshold for the next rank. `roll` (d20) may be supplied instead of
 * `contestWon`; otherwise `rng` supplies the die.
 */
export function immortalAdvance({ rank, pp, xp, sponsorApproved, contestWon, roll, rng = Math.random } = {}) {
  const currentRank = rankEntry(rank);
  const points = pp !== undefined ? Math.max(0, Math.floor(number(pp))) : xpToPowerPoints(xp);
  const index = IMMORTAL_RANKS.findIndex((entry) => entry.key === currentRank.key);
  const nextRank = IMMORTAL_RANKS[index + 1] ?? null;

  if (!nextRank) {
    return Object.freeze({
      currentRank, nextRank: null, ok: false,
      reason: "Already at the highest rank (Hierarch)", pp: points
    });
  }

  const reasons = [];
  if (!sponsorApproved) reasons.push("A sponsor must approve the advancement");

  let won = contestWon === true;
  if (contestWon === undefined) {
    const die = roll !== undefined
      ? clamp(Math.floor(number(roll, 1)), 1, 20)
      : Math.floor(clamp(number(rng(), 0.5), 0, 0.999999) * 20) + 1;
    won = die >= currentRank.contestTarget;
    if (!won) reasons.push(`Contest die ${die} missed the target ${currentRank.contestTarget}+`);
  } else if (!contestWon) {
    reasons.push("The contest of ranks must be won");
  }

  if (points < nextRank.minPP) {
    reasons.push(`Requires at least ${nextRank.minPP} PP to reach ${nextRank.name}`);
  }

  return Object.freeze({
    currentRank, nextRank, ok: reasons.length === 0,
    reason: reasons.join("; "), pp: points
  });
}

/**
 * WotI rate of progress: the printed PP totals are earned over five sessions.
 * `sessionsToLevel` rescales that progress to a different session count.
 */
export function immortalXpPerSession(rank, sessionsToLevel = 5) {
  const entry = rankEntry(rank);
  const sessions = Math.max(1, number(sessionsToLevel, 5));
  return round2(entry.rateOfProgress * 5 / sessions);
}
