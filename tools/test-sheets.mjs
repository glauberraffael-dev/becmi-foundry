/**
 * Foundry-independent smoke test for sheet drop handling.
 *
 * Usage: node tools/test-sheets.mjs
 */
import { readFile } from "node:fs/promises";

class FakeActorSheet {
  static DEFAULT_OPTIONS = { actions: { editImage: () => "edited" } };

  constructor() {
    this.superDrops = [];
    this.superItems = [];
    this.editable = true;
    this.actor = { id: "actor" };
  }

  get isEditable() { return this.editable; }

  async _onDrop(event) {
    this.superDrops.push(event);
    return "super-drop";
  }

  async _onDropItem(event, item) {
    this.superItems.push(item);
    return item;
  }

  async render() {}
}

let dragPayload = {};
const pickerCalls = [];
globalThis.foundry = {
  applications: {
    api: { HandlebarsApplicationMixin: (Base) => Base },
    sheets: { ActorSheetV2: FakeActorSheet, ItemSheetV2: class {} },
    apps: { FilePicker: class {
      constructor(options) { this.options = options; }
      async render() { pickerCalls.push(this.options); return this; }
    } },
    ux: { TextEditor: { implementation: { getDragEventData: () => dragPayload } } }
  },
  utils: {
    mergeObject: (base, extra) => ({
      ...base,
      ...extra,
      actions: { ...(base.actions ?? {}), ...(extra.actions ?? {}) }
    }),
    deepClone: (value) => structuredClone(value),
    getProperty: (object, path) => path.split(".").reduce((value, part) => value?.[part], object),
    setProperty: (object, path, value) => {
      const parts = path.split(".");
      const last = parts.pop();
      const target = parts.reduce((node, part) => (node[part] ??= {}), object);
      target[last] = value;
    },
    deleteProperty: (object, path) => {
      const parts = path.split(".");
      const last = parts.pop();
      const target = parts.reduce((node, part) => node?.[part], object);
      if (target) delete target[last];
    },
    escapeHTML: (value) => String(value).replace(/[&<>"]/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"
    })[c])
  }
};
globalThis.game = { i18n: { localize: (key) => key, format: (key) => key }, userId: "gm" };
globalThis.ui = { notifications: { warn() {}, info() {} } };

const { BECMIActorSheet } = await import("../scripts/sheets/actor-sheet.mjs");
if (typeof BECMIActorSheet.DEFAULT_OPTIONS.actions.editImage !== "function") {
  throw new Error("the editImage action was dropped from actor sheet options");
}
const imageActor = {
  img: "icons/old.png",
  updates: [],
  async update(data) { this.updates.push(data); }
};
const imageSheet = new BECMIActorSheet({});
imageSheet.document = imageActor;
imageSheet.editMode = true;
await BECMIActorSheet.DEFAULT_OPTIONS.actions.editImage.call(imageSheet, {}, { dataset: { edit: "img" } });
if (pickerCalls.length !== 1 || pickerCalls[0].current !== "icons/old.png") {
  throw new Error("portrait editing did not open a FilePicker on the current image");
}
await pickerCalls[0].callback("icons/new.png");
if (imageActor.updates[0]?.img !== "icons/new.png") {
  throw new Error("the FilePicker callback did not save the selected image");
}
const sheet = new BECMIActorSheet({});
sheet.editMode = true; // drops are edit actions; use mode is tested below
const event = {};
const classItem = { documentName: "Item", type: "class", name: "Magic-User" };

// Non-spell items must reach the standard ActorSheetV2 creation path.
const classResult = await sheet._onDropItem(event, classItem);
if (classResult !== classItem || sheet.superItems[0] !== classItem) {
  throw new Error("class items are no longer delegated to ActorSheetV2");
}

// Owned items are reordering and must also use the standard handler.
const owned = { documentName: "Item", type: "weapon", parent: sheet.actor };
await sheet._onDropItem(event, owned);
if (sheet.superItems[1] !== owned) throw new Error("owned items are not delegated");

