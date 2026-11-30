/**
 * Foundry-facing campaign procedures from Rules Cyclopedia chapters 11, 12,
 * 15, 17 and 18.
 *
 * The pure rules live in dominion.mjs, npcs.mjs, immortals.mjs, planes.mjs and
 * campaigning.mjs. This module only rolls dice, posts chat cards and exposes a
 * macro API. It never writes to an Actor or changes compendium documents.
 */
import {
  constructionDays, dominionIncome, dominionMonth, fortificationCost,
  monthlyUpkeep, rollResources, startingFamilies
} from "./dominion.mjs";
import {
  charismaRetainers, generateRetainer, hireReaction, loyaltyCheck, moraleCheck,
  specialistAvailability
} from "./npcs.mjs";
import {
  abilityIncreaseCost, immortalAdvance, immortalQualification, immortalRankFor,
  powerPointsToXp, savingThrowsFor, xpToPowerPoints
} from "./immortals.mjs";
import { adjacentPlanes, planeEncounter, planeHazards, planarTravel, planeInfo } from "./planes.mjs";
import {
  campaignMonth, factionReaction, randomEvent, rumorCheck, sessionXp, watchSchedule
} from "./campaigning.mjs";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function t(key, data) {
  if (data && game.i18n?.format) return game.i18n.format(key, data);
  return game.i18n?.localize?.(key) ?? key;
}

function numeric(value, fallback = 0) {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
}

async function rollFormula(formula, explicit) {
  if (explicit !== undefined && explicit !== null && explicit !== "") {
    return { value: numeric(explicit), roll: null };
  }
  const roll = await new Roll(formula).evaluate();
  return { value: numeric(roll.total), roll };
}

async function postCard(actor, { title, lines, rolls = [], rollMode }) {
  const content = `<div class="becmi-roll-card becmi-campaign-card">`
    + `<h3 class="becmi-roll-card__title">${escapeHtml(title)}</h3>`
    + lines.filter((line) => line !== undefined && line !== null && line !== "")
      .map((line) => `<p>${escapeHtml(line)}</p>`).join("")
    + `</div>`;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: title,
    content,
    rollMode: rollMode ?? game.settings?.get?.("core", "rollMode") ?? "publicroll",
    rolls: rolls.filter(Boolean)
  });
  return content;
}

function detail(key, value) {
  return `${t(key)}: ${typeof value === "object" ? JSON.stringify(value) : value}`;
}

/* ------------------------------------------------------------------ *
 * Dominion and strongholds                                             *
 * ------------------------------------------------------------------ */

export async function rollDominionFamilies(actor, input = {}, { rollMode } = {}) {
  const rolled = await rollFormula("1d10", input.roll);
  const families = startingFamilies(input.location ?? "civilized", Math.random, rolled.value);
  const content = await postCard(actor, {
    title: t("BECMI.campaign.dominion"),
    lines: [
      detail("BECMI.campaign.roll", rolled.value),
      detail("BECMI.campaign.result", families)
    ],
    rolls: [rolled.roll],
    rollMode
  });
  return { families, content };
}

export async function rollDominionResources(actor, input = {}, { rollMode } = {}) {
  const hexes = Math.max(0, numeric(input.hexes, 1));
  const rolls = [];
  const countRolls = [];
  const typeRolls = [];
  for (let index = 0; index < hexes; index += 1) {
    const count = await rollFormula("1d10", input.countRolls?.[index]);
    countRolls.push(count.value);
    rolls.push(count.roll);
  }
  for (let index = 0; index < hexes * 4; index += 1) {
    const type = await rollFormula("1d10", input.typeRolls?.[index]);
    typeRolls.push(type.value);
    rolls.push(type.roll);
  }
  const resources = rollResources(hexes, Math.random, { count: countRolls, type: typeRolls });
  const content = await postCard(actor, {
    title: t("BECMI.campaign.resources"),
    lines: [
      detail("BECMI.campaign.roll", countRolls.join(", ")),
      detail("BECMI.campaign.result", resources)
    ],
    rolls,
    rollMode
  });
  return { resources, content };
}

export async function rollDominionIncome(actor, input = {}, { rollMode } = {}) {
  const income = dominionIncome(input);
  const content = await postCard(actor, {
    title: t("BECMI.campaign.income"),
    lines: [detail("BECMI.campaign.result", income)],
    rollMode
  });
  return { income, content };
}

