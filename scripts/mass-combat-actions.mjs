/**
 * Foundry-facing War Machine procedures from Rules Cyclopedia chapter 9.
 *
 * The pure math lives in mass-combat.mjs; this module only rolls d100, posts
 * chat cards and exposes a small macro API. It never writes to an Actor.
 */
import {
  battleModifiers, forceRating, resolveMassCombat, TACTICS
} from "./mass-combat.mjs";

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

async function rollValue(value) {
  if (value === undefined || value === null || value === "") {
    const roll = await new Roll("1d100").evaluate();
    return { value: numeric(roll.total), roll };
  }
  if (typeof value === "number") return { value: value };
  if (value?.total !== undefined) return { value: numeric(value.total), roll: value };
  return { value: numeric(value) };
}

async function postCard(actor, { title, lines, rolls = [], rollMode }) {
  const content = `<div class="becmi-roll-card becmi-mass-combat-card">`
    + `<h3 class="becmi-roll-card__title">${escapeHtml(title)}</h3>`
    + lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("")
    + `</div>`;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: title,
    content,
    rollMode: rollMode ?? game.settings?.get?.("core", "rollMode") ?? "publicroll",
    rolls
  });
  return content;
}

function describeModifiers(label, modifiers) {
  const detail = modifiers.modifiers.map((entry) => `${entry.label} ${entry.value >= 0 ? "+" : ""}${entry.value}`).join(", ");
  return `${label}: ${modifiers.total}${detail ? ` (${detail})` : ""}`;
}

function describeSide(label, force, rating, modifiers) {
  return [
    `${label}: ${force.name ?? label} — ${t("BECMI.massCombat.troopClass")} ${rating.troopClass}`,
    `${t("BECMI.massCombat.bfr")} ${rating.bfr}, ${t("BECMI.massCombat.br")} ${rating.br}`,
    describeModifiers(t("BECMI.massCombat.modifiedBr"), modifiers)
  ];
}

function describeOutcome(label, side) {
  const parts = [
    `${label}: ${t("BECMI.massCombat.killed")} ${side.killed}, ${t("BECMI.massCombat.wounded")} ${side.wounded}`,
    `${t("BECMI.massCombat.fatigue")} ${side.fatigue}, ${t("BECMI.massCombat.location")} ${side.location}`
  ];
  if (side.routed) parts.push(t("BECMI.massCombat.routed"));
  return parts.join("; ");
}

/** Post a prepared force rating to chat, useful when assembling armies. */
export async function rollMassCombatForce(actor, force = {}, { rollMode } = {}) {
  const rating = forceRating(force);
  const title = t("BECMI.massCombat.forceTitle", { name: force.name ?? t("BECMI.massCombat.force") });
  const lines = [
    `${t("BECMI.massCombat.bfr")} ${rating.bfr} — ${t("BECMI.massCombat.troopClass")} ${rating.troopClass}`,
    `${t("BECMI.massCombat.br")} ${rating.br}`,
    `${t("BECMI.massCombat.leadership")} ${rating.leadership}, ${t("BECMI.massCombat.experience")} ${rating.experience}, `
      + `${t("BECMI.massCombat.training")} ${rating.training}, ${t("BECMI.massCombat.equipment")} ${rating.equipment}, `
      + `${t("BECMI.massCombat.special")} ${rating.special}`
  ];
  const content = await postCard(actor, { title, lines, rollMode });
  return { rating, content };
}

/** Roll both d100 combat rolls, resolve the battle and post the result card. */
export async function rollMassCombatBattle(actor, { attacker = {}, defender = {}, options = {}, rolls = {}, rollMode } = {}) {
  const diceA = await rollValue(rolls.attacker);
  const diceB = await rollValue(rolls.defender);
  const result = resolveMassCombat({
    attacker,
    defender,
    options,
    rolls: { attacker: diceA.value, defender: diceB.value }
  });

  const aRating = forceRating(attacker);
  const dRating = forceRating(defender);
  const aMods = battleModifiers(attacker, defender, { ...options, isDefender: false, siege: Boolean(options.siege) });
  const dMods = battleModifiers(defender, attacker, { ...options, isDefender: true, siege: Boolean(options.siege) });
  const lines = [
    ...describeSide(t("BECMI.massCombat.attacker"), attacker, aRating, aMods),
    ...describeSide(t("BECMI.massCombat.defender"), defender, dRating, dMods),
    `${t("BECMI.massCombat.rolls")}: ${diceA.value} / ${diceB.value}`
  ];

  if (result.tactics) {
    lines.push(`${t("BECMI.massCombat.tactic")}: ${result.tactics.names.a} / ${result.tactics.names.b}`);
  }

  if (result.noCombat) lines.push(t("BECMI.massCombat.noCombat"));
  else if (result.tie) lines.push(t("BECMI.massCombat.tie"));
  else {
    const winnerName = result.winner === "attacker" ? (attacker.name ?? t("BECMI.massCombat.attacker"))
      : (defender.name ?? t("BECMI.massCombat.defender"));
    lines.push(
      `${t("BECMI.massCombat.winner")}: ${winnerName} — ${t("BECMI.massCombat.difference")} ${result.difference}`,
      `${t("BECMI.massCombat.totals")}: ${result.totals.attacker} / ${result.totals.defender}`,
      describeOutcome(t("BECMI.massCombat.attacker"), result.attacker),
      describeOutcome(t("BECMI.massCombat.defender"), result.defender)
    );
  }

  const title = t("BECMI.massCombat.battleTitle");
  const content = await postCard(actor, {
    title,
    lines,
    rolls: [diceA.roll, diceB.roll].filter(Boolean),
    rollMode
  });
  return { result, content };
}

/** Macro-friendly API installed during Foundry setup. */
export function registerMassCombatApi() {
  game.becmi ??= {};
  game.becmi.massCombat ??= {};
  Object.assign(game.becmi.massCombat, {
    forceRating,
    battleModifiers,
    resolve: resolveMassCombat,
    forceCard: (actor, force, options) => rollMassCombatForce(actor, force, options),
    battle: (actor, input, options) => rollMassCombatBattle(actor, input, options),
    tactics: TACTICS
  });
  return game.becmi.massCombat;
}
