/**
 * Pure Rules Cyclopedia mass combat rules (chapter 9, "The War Machine").
 *
 * No Foundry globals are used here so every calculation can be unit-tested
 * with Node. The Foundry-facing chat procedures live in mass-combat-actions.mjs.
 */

const NUMBER_FIELDS = [
  "leaderLevel", "leaderInt", "leaderWis", "leaderCha", "nameLevelPercent",
  "troops", "officerCount", "officers", "averageOfficerLevel", "officerLevel",
  "averageTroopLevel", "troopLevel", "victories", "routs", "trainingWeeks",
  "leaderWeeks", "dutyMonths", "secondWeapon", "averageAc", "specialPercent",
  "mountedPercent", "archersPercent", "longRangePercent", "magic1Percent",
  "magic20Percent", "magic100Percent", "spellcastersPercent",
  "spellcasters30Percent", "flyingPercent", "flying20Percent",
  "averageMovement", "fatigue"
];

export const ABILITY_ADJUSTMENTS = [
  { max: 3, value: -3 },
  { max: 5, value: -2 },
  { max: 8, value: -1 },
  { max: 12, value: 0 },
  { max: 15, value: 1 },
  { max: 17, value: 2 },
  { max: 18, value: 3 },
  { max: Infinity, value: 4 }
];

export const TROOP_CLASSES = [
  { key: "untrained", name: "Untrained", max: 20 },
  { key: "poor", name: "Poor", max: 35 },
  { key: "below-average", name: "Below Average", max: 55 },
  { key: "fair", name: "Fair", max: 70 },
  { key: "average", name: "Average", max: 80 },
  { key: "good", name: "Good", max: 100 },
  { key: "excellent", name: "Excellent", max: 125 },
  { key: "elite", name: "Elite", max: Infinity }
];

export const TACTICS = {
  1: "Attack+",
  2: "Attack",
  3: "Envelop",
  4: "Trap",
  5: "Hold",
  6: "Withdraw"
};

/**
 * Tactics table from the RC. Each cell is "side A effect / side B effect".
 * Effects are casualty modifiers (C1/C2/C3/C-1), BR modifiers (+20/-20),
 * NE (no effect) or NC (no combat occurs).
 */
const TACTIC_MATRIX = [
  ["C2/C2", "C2/-20", "C1/+10", "+20/C2", "-25/C2", "C3/+20"],
  ["C2/-20", "C1/C1", "-10/C1", "+10/C1", "C-1/-", "C2/+10"],
  ["+10/C1", "C1/-10", "NE", "-20/C-1", "C2/+20", "C-1/+10"],
  ["C2/+20", "C1/+10", "C-1/-20", "NE", "C-1/-20", "C-1/C-1"],
  ["C2/-25", "-/C-1", "+20/C2", "-20/C-1", "NC", "NC"],
  ["C2/+20", "C2/+10", "C2/-10", "C-1/C-1", "NC", "NC"]
];