export async function rollConstruction(actor, input = {}, { rollMode } = {}) {
  const cost = fortificationCost(input.parts ?? input);
  const report = {
    cost,
    days: constructionDays(cost),
    monthlyUpkeep: monthlyUpkeep(cost, input.staffCost)
  };
  const content = await postCard(actor, {
    title: t("BECMI.campaign.construction"),
    lines: [detail("BECMI.campaign.result", report)],
    rollMode
  });
  return { report, content };
}

export async function rollDominionMonth(actor, input = {}, { rollMode } = {}) {
  const turn = dominionMonth(input.state ?? input, input, Math.random);
  const content = await postCard(actor, {
    title: t("BECMI.campaign.month"),
    lines: [detail("BECMI.campaign.result", turn.report)],
    rollMode
  });
  return { ...turn, content };
}

/* ------------------------------------------------------------------ *
 * NPCs and retainers                                                   *
 * ------------------------------------------------------------------ */

export async function rollHireReaction(actor, input = {}, { rollMode } = {}) {
  const first = await rollFormula("2d6", input.roll);
  const reaction = hireReaction({ ...input, roll: first.value }, () => 0.5);
  const lines = [
    detail("BECMI.campaign.roll", first.value),
    detail("BECMI.campaign.result", reaction),
    reaction.accepted ? t("BECMI.campaign.success") : t("BECMI.campaign.failure")
  ];
  const content = await postCard(actor, {
    title: t("BECMI.campaign.hireReaction"),
    lines,
    rolls: [first.roll],
    rollMode
  });
  return { reaction, content };
}

export async function rollRetainerLoyalty(actor, input = {}, { rollMode } = {}) {
  const rolled = await rollFormula("2d6", input.roll);
  const check = loyaltyCheck({ ...input, roll: rolled.value }, () => 0.5);
  const content = await postCard(actor, {
    title: t("BECMI.campaign.loyalty"),
    lines: [
      detail("BECMI.campaign.roll", rolled.value),
      detail("BECMI.campaign.result", check),
      check.success ? t("BECMI.campaign.success") : t("BECMI.campaign.failure")
    ],
    rolls: [rolled.roll],
    rollMode
  });
  return { check, content };
}

export async function rollNpcMorale(actor, input = {}, { rollMode } = {}) {
  const rolled = await rollFormula("2d6", input.roll);
  const check = moraleCheck({ ...input, roll: rolled.value }, () => 0.5);
  const content = await postCard(actor, {
    title: t("BECMI.campaign.morale"),
    lines: [
      detail("BECMI.campaign.roll", rolled.value),
      detail("BECMI.campaign.result", check),
      check.success ? t("BECMI.campaign.success") : t("BECMI.campaign.failure")
    ],
    rolls: [rolled.roll],
    rollMode
  });
  return { check, content };
}

export async function rollRetainer(actor, input = {}, { rollMode } = {}) {
  const retainer = generateRetainer(input, Math.random);
  const content = await postCard(actor, {
    title: t("BECMI.campaign.retainer"),
    lines: [detail("BECMI.campaign.result", retainer)],
    rollMode
  });
  return { retainer, content };
}

export async function showRetainerLimit(actor, input = {}, { rollMode } = {}) {
  const limit = charismaRetainers(input.cha ?? input.charisma);
  const specialist = input.specialist
    ? specialistAvailability(input.specialist, input.settlement ?? "village")
    : null;
  const content = await postCard(actor, {
    title: t("BECMI.campaign.npc"),
    lines: [
      detail("BECMI.campaign.result", limit),
      ...(specialist ? [detail("BECMI.campaign.details", specialist)] : [])
    ],
    rollMode
  });
  return { limit, specialist, content };
}

/* ------------------------------------------------------------------ *
 * Immortals                                                            *
 * ------------------------------------------------------------------ */

export async function rollImmortalQualification(actor, input = {}, { rollMode } = {}) {
  const qualification = immortalQualification(input);
  const content = await postCard(actor, {
    title: t("BECMI.campaign.qualification"),
    lines: [
      detail("BECMI.campaign.result", qualification),
      qualification.qualified ? t("BECMI.campaign.success") : t("BECMI.campaign.failure")
    ],
    rollMode
  });
  return { qualification, content };
}

