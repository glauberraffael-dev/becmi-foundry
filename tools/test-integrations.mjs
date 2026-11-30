/**
 * Foundry-independent smoke test for the compendium-to-sheet integrations.
 *
 * Usage: node tools/test-integrations.mjs
 */
function getProperty(object, path) {
  return String(path).split(".").reduce((value, key) => value?.[key], object);
}

function setProperty(object, path, value) {
  const keys = String(path).split(".");
  let target = object;
  for (let i = 0; i < keys.length - 1; i++) {
    target[keys[i]] ??= {};
    target = target[keys[i]];
  }
  target[keys.at(-1)] = value;
}

globalThis.foundry = { utils: { getProperty } };

const {
  xpForLevel,
  spellListsForClass,
  dedupeActorClasses,
  applyClassToActor,
  applyDruidFeatureToActor,
  advanceActorLevels,
  autoLevelFromXp,
  promptLevelUpHitPoints,
  importSpellToActor,
  registerIntegrations,
  repairDerivedSaves,
  repairMonsterHitPoints,
  repairMonsterSaveAs,
  repairSpellFormulas,
  spellFormulaFor,
  spellItemData,
  syncGrimoireFromImportedSpell
} = await import("../scripts/integrations.mjs");

const xpTable = { 1: 2, 2: 2500, 3: 5000, 36: 4350000 };
const magicUser = { name: "Magic-User", maxLevel: 36, xpTable };

if (xpForLevel(magicUser, 2) !== 2500) throw new Error("xpForLevel(level 2) failed");
if (xpForLevel(magicUser, 37) !== 4350000) throw new Error("xpForLevel above max failed");
if (spellListsForClass(magicUser)[0] !== "magic-user") throw new Error("Magic-User spell list failed");
if (spellListsForClass({ name: "Elf" })[0] !== "magic-user") throw new Error("Elf spell list failed");
if (spellListsForClass({ name: "Fighter" }).length !== 0) throw new Error("Fighter should have no spells");
if (spellListsForClass({ name: "Druid" }).length !== 0) throw new Error("Druid is not a stand-alone class");
if (spellListsForClass({ name: "Cleric" }).join() !== "cleric") throw new Error("Cleric spell list failed");
if (spellListsForClass({ name: "Cleric" }, { druid: true }).join() !== "cleric,druid") throw new Error("Druid extension failed");

const actor = {
  system: { attributes: { level: 1, xpNext: 0 } },
  flags: {},
  items: [
    { id: "old", type: "class", name: "Magic-User", system: { xpTable } },
    { id: "new", type: "class", name: "Magic-User", system: { xpTable } },
    { id: "spell", type: "spell", name: "Magic Missile", system: {} }
  ],
  async update(changes) {
    for (const [path, value] of Object.entries(changes)) setProperty(this, path, value);
  },
  async deleteEmbeddedDocuments(type, ids) {
    this.items = this.items.filter((item) => !ids.includes(item.id));
  }
};

const removed = await applyClassToActor(actor, actor.items.find((item) => item.id === "old"));
if (removed !== 1) throw new Error("applyClassToActor did not remove the duplicate");
// xpNext is derived by the data model; applying a class must not write it.
if (getProperty(actor, "system.attributes.xpNext") !== 0) throw new Error("applying a class wrote a derived xpNext");
if (getProperty(actor, "flags.becmi.classInfo.name") !== "Magic-User") throw new Error("class snapshot missing");
actor.items.push({ id: "copy", type: "class", name: "Magic-User", system: { xpTable } });
if (await dedupeActorClasses(actor) !== 1) throw new Error("duplicate class was not removed");

const cleric = {
  system: { attributes: { level: 1, class: "Cleric", classKey: "cleric" } },
  flags: {},
  async update(changes) {
    for (const [path, value] of Object.entries(changes)) setProperty(this, path, value);
  }
};
if (await applyDruidFeatureToActor(cleric, { name: "Druid", type: "feature" }) !== 1) {
  throw new Error("Druid feature was not applied");
}
if (getProperty(cleric, "flags.becmi.druid") !== true) throw new Error("Druid flag missing");
if (getProperty(cleric, "system.attributes.classKey") !== "cleric") throw new Error("Druid lost the Cleric class");

