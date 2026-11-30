/**
 * Foundry ApplicationV2 wizard for Rules Cyclopedia monster creation.
 *
 * Two modes share one plan: `stats` builds a statted monster from Hit Dice and
 * asterisks, while `construct` adds the RC p. 253 construction math (gp cost,
 * chance, spell tier and clerical restrictions). All rule decisions come from
 * monster-creation.mjs; this module only reads transient form state and writes
 * the final plan to an existing Actor or a newly created one.
 */
import {
  CONSTRUCT_CLASSES, MONSTER_WIZARD_MODES, MONSTER_WIZARD_STEPS,
  buildMonsterPlan, monsterAsterisks, normalizeMonsterHitDice, toMonsterUpdates
} from "../monster-creation.mjs";
import {
  MONSTER_SAVE_CATEGORIES, getRCClass, monsterHpFormula, monsterHpFromHitDice,
  normalizeMonsterSaveAsValue, normalizeMonsterSaveCategory
} from "../rules-rc.mjs";
import { applySheetTheme, isDarkMode } from "../sheets/preferences.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const whole = (value, fallback, min, max) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, Math.round(number))) : fallback;
};
const asText = (value, fallback = "") => String(value ?? fallback).trim();

function initialState(actor) {
  const system = actor?.system ?? {};
  const flags = actor?.flags?.becmi ?? {};
  const storedMode = flags.monsterWizard?.mode;
  const rawHd = String(system.hd ?? "1");
  const hd = normalizeMonsterHitDice(rawHd);
  const construct = flags.monsterWizard?.construct ?? {};
  const storedAbility = construct.abilityScore;
  const saveLevel = system.saveLevel === null || system.saveLevel === undefined
    || system.saveLevel === "" ? null : Number(system.saveLevel);
  const dungeon = system.move?.dungeon;
  const outdoor = system.move?.outdoor;
  return {
    mode: MONSTER_WIZARD_MODES.includes(storedMode) ? storedMode : "stats",
    name: actor?.name ?? "",
    monsterType: asText(system.monsterType),
    alignment: asText(system.alignment, "Neutral"),
    terrain: asText(system.terrain),
    appearing: asText(system.appearing),
    source: asText(system.source, "Rules Cyclopedia"),
    page: Number(system.page) || 0,
    hd,
    asterisks: monsterAsterisks({ hd: rawHd, asterisks: flags.asterisks }),
    hpMode: ["average", "rolled", "manual"].includes(flags.monsterWizard?.hpMode)
      ? flags.monsterWizard.hpMode : "average",
    hp: Number(system.hp) || monsterHpFromHitDice(hd),
    hpManual: Boolean(flags.exactHp),
    ac: Number.isFinite(Number(system.ac)) ? Number(system.ac) : 9,
    morale: Number(system.morale) || 7,
    intelligence: Number.isFinite(Number(system.intelligence)) ? Number(system.intelligence) : 5,
    treasure: asText(system.treasure),
    moveDungeon: dungeon !== null && dungeon !== undefined && Number.isFinite(Number(dungeon))
      ? Number(dungeon) : 120,
    moveOutdoor: outdoor !== null && outdoor !== undefined && Number.isFinite(Number(outdoor))
      ? Number(outdoor) : 360,
    saveAs: normalizeMonsterSaveAsValue(system.saveAs),
    saveCategory: normalizeMonsterSaveCategory(system.saveCategory) ?? "",
    saveLevel: Number.isFinite(saveLevel) ? saveLevel : null,
    attacks: asText(system.attacks),
    damage: asText(system.damage),
    attackRows: Array.isArray(system.attackRows) ? system.attackRows : [],
    special: asText(system.special),
    description: asText(system.description),
    notes: asText(system.notes),
    casterClass: CONSTRUCT_CLASSES.includes(construct.classKey) ? construct.classKey : "magic-user",
    casterLevel: whole(construct.level, 18, 1, 36),
    casterAbility: storedAbility !== null && storedAbility !== undefined
      && Number.isFinite(Number(storedAbility)) ? Number(storedAbility) : 18
  };
}