export async function rollImmortalAdvance(actor, input = {}, { rollMode } = {}) {
  const advancement = immortalAdvance(input);
  const content = await postCard(actor, {
    title: t("BECMI.campaign.advancement"),
    lines: [
      detail("BECMI.campaign.result", advancement),
      advancement.ok ? t("BECMI.campaign.success") : t("BECMI.campaign.failure")
    ],
    rollMode
  });
  return { advancement, content };
}

export async function showImmortalProgress(actor, input = {}, { rollMode } = {}) {
  const xp = numeric(input.xp, 0);
  const pp = input.pp === undefined ? xpToPowerPoints(xp) : numeric(input.pp);
  const rank = input.rank ?? immortalRankFor(pp);
  const report = {
    xp,
    pp,
    equivalentXp: powerPointsToXp(pp),
    rank,
    saves: savingThrowsFor(rank),
    nextRank: immortalAdvance({ rank, pp, sponsorApproved: true, contestWon: true })
  };
  if (input.currentScore !== undefined && input.targetScore !== undefined) {
    report.abilityCost = abilityIncreaseCost(rank, input.currentScore, input.targetScore);
  }
  const content = await postCard(actor, {
    title: t("BECMI.campaign.immortal"),
    lines: [detail("BECMI.campaign.result", report)],
    rollMode
  });
  return { report, content };
}

/* ------------------------------------------------------------------ *
 * Planes                                                               *
 * ------------------------------------------------------------------ */

export async function rollPlanarTravel(actor, input = {}, { rollMode } = {}) {
  const rolled = await rollFormula("1d20", input.roll);
  const travel = planarTravel({ ...input, roll: rolled.value }, () => 0.5);
  const content = await postCard(actor, {
    title: t("BECMI.campaign.planarTravel"),
    lines: [
      detail("BECMI.campaign.roll", rolled.value),
      detail("BECMI.campaign.result", travel),
      travel.success ? t("BECMI.campaign.success") : t("BECMI.campaign.failure")
    ],
    rolls: [rolled.roll],
    rollMode
  });
  return { travel, content };
}

export async function showPlane(actor, input = {}, { rollMode } = {}) {
  const key = input.plane ?? "prime";
  const report = {
    plane: planeInfo(key),
    adjacent: adjacentPlanes(key),
    hazards: planeHazards(key)
  };
  const content = await postCard(actor, {
    title: t("BECMI.campaign.planes"),
    lines: [detail("BECMI.campaign.result", report)],
    rollMode
  });
  return { report, content };
}

export async function rollPlaneEncounter(actor, input = {}, { rollMode } = {}) {
  const rolled = await rollFormula("1d100", input.roll);
  const encounter = planeEncounter({ ...input, roll: rolled.value }, () => 0.5);
  const content = await postCard(actor, {
    title: t("BECMI.campaign.planeEncounter"),
    lines: [
      detail("BECMI.campaign.roll", rolled.value),
      detail("BECMI.campaign.result", encounter)
    ],
    rolls: [rolled.roll],
    rollMode
  });
  return { encounter, content };
}

/* ------------------------------------------------------------------ *
 * Campaigning                                                          *
 * ------------------------------------------------------------------ */

export async function rollCampaignEvent(actor, input = {}, { rollMode } = {}) {
  const rolled = await rollFormula("1d100", input.roll);
  const event = randomEvent({ ...input, roll: rolled.value }, () => 0.5);
  const content = await postCard(actor, {
    title: t("BECMI.campaign.event"),
    lines: [
      detail("BECMI.campaign.roll", rolled.value),
      detail("BECMI.campaign.result", event)
    ],
    rolls: [rolled.roll],
    rollMode
  });
  return { event, content };
}

export async function rollFactionReaction(actor, input = {}, { rollMode } = {}) {
  const rolled = await rollFormula("2d6", input.roll);
  const reaction = factionReaction({ ...input, roll: rolled.value }, () => 0.5);
  const content = await postCard(actor, {
    title: t("BECMI.campaign.faction"),
    lines: [
      detail("BECMI.campaign.roll", rolled.value),
      detail("BECMI.campaign.result", reaction)
    ],
    rolls: [rolled.roll],
    rollMode
  });
  return { reaction, content };
}