export const COMBAT_RESULTS = [
  { min: 1, max: 8, winnerCasualty: 0, loserCasualty: 10, winnerFatigue: "N", loserFatigue: "N", winnerLocation: "F", loserLocation: "R" },
  { min: 9, max: 15, winnerCasualty: 0, loserCasualty: 20, winnerFatigue: "N", loserFatigue: "N", winnerLocation: "F", loserLocation: "R" },
  { min: 16, max: 24, winnerCasualty: 10, loserCasualty: 20, winnerFatigue: "N", loserFatigue: "M", winnerLocation: "F", loserLocation: "R" },
  { min: 25, max: 30, winnerCasualty: 10, loserCasualty: 30, winnerFatigue: "N", loserFatigue: "M", winnerLocation: "F", loserLocation: "R" },
  { min: 31, max: 38, winnerCasualty: 20, loserCasualty: 40, winnerFatigue: "M", loserFatigue: "S", winnerLocation: "R", loserLocation: "R" },
  { min: 39, max: 50, winnerCasualty: 0, loserCasualty: 30, winnerFatigue: "N", loserFatigue: "S", winnerLocation: "F", loserLocation: "R+2" },
  { min: 51, max: 63, winnerCasualty: 20, loserCasualty: 50, winnerFatigue: "M", loserFatigue: "S", winnerLocation: "F+1", loserLocation: "R+3" },
  { min: 64, max: 80, winnerCasualty: 30, loserCasualty: 60, winnerFatigue: "M", loserFatigue: "S", winnerLocation: "F+1", loserLocation: "R+3" },
  { min: 81, max: 90, winnerCasualty: 10, loserCasualty: 50, winnerFatigue: "N", loserFatigue: "S", winnerLocation: "F+3", loserLocation: "R+2" },
  { min: 91, max: 100, winnerCasualty: 0, loserCasualty: 30, winnerFatigue: "N", loserFatigue: "Rout", winnerLocation: "F+3", loserLocation: "Rout" },
  { min: 101, max: 120, winnerCasualty: 20, loserCasualty: 70, winnerFatigue: "N", loserFatigue: "Rout", winnerLocation: "F+3", loserLocation: "Rout" },
  { min: 121, max: 150, winnerCasualty: 10, loserCasualty: 70, winnerFatigue: "N", loserFatigue: "Rout", winnerLocation: "F+3", loserLocation: "Rout" },
  { min: 151, max: Infinity, winnerCasualty: 10, loserCasualty: 100, winnerFatigue: "N", loserFatigue: "Rout", winnerLocation: "F+5", loserLocation: "Rout" }
];

const FORCED_MARCHES = {
  "untrained": ["F", "F+M", "F+S", "M", "M", "M"],
  "poor": ["F", "F+M", "F+S", "N", "N", "M"],
  "below-average": ["F", "F+M", "F+M", "F+S", "N", "N"],
  "fair": ["F", "F+M", "F+M", "F+M", "N", "N"],
  "average": ["F", "F", "F+M", "F+M", "N", "M"],
  "good": ["F", "F", "F", "F+M", "F+M", "N"],
  "excellent": ["F", "F", "F", "F", "F+M", "N"],
  "elite": ["F", "F", "F", "F", "F+M", "F+M"]
};

const RATIO_BANDS = [
  { atLeast: 1.01, bonus: 15 }, { atLeast: 2, bonus: 30 },
  { atLeast: 3, bonus: 45 }, { atLeast: 4, bonus: 60 },
  { atLeast: 5, bonus: 70 }, { atLeast: 6, bonus: 80 },
  { atLeast: 7, bonus: 90 }, { atLeast: 8, bonus: 100 },
  { atLeast: 11, bonus: 110 }, { atLeast: 16, bonus: 120 },
  { atLeast: 21, bonus: 130 }, { atLeast: 31, bonus: 140 },
  { atLeast: 41, bonus: 150 }, { atLeast: 51, bonus: 160 }
];

function number(value, fallback = 0) {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
}

function toForce(force = {}) {
  const normalized = { ...force };
  for (const field of NUMBER_FIELDS) {
    if (normalized[field] === undefined) continue;
    normalized[field] = number(normalized[field]);
  }
  return normalized;
}

function percent(value) {
  const result = number(value);
  return result > 0 ? result : 0;
}

function clamp(value, min, max) {
  const adjusted = number(value, min);
  return Math.min(max, Math.max(min, adjusted));
}

function roundUp(value) {
  return Math.ceil(number(value));
}

/* ------------------------------------------------------------------ *
 * Step 1 — Basic Force Rating                                         *
 * ------------------------------------------------------------------ */

export function abilityAdjustment(score) {
  const value = Number(score);
  const adjusted = Number.isFinite(value) ? value : 12;
  return ABILITY_ADJUSTMENTS.find((entry) => adjusted <= entry.max)?.value ?? 0;
}

export function leadershipFactor(force = {}) {
  const f = toForce(force);
  return Math.max(0, Math.floor(number(f.leaderLevel)))
    + abilityAdjustment(f.leaderInt)
    + abilityAdjustment(f.leaderWis)
    + abilityAdjustment(f.leaderCha)
    + 2 * Math.floor(percent(f.nameLevelPercent));
}