const spellbookActor = {
  items: [],
  async createEmbeddedDocuments(type, documents) {
    if (type !== "Item") throw new Error("spells must be created as embedded Items");
    const created = documents.map((data, index) => ({ ...data, id: `new-${index}` }));
    this.items.push(...created);
    return created;
  }
};
const sleepSource = {
  _id: "compendium-id",
  name: "Sleep",
  type: "spell",
  flags: { core: { sourceId: "Compendium.becmi.spells.Item.sleep" } },
  system: { spellLevel: 1, spellLists: ["magic-user"] }
};
const imported = await importSpellToActor(spellbookActor, sleepSource);
if (imported.status !== "imported") throw new Error("spell import did not create an Item");
if (spellbookActor.items[0]._id) throw new Error("imported spell kept its compendium _id");
if (getProperty(spellbookActor.items[0], "flags.becmi.sourceUuid") !== "Compendium.becmi.spells.Item.sleep") {
  throw new Error("imported spell lost its source UUID");
}
if ((await importSpellToActor(spellbookActor, sleepSource)).status !== "duplicate") {
  throw new Error("the same spell was imported twice");
}
const sameName = spellItemData({
  name: "Sleep", type: "spell", system: { spellLevel: 1, spellLists: ["magic-user"] }
});
if ((await importSpellToActor(spellbookActor, sameName)).status !== "duplicate") {
  throw new Error("duplicate spell name was not detected");
}
if (spellFormulaFor("Fireball") !== "@level d6") {
  throw new Error("Fireball must resolve its per-level dice formula");
}
const fireballData = spellItemData({ name: "Fireball", type: "spell", system: { spellLevel: 3 } });
if (fireballData.system.rollFormula !== "@level d6") {
  throw new Error("spellItemData must fill a missing dice formula");
}
const legacySpellActor = {
  items: [{ id: "fire", name: "Fireball", type: "spell", system: { spellLevel: 3 } }],
  async updateEmbeddedDocuments(type, updates) {
    if (type !== "Item") throw new Error("spell repairs must update embedded Items");
    for (const update of updates) {
      this.items.find((item) => item.id === update._id).system.rollFormula = update["system.rollFormula"];
    }
    return updates;
  }
};
if ((await repairSpellFormulas(legacySpellActor)) !== 1
  || legacySpellActor.items[0].system.rollFormula !== "@level d6") {
  throw new Error("legacy owned spells must receive their dice formula on ready");
}

const leveling = {
  name: "Test Adventurer",
  system: {
    abilities: { con: { value: 14 } },
    attributes: { level: 1, xp: 5000, xpNext: 2000, hp: { value: 8, max: 8 } }
  },
  flags: { becmi: { classInfo: { name: "Fighter", key: "fighter", maxLevel: 36, xpTable } } },
  items: [],
  async update(changes) {
    for (const [path, value] of Object.entries(changes)) setProperty(this, path, value);
  }
};
const gained = await autoLevelFromXp(leveling, { announce: false });
if (gained !== 2) throw new Error(`autoLevelFromXp should gain 2 levels, got ${gained}`);
if (getProperty(leveling, "system.attributes.level") !== 3) throw new Error("level was not advanced");
if (getProperty(leveling, "system.attributes.hp.max") <= 8) throw new Error("HP was not added on level up");
if (getProperty(leveling, "system.attributes.xpNext") !== 2000) {
  throw new Error("leveling wrote a derived xpNext instead of letting the data model compute it");
}
if (await autoLevelFromXp(leveling, { announce: false }) !== 0) throw new Error("level up repeated without new XP");
leveling.system.attributes.xp = 8000;
if (await autoLevelFromXp(leveling, { announce: false }) !== 1) throw new Error("new XP did not advance the level");
if (await advanceActorLevels(leveling, { targetLevel: 2, announce: false }) !== 0) {
  throw new Error("manual level downgrade must be ignored");
}