// Payloads without a document must not raise an unhandled fromDropData error.
dragPayload = {};
if (await sheet._onDrop(event) !== null || sheet.superDrops.length !== 0) {
  throw new Error("undocumented drag payload was forwarded to ActorSheetV2");
}

// Valid document payloads still use the inherited handler.
dragPayload = { uuid: "Compendium.becmi.classes.Item.magicuser", type: "Item" };
if (await sheet._onDrop(event) !== "super-drop" || sheet.superDrops.length !== 1) {
  throw new Error("document drag payload was not forwarded to ActorSheetV2");
}

// Use mode must not submit actor changes through edit actions.
const actions = BECMIActorSheet.DEFAULT_OPTIONS.actions;
sheet.editMode = false;
sheet.actor = {
  async update() { throw new Error("read-only sheet tried to update the actor"); }
};
if (sheet.editMode) throw new Error("sheets must open in use mode");
await actions.levelUp.call(sheet);
await actions.memorizeSpell.call(sheet, {}, { dataset: { itemId: "spell" } });
await actions.setClass.call(sheet, {}, { dataset: { classKey: "fighter" } });
await actions.toggleEditMode.call(sheet);
if (!sheet.editMode) throw new Error("edit mode toggle did not enable editing");
await actions.toggleEditMode.call(sheet);
if (sheet.editMode) throw new Error("edit mode toggle did not return to use mode");

// Use mode still accepts the live HP tracker, but no other actor edit.
const updates = [];
sheet.editable = true;
sheet.actor = {
  async update(changes) { updates.push(changes); }
};
const submit = BECMIActorSheet.DEFAULT_OPTIONS.form.handler;
await submit.call(sheet, {}, {}, {
  object: {
    "system.attributes.hp.value": "7",
    "system.attributes.hp.max": "12",
    "system.attributes.xp": "5000",
    "system.attributes.xpNext": "9999",
    "system.saveDetail.deathRay.base": "2",
    "system.saveDetail.deathRay.auto": "9",
    "system.saveDetail.deathRay.mod": "8",
    "system.saves.deathRay": "3",
    "system.generalSkills.rows.tracking.trained": "true"
  }
});
if (updates.length !== 1 || Object.keys(updates[0]).join() !== "system.attributes.hp.value"
  || updates[0]["system.attributes.hp.value"] !== 7) {
  throw new Error(`use mode must only track current HP, got ${JSON.stringify(updates)}`);
}

// Switching class stores the RC snapshot, never a writable xpNext threshold.
updates.length = 0;
sheet.editMode = true;
await actions.setClass.call(sheet, {}, { dataset: { classKey: "fighter" } });
const classUpdate = updates[0] ?? {};
if ("system.attributes.xpNext" in classUpdate) {
  throw new Error("class selection wrote the derived xpNext field");
}
if (classUpdate["flags.becmi.classInfo"]?.key !== "fighter") {
  throw new Error("class selection did not store the RC class snapshot");
}

// The selector is a real form field, so submitting it must expand the snapshot.
updates.length = 0;
sheet.editMode = true;
sheet.actor = {
  system: { attributes: { level: 1 } },
  async update(changes) { updates.push(changes); }
};
await submit.call(sheet, {}, {}, {
  object: {
    "system.attributes.classKey": "magic-user",
    "system.attributes.xpNext": "9999",
    "system.saveDetail.deathRay.base": "2",
    "system.saves.deathRay": "3"
  }
});
const formClassUpdate = updates[0] ?? {};
if (formClassUpdate["system.attributes.classKey"] !== "magic-user"
  || formClassUpdate["system.attributes.class"] !== "Magic-User"
  || formClassUpdate["flags.becmi.classInfo"]?.key !== "magic-user"
  || "system.attributes.xpNext" in formClassUpdate
  || "system.saveDetail.deathRay.base" in formClassUpdate
  || "system.saves.deathRay" in formClassUpdate) {
  throw new Error(`class field submit did not apply the RC snapshot: ${JSON.stringify(updates)}`);
}

