/**
 * Foundry-independent tests for the War Machine rules.
 *
 * Usage: node tools/test-mass-combat.mjs
 */
import assert from "node:assert/strict";
import {
  abilityAdjustment, battleModifiers, battleRating, casualtiesFor, combatResult,
  experienceFactor, forceRating, forcedMarchResult, leadershipFactor, movementRate,
  resolveMassCombat, resolveTactics, specialTroopFactor, troopClassFor,
  trainingFactor, equipmentFactor
} from "../scripts/mass-combat.mjs";

const check = (name, fn) => {
  fn();
  console.log(`ok - ${name}`);
};

check("ability adjustments follow the RC table", () => {
  assert.equal(abilityAdjustment(3), -3);
  assert.equal(abilityAdjustment(5), -2);
  assert.equal(abilityAdjustment(8), -1);
  assert.equal(abilityAdjustment(12), 0);
  assert.equal(abilityAdjustment(16), 2);
  assert.equal(abilityAdjustment(19), 4);
});

check("force factors and troop class are derived from the RC tables", () => {
  assert.equal(leadershipFactor({ leaderLevel: 5, leaderInt: 18, leaderWis: 13, leaderCha: 9, nameLevelPercent: 2 }), 5 + 3 + 1 + 0 + 4);
  assert.equal(experienceFactor({ troops: 120, officerCount: 3, averageOfficerLevel: 2, averageTroopLevel: 1.5, victories: 12, routs: 12 }), 6 + 3 + 10 - 10);
  assert.equal(experienceFactor({ troops: 120, officerCount: 2, averageOfficerLevel: 2, averageTroopLevel: 1.5 }), 3);
  assert.equal(trainingFactor({ trainingWeeks: 30, leaderWeeks: 25, dutyMonths: 20 }), 52);
  assert.equal(equipmentFactor({ weaponQuality: "excellent", secondWeapon: true, averageAc: 5 }), 25);
  assert.equal(specialTroopFactor({ race: "elf", specialPercent: 2 }), 19);

  const rating = forceRating({
    troops: 10, officerCount: 1, averageOfficerLevel: 5, averageTroopLevel: 5,
    leaderLevel: 1, weaponQuality: "average"
  });
  assert.equal(rating.bfr, 1 + 15 + 10 + 5);
  assert.equal(rating.bonus, 4);
  assert.equal(troopClassFor(20).name, "Untrained");
  assert.equal(troopClassFor(21).name, "Poor");
  assert.equal(troopClassFor(126).name, "Elite");
  assert.equal(rating.troopClass, "Poor");
});

check("battle rating adds the BFR/10 bonus once per true condition", () => {
  const force = {
    troops: 100, leaderLevel: 1, weaponQuality: "average",
    mountedPercent: 50, archersPercent: 25, longRangePercent: 25,
    spellcastersPercent: 30, flyingPercent: 20, averageMovement: 120
  };
  const rating = forceRating(force);
  // mounted twice, archers, long range, spells twice, flying twice, speed = 9 bonuses.
  assert.equal(rating.br, rating.bfr + rating.bonus * 9);
  assert.equal(battleRating({ bfr: 100 }, 100, 10), 100);
});

check("battle modifiers apply ratio, class, terrain and fatigue", () => {
  const big = {
    troops: 200, bfr: 100, troopClass: "Good", inLiegeDominion: true,
    higherAltitude: true, fatigue: 1
  };
  const small = { troops: 100, bfr: 40, troopClass: "Below Average" };
  const result = battleModifiers(big, small);
  assert.equal(result.modifiers.find((entry) => entry.label === "Troop ratio").value, 30);
  assert.equal(result.modifiers.find((entry) => entry.label === "Superior troop class").value, 10);
  assert.equal(result.modifiers.find((entry) => entry.label === "Fatigue").value, -10);
  assert.equal(result.total, 60);

  const defended = battleModifiers(
    { troops: 100, bfr: 50, troopClass: "Fair", narrowDefile: true, holding: true },
    { troops: 100, bfr: 50, troopClass: "Fair", flyingPercent: 50 },
    { isDefender: true }
  );
  assert.equal(defended.total, 30);
  const flyingEnemy = battleModifiers(
    { troops: 100, bfr: 50, troopClass: "Fair", narrowDefile: true, holding: true },
    { troops: 100, bfr: 50, troopClass: "Fair", flyingPercent: 100 },
    { isDefender: true }
  );
  assert.equal(flyingEnemy.total, 0);
});