// Every level-up asks how HP should be rolled, and both choices are honoured.
function levelUpActor() {
  return {
    name: "HP Choice",
    system: {
      abilities: { con: { value: 14 } },
      attributes: { level: 1, xp: 0, hd: "d8", hp: { value: 8, max: 8 } }
    },
    flags: { becmi: { classInfo: { name: "Fighter", key: "fighter", maxLevel: 36, xpTable } } },
    items: [],
    async update(changes) {
      for (const [path, value] of Object.entries(changes)) setProperty(this, path, value);
    }
  };
}

const dialogConfigs = [];
globalThis.foundry.applications ??= { api: {} };
const originalDialog = globalThis.foundry.applications.api.DialogV2;
globalThis.foundry.applications.api.DialogV2 = {
  async wait(config) {
    dialogConfigs.push(config);
    const button = config.buttons[0];
    // Mirror DialogV2._onSubmit: a null callback falls back to the action.
    return (await button.callback()) ?? button.action;
  }
};
const singleRoll = levelUpActor();
if (await advanceActorLevels(singleRoll, {
  targetLevel: 3, announce: false, prompt: true, rng: () => 0
}) !== 2) {
  throw new Error("prompted level-up did not advance two levels");
}
if (getProperty(singleRoll, "system.attributes.hp.max") !== 12
  || getProperty(singleRoll, "system.attributes.hp.value") !== 12) {
  throw new Error("rolling only the new Hit Dice must add 2 HP per level (d8=1, CON +1)");
}
if (dialogConfigs.length !== 1 || dialogConfigs[0].buttons.map((button) => button.action).join() !== "level,reroll,cancel") {
  throw new Error("the level-up dialog must offer both HP methods and decide later");
}
if (!dialogConfigs[0].content.includes("BECMI.levelUp.rerollAll")) {
  throw new Error("the level-up dialog does not explain the reroll-all choice");
}
if (dialogConfigs[0].buttons.at(-1).callback() !== "cancel") {
  throw new Error("the decide-later button must resolve as cancel before the DialogV2 action fallback");
}

const rerollLow = levelUpActor();
if (await advanceActorLevels(rerollLow, {
  targetLevel: 2, announce: false, hpMode: "reroll", rng: () => 0
}) !== 1) {
  throw new Error("reroll-all level-up did not advance");
}
if (getProperty(rerollLow, "system.attributes.hp.max") !== 8
  || getProperty(rerollLow, "system.attributes.hp.value") !== 8) {
  throw new Error("a lower reroll must preserve the current HP maximum");
}

const rerollHigh = levelUpActor();
await advanceActorLevels(rerollHigh, { targetLevel: 2, announce: false, hpMode: "reroll", rng: () => 0.99 });
if (getProperty(rerollHigh, "system.attributes.hp.max") !== 18
  || getProperty(rerollHigh, "system.attributes.hp.value") !== 18) {
  throw new Error("a higher reroll must raise both max and current HP by the increase");
}

const postponed = levelUpActor();
globalThis.foundry.applications.api.DialogV2 = {
  async wait(config) {
    const button = config.buttons.at(-1);
    return (await button.callback()) ?? button.action;
  }
};
if (await advanceActorLevels(postponed, { targetLevel: 2, announce: false, prompt: true }) !== 0
  || getProperty(postponed, "system.attributes.level") !== 1
  || getProperty(postponed, "system.attributes.hp.max") !== 8) {
  throw new Error("deciding later must leave the Actor untouched");
}
const closeOnly = levelUpActor();
globalThis.foundry.applications.api.DialogV2 = { async wait() { return undefined; } };
if (await advanceActorLevels(closeOnly, { targetLevel: 2, announce: false, prompt: true }) !== 0
  || getProperty(closeOnly, "system.attributes.level") !== 1) {
  throw new Error("closing the level-up dialog must postpone the advancement");
}
if (typeof originalDialog?.wait !== "function") {
  // The smoke test started without a dialog; restore that offline baseline.
  delete globalThis.foundry.applications.api.DialogV2;
}
const directPrompt = await promptLevelUpHitPoints(levelUpActor(), { from: 1, to: 2 });
if (directPrompt !== "level") throw new Error("prompt fallback must roll the new level without DialogV2");