export function experienceFactor(force = {}) {
  const f = toForce(force);
  const troops = Math.max(0, Math.floor(number(f.troops)));
  const officers = Math.max(0, Math.floor(number(f.officerCount ?? f.officers)));
  const requiredOfficers = Math.ceil(troops / 40);
  const officerPart = officers > 0 && officers >= requiredOfficers
    ? roundUp(percent(f.averageOfficerLevel ?? f.officerLevel) * 3)
    : 0;
  const troopPart = troops > 0 ? roundUp(percent(f.averageTroopLevel ?? f.troopLevel) * 2) : 0;
  const victories = clamp(Math.floor(f.victories), 0, 10);
  const routs = clamp(Math.floor(f.routs), 0, 10);
  return officerPart + troopPart + victories - routs;
}

export function trainingFactor(force = {}) {
  const f = toForce(force);
  return clamp(Math.floor(number(f.trainingWeeks)), 0, 20)
    + clamp(Math.floor(number(f.leaderWeeks)), 0, 20)
    + clamp(Math.floor(number(f.dutyMonths)), 0, 12);
}

export function equipmentFactor(force = {}) {
  const f = toForce(force);
  const quality = String(f.weaponQuality ?? "average").toLowerCase();
  const base = quality === "excellent" || number(f.weaponQuality) === 15 ? 15
    : quality === "good" || number(f.weaponQuality) === 10 ? 10
      : 5;
  let factor = base;
  if (f.secondWeapon) factor += 5;
  const ac = Number(f.averageAc);
  if (Number.isFinite(ac) && ac <= 5) factor += 5;
  return factor;
}

export function specialTroopFactor(force = {}) {
  const f = toForce(force);
  const race = String(f.race ?? "").toLowerCase();
  let factor = race === "elf" || race === "dwarf" ? 15 : 0;
  factor += 2 * Math.floor(percent(f.specialPercent));
  return factor;
}

export function forceRating(force = {}) {
  const f = toForce(force);
  const factors = {
    leadership: leadershipFactor(f),
    experience: experienceFactor(f),
    training: trainingFactor(f),
    equipment: equipmentFactor(f),
    special: specialTroopFactor(f)
  };
  const bfr = Math.max(0, Object.values(factors).reduce((sum, value) => sum + value, 0));
  const troopClass = troopClassFor(bfr);
  const bonus = Math.ceil(bfr / 10);
  return { ...factors, bfr, troopClass: troopClass.name, troopClassKey: troopClass.key, bonus, br: battleRating(f, bfr, bonus) };
}

/* ------------------------------------------------------------------ *
 * Step 2 — Troop class                                                *
 * ------------------------------------------------------------------ */

export function troopClassFor(bfr) {
  const value = number(bfr);
  return TROOP_CLASSES.find((entry) => value <= entry.max) ?? TROOP_CLASSES[TROOP_CLASSES.length - 1];
}

export function troopClassIndex(name) {
  const key = String(name ?? "").toLowerCase();
  const index = TROOP_CLASSES.findIndex((entry) => entry.key === key || entry.name.toLowerCase() === key);
  return index < 0 ? 0 : index;
}

/* ------------------------------------------------------------------ *
 * Step 3 — Battle Rating                                              *
 * ------------------------------------------------------------------ */

/**
 * Add the BFR/10 bonus once for each true War Machine capability.
 * `fast` accepts either a boolean or an average movement in feet per turn.
 */
export function battleRating(force = {}, bfr = forceRating(force).bfr, bonus = Math.ceil(bfr / 10)) {
  const f = toForce(force);
  let rating = bfr;
  const conditions = {
    mounted20: percent(f.mountedPercent) >= 20,
    mounted50: percent(f.mountedPercent) >= 50,
    archers: percent(f.archersPercent) >= 20,
    longRange: percent(f.longRangePercent) >= 20,
    magical1: percent(f.magic1Percent) >= 1,
    magical20: percent(f.magic20Percent) >= 20,
    magical100: percent(f.magic100Percent) >= 100,
    spellcasters5: percent(f.spellcastersPercent) >= 5,
    spellcasters30: percent(f.spellcasters30Percent ?? f.spellcastersPercent) >= 30,
    flying1: percent(f.flyingPercent) >= 1,
    flying20: percent(f.flying20Percent ?? f.flyingPercent) >= 20,
    speed: f.fast === true || percent(f.averageMovement) >= 100
  };
  for (const active of Object.values(conditions)) if (active) rating += bonus;
  return Math.max(0, rating);
}