export class MonsterWizard extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(actor = null, options = {}) {
    super(options);
    this.actor = actor;
    this.wizardState = initialState(actor);
    this.activeMode = this.wizardState.mode;
    this.activeStep = MONSTER_WIZARD_STEPS[this.activeMode][0];
    this.structuralChange = false;
  }

  static DEFAULT_OPTIONS = Object.freeze(foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
    classes: ["becmi", "monster-wizard"],
    tag: "form",
    position: { width: 860, height: 760 },
    window: { title: "BECMI.monsterWizard.title", resizable: true },
    form: {
      handler: MonsterWizard.#onSubmit,
      submitOnChange: true,
      closeOnSubmit: false
    },
    actions: {
      switchMode: MonsterWizard.#switchMode,
      switchStep: MonsterWizard.#switchStep,
      addAsterisk: MonsterWizard.#addAsterisk,
      removeAsterisk: MonsterWizard.#addAsterisk,
      rollHp: MonsterWizard.#rollHp,
      averageHp: MonsterWizard.#averageHp,
      apply: MonsterWizard.#apply,
      cancel: MonsterWizard.#cancel
    }
  }, { inplace: false }));

  static PARTS = {
    main: { template: "systems/becmi/templates/actor/monster-wizard.hbs" }
  };

  async _onRender(context, options) {
    await super._onRender(context, options);
    applySheetTheme(this.element, isDarkMode());
  }

  /** Read the current form without writing anything to the Actor. */
  #readForm(form) {
    if (!form) return;
    const state = this.wizardState;
    const value = (name, fallback) => {
      const field = form.querySelector(`[name="${name}"]`);
      if (!field) return fallback;
      return field.type === "checkbox" ? field.checked : field.value;
    };
    const before = { ...state };
    const previousAttacks = state.attacks;
    const previousDamage = state.damage;
    const postedHp = value("hp", state.hp);

    state.name = asText(value("name", state.name));
    state.monsterType = asText(value("monsterType", state.monsterType));
    state.alignment = asText(value("alignment", state.alignment), "Neutral");
    state.terrain = asText(value("terrain", state.terrain));
    state.appearing = asText(value("appearing", state.appearing));
    state.source = asText(value("source", state.source), "Rules Cyclopedia");
    state.page = whole(value("page", state.page), state.page, 0, 9999);
    state.hd = normalizeMonsterHitDice(value("hd", state.hd));
    state.asterisks = whole(value("asterisks", state.asterisks), state.asterisks, 0, 30);
    state.hpMode = ["average", "rolled", "manual"].includes(value("hpMode", state.hpMode))
      ? value("hpMode", state.hpMode) : "average";
    state.ac = whole(value("ac", state.ac), state.ac, -20, 30);
    state.morale = whole(value("morale", state.morale), state.morale, 2, 12);
    state.intelligence = whole(value("intelligence", state.intelligence), state.intelligence, 0, 20);
    state.treasure = asText(value("treasure", state.treasure));
    state.moveDungeon = whole(value("moveDungeon", state.moveDungeon), state.moveDungeon, 0, 9999);
    state.moveOutdoor = whole(value("moveOutdoor", state.moveOutdoor), state.moveOutdoor, 0, 9999);
    state.saveAs = normalizeMonsterSaveAsValue(value("saveAs", state.saveAs));
    state.saveCategory = normalizeMonsterSaveCategory(value("saveCategory", state.saveCategory)) ?? "";
    const postedSaveLevel = value("saveLevel", state.saveLevel);
    state.saveLevel = postedSaveLevel === null || postedSaveLevel === undefined
      || postedSaveLevel === "" ? null : whole(postedSaveLevel, null, 1, 36);
    state.attacks = asText(value("attacks", state.attacks));
    state.damage = asText(value("damage", state.damage));
    state.special = asText(value("special", state.special));
    state.description = asText(value("description", state.description));
    state.notes = asText(value("notes", state.notes));
    state.casterClass = CONSTRUCT_CLASSES.includes(value("casterClass", state.casterClass))
      ? value("casterClass", state.casterClass) : state.casterClass;
    state.casterLevel = whole(value("casterLevel", state.casterLevel), state.casterLevel, 1, 36);
    state.casterAbility = whole(value("casterAbility", state.casterAbility), state.casterAbility, 3, 18);

    // Curated rows win in monsterAttackRows, so discard them when the stat
    // block text changes; otherwise the preview would keep stale attacks.
    if (state.attacks !== previousAttacks || state.damage !== previousDamage) state.attackRows = [];
    if (String(postedHp) !== String(state.hp)) state.hpManual = true;
    state.hp = whole(postedHp, state.hp, 1, 9999);
    if (state.hd !== before.hd && !state.hpManual && state.hpMode === "average") {
      state.hp = monsterHpFromHitDice(state.hd);
    }
    const previewKeys = [
      "name", "hd", "asterisks", "hpMode", "hp", "ac", "morale", "intelligence",
      "saveAs", "saveCategory", "saveLevel", "attacks", "damage",
      "casterClass", "casterLevel", "casterAbility"
    ];
    if (previewKeys.some((key) => state[key] !== before[key])) this.structuralChange = true;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const plan = buildMonsterPlan({ ...this.wizardState, mode: this.activeMode });
    const steps = MONSTER_WIZARD_STEPS[this.activeMode];
    context.actorName = this.actor?.name ?? "";
    context.state = this.wizardState;
    context.plan = plan;
    context.mode = this.activeMode;
    context.activeStep = this.activeStep;
    context.editingActor = Boolean(this.actor);
    context.modes = MONSTER_WIZARD_MODES.map((key) => ({
      key, label: game.i18n.localize(`BECMI.monsterWizard.mode.${key}`), active: key === this.activeMode
    }));
    context.steps = steps.map((key) => ({
      key, label: game.i18n.localize(`BECMI.monsterWizard.step.${key}`), active: this.activeStep === key
    }));
    context.issues = plan.issues.map((entry) => ({
      ...entry,
      label: game.i18n.format(`BECMI.monsterWizard.issue.${entry.code}`, entry.params)
    }));
    context.saveCategoryOptions = Object.values(MONSTER_SAVE_CATEGORIES).map((entry) => ({
      key: entry.key, label: game.i18n.localize(entry.label), selected: entry.key === this.wizardState.saveCategory
    }));
    context.constructClassOptions = CONSTRUCT_CLASSES.map((key) => ({
      key, label: getRCClass(key)?.name ?? key
    }));
    context.saveRows = plan.preview.saveRows.map((row) => ({
      ...row, label: game.i18n.localize(row.label)
    }));
    context.attackRows = plan.preview.attackRows;
    context.asteriskMarks = "*".repeat(plan.preview.asterisks);
    context.constructChanceText = plan.preview.construct.chance === null
      ? "—" : `${plan.preview.construct.chance}%`;
    context.modeLabel = game.i18n.localize(`BECMI.monsterWizard.mode.${this.activeMode}`);
    context.applyLabel = game.i18n.localize(this.actor
      ? "BECMI.monsterWizard.apply" : "BECMI.monsterWizard.applyNew");
    return context;
  }

  static async #onSubmit(event, form, formData) {
    this.#readForm(form);
    const shouldRender = this.structuralChange;
    this.structuralChange = false;
    if (shouldRender) await this.render();
  }

  static async #switchMode(event, target) {
    this.#readForm(this.element);
    this.structuralChange = false;
    const mode = MONSTER_WIZARD_MODES.includes(target.dataset.mode) ? target.dataset.mode : "stats";
    this.activeMode = mode;
    this.wizardState.mode = mode;
    this.activeStep = MONSTER_WIZARD_STEPS[mode][0];
    await this.render();
  }

  static async #switchStep(event, target) {
    this.#readForm(this.element);
    this.structuralChange = false;
    const steps = MONSTER_WIZARD_STEPS[this.activeMode];
    this.activeStep = steps.includes(target.dataset.step) ? target.dataset.step : steps[0];
    await this.render();
  }

  static async #addAsterisk(event, target) {
    this.#readForm(this.element);
    const delta = target.dataset.delta === "-1" ? -1 : 1;
    this.wizardState.asterisks = Math.max(0, Math.min(30, this.wizardState.asterisks + delta));
    this.structuralChange = false;
    await this.render();
  }

  static async #rollHp() {
    this.#readForm(this.element);
    const formula = monsterHpFormula(this.wizardState.hd);
    if (this.wizardState.hpMode === "average") {
      this.wizardState.hp = monsterHpFromHitDice(this.wizardState.hd);
    } else {
      const roll = await new Roll(formula).evaluate();
      this.wizardState.hp = Math.max(1, Math.round(Number(roll.total) || 1));
    }
    this.wizardState.hpManual = true;
    this.structuralChange = false;
    await this.render();
  }

  static async #averageHp() {
    this.#readForm(this.element);
    this.wizardState.hp = monsterHpFromHitDice(this.wizardState.hd);
    this.wizardState.hpManual = true;
    this.structuralChange = false;
    await this.render();
  }

  static async #cancel() {
    await this.close();
  }

  static async #apply() {
    this.#readForm(this.element);
    const plan = buildMonsterPlan({ ...this.wizardState, mode: this.activeMode });
    if (plan.blocking) {
      ui.notifications.warn(game.i18n.localize("BECMI.notification.monsterWizardBlocked"));
      this.activeStep = "review";
      await this.render();
      return false;
    }
    const changes = toMonsterUpdates(plan);
    if (this.actor) await this.actor.update(changes);
    else {
      await Actor.create({ type: "monster", ...foundry.utils.expandObject(changes) });
    }
    ui.notifications.info(game.i18n.format("BECMI.notification.monsterWizardApplied", {
      name: changes.name || this.actor?.name || "Monster"
    }));
    await this.close();
    return true;
  }
}
