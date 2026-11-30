/**
 * Foundry-facing lookups for Weapon Mastery, special effects and passage.
 *
 * The Rules Cyclopedia tables are looked up by weapon, Hit Dice or travel
 * class; they are not random rolls. This module reads the same curated tables
 * that generate the journals, posts read-only chat cards and installs a macro
 * API. It never writes to an Actor or a compendium.
 */
import { masteryData, masteryWeapon } from "./rules-rc.mjs";
import {
  PASSAGE, SPECIAL_EFFECT_TABLES
} from "./mastery-reference-data.mjs";

const GRADE_ALIASES = new Map([
  ["unskilled", "sem"], ["none", "sem"], ["sem treino", "sem"],
  ["basic", "basico"], ["bs", "basico"], ["básico", "basico"],
  ["skilled", "habil"], ["sk", "habil"], ["habilidoso", "habil"],
  ["expert", "esp"], ["ex", "esp"], ["especialista", "esp"],
  ["master", "mestre"], ["ms", "mestre"],
  ["grand master", "gm"], ["grandmaster", "gm"], ["gm", "gm"]
]);

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function t(key, data) {
  if (data && game.i18n?.format) return game.i18n.format(key, data);
  return game.i18n?.localize?.(key) ?? key;
}

async function postCard(actor, title, lines, { rollMode } = {}) {
  const content = `<div class="becmi-roll-card becmi-reference-card">`
    + `<h3 class="becmi-roll-card__title">${escapeHtml(title)}</h3>`
    + lines.filter((line) => line !== undefined && line !== null && line !== "")
      .map((line) => `<p>${escapeHtml(line)}</p>`).join("")
    + `</div>`;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: title,
    content,
    rollMode: rollMode ?? game.settings?.get?.("core", "rollMode") ?? "publicroll"
  });
  return content;
}

function detail(key, value) {
  return `${t(key)}: ${typeof value === "object" ? JSON.stringify(value) : value}`;
}

/** Resolve RC mastery grades from English or Portuguese macros. */
export function masteryGrade(value) {
  const key = String(value ?? "").trim().toLowerCase();
  return GRADE_ALIASES.get(key) ?? key ?? "sem";
}

/** One weapon/grade row from the generated weapon mastery reference. */
export function masteryReferenceFor(weapon, grade = "sem") {
  const entry = typeof weapon === "string" ? masteryWeapon(weapon) : weapon;
  if (!entry) return null;
  const result = masteryData(entry, masteryGrade(grade));
  return result ? { grade: masteryGrade(grade), ...result } : null;
}

/** Parse a special-effect table cell into its save bonus and effect list. */
function splitEffects(text) {
  const parts = String(text ?? "").split(";").map((part) => part.trim()).filter(Boolean);
  const saveIndex = parts.findIndex((part) => /^save\b/i.test(part));
  const save = saveIndex >= 0 ? parts.splice(saveIndex, 1)[0].replace(/^save\s*(?:bonus\s*)?/i, "") : "";
  return { save, effects: parts };
}

/** The last numerical bound of a row label; open-ended rows return Infinity. */
function rowMaximum(label) {
  const text = String(label ?? "");
  if (/\+\s*\d+\s*HD?$/i.test(text) || /^\d+\+\s*HD$/i.test(text)) return Infinity;
  const numbers = text.match(/\d+/g)?.map(Number) ?? [];
  return numbers.length ? Math.max(...numbers) : Infinity;
}

/** Look up the special-effect row for a victim's Hit Dice. */
export function specialEffectsFor(hitDice, kind = "basic") {
  const table = SPECIAL_EFFECT_TABLES[String(kind).trim().toLowerCase()];
  if (!table) return null;
  const match = String(hitDice ?? "").match(/\d+/);
  if (!match) return null;
  const hd = Number(match[0]);
  const row = table.find(([label]) => rowMaximum(label) >= hd) ?? table.at(-1);
  if (!row) return null;
  const { save, effects } = splitEffects(row[1]);
  return { kind, hitDice: hd, range: row[0], save, effects, text: row[1] };
}

/** Raw special-effect/penalty rows, for macros that need the whole table. */
export function specialEffectsTable(kind = "basic") {
  return SPECIAL_EFFECT_TABLES[String(kind).trim().toLowerCase()] ?? null;
}