/* ------------------------------------------------------------------ *
 * Step 4 — Battle modifiers                                           *
 * ------------------------------------------------------------------ */

function ratioBonus(larger, smaller) {
  if (larger <= smaller || smaller <= 0) return 0;
  const ratio = larger / smaller;
  const band = [...RATIO_BANDS].reverse().find((entry) => ratio >= entry.atLeast);
  return band?.bonus ?? 0;
}

function parseTacticEffect(token) {
  const raw = String(token ?? "-").trim();
  if (raw === "-" || raw === "—" || raw === "NE" || raw === "NC") return { br: 0, casualty: null, special: raw === "NE" || raw === "NC" ? raw : null };
  const casualty = /^C-1$|^C[123]$/.test(raw) ? raw : null;
  const br = casualty ? 0 : number(raw);
  return { br, casualty, special: null };
}

export function resolveTactics(tacticA, tacticB) {
  const a = clamp(Math.floor(number(tacticA)), 1, 6);
  const b = clamp(Math.floor(number(tacticB)), 1, 6);
  const [effectA, effectB] = TACTIC_MATRIX[a - 1][b - 1].split("/").map(parseTacticEffect);
  return {
    a: effectA,
    b: effectB,
    special: effectA.special ?? effectB.special ?? null,
    names: { a: TACTICS[a], b: TACTICS[b] }
  };
}

export function applyCasualtyModifier(rate, modifier) {
  const base = number(rate);
  if (modifier === "C1") return clamp(base + 10, 0, 100);
  if (modifier === "C2") return clamp(base + 20, 0, 100);
  if (modifier === "C3") return clamp(base + 30, 0, 100);
  if (modifier === "C-1") return clamp(base - 10, 0, 100);
  return base;
}

function classOf(force) {
  return force.troopClass ?? forceRating(force).troopClass;
}

/**
 * All step-4 adjustments for one force. Only the ratio adjustment is awarded
 * to the numerically larger side; defender terrain is halved against flyers.
 */
export function battleModifiers(force = {}, opponent = {}, options = {}) {
  const f = toForce(force);
  const o = toForce(opponent);
  const isDefender = Boolean(options.isDefender ?? f.isDefender);
  const siege = Boolean(options.siege);
  const modifiers = [];
  const add = (label, value) => { if (value) modifiers.push({ label, value }); };

  const ownCount = Math.max(0, number(f.troops)) * (isDefender && siege ? 4 : 1);
  const foeCount = Math.max(0, number(o.troops)) * (!isDefender && siege ? 4 : 1);
  add("Troop ratio", ratioBonus(ownCount, foeCount));

  if (f.inLiegeDominion) add("In liege's dominion", 10);
  if (f.beatFoeBefore) add("Previous victory over this foe", 10);
  if (troopClassIndex(classOf(f)) >= troopClassIndex(classOf(o)) + 2) add("Superior troop class", 10);
  if (f.attackingOnMarch) add("Enemy on the march", 30);

  if (f.extremeAdvantage) add("Extremely favorable environment", 25);
  if (f.extremeDisadvantage) add("Extremely unfavorable environment", -25);
  if (f.nightInfravision) add("Infravision in night battle", 20);

  add("Higher altitude", f.higherAltitude ? 20 : 0);
  add("Halflings in fields or woods", f.halflingInFieldsOrWoods ? 20 : 0);
  add("Elves in woods", f.elfInWoods ? 10 : 0);
  add("Dwarves in hills or mountains", f.dwarfInHillsOrMountains ? 20 : 0);
  add("Mounted troops in bad terrain", f.mountedInBadTerrain ? -20 : 0);
  if (f.inMire && !f.terrainTrained && !f.nativeTerrain) add("Mire", -20);
  if (f.shiftingGround && !f.terrainTrained && !f.nativeTerrain) add("Shifting ground", -10);

  if (isDefender) {
    let defenderBonus = 0;
    if (f.holding) defenderBonus += 10;
    if (f.narrowDefile) defenderBonus += 50;
    if (f.deepWater) defenderBonus += 40;
    if (f.roughGroundOrWall) defenderBonus += 20;
    if (siege) defenderBonus += 50;
    const attackerFlyers = percent(o.flyingPercent);
    if (attackerFlyers >= 100) defenderBonus = 0;
    else if (attackerFlyers >= 5) defenderBonus = Math.ceil(defenderBonus / 2);
    add("Defender terrain", defenderBonus);
  }

  const immunity = String(f.immunity ?? "").toLowerCase();
  if (immunity === "all") add("Complete immunity", 150);
  else if (immunity === "one-percent" || immunity === "enemy-eighty-percent") add("Partial immunity", 50);

  const fatigue = clamp(Math.floor(number(f.fatigue)), 0, 2);
  add("Fatigue", fatigue === 1 ? -10 : fatigue === 2 ? -30 : 0);
  if (!isDefender) add("Besieging weeks", number(options.besiegingWeeks) * 5);

  return { modifiers, total: modifiers.reduce((sum, entry) => sum + entry.value, 0) };
}

