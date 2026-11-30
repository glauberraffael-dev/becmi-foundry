/**
 * Pure RC campaign-management helpers (dominions, factions, rumours and time).
 *
 * No Foundry globals are used here so the tables can be unit-tested with Node.
 * Dice are passed in explicitly, `rng` is injected, the exported tables are
 * frozen, and no input array or object is modified by these helpers.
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
  return Object.freeze(entries.map((entry) => Object.freeze({ ...entry })));
}

function d100(rng) {
  return Math.floor(clamp(number(rng(), 0.5), 0, 0.999999) * 100) + 1;
}

function d6(rng) {
  return Math.floor(clamp(number(rng(), 0.5), 0, 0.999999) * 6) + 1;
}

/* ------------------------------------------------------------------ *
 * Tables                                                             *
 * ------------------------------------------------------------------ */

/** d100 campaign events. Terrain and season shift the die before lookup. */
export const CAMPAIGN_EVENTS = freezeEntries([
  { min: 1, max: 5, key: "harvest", title: "Good harvest", description: "Fields yield a surplus and prices fall.", consequence: "Realm morale rises; granaries fill.", morale: 1, confidence: 1 },
  { min: 6, max: 10, key: "bandits", title: "Bandit raids", description: "Roads are infested with raiders.", consequence: "Trade suffers and locals doubt the realm's protection.", morale: -1, confidence: -1 },
  { min: 11, max: 15, key: "decree", title: "Royal decree", description: "A new law or tax is proclaimed.", consequence: "Loyalists gain favour; opponents grow bold.", morale: 0, confidence: 1 },
  { min: 16, max: 20, key: "ruins", title: "Ancient ruins found", description: "A lost site is uncovered.", consequence: "An adventure hook opens near the party's dominion.", morale: 0, confidence: 0 },
  { min: 21, max: 25, key: "plague", title: "Plague", description: "Sickness spreads through a settlement.", consequence: "Population and confidence fall.", morale: -2, confidence: -1 },
  { min: 26, max: 30, key: "mercenaries", title: "Mercenary company", description: "An armed band offers its services.", consequence: "The realm may hire or fight them.", morale: 0, confidence: 0 },
  { min: 31, max: 35, key: "flood", title: "Flood", description: "Rivers break their banks.", consequence: "Crops and bridges are lost.", morale: -2, confidence: -1 },
  { min: 36, max: 40, key: "caravan", title: "Trade caravan", description: "Merchants arrive from distant lands.", consequence: "Coin and news reach the dominion.", morale: 1, confidence: 0 },
  { min: 41, max: 45, key: "dragon", title: "Dragon sighting", description: "A great wyrm is seen near the realm.", consequence: "Panic spreads; heroes are sought.", morale: -2, confidence: -1 },
  { min: 46, max: 50, key: "festival", title: "Religious festival", description: "A holy day draws crowds.", consequence: "Clerics gain influence and goodwill.", morale: 1, confidence: 1 },
  { min: 51, max: 55, key: "earthquake", title: "Earthquake", description: "The ground shakes and buildings crack.", consequence: "Repairs drain the treasury.", morale: -1, confidence: -1 },
  { min: 56, max: 60, key: "envoy", title: "Foreign envoy", description: "An ambassador arrives with terms.", consequence: "Diplomacy becomes the month's focus.", morale: 0, confidence: 0 },
  { min: 61, max: 65, key: "rival", title: "Rival dominion", description: "A neighbouring power expands.", consequence: "Borders are disputed.", morale: -1, confidence: -1 },
  { min: 66, max: 70, key: "anomaly", title: "Magical anomaly", description: "Unnatural effects trouble the countryside.", consequence: "A magical investigation is demanded.", morale: -1, confidence: 0 },
  { min: 71, max: 75, key: "drought", title: "Drought", description: "Rain fails for weeks.", consequence: "Food stores shrink.", morale: -2, confidence: -1 },
  { min: 76, max: 80, key: "pilgrimage", title: "Pilgrimage", description: "Pilgrims cross the realm.", consequence: "Inns and shrines prosper.", morale: 1, confidence: 0 },
  { min: 81, max: 85, key: "undead", title: "Undead stirring", description: "The dead walk near old battlefields.", consequence: "Clerics call for a purification.", morale: -2, confidence: -1 },
  { min: 86, max: 90, key: "tournament", title: "Tournament", description: "Knights gather for a contest of arms.", consequence: "Champions win renown and favour.", morale: 1, confidence: 1 },
  { min: 91, max: 95, key: "prophecy", title: "Prophecy", description: "A seer foretells a great change.", consequence: "Factions position themselves for the future.", morale: 0, confidence: 0 },
  { min: 96, max: 100, key: "rumors", title: "Flood of rumours", description: "Conflicting reports sweep the markets.", consequence: "Rumour checks are needed to learn the truth.", morale: -1, confidence: -1 }
]);

