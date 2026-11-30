/**
 * Foundry-independent tests for the NPC, hireling and retainer rules.
 *
 * Usage: node tools/test-npcs.mjs
 */
import assert from "node:assert/strict";
import {
  CHARISMA_RETINERS, LOYALTY_BANDS, REACTION_BANDS, SPECIALIST_WAGES,
  charismaRetainers, generateRetainer, hireReaction, loyaltyCheck, moraleCheck,
  retainerShare, specialistAvailability
} from "../scripts/npcs.mjs";

const check = (name, fn) => {
  fn();
  console.log(`ok - ${name}`);
};

check("RC tables are frozen with the published values", () => {
  assert.equal(Object.isFrozen(CHARISMA_RETINERS), true);
  assert.equal(Object.isFrozen(CHARISMA_RETINERS[0]), true);
  assert.equal(Object.isFrozen(REACTION_BANDS), true);
  assert.equal(Object.isFrozen(LOYALTY_BANDS), true);
  assert.equal(Object.isFrozen(SPECIALIST_WAGES), true);
  assert.equal(Object.isFrozen(SPECIALIST_WAGES.sage.chances), true);
});

check("charisma retainers follow the RC table and its 28-99 extension", () => {
  assert.deepEqual(charismaRetainers(1), { retainers: 0, loyalty: 3, bonus: 0 });
  assert.deepEqual(charismaRetainers(2), { retainers: 1, loyalty: 4, bonus: 0 });
  assert.deepEqual(charismaRetainers(3), { retainers: 1, loyalty: 4, bonus: 0 });
  assert.deepEqual(charismaRetainers(5), { retainers: 2, loyalty: 5, bonus: 0 });
  assert.deepEqual(charismaRetainers(8), { retainers: 3, loyalty: 6, bonus: 0 });
  assert.deepEqual(charismaRetainers(12), { retainers: 4, loyalty: 7, bonus: 0 });
  assert.deepEqual(charismaRetainers(15), { retainers: 5, loyalty: 8, bonus: 0 });
  assert.deepEqual(charismaRetainers(17), { retainers: 6, loyalty: 9, bonus: 0 });
  assert.deepEqual(charismaRetainers(19), { retainers: 7, loyalty: 10, bonus: 0 });
  assert.deepEqual(charismaRetainers(21), { retainers: 8, loyalty: 11, bonus: 0 });
  assert.deepEqual(charismaRetainers(23), { retainers: 9, loyalty: 12, bonus: 0 });
  assert.deepEqual(charismaRetainers(24), { retainers: 10, loyalty: 12, bonus: 1 });
  assert.deepEqual(charismaRetainers(27), { retainers: 10, loyalty: 12, bonus: 1 });
  assert.deepEqual(charismaRetainers(28), { retainers: 10, loyalty: 12, bonus: 1 });
  assert.deepEqual(charismaRetainers(31), { retainers: 11, loyalty: 12, bonus: 1 }, "+1 retainer per 4 points");
  assert.deepEqual(charismaRetainers(36), { retainers: 12, loyalty: 12, bonus: 2 }, "+1 loyalty per 9 points");
  assert.deepEqual(charismaRetainers(99), { retainers: 28, loyalty: 12, bonus: 9 });
});

check("hire reactions use 2d6 plus Cha, pay, reputation and risk", () => {
  const base = hireReaction({ cha: 12, payOffer: 10, roll: 5 }, () => 0);
  assert.equal(base.roll, 5);
  assert.equal(base.total, 5);
  assert.equal(base.band.key, "refusal");
  assert.equal(base.accepted, false);

  assert.equal(hireReaction({ roll: 2 }).band.key, "ill-will");
  assert.equal(hireReaction({ roll: 8 }).band.key, "negotiate");
  assert.equal(hireReaction({ roll: 8 }).band.reroll, true);
  assert.equal(hireReaction({ roll: 11 }).accepted, true);
  const loyal = hireReaction({ roll: 12 });
  assert.equal(loyal.band.key, "accept-loyal");
  assert.equal(loyal.loyaltyBonus, 1);

  const modified = hireReaction({
    cha: 18, payOffer: 30, reputation: 1, risk: -2, roll: 7
  }, () => 0);
  assert.equal(modified.modifiers.charisma, 3);
  assert.equal(modified.modifiers.pay, 2);
  assert.equal(modified.total, 11);
  assert.equal(modified.band.key, "accept");

  const dice = hireReaction({ roll: [6, 6] }, () => 0);
  assert.equal(dice.roll, 12);
  assert.deepEqual(dice.dice, [6, 6]);
  assert.equal(dice.accepted, true);
});