// Monster Save As, Save Category and Save Level are editable on the Main tab;
// the five derived targets stay read-only in the form payload.
updates.length = 0;
sheet.editMode = true;
sheet.actor = {
  type: "monster",
  system: { attributes: { level: 1 } },
  async update(changes) { updates.push(changes); }
};
await submit.call(sheet, {}, {}, {
  object: {
    "system.saveAs": "M10,,,,,",
    "system.saveCategory": "fighter",
    "system.saveLevel": 7,
    "system.saveDetail.deathRay.base": "2",
    "system.saves.deathRay": "3"
  }
});
const monsterSaveUpdate = updates[0] ?? {};
if (monsterSaveUpdate["system.saveAs"] !== "M10"
  || monsterSaveUpdate["system.saveCategory"] !== "fighter"
  || monsterSaveUpdate["system.saveLevel"] !== 7
  || "system.saveDetail.deathRay.base" in monsterSaveUpdate
  || "system.saves.deathRay" in monsterSaveUpdate) {
  throw new Error(`monster Save As overrides did not survive submit: ${JSON.stringify(updates)}`);
}

// A manual level edit rolls HP once, then ignores the stale HP fields that the
// form still carries; otherwise the rolled maximum is immediately overwritten.
const { classInfoFromRC } = await import("../scripts/integrations.mjs");
updates.length = 0;
sheet.editMode = true;
sheet.actor = {
  system: {
    attributes: { level: 1, hp: { value: 4, max: 4 } },
    abilities: { con: { value: 10 } }
  },
  flags: { becmi: { classInfo: classInfoFromRC("Fighter") } },
  async update(changes) { updates.push(changes); }
};
await submit.call(sheet, {}, {}, {
  object: {
    "system.attributes.level": "2",
    "system.attributes.hp.value": "4",
    "system.attributes.hp.max": "4",
    "system.attributes.xp": "2000"
  }
});
if (updates.length !== 2) {
  throw new Error(`manual level edit produced ${updates.length} updates: ${JSON.stringify(updates)}`);
}
const [levelUpdate, otherUpdate] = updates;
if (levelUpdate["system.attributes.level"] !== 2
  || !(levelUpdate["system.attributes.hp"]?.max > 4)
  || Number(otherUpdate["system.attributes.xp"]) !== 2000
  || "system.attributes.hp.value" in otherUpdate
  || "system.attributes.hp.max" in otherUpdate) {
  throw new Error(`manual level edit did not roll HP canonically: ${JSON.stringify(updates)}`);
}