/** Ship passage cost: miles per silver piece, with the printed minimum fare. */
export function passageFare(travelClass, miles) {
  const needle = String(travelClass ?? "").trim().toLowerCase();
  const row = PASSAGE.find(([name]) => name.toLowerCase().includes(needle) || needle.includes(name.toLowerCase().split(" ")[0]));
  if (!row || !needle) return null;
  const match = row[1].match(/([\d.]+)\s*miles?\s*per\s*sp,\s*minimum\s*(\d+)\s*sp/i);
  if (!match) return null;
  const milesPerSp = Number(match[1]);
  const minimumSp = Number(match[2]);
  const distance = miles === undefined || miles === null || miles === "" ? null : Number(miles);
  if (distance !== null && (!Number.isFinite(distance) || distance < 0)) return null;
  return {
    travelClass: row[0],
    milesPerSp,
    minimumSp,
    miles: distance,
    fareSp: distance === null ? null : Math.max(minimumSp, distance / milesPerSp)
  };
}

/** Post one weapon mastery row to chat without changing the sheet. */
export async function showMasteryCard(actor, input = {}, options = {}) {
  const row = masteryReferenceFor(input.weapon, input.grade ?? "sem");
  if (!row) {
    ui.notifications?.warn(game.i18n.localize("BECMI.notification.masteryWeaponMissing"));
    return null;
  }
  const content = await postCard(actor, t("BECMI.mastery.title"), [
    detail("BECMI.mastery.weapon", row.name),
    detail("BECMI.mastery.grade", row.grade),
    detail("BECMI.mastery.attack", JSON.stringify(row.attack)),
    detail("BECMI.mastery.damage", row.damage),
    detail("BECMI.mastery.defense", row.defense),
    ...(row.range ? [detail("BECMI.mastery.range", row.range)] : []),
    detail("BECMI.mastery.special", row.special || "—"),
    detail("BECMI.mastery.dv", row.dv)
  ], options);
  return { row, content };
}

/** Post one special-effect lookup to chat. */
export async function showSpecialEffectsCard(actor, input = {}, options = {}) {
  const result = specialEffectsFor(input.hitDice ?? input.hd, input.kind ?? "basic");
  if (!result) {
    ui.notifications?.warn(game.i18n.localize("BECMI.notification.specialEffectMissing"));
    return null;
  }
  const content = await postCard(actor, t("BECMI.specialEffects.title"), [
    detail("BECMI.specialEffects.table", result.kind),
    detail("BECMI.specialEffects.hitDice", result.range),
    detail("BECMI.specialEffects.save", result.save || "—"),
    detail("BECMI.specialEffects.effects", result.effects.join("; ") || "—")
  ], options);
  return { result, content };
}

/** Post a passage fare to chat. */
export async function showPassageCard(actor, input = {}, options = {}) {
  const fare = passageFare(input.travelClass ?? input.className, input.miles);
  if (!fare) {
    ui.notifications?.warn(game.i18n.localize("BECMI.notification.passageMissing"));
    return null;
  }
  const content = await postCard(actor, t("BECMI.passage.title"), [
    detail("BECMI.passage.travelClass", fare.travelClass),
    detail("BECMI.passage.rate", `${fare.milesPerSp} ${t("BECMI.passage.milesPerSp")}`),
    detail("BECMI.passage.minimum", `${fare.minimumSp} sp`),
    ...(fare.miles === null ? []
      : [detail("BECMI.passage.fare", `${fare.fareSp} sp (${fare.miles} ${t("BECMI.passage.miles")})`)])
  ], options);
  return { fare, content };
}

/** Macro-friendly API installed during Foundry setup. */
export function registerMasteryApi() {
  game.becmi ??= {};
  game.becmi.mastery ??= {};
  game.becmi.specialEffects ??= {};
  game.becmi.passage ??= {};

  Object.assign(game.becmi.mastery, {
    weapon: masteryWeapon,
    grade: masteryGrade,
    reference: masteryReferenceFor,
    card: (actor, input, options) => showMasteryCard(actor, input, options)
  });
  Object.assign(game.becmi.specialEffects, {
    table: specialEffectsTable,
    lookup: specialEffectsFor,
    card: (actor, input, options) => showSpecialEffectsCard(actor, input, options)
  });
  Object.assign(game.becmi.passage, {
    fare: passageFare,
    card: (actor, input, options) => showPassageCard(actor, input, options)
  });

  return {
    mastery: game.becmi.mastery,
    specialEffects: game.becmi.specialEffects,
    passage: game.becmi.passage
  };
}