export function combatResult(difference) {
  const value = Math.max(0, number(difference));
  return COMBAT_RESULTS.find((entry) => value >= entry.min && value <= entry.max) ?? COMBAT_RESULTS[COMBAT_RESULTS.length - 1];
}

export function casualtiesFor(troops, rate) {
  const total = Math.ceil(Math.max(0, number(troops)) * number(rate) / 100);
  const killed = Math.ceil(total / 2);
  return { total, killed, wounded: total - killed };
}

function fatigueAfter(current, result) {
  if (result === "M" || result === "S") return result;
  if (result === "Rout") return "S";
  const existing = clamp(Math.floor(number(current)), 0, 2);
  return existing === 1 || existing === 2 ? existing : "N";
}

function isRetreat(location) {
  return typeof location === "string" && location.startsWith("R");
}

/**
 * Resolve one War Machine engagement. Forces are plain objects and are never
 * mutated; the returned results include the new troop count of each side.
 */
export function resolveMassCombat({ attacker = {}, defender = {}, rolls = {}, options = {} } = {}) {
  const a = toForce(attacker);
  const d = toForce(defender);
  const ratingFor = (force) => {
    if (force.rating) return force.rating;
    if (force.bfr === undefined) return forceRating(force);
    const bfr = Math.max(0, number(force.bfr));
    const bonus = Math.ceil(bfr / 10);
    return { bfr, bonus, br: number(force.br, battleRating(force, bfr, bonus)) };
  };
  const aRating = ratingFor(a);
  const dRating = ratingFor(d);
  const siege = Boolean(options.siege);

  const aMods = battleModifiers(a, d, { ...options, isDefender: false, siege });
  const dMods = battleModifiers(d, a, { ...options, isDefender: true, siege });
  const tactics = options.tacticA !== undefined || options.tacticB !== undefined
    ? resolveTactics(options.tacticA, options.tacticB)
    : null;

  if (tactics?.special === "NC") {
    return {
      noCombat: true,
      tactics,
      attacker: { name: a.name, troops: number(a.troops) },
      defender: { name: d.name, troops: number(d.troops) }
    };
  }

  const rollA = number(typeof rolls.attacker === "function" ? rolls.attacker() : rolls.attacker ?? 50, 50);
  const rollB = number(typeof rolls.defender === "function" ? rolls.defender() : rolls.defender ?? 50, 50);
  const modifiedBrA = Math.max(0, aRating.br + aMods.total + (tactics?.a.br ?? 0));
  const modifiedBrB = Math.max(0, dRating.br + dMods.total + (tactics?.b.br ?? 0));
  const totalA = modifiedBrA + rollA;
  const totalB = modifiedBrB + rollB;

  if (totalA === totalB) {
    return {
      tie: true,
      rolls: { attacker: rollA, defender: rollB },
      modifiedBr: { attacker: modifiedBrA, defender: modifiedBrB },
      totals: { attacker: totalA, defender: totalB },
      tactics,
      attacker: { name: a.name, troops: number(a.troops) },
      defender: { name: d.name, troops: number(d.troops) }
    };
  }

  const attackerWon = totalA > totalB;
  const winner = attackerWon ? a : d;
  const loser = attackerWon ? d : a;
  const difference = Math.abs(totalA - totalB);
  const result = combatResult(difference);
  const mercy = Boolean(options.mercy);

  const winnerRate = applyCasualtyModifier(result.winnerCasualty, attackerWon ? tactics?.a.casualty : tactics?.b.casualty);
  const loserRate = applyCasualtyModifier(result.loserCasualty, attackerWon ? tactics?.b.casualty : tactics?.a.casualty);

  const buildSide = (force, side) => {
    const isDefenderSide = side === "defender";
    const won = side === (attackerWon ? "attacker" : "defender");
    const rawLocation = won ? result.winnerLocation : result.loserLocation;
    const rawFatigue = won ? result.winnerFatigue : result.loserFatigue;
    let rate = won ? winnerRate : loserRate;
    let location = rawLocation;
    if (isDefenderSide && siege && !won) {
      rate = Math.ceil(rate / 2);
      if (isRetreat(location)) location = "F";
    }
    if (!won && mercy) rate = Math.ceil(rate / 2);

    const routed = rawLocation === "Rout" && !(isDefenderSide && siege);
    const casualty = casualtiesFor(force.troops, rate);
    const retreat = isRetreat(location) && !routed;
    const killed = routed ? number(force.troops) : casualty.killed + (retreat ? casualty.wounded : 0);
    const wounded = routed || retreat ? 0 : casualty.wounded;
    const troops = routed ? 0 : Math.max(0, number(force.troops) - killed - wounded);
    return {
      side,
      name: force.name,
      won,
      troops,
      losses: killed + wounded,
      killed,
      wounded,
      routed,
      fatigue: fatigueAfter(force.fatigue, routed ? "Rout" : rawFatigue),
      location,
      casualtyRate: rate
    };
  };

  return {
    winner: attackerWon ? "attacker" : "defender",
    loser: attackerWon ? "defender" : "attacker",
    difference,
    result,
    rolls: { attacker: rollA, defender: rollB },
    modifiedBr: { attacker: modifiedBrA, defender: modifiedBrB },
    totals: { attacker: totalA, defender: totalB },
    tactics,
    attacker: buildSide(a, "attacker"),
    defender: buildSide(d, "defender")
  };
}