// Monster sheets expose one button per save and a named pair per attack row.
const body = await readFile(new URL("../templates/actor/body.hbs", import.meta.url), "utf8");
const header = await readFile(new URL("../templates/actor/header.hbs", import.meta.url), "utf8");
const css = await readFile(new URL("../styles/becmi.css", import.meta.url), "utf8");
if (!body.includes('data-action="rollSave" data-save="{{save.key}}"')
  || !body.includes('data-action="monsterAttack" data-attack-index="{{attack.index}}"')
  || !body.includes('data-action="monsterAttackOnly" data-attack-index="{{attack.index}}"')
  || !body.includes('data-action="monsterDamage" data-attack-index="{{attack.index}}"')
  || !body.includes('data-action="rollInitiative"')
  || !body.includes('data-action="rollMonsterHp"')
  || !body.includes("{{#if monsterSpellcaster}}")
  || !body.includes('name="system.spellcasting"')
  || !body.includes('data-tab="equipment"')) {
  throw new Error("monster save, HP, initiative, weapon or spell buttons are missing from the sheet template");
}
// The old Saves tab was folded into Main: Save As stays unique, while Save
// Category/Level and the detailed save table are available beside it.
const saveAsFields = body.match(/name="system\.saveAs"/g) ?? [];
if (saveAsFields.length !== 1) {
  throw new Error("Save As must appear exactly once on the monster sheet");
}
const monsterSaveMainAt = body.indexOf("MONSTER MAIN");
const saveAsAt = body.indexOf('name="system.saveAs"', monsterSaveMainAt);
const saveCategoryAt = body.indexOf('name="system.saveCategory"', monsterSaveMainAt);
const saveLevelAt = body.indexOf('name="system.saveLevel"', monsterSaveMainAt);
const monsterSavesAt = body.indexOf('data-saves', monsterSaveMainAt);
if (monsterSaveMainAt < 0 || saveAsAt < 0 || saveCategoryAt < 0 || saveLevelAt < 0
  || monsterSavesAt < 0 || saveAsAt > monsterSavesAt || saveCategoryAt > monsterSavesAt
  || saveLevelAt > monsterSavesAt) {
  throw new Error("Save As, Save Category, Save Level and saves must be inside the monster Main tab");
}
if (body.includes('data-tab="saves"') || body.includes('data-monster-saves')) {
  throw new Error("the obsolete monster Saves tab must not return");
}
for (const marker of [
  'name="system.saveCategory"', 'name="system.saveLevel"',
  'class="becmi-select-button"', 'class="becmi-field-pair"',
  "BECMI.sheet.useSaveAs", "BECMI.labels.saveAsHint", "BECMI.sheet.saveSourceHint",
  "BECMI.labels.saveBase",
  "BECMI.labels.saveAuto", "BECMI.labels.saveMod",
  "BECMI.labels.itemBonus", "BECMI.labels.saveTarget"
]) {
  if (!body.includes(marker)) throw new Error(`migrated Saves UI is missing ${marker}`);
}
if (!body.includes("BECMI.sheet.monsterSaveDerivationHint")) {
  throw new Error("the monster Save As derivation hint must remain on the sheet");
}
if (typeof actions.rollAllSaves !== "function") {
  throw new Error("roll-all-saves action is not registered");
}
if (!body.includes('data-action="rollAllSaves"')) {
  throw new Error("roll-all-saves button is missing from the sheet template");
}
if (typeof actions.openWizard !== "function") throw new Error("creation wizard action is not registered");
if (!body.includes('data-action="openWizard"')) throw new Error("creation wizard button is missing from the sheet");
for (const marker of [
  'data-tab="creation"', 'becmi-creation-panel', 'data-action="createCharacter"',
  'data-action="levelUp"', "BECMI.sheet.creationHint"
]) {
  if (!body.includes(marker)) throw new Error(`creation tab is missing ${marker}`);
}

// Playtest feedback: encounter, travel, treasure and crafting generators now
// belong to a future module, not to the actor sheet. Keep the rule modules and
// compendia, but reject any attempt to bring their UI back.
for (const action of ["encounterCheck", "surpriseCheck", "encounterDistance", "wanderingDistance",
  "reactionCheck", "resetReaction", "evasionCheck", "pursuitRound", "rollEncounterTable",
  "travelDay", "lostCheck", "forageCheck", "seaWeather", "swimCheck",
  "rollTreasure", "rollMagicItem", "rollGemValue", "rollJewelryValue", "rollCrafting"]) {
  if (actions[action]) throw new Error(`generator action ${action} is still registered`);
}
for (const marker of [
  'data-tab="encounter"', 'data-encounter-input=', 'data-tab="travel"',
  'data-travel-input=', 'data-tab="treasure"', 'data-treasure-input=',
  'data-crafting-input=', 'data-action="rollCrafting"'
]) {
  if (body.includes(marker)) throw new Error(`generator UI marker ${marker} is still on the sheet`);
}