/** RC 2d6 reaction bands adapted to faction standings. */
export const FACTION_STANCES = freezeEntries([
  { key: "hostile", name: "Hostile", min: 2, max: 3, modifier: -4, moraleDelta: 2, confidenceDelta: -2 },
  { key: "aggressive", name: "Aggressive", min: 4, max: 6, modifier: -2, moraleDelta: 1, confidenceDelta: -1 },
  { key: "cautious", name: "Cautious", min: 7, max: 9, modifier: 0, moraleDelta: 0, confidenceDelta: 0 },
  { key: "friendly", name: "Friendly", min: 10, max: 11, modifier: 2, moraleDelta: -1, confidenceDelta: 1 },
  { key: "allied", name: "Allied", min: 12, max: 12, modifier: 4, moraleDelta: -2, confidenceDelta: 2 }
]);

/** d100 rumour accuracy bands; a higher roll means a truer report. */
export const RUMOR_QUALITY = freezeEntries([
  { min: 1, max: 5, key: "false", name: "False", truth: "false", confidenceDelta: -2 },
  { min: 6, max: 20, key: "exaggerated", name: "Exaggerated", truth: "exaggerated", confidenceDelta: -1 },
  { min: 21, max: 70, key: "partial", name: "Partly true", truth: "partly true", confidenceDelta: 0 },
  { min: 71, max: 90, key: "accurate", name: "Accurate", truth: "accurate", confidenceDelta: 1 },
  { min: 91, max: 100, key: "true", name: "True", truth: "true", confidenceDelta: 2 }
]);

const TERRAIN_MODIFIERS = Object.freeze({
  forest: 5, plains: 0, hills: 0, mountains: -5,
  swamp: -5, desert: -5, coast: 3, urban: 5
});

const SEASON_MODIFIERS = Object.freeze({
  spring: 0, summer: 0, autumn: 2, winter: -3
});

/* ------------------------------------------------------------------ *
 * Events                                                             *
 * ------------------------------------------------------------------ */

export function randomEvent({ roll, terrain, season, rng = Math.random } = {}) {
  const modifiers = [];
  const terrainKey = keyOf(terrain);
  if (TERRAIN_MODIFIERS[terrainKey] !== undefined) {
    modifiers.push({ label: `Terrain: ${terrain}`, value: TERRAIN_MODIFIERS[terrainKey] });
  }
  const seasonKey = keyOf(season);
  if (SEASON_MODIFIERS[seasonKey] !== undefined) {
    modifiers.push({ label: `Season: ${season}`, value: SEASON_MODIFIERS[seasonKey] });
  }
  const totalModifier = modifiers.reduce((sum, entry) => sum + entry.value, 0);
  const die = roll === undefined ? d100(rng) : clamp(Math.floor(number(roll, 1)), 1, 100);
  const adjustedRoll = clamp(die + totalModifier, 1, 100);
  const entry = CAMPAIGN_EVENTS.find((event) => adjustedRoll >= event.min && adjustedRoll <= event.max)
    ?? CAMPAIGN_EVENTS[CAMPAIGN_EVENTS.length - 1];

  return Object.freeze({
    ...entry,
    roll: die,
    adjustedRoll,
    modifiers: Object.freeze(modifiers.map((modifier) => Object.freeze({ ...modifier }))),
    terrain: terrain ?? null,
    season: season ?? null
  });
}

/* ------------------------------------------------------------------ *
 * Factions and rumours                                                *
 * ------------------------------------------------------------------ */

function stanceEntry(stance) {
  if (stance && typeof stance === "object") {
    return FACTION_STANCES.find((entry) => entry.key === stance.key) ?? stanceEntry(undefined);
  }
  const key = keyOf(stance);
  return FACTION_STANCES.find((entry) => keyOf(entry.key) === key || keyOf(entry.name) === key)
    ?? FACTION_STANCES[2];
}

/** One 2d6 reaction roll, adjusted by stance and explicit modifiers. */
export function factionReaction({ stance, modifiers = [], roll, rng = Math.random } = {}) {
  const base = stanceEntry(stance);
  const list = Array.isArray(modifiers) ? modifiers : [];
  const applied = list.map((modifier) => {
    if (modifier && typeof modifier === "object") {
      return { label: modifier.label ?? "Modifier", value: number(modifier.value, 0) };
    }
    return { label: "Modifier", value: number(modifier, 0) };
  });
  const modifierTotal = applied.reduce((sum, entry) => sum + entry.value, 0);
  const raw = roll === undefined ? d6(rng) + d6(rng) : clamp(Math.floor(number(roll, 7)), 2, 12);
  const total = raw + base.modifier + modifierTotal;
  const band = FACTION_STANCES.find((entry) => total >= entry.min && total <= entry.max)
    ?? (total < 2 ? FACTION_STANCES[0] : FACTION_STANCES[FACTION_STANCES.length - 1]);

  return Object.freeze({
    stance: base.key,
    roll: raw,
    modifiers: Object.freeze(applied.map((entry) => Object.freeze({ ...entry }))),
    total,
    reaction: band.key,
    band: Object.freeze({ ...band })
  });
}