/* ------------------------------------------------------------------ *
 * Movement, forced marches and aftermath                              *
 * ------------------------------------------------------------------ */

export function movementRate(troopCount, baseRate, terrainMultiplier = 1) {
  const troops = Math.max(0, number(troopCount));
  const sizeMultiplier = troops <= 50 ? 1 : troops <= 100 ? 2 / 3 : 1 / 2;
  return Math.floor(number(baseRate) * sizeMultiplier * number(terrainMultiplier, 1));
}

export function forcedMarchResult(troopClassKey, roll) {
  const key = TROOP_CLASSES[troopClassIndex(troopClassKey)]?.key ?? "untrained";
  const index = clamp(Math.floor(number(roll)) - 1, 0, 5);
  const outcome = FORCED_MARCHES[key][index];
  return {
    key,
    outcome,
    success: outcome.startsWith("F"),
    moderatelyFatigued: outcome.includes("M"),
    seriouslyFatigued: outcome.includes("S")
  };
}

export function foragingTarget(speedFraction, terrainModifier = 0) {
  const base = number(speedFraction) <= 1 / 3 ? 4 : number(speedFraction) <= 2 / 3 ? 2 : 0;
  return clamp(base + number(terrainModifier), 0, 6);
}

export function massCombatXp({ won, enemyTroops, pcLeader = true }) {
  if (!pcLeader) return 0;
  return Math.floor(number(enemyTroops) * (won ? 1 : 1 / 3));
}