// The Main tab is portrait -> attributes -> saves in at most two columns, and
// name level lives with the class features instead of the header.
const portraitAt = body.indexOf("data-portrait");
const attributesAt = body.indexOf("BECMI.sheet.attributes");
const savesAt = body.indexOf("data-saves");
const featuresAt = body.indexOf('data-tab="features"');
const nameLevelAt = body.indexOf("data-name-level");
if (!(portraitAt >= 0 && portraitAt < attributesAt && attributesAt < savesAt
  && featuresAt >= 0 && featuresAt < nameLevelAt)) {
  throw new Error("Main tab must show portrait, attributes and saves; name level belongs to class features");
}
if (!body.includes('data-action="editImage"') || header.includes('data-action="editImage"')
  || header.includes("data-name-level-title")) {
  throw new Error("portrait editing must live in the Main tab and name level must leave the header");
}
if (/name="system\.saveDetail\./.test(body) || /name="system\.saves\./.test(body)
  || !body.includes("BECMI.sheet.saveDerivationHint")) {
  throw new Error("save targets must be read-only and explain how they are derived");
}
const scrollableSelectors = BECMIActorSheet.PARTS.body.scrollable ?? [];
for (const selector of [".becmi-tab-panel.is-active", ".becmi-scroll-y", ".becmi-sidebar"]) {
  if (!scrollableSelectors.includes(selector)) {
    throw new Error(`the body part must persist scroll position for ${selector}`);
  }
}
for (const marker of [
  ".becmi.sheet .window-content {", ".becmi.sheet .becmi-body {",
  ".becmi.sheet .becmi-tab-panel.is-active {", "overflow-y: auto",
  ".becmi-sidebar {", "max-height: none"
]) {
  if (!css.includes(marker)) throw new Error(`sheet CSS is missing the scroll chain marker ${marker}`);
}
if (!css.includes("width: 640px") || !css.includes("grid-template-columns: repeat(2, minmax(0, 1fr))")) {
  throw new Error("Main tab must use a 640px portrait and no more than two columns");
}
// Monsters can replace the placeholder artwork, and every actor has a BECMI
// conditions/effects tab backed by native ActiveEffect documents. The shared
// panel must be rendered in both the character and the monster branch.
const monsterMainAt = body.indexOf("MONSTER MAIN");
const monsterPortraitAt = body.indexOf("becmi-monster-portrait", monsterMainAt);
const effectsInclude = '{{> "systems/becmi/templates/actor/parts/effects.hbs"}}';
const effectsAt = body.indexOf(effectsInclude);
const monsterEffectsAt = body.indexOf(effectsInclude, monsterMainAt);
const effectsPartial = await readFile(new URL("../templates/actor/parts/effects.hbs", import.meta.url), "utf8");
const bootstrap = await readFile(new URL("../scripts/becmi.mjs", import.meta.url), "utf8");
if (monsterPortraitAt < monsterMainAt || effectsAt < 0 || monsterEffectsAt < 0
  || !effectsPartial.includes('data-tab="effects"')
  || !effectsPartial.includes('data-action="toggleCondition" data-condition="{{condition.key}}"')
  || !effectsPartial.includes('data-action="removeEffect" data-effect-id="{{effect.id}}"')
  || !effectsPartial.includes('data-action="addEffect"')
  || !bootstrap.includes('"systems/becmi/templates/actor/parts/effects.hbs"')
  || !bootstrap.includes('"systems/becmi/templates/actor/parts/equipment.hbs"')) {
  throw new Error("monster artwork editing, the effects tab, or its template preload is missing");
}
const equipmentPartial = await readFile(new URL("../templates/actor/parts/equipment.hbs", import.meta.url), "utf8");
if (!equipmentPartial.includes('data-action="itemAttack"')
  || !equipmentPartial.includes('data-action="itemAttackOnly"')
  || !equipmentPartial.includes('data-action="itemDamage"')
  || !equipmentPartial.includes("BECMI.rolls.attackAndDamage")
  || !equipmentPartial.includes('data-action="itemDelete" data-item-id="{{item.id}}" {{#unless ../../editable}}disabled{{/unless}}')) {
  throw new Error("equipment partial must expose attacks and an edit-mode item delete button");
}
const rolled = [];
sheet.actor = {
  async rollSave(key) { rolled.push(["save", key]); },
  async rollAllSaves() { rolled.push(["allSaves"]); },
  async rollInitiative() { rolled.push(["initiative"]); },
  async rollMonsterHitPoints() { rolled.push(["monsterHp"]); },
  async rollMonsterAttack(index, options) {
    rolled.push(["attack", index, options?.targetAC, options?.mode]);
  },
  async rollMonsterDamage(index) { rolled.push(["damage", index]); }
};
await actions.rollSave.call(sheet, {}, { dataset: { save: "breath" } });
await actions.rollAllSaves.call(sheet);
await actions.rollInitiative.call(sheet);
sheet.editMode = false; // rolling HP is an action, available in use mode
await actions.rollMonsterHp.call(sheet);
await actions.monsterAttack.call(sheet, {}, { dataset: { attackIndex: "2" } });
await actions.monsterAttackOnly.call(sheet, {}, { dataset: { attackIndex: "2" } });
await actions.monsterDamage.call(sheet, {}, { dataset: { attackIndex: "2" } });
if (JSON.stringify(rolled) !== JSON.stringify([
  ["save", "breath"], ["allSaves"], ["initiative"], ["monsterHp"],
  ["attack", 2, 9, "both"], ["attack", 2, 9, "attack"], ["damage", 2]
])) {
  throw new Error(`monster roll actions did not reach the actor: ${JSON.stringify(rolled)}`);
}

