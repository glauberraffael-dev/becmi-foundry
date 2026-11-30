/**
 * Foundry-independent smoke test for the monster wizard ApplicationV2.
 *
 * Usage: node tools/test-monster-wizard.mjs
 */
import assert from "node:assert/strict";

class FakeApplicationV2 {
  static DEFAULT_OPTIONS = { actions: {} };

  // ApplicationV2 exposes a read-only render state. Shadowing it with wizard
  // data throws in Foundry, so the fake must behave the same way.
  get state() { return { status: "created" }; }

  constructor() {
    this.element = {
      classList: { toggle() {} },
      dataset: {},
      querySelector: () => null,
      querySelectorAll: () => []
    };
  }

  async _prepareContext() { return {}; }
  async _onRender() {}
  async render() { this.renderCount = (this.renderCount ?? 0) + 1; }
  async close() { this.closed = true; }
}

const expandObject = (source) => {
  const result = {};
  for (const [key, value] of Object.entries(source)) {
    const parts = key.split(".");
    let cursor = result;
    for (const part of parts.slice(0, -1)) cursor = cursor[part] ??= {};
    cursor[parts.at(-1)] = value;
  }
  return result;
};
globalThis.foundry = {
  applications: {
    api: {
      ApplicationV2: FakeApplicationV2,
      HandlebarsApplicationMixin: (Base) => Base
    }
  },
  utils: {
    mergeObject: (base, extra) => ({
      ...base,
      ...extra,
      actions: { ...(base.actions ?? {}), ...(extra.actions ?? {}) }
    }),
    expandObject
  }
};
globalThis.game = {
  i18n: { localize: (key) => key, format: (key, data) => `${key}:${JSON.stringify(data ?? {})}` },
  settings: { get: () => false },
  packs: new Map()
};
globalThis.ui = { notifications: { warn() {}, info() {} } };
globalThis.Roll = class {
  constructor(formula) { this.formula = formula; }
  async evaluate() { return { total: 23 }; }
};
globalThis.Actor = { create: async (data) => { globalThis.createdActor = data; return data; } };

const { MonsterWizard } = await import("../scripts/applications/monster-wizard.mjs");

const actions = MonsterWizard.DEFAULT_OPTIONS.actions;
for (const name of [
  "switchMode", "switchStep", "addAsterisk", "removeAsterisk", "rollHp",
  "averageHp", "apply", "cancel"
]) {
  assert.equal(typeof actions[name], "function", `monster wizard action ${name} is not registered`);
}

const actor = {
  name: "Orc",
  items: [],
  flags: { becmi: { asterisks: 1 } },
  system: {
    ac: 6, hd: "4*", hp: 15, morale: 8, intelligence: 6, treasure: "L",
    move: { dungeon: 120, outdoor: 360 }, saveAs: "F4", saveCategory: "", saveLevel: null,
    attacks: "2 claws; bite", damage: "1d4/1d4; 1d8", attackRows: [],
    monsterType: "Humanoid", terrain: "Woodlands", appearing: "2d6",
    alignment: "Chaotic", xpValue: 125, source: "Rules Cyclopedia", page: 200,
    special: "", description: "", notes: ""
  },
  updates: [],
  async update(data) { this.updates.push(data); }
};

const wizard = new MonsterWizard(actor);
const context = await wizard._prepareContext({});
assert.equal(context.modes.length, 2);
assert.equal(context.steps.length, 5);
assert.equal(context.steps[1].key, "hitDice");
assert.equal(context.activeStep, "identity");
assert.equal(context.asteriskMarks, "*");
assert.equal(context.applyLabel, "BECMI.monsterWizard.apply");

await actions.switchMode.call(wizard, {}, { dataset: { mode: "construct" } });
assert.equal(wizard.activeMode, "construct");
assert.equal(wizard.activeStep, "identity");
const constructContext = await wizard._prepareContext({});
assert.equal(constructContext.steps[1].key, "construct");
assert.equal(constructContext.constructChanceText, "67%");

await actions.switchStep.call(wizard, {}, { dataset: { step: "bogus" } });
assert.equal(wizard.activeStep, "identity");
await actions.switchMode.call(wizard, {}, { dataset: { mode: "bogus" } });
assert.equal(wizard.activeMode, "stats");
assert.equal(wizard.activeStep, "identity");

await actions.addAsterisk.call(wizard, {}, { dataset: { delta: "1" } });
assert.equal(wizard.wizardState.asterisks, 2);
await actions.removeAsterisk.call(wizard, {}, { dataset: { delta: "-1" } });
assert.equal(wizard.wizardState.asterisks, 1);

wizard.wizardState.hpMode = "rolled";
await actions.rollHp.call(wizard, {}, {});
assert.equal(wizard.wizardState.hp, 23);
assert.equal(wizard.wizardState.hpManual, true);
await actions.averageHp.call(wizard, {}, {});
assert.equal(wizard.wizardState.hp, 18);
assert.equal(wizard.wizardState.hpMode, "rolled");

wizard.wizardState.name = "Orc";
wizard.wizardState.hd = "4";
wizard.wizardState.asterisks = 1;
wizard.wizardState.hp = 18;
wizard.wizardState.saveAs = "F4";
assert.equal(await actions.apply.call(wizard, {}, {}), true);
assert.equal(actor.updates.length, 1);
assert.equal(actor.updates[0]["system.xpValue"], 125);
assert.equal(actor.updates[0]["flags.becmi.asterisks"], 1);
assert.equal(actor.updates[0]["system.hd"], "4");
assert.equal(actor.updates[0]["system.hp"], 18);
assert.equal(actor.updates[0]["system.attributes.thac0"], undefined);
assert.equal(wizard.closed, true);

const fresh = new MonsterWizard(null);
assert.equal(fresh.activeMode, "stats");
const freshContext = await fresh._prepareContext({});
assert.equal(freshContext.applyLabel, "BECMI.monsterWizard.applyNew");
fresh.wizardState = {
  mode: "stats", name: "Goblin", monsterType: "Humanoid", alignment: "Neutral",
  terrain: "", appearing: "2d6", source: "Rules Cyclopedia", page: 0,
  hd: "1", asterisks: 0, hpMode: "average", hp: 5, hpManual: false,
  ac: 7, morale: 7, intelligence: 5, treasure: "", moveDungeon: 120, moveOutdoor: 360,
  saveAs: "F1", saveCategory: "", saveLevel: null, attacks: "claw", damage: "1d4",
  attackRows: [], special: "", description: "", notes: "",
  casterClass: "magic-user", casterLevel: 18, casterAbility: 18
};
assert.equal(await actions.apply.call(fresh, {}, {}), true);
assert.equal(globalThis.createdActor.type, "monster");
assert.equal(globalThis.createdActor.name, "Goblin");
assert.equal(globalThis.createdActor.system.hd, "1");
assert.equal(globalThis.createdActor.system.xpValue, 10);
assert.equal(globalThis.createdActor.flags.becmi.asterisks, 0);

const blocked = new MonsterWizard(actor);
blocked.wizardState.hd = "nonsense";
assert.equal(await actions.apply.call(blocked, {}, {}), false);
assert.equal(blocked.closed, undefined);
assert.equal(blocked.activeStep, "review");

console.log("monster wizard ApplicationV2 OK");