const grimoireActor = {
  system: { spellbook: { grimoire: "" } },
  async update(changes) {
    for (const [path, value] of Object.entries(changes)) setProperty(this, path, value);
  }
};
if (await syncGrimoireFromImportedSpell(grimoireActor, sleepSource) !== true) {
  throw new Error("imported spell was not added to the RC grimoire");
}
if (!getProperty(grimoireActor, "system.spellbook.grimoire").includes("m1-sono")) {
  throw new Error("Sleep did not resolve to the Portuguese RC key");
}
if (await syncGrimoireFromImportedSpell(grimoireActor, sleepSource) !== false) {
  throw new Error("grimoire key was duplicated");
}

const staleMonster = {
  system: { hd: "3 + 1", hp: 31, attributes: { hp: { value: 31, max: 31 } } },
  async update(changes) {
    for (const [path, value] of Object.entries(changes)) setProperty(this, path, value);
  }
};
if (await repairMonsterHitPoints(staleMonster) !== 1) throw new Error("OCR monster HP was not repaired");
if (getProperty(staleMonster, "system.hp") !== 15) throw new Error("3+1 HD should average 15 HP");
const rolledMonster = {
  system: { hd: "3 + 1", hp: 14, attributes: { hp: { value: 14, max: 14 } } },
  async update() { throw new Error("a rolled monster HP must not be overwritten"); }
};
if (await repairMonsterHitPoints(rolledMonster) !== 0) throw new Error("a rolled monster HP was changed");

// The 0.1.49 sheet submitted Save As twice, joining the Main and Saves values.
const duplicatedMonster = {
  type: "monster",
  system: { hd: "1", saveAs: "F1,,,,,,M10", saveCategory: "magic-user", saveLevel: 10 },
  flags: {},
  async update(changes, options) {
    if (options?.becmiDerivedRepair !== true) throw new Error("Save As repair must bypass derived-field stripping");
    for (const [path, value] of Object.entries(changes)) setProperty(this, path, value);
  }
};
if (await repairMonsterSaveAs(duplicatedMonster) !== 1
  || getProperty(duplicatedMonster, "system.saveAs") !== "M10"
  || getProperty(duplicatedMonster, "system.saveCategory") !== "magic-user"
  || getProperty(duplicatedMonster, "system.saveLevel") !== 10
  || getProperty(duplicatedMonster, "flags.becmi.saveAsRepaired") !== true
  || getProperty(duplicatedMonster, "flags.becmi.saveAsCommasRemoved") !== true) {
  throw new Error("joined Save As values were not repaired or editable overrides were lost");
}
if (await repairMonsterSaveAs(duplicatedMonster) !== 0) {
  throw new Error("Save As repair was not idempotent");
}
const ocrMonster = {
  type: "monster",
  system: { hd: "1", saveAs: "F1,,,,," },
  flags: {},
  async update(changes) {
    for (const [path, value] of Object.entries(changes)) setProperty(this, path, value);
  }
};
if (await repairMonsterSaveAs(ocrMonster) !== 1 || ocrMonster.system.saveAs !== "F1") {
  throw new Error("OCR comma noise in Save As was not removed");
}
const legacyRepairedMonster = {
  type: "monster",
  system: { hd: "1", saveAs: "F1,,,,," },
  flags: { becmi: { saveAsRepaired: true } },
  async update(changes) {
    for (const [path, value] of Object.entries(changes)) setProperty(this, path, value);
  }
};
if (await repairMonsterSaveAs(legacyRepairedMonster) !== 1
  || legacyRepairedMonster.system.saveAs !== "F1") {
  throw new Error("commas survived on an actor repaired by an older version");
}
const overrideMonster = {
  type: "monster",
  system: { hd: "9", saveAs: "F7", saveCategory: "cleric", saveLevel: 5 },
  flags: {},
  async update(changes) {
    for (const [path, value] of Object.entries(changes)) setProperty(this, path, value);
  }
};
if (await repairMonsterSaveAs(overrideMonster) !== 0
  || overrideMonster.system.saveAs !== "F7"
  || overrideMonster.system.saveCategory !== "cleric"
  || overrideMonster.system.saveLevel !== 5) {
  throw new Error("editable Save Category/Level overrides were cleared");
}