// Item buttons on the actor sheet use the same combined/separate modes.
const itemRolls = [];
sheet.editable = true;
sheet.editMode = false;
sheet.actor = {
  items: {
    get: () => ({
      type: "spell",
      async rollAttack(options) { itemRolls.push(["attack", options?.mode]); },
      async rollDamage() { itemRolls.push(["damage"]); },
      async rollFormula() { itemRolls.push(["formula"]); },
      async castSpell() { itemRolls.push(["cast"]); }
    })
  }
};
await actions.itemAttack.call(sheet, {}, { dataset: { itemId: "weapon" } });
await actions.itemAttackOnly.call(sheet, {}, { dataset: { itemId: "weapon" } });
await actions.itemDamage.call(sheet, {}, { dataset: { itemId: "weapon" } });
await actions.itemFormula.call(sheet, {}, { dataset: { itemId: "weapon" } });
await actions.itemCast.call(sheet, {}, { dataset: { itemId: "spell" } });
if (JSON.stringify(itemRolls) !== JSON.stringify([
  ["attack", "both"], ["attack", "attack"], ["damage"], ["formula"], ["cast"]
])) {
  throw new Error(`item roll actions did not reach the item: ${JSON.stringify(itemRolls)}`);
}

// Conditions toggle native ActiveEffects in use mode; a second click removes
// the same effect instead of stacking duplicates.
const effectCreates = [];
const effectDeletes = [];
const sheetEffects = [];
sheet.actor = {
  effects: sheetEffects,
  async createEmbeddedDocuments(type, data) {
    effectCreates.push([type, data]);
    const effect = {
      ...data[0],
      id: `effect-${effectCreates.length}`,
      async delete() { effectDeletes.push(this.id); }
    };
    sheetEffects.push(effect);
    return [effect];
  }
};
await actions.toggleCondition.call(sheet, {}, { dataset: { condition: "shielded" } });
if (effectCreates.length !== 1 || effectCreates[0][0] !== "ActiveEffect"
  || effectCreates[0][1][0].flags?.becmi?.condition !== "shielded"
  || !Array.isArray(effectCreates[0][1][0].statuses)) {
  throw new Error("toggleCondition did not create a flagged ActiveEffect");
}
await actions.toggleCondition.call(sheet, {}, { dataset: { condition: "shielded" } });
if (effectDeletes.length !== 1) throw new Error("toggleCondition did not remove the active effect");