check("loyalty and morale checks are 2d6 against a modified target", () => {
  const loyal = loyaltyCheck({ loyalty: 8, roll: 7 });
  assert.deepEqual(loyal, { roll: 7, dice: null, total: 7, target: 8, success: true });

  const modified = loyaltyCheck({ loyalty: 8, modifiers: [1, { value: 2 }], roll: 12 });
  assert.equal(modified.target, 11);
  assert.equal(modified.success, false);
  assert.equal(loyaltyCheck({ loyalty: 8, modifiers: [1, 2], roll: 11 }).success, true);

  const morale = moraleCheck({ morale: 9, modifiers: [{ value: -2 }], roll: 7 });
  assert.equal(morale.target, 7);
  assert.equal(morale.success, true);
  assert.equal(moraleCheck({ morale: 6, roll: 7 }).success, false);
  assert.deepEqual(moraleCheck({ morale: 6, roll: [4, 5] }).dice, [4, 5]);
});

check("specialists follow settlement availability", () => {
  assert.deepEqual(specialistAvailability("alchemist", "city"), { available: true, chance: 30 });
  assert.deepEqual(specialistAvailability("alchemist", "town"), { available: false, chance: 0 });
  assert.deepEqual(specialistAvailability("alchemist", "village"), { available: false, chance: 0 });
  assert.equal(specialistAvailability("blacksmith", "village").available, true);
  assert.equal(specialistAvailability("scribe", "village").available, true);
  assert.equal(specialistAvailability("sage", "town").available, true);
  assert.equal(specialistAvailability("sage", "village").available, false);
  assert.equal(specialistAvailability("engineer-architect", "city").available, true);
  assert.equal(specialistAvailability("unknown", "city").available, false);
  assert.equal(SPECIALIST_WAGES.blacksmith.wage, 20);
});

check("retainer generation is deterministic and has no name", () => {
  const input = { cha: 18, maxLevel: 6, rolls: { reaction: [6, 6], class: 1, level: 3 } };
  const before = structuredClone(input);
  const retainer = generateRetainer(input, () => 0);
  assert.deepEqual(input, before, "generateRetainer must not mutate its input");

  assert.equal(retainer.class, "fighter");
  assert.equal(retainer.level, 3);
  assert.equal(retainer.reaction.roll, 12);
  assert.equal(retainer.reaction.total, 15);
  assert.equal(retainer.loyalty, 11, "Cha 18 loyalty 10 plus the +1 reaction bonus");
  assert.equal(retainer.loyaltyBand, "loyal");
  assert.equal(retainer.wage, 30);
  assert.equal(retainer.morale, 9);
  assert.equal(retainer.xpShare, 0.5);
  assert.equal(Object.hasOwn(retainer, "name"), false);

  const low = generateRetainer({ cha: 1, rolls: { reaction: 3, class: 9, level: 9 }, maxLevel: 4 }, () => 0);
  assert.equal(low.class, "normal-man");
  assert.equal(low.level, 4, "levels are capped by maxLevel");
  assert.equal(low.band, undefined);
});

check("XP shares distribute whole amounts by largest remainder", () => {
  assert.deepEqual(retainerShare(100, [0.5, 0.25, 0.25]), [50, 25, 25]);
  assert.deepEqual(retainerShare(10, [0.5, 0.5, 0]), [5, 5, 0]);
  assert.deepEqual(retainerShare(10, [1, 1, 1]), [4, 3, 3]);
  assert.deepEqual(retainerShare(50, [{ xpShare: 1 }, { xpShare: 0 }]), [50, 0]);
  assert.deepEqual(retainerShare(50, [0, 0]), [0, 0]);
  assert.equal(retainerShare(10, [1, 1, 1]).reduce((a, b) => a + b, 0), 10);
});