// Stale manual save numbers from older actors are cleared once; the flag makes
// the repair idempotent and ActiveEffect documents are left untouched.
const staleSaves = {
  system: {
    saveCategory: "magic-user",
    saveLevel: 10,
    saveDetail: {
      deathRay: { base: 2, auto: 9, mod: 4, item: 8, target: 1 },
      magicWand: { base: 10, auto: 0, mod: 0, item: 0, target: 10 },
      paralysis: { base: 10, auto: 0, mod: 0, item: 0, target: 10 },
      breath: { base: 10, auto: 0, mod: 0, item: 0, target: 10 },
      spells: { base: 10, auto: 0, mod: 0, item: 0, target: 10 }
    },
    saves: { deathRay: 3, magicWand: 10, paralysis: 10, breath: 10, spells: 10 }
  },
  flags: {},
  async update(changes) {
    for (const [path, value] of Object.entries(changes)) setProperty(this, path, value);
  }
};
if (await repairDerivedSaves(staleSaves) === 0) throw new Error("stale save values were not repaired");
if (getProperty(staleSaves, "system.saveDetail.deathRay.base") !== 10
  || getProperty(staleSaves, "system.saveDetail.deathRay.mod") !== 0
  || getProperty(staleSaves, "system.saves.deathRay") !== 10
  || getProperty(staleSaves, "flags.becmi.derivedSavesRepaired") !== true) {
  throw new Error("save repair did not restore derived defaults");
}
if (staleSaves.system.saveCategory !== "magic-user" || staleSaves.system.saveLevel !== 10) {
  throw new Error("save repair cleared editable monster save controls");
}
if (await repairDerivedSaves(staleSaves) !== 0) throw new Error("save repair was not idempotent");

// Hooks bind the shared HP path to the token and forbid every derived write.
const hooks = new Map();
globalThis.Hooks = {
  on(name, fn) { hooks.set(name, fn); },
  once(name, fn) { hooks.set(name, fn); }
};
globalThis.game = { userId: "gm", actors: [] };
registerIntegrations();
const creation = { type: "monster", prototypeToken: {} };
hooks.get("preCreateActor")(creation, creation, {}, "gm");
if (getProperty(creation, "prototypeToken.bar1.attribute") !== "attributes.hp.value") {
  throw new Error("new actors do not bind their token bar to current HP");
}
const flat = {
  "system.attributes.level": 2,
  "system.attributes.xpNext": 9999,
  "system.saveCategory": "cleric",
  "system.saveLevel": 5,
  "system.saveDetail.deathRay.base": 2,
  "system.saveDetail.deathRay.mod": 8,
  "system.saves.deathRay": 3
};
hooks.get("preUpdateActor")({}, flat);
if ("system.attributes.xpNext" in flat) throw new Error("a flat xpNext write was not stripped");
if ("system.saveDetail.deathRay.base" in flat || "system.saveDetail.deathRay.mod" in flat
  || "system.saves.deathRay" in flat) {
  throw new Error("a flat derived save write was not stripped");
}
if (flat["system.saveCategory"] !== "cleric" || flat["system.saveLevel"] !== 5) {
  throw new Error("editable monster save controls were stripped from a flat update");
}
const nested = {
  system: {
    attributes: { level: 2, xpNext: 9999 },
    saveCategory: "elf",
    saveLevel: 12,
    saveDetail: { deathRay: { base: 2, mod: 8 } },
    saves: { deathRay: 3 }
  }
};
hooks.get("preUpdateActor")({}, nested);
if (getProperty(nested, "system.attributes.xpNext") !== undefined) {
  throw new Error("a nested xpNext write was not stripped");
}
if (getProperty(nested, "system.saveDetail.deathRay.base") !== undefined
  || getProperty(nested, "system.saveDetail.deathRay.mod") !== undefined
  || getProperty(nested, "system.saves.deathRay") !== undefined) {
  throw new Error("a nested derived save write was not stripped");
}
if (getProperty(nested, "system.saveCategory") !== "elf"
  || getProperty(nested, "system.saveLevel") !== 12) {
  throw new Error("editable monster save controls were stripped from a nested update");
}

console.log("Integrations OK (class apply, XP, spell lists, dedupe, druid, spell import, grimoire sync, auto level, monster HP, Save As repair, token HP, derived xpNext and saves).");