// Name-level controls stay in the template and their actions reach the actor
// even in use mode (they are rolls, not edits).
if (!body.includes('name="system.nameLevel.path"')
  || !body.includes("../nameLevelStored.path")
  || !body.includes("../nameLevelStored.specialization")
  || !body.includes("../nameLevelStored.holdingStyle")
  || !body.includes('{{#if (eq nameLevel.requested "avenger")}}')
  || !body.includes('data-action="detectEvil"')
  || !body.includes("{{#each nameLevel.pros as |line|}}")
  || !body.includes("{{#each nameLevel.cons as |line|}}")) {
  throw new Error("name-level persisted selectors, Detect Evil button or pros/cons panel are missing");
}
const nameRolls = [];
sheet.editMode = false;
sheet.turnUndeadLevel = 3;
sheet.nameLevel = { canDetectEvil: true, isAvenger: true };
sheet.actor = {
  async rollTurnUndead(type, options) { nameRolls.push(["undead", type, options?.level, options?.control]); },
  async rollDetectEvil() { nameRolls.push(["detectEvil"]); }
};
await actions.rollTurnUndead.call(sheet, {}, { dataset: { undead: "Skeleton" } });
await actions.detectEvil.call(sheet);
if (JSON.stringify(nameRolls) !== JSON.stringify([
  ["undead", "Skeleton", 3, true], ["detectEvil"]
])) {
  throw new Error(`name-level roll actions did not reach the actor: ${JSON.stringify(nameRolls)}`);
}

// Optional weapon mastery: an always-visible toggle and a usable grade dropdown.
if (!body.includes('data-action="toggleMastery"')
  || !body.includes('name="system.mastery.enabled"')
  || !body.includes("{{grade.name}}")) {
  throw new Error("the optional weapon-mastery toggle or grade dropdown is missing from the sheet");
}
let masteryUpdate = null;
sheet.editable = true;
sheet.editMode = true;
sheet.actor = {
  system: { mastery: { enabled: false } },
  async update(data) { masteryUpdate = data; }
};
await actions.toggleMastery.call(sheet, {}, {});
if (masteryUpdate?.["system.mastery.enabled"] !== true) {
  throw new Error("the mastery toggle did not opt the character in");
}

// General skills are opt-in for every class, stored per skill and rollable in
// use mode like the thief skills.
if (!body.includes('data-action="rollGeneral" data-skill="{{skill.key}}"')
  || !body.includes('name="system.generalSkills.rows.{{skill.key}}.trained"')
  || !body.includes('name="system.generalSkills.rows.{{skill.key}}.modifier"')
  || !body.includes('name="system.generalSkills.rows.{{skill.key}}.note"')
  || !body.includes('name="system.generalSkills.rows.{{skill.key}}.ability"')
  || !body.includes('data-action="toggleGeneral"')
  || !body.includes("{{generalSlots.used}} / {{generalSlots.total}}")) {
  throw new Error("the general-skill tab, fields, toggle or roll button are missing from the sheet");
}
const generalRolls = [];
sheet.editMode = false;
sheet.actor = {
  async rollGeneralSkill(skill) { generalRolls.push(skill); }
};
await actions.rollGeneral.call(sheet, {}, { dataset: { skill: "tracking" } });
if (generalRolls.join() !== "tracking") {
  throw new Error(`general skill roll did not reach the actor: ${JSON.stringify(generalRolls)}`);
}
let generalUpdate = null;
sheet.editMode = true;
sheet.actor = {
  system: { generalSkills: { enabled: false } },
  async update(data) { generalUpdate = data; }
};
await actions.toggleGeneral.call(sheet, {}, {});
if (generalUpdate?.["system.generalSkills.enabled"] !== true) {
  throw new Error("the general-skills toggle did not opt the character in");
}