export function rumorCheck({ rumor, roll, dc, rng = Math.random } = {}) {
  const bonus = rumor && typeof rumor === "object"
    ? number(rumor.modifier ?? rumor.bonus, 0) : 0;
  const die = roll === undefined ? d100(rng) : clamp(Math.floor(number(roll, 50)), 1, 100);
  const total = clamp(die + bonus, 1, 100);
  const target = Math.round(number(dc, 50));
  const quality = RUMOR_QUALITY.find((entry) => total >= entry.min && total <= entry.max)
    ?? RUMOR_QUALITY[RUMOR_QUALITY.length - 1];

  return Object.freeze({
    rumor: rumor && typeof rumor === "object" ? { ...rumor } : rumor ?? null,
    roll: die,
    modifier: bonus,
    total,
    dc: target,
    verified: total >= target,
    quality: Object.freeze({ ...quality })
  });
}

/* ------------------------------------------------------------------ *
 * Monthly bookkeeping                                                *
 * ------------------------------------------------------------------ */

/**
 * Summarise one campaign month. Stance supplies each faction's baseline
 * morale/confidence shift; matching events add their effects. Realm changes
 * become shifts, and any event, realm change or faction with an unresolved
 * hook is carried forward.
 */
export function campaignMonth({ factions = [], events = [], realmChanges = [] } = {}) {
  const factionList = Array.isArray(factions) ? factions : [];
  const eventList = Array.isArray(events) ? events : [];
  const changeList = Array.isArray(realmChanges) ? realmChanges : [];

  const summary = factionList.map((faction) => {
    const source = faction && typeof faction === "object" ? faction : { name: String(faction) };
    const stance = stanceEntry(source.stance);
    let moraleDelta = stance.moraleDelta;
    let confidenceDelta = stance.confidenceDelta;
    for (const event of eventList) {
      if (!event || typeof event !== "object") continue;
      if (event.faction && keyOf(event.faction) !== keyOf(source.name)) continue;
      moraleDelta += number(event.morale ?? event.moraleDelta, 0);
      confidenceDelta += number(event.confidence ?? event.confidenceDelta, 0);
    }
    return {
      name: source.name,
      stance: stance.key,
      morale: number(source.morale, 0) + moraleDelta,
      confidence: number(source.confidence, 0) + confidenceDelta,
      moraleDelta,
      confidenceDelta
    };
  });

  const shifts = changeList
    .filter((change) => change && typeof change === "object")
    .map((change) => ({
      realm: change.realm ?? null,
      type: change.type ?? "change",
      magnitude: number(change.shift ?? change.magnitude ?? change.delta, 0)
    }));

  const unresolvedHooks = [];
  for (const event of eventList) {
    if (event && typeof event === "object" && event.hook && !event.resolved) {
      unresolvedHooks.push({ source: event.title ?? event.key ?? "event", text: event.hook });
    }
  }
  for (const change of changeList) {
    if (change && typeof change === "object" && change.hook && !change.resolved) {
      unresolvedHooks.push({ source: change.realm ?? "realm", text: change.hook });
    }
  }
  for (const faction of factionList) {
    if (faction && typeof faction === "object" && faction.hook && !faction.resolved) {
      unresolvedHooks.push({ source: faction.name ?? "faction", text: faction.hook });
    }
  }

  return {
    factions: summary,
    moraleDelta: summary.reduce((sum, entry) => sum + entry.moraleDelta, 0),
    confidenceDelta: summary.reduce((sum, entry) => sum + entry.confidenceDelta, 0),
    shifts,
    unresolvedHooks,
    events: eventList.map((event) => (event && typeof event === "object" ? { ...event } : event)),
    realmChanges: changeList.map((change) => (change && typeof change === "object" ? { ...change } : change))
  };
}

/** Clever plans earn 1.5x XP; straightforward combat earns 1x. */
export function sessionXp({ cleverPlan, combat, xpBase } = {}) {
  const base = Math.max(0, number(xpBase));
  const multiplier = cleverPlan ? 1.5 : combat ? 1 : 0;
  return Math.floor(base * multiplier);
}

/** Four-hour watches, with any leftover hours reported separately. */
export function watchSchedule(hours) {
  const total = Math.max(0, number(hours));
  const watches = Math.floor(total / 4);
  const remainder = Math.round((total - watches * 4) * 100) / 100;
  return { hours: total, watchHours: 4, watches, remainder };
}