export async function rollRumor(actor, input = {}, { rollMode } = {}) {
  const rolled = await rollFormula("1d100", input.roll);
  const rumor = rumorCheck({ ...input, roll: rolled.value }, () => 0.5);
  const content = await postCard(actor, {
    title: t("BECMI.campaign.rumor"),
    lines: [
      detail("BECMI.campaign.roll", rolled.value),
      detail("BECMI.campaign.result", rumor)
    ],
    rolls: [rolled.roll],
    rollMode
  });
  return { rumor, content };
}

export async function showCampaignMonth(actor, input = {}, { rollMode } = {}) {
  const summary = campaignMonth(input);
  const content = await postCard(actor, {
    title: t("BECMI.campaign.month"),
    lines: [detail("BECMI.campaign.result", summary)],
    rollMode
  });
  return { summary, content };
}

export async function showSessionRewards(actor, input = {}, { rollMode } = {}) {
  const reward = sessionXp(input);
  const watches = input.hours === undefined ? null : watchSchedule(input.hours);
  const content = await postCard(actor, {
    title: t("BECMI.campaign.campaign"),
    lines: [
      detail("BECMI.campaign.result", reward),
      ...(watches ? [detail("BECMI.campaign.details", watches)] : [])
    ],
    rollMode
  });
  return { reward, watches, content };
}

/** Macro-friendly API installed during Foundry setup. */
export function registerCampaignApi() {
  game.becmi ??= {};
  game.becmi.dominion ??= {};
  game.becmi.npc ??= {};
  game.becmi.immortal ??= {};
  game.becmi.planes ??= {};
  game.becmi.campaign ??= {};

  Object.assign(game.becmi.dominion, {
    startingFamilies, rollResources, dominionIncome, dominionMonth,
    fortificationCost, constructionDays, monthlyUpkeep,
    familiesCard: (actor, input, options) => rollDominionFamilies(actor, input, options),
    resourcesCard: (actor, input, options) => rollDominionResources(actor, input, options),
    incomeCard: (actor, input, options) => rollDominionIncome(actor, input, options),
    constructionCard: (actor, input, options) => rollConstruction(actor, input, options),
    monthCard: (actor, input, options) => rollDominionMonth(actor, input, options)
  });
  Object.assign(game.becmi.npc, {
    charismaRetainers, specialistAvailability, generateRetainer,
    reactionCard: (actor, input, options) => rollHireReaction(actor, input, options),
    loyaltyCard: (actor, input, options) => rollRetainerLoyalty(actor, input, options),
    moraleCard: (actor, input, options) => rollNpcMorale(actor, input, options),
    retainerCard: (actor, input, options) => rollRetainer(actor, input, options),
    limitCard: (actor, input, options) => showRetainerLimit(actor, input, options)
  });
  Object.assign(game.becmi.immortal, {
    xpToPowerPoints, powerPointsToXp, immortalRankFor, savingThrowsFor,
    abilityIncreaseCost, immortalQualification, immortalAdvance,
    qualificationCard: (actor, input, options) => rollImmortalQualification(actor, input, options),
    advanceCard: (actor, input, options) => rollImmortalAdvance(actor, input, options),
    progressCard: (actor, input, options) => showImmortalProgress(actor, input, options)
  });
  Object.assign(game.becmi.planes, {
    planeInfo, adjacentPlanes, planeHazards, planarTravel, planeEncounter,
    travelCard: (actor, input, options) => rollPlanarTravel(actor, input, options),
    planeCard: (actor, input, options) => showPlane(actor, input, options),
    encounterCard: (actor, input, options) => rollPlaneEncounter(actor, input, options)
  });
  Object.assign(game.becmi.campaign, {
    randomEvent, factionReaction, rumorCheck, campaignMonth, sessionXp, watchSchedule,
    eventCard: (actor, input, options) => rollCampaignEvent(actor, input, options),
    factionCard: (actor, input, options) => rollFactionReaction(actor, input, options),
    rumorCard: (actor, input, options) => rollRumor(actor, input, options),
    monthCard: (actor, input, options) => showCampaignMonth(actor, input, options),
    rewardsCard: (actor, input, options) => showSessionRewards(actor, input, options)
  });

  return {
    dominion: game.becmi.dominion,
    npc: game.becmi.npc,
    immortal: game.becmi.immortal,
    planes: game.becmi.planes,
    campaign: game.becmi.campaign
  };
}