// Spell slots are consumed once, blocked on recast and restored only by an
// owner-triggered Rest action; Auto AC must disable the manual target field.
if (!body.includes('data-action="toggleTargetAcAuto"')
  || !body.includes('{{#if targetAcAuto}}disabled{{/if}}')
  || !body.includes("{{#if entry.used}}disabled")
  || !body.includes('{{#if canEdit}}<button type="button" class="becmi-roll" data-action="restSpells"')) {
  throw new Error("target AC Auto toggle, spent-slot disable or owner-only Rest button is missing");
}
const { RC, spellKey } = await import("../scripts/rules-rc.mjs");
const slot = spellKey(RC.spells[0]);
const warnings = [];
const slotUpdates = [];
const casts = [];
const chats = [];
globalThis.ui.notifications.warn = (message) => warnings.push(message);
globalThis.ChatMessage = {
  create: async (data) => { chats.push(data); return {}; },
  getSpeaker: () => ({})
};
sheet.editMode = false; // spell tracking is a use-mode action
sheet.editable = true;
sheet.actor = {
  name: "Slot Test",
  system: { spellbook: { used: { [slot]: true } } },
  items: { get: () => ({ type: "spell", castSpell: async () => casts.push("spell") }) },
  async update(changes) { slotUpdates.push(changes); }
};
const castTarget = { dataset: { slot, spellKey: slot, itemId: "spell" } };
await actions.castSpell.call(sheet, {}, castTarget);
if (warnings.length !== 1 || casts.length || slotUpdates.length || chats.length) {
  throw new Error(`a spent slot was recast: ${JSON.stringify({ warnings, casts, slotUpdates, chats })}`);
}
sheet.actor.system.spellbook.used = {};
await actions.castSpell.call(sheet, {}, castTarget);
if (casts.length !== 1 || slotUpdates.length !== 1
  || slotUpdates[0]["system.spellbook.used"]?.[slot] !== true) {
  throw new Error(`a free slot was not consumed: ${JSON.stringify({ casts, slotUpdates })}`);
}
sheet.actor.system.spellbook.used = { [slot]: true };
sheet.editable = false;
slotUpdates.length = 0;
await actions.restSpells.call(sheet);
if (slotUpdates.length || chats.length) throw new Error("a non-owner rested spells");
sheet.editable = true;
await actions.restSpells.call(sheet);
// An empty object is dropped by Foundry's update expansion: Rest must send an
// explicit deletion key for every spent slot.
if (slotUpdates.length !== 1
  || slotUpdates[0]["system.spellbook.used"]?.[`-=${slot}`] !== null
  || chats.length !== 1) {
  throw new Error(`rest did not clear slots and log to chat: ${JSON.stringify({ slotUpdates, chats })}`);
}

// Playtest feedback: the interactive XP calculator is gone. Award math and
// xpNext stay behind the sheet in the data model and update hooks.
for (const action of ["calculateXp", "xpFromHd", "awardXp"]) {
  if (actions[action]) throw new Error(`XP calculator action ${action} is still registered`);
}
if (body.includes('data-tab="xp"') || body.includes("data-xp-input=")
  || body.includes('data-action="calculateXp"') || body.includes('data-action="awardXp"')
  || body.includes('data-action="xpFromHd"')) {
  throw new Error("the XP calculator was not removed from the sheet template");
}
if (!header.includes("data-xp-next") || !header.includes("becmi-derived--readonly")) {
  throw new Error("the derived, read-only xpNext field is missing from the header");
}

console.log("Sheet handling OK (drops, invalid payloads, edit/use mode, HP tracking, class field, derived XP, creation tab, compact saves, two-column Main with 640px portrait, monster rolls, name level in class features, no sheet generators, optional mastery and general skills, spell slots and Auto AC).");
