/**
 * Macro-friendly opener for the monster wizard.
 *
 * This wrapper only opens the ApplicationV2 window. All rule decisions and
 * Actor writes live in monster-creation.mjs and monster-wizard.mjs, so a macro
 * can never apply a plan without the wizard's review step.
 */
export function registerMonsterWizardApi() {
  game.becmi ??= {};
  game.becmi.monsterWizard ??= {};

  Object.assign(game.becmi.monsterWizard, {
    open: async (actor = null) => {
      const { MonsterWizard } = await import("./applications/monster-wizard.mjs");
      new MonsterWizard(actor ?? null).render(true);
      return true;
    }
  });

  return game.becmi.monsterWizard;
}