check("tactics table parses BR and casualty effects", () => {
  assert.deepEqual(resolveTactics(1, 1), {
    a: { br: 0, casualty: "C2", special: null },
    b: { br: 0, casualty: "C2", special: null },
    special: null,
    names: { a: "Attack+", b: "Attack+" }
  });
  assert.equal(resolveTactics(3, 3).special, "NE");
  assert.equal(resolveTactics(5, 6).special, "NC");
  assert.equal(resolveTactics(1, 2).a.casualty, "C2");
  assert.equal(resolveTactics(1, 2).b.br, -20);
});

check("combat result table and casualty split match the RC", () => {
  assert.equal(combatResult(8).loserCasualty, 10);
  assert.equal(combatResult(9).loserCasualty, 20);
  assert.equal(combatResult(151).loserCasualty, 100);
  assert.deepEqual(casualtiesFor(101, 10), { total: 11, killed: 6, wounded: 5 });
});

check("a War Machine engagement produces casualties, fatigue and location", () => {
  const attacker = { name: "OrCs", troops: 100, bfr: 50, troopClass: "Below Average" };
  const defender = { name: "Men", troops: 100, bfr: 50, troopClass: "Below Average" };
  const result = resolveMassCombat({ attacker, defender, rolls: { attacker: 90, defender: 10 } });
  assert.equal(result.winner, "attacker");
  assert.equal(result.difference, 80);
  assert.equal(result.result.winnerCasualty, 30);
  assert.equal(result.result.loserCasualty, 60);
  assert.equal(result.attacker.killed, 15);
  assert.equal(result.attacker.wounded, 15);
  assert.equal(result.defender.killed, 60, "a retreating force converts all wounded into killed");
  assert.equal(result.defender.wounded, 0);
  assert.equal(result.attacker.location, "F+1");
  assert.equal(result.defender.location, "R+3");
  assert.equal(result.defender.fatigue, "S");
  assert.equal(attacker.troops, 100, "resolveMassCombat must not mutate its inputs");
});

check("retreat turns wounded into killed and mercy halves loser casualties", () => {
  const result = resolveMassCombat({
    attacker: { troops: 100, bfr: 50, troopClass: "Fair" },
    defender: { troops: 100, bfr: 50, troopClass: "Fair" },
    rolls: { attacker: 90, defender: 10 },
    options: { mercy: true }
  });
  assert.equal(result.defender.killed, 30);
  assert.equal(result.defender.wounded, 0);
  assert.equal(result.defender.troops, 70);
});

check("siege defenders ignore rout, halve casualties and count quadrupled", () => {
  const result = resolveMassCombat({
    attacker: { troops: 100, bfr: 100, troopClass: "Excellent" },
    defender: { troops: 100, bfr: 20, troopClass: "Untrained" },
    rolls: { attacker: 90, defender: 1 },
    options: { siege: true, besiegingWeeks: 2 }
  });
  assert.equal(result.winner, "attacker");
  assert.equal(result.defender.routed, false);
  assert.equal(result.defender.location, "F");
  assert.equal(result.defender.casualtyRate, 30, "siege halves the defender's 60% casualty result");
  assert.equal(result.modifiedBr.attacker, 110 + 10);
  assert.equal(result.modifiedBr.defender, 20 + 60 + 50, "the defender counts quadrupled for ratio and gets stronghold terrain");
});

check("forced march, movement and XP helpers follow RC limits", () => {
  assert.deepEqual(forcedMarchResult("untrained", 3), {
    key: "untrained", outcome: "F+S", success: true, moderatelyFatigued: false, seriouslyFatigued: true
  });
  assert.equal(forcedMarchResult("elite", 6).success, true);
  assert.equal(movementRate(50, 120), 120);
  assert.equal(movementRate(80, 120), 80);
  assert.equal(movementRate(200, 120), 60);
});
