/**
 * Foundry-independent tests for the BECMI / WotI immortal rules.
 *
 * Usage: node tools/test-immortals.mjs
 */
import assert from "node:assert/strict";
import {
  IMMORTAL_SPHERES, IMMORTAL_PATHS, IMMORTAL_RANKS, PP_PER_XP,
  abilityIncreaseCost, immortalAdvance, immortalQualification, immortalRankFor,
  immortalXpPerSession, pathRequirements, powerPointsToXp, savingThrowsFor,
  xpToPowerPoints
} from "../scripts/immortals.mjs";

const check = (name, fn) => {
  fn();
  console.log(`ok - ${name}`);
};

check("sphere table has the five WotI spheres and an entropy alias", () => {
  assert.deepEqual(IMMORTAL_SPHERES.slice(0, 5).map((sphere) => sphere.name), [
    "Matter", "Energy", "Time", "Space", "Thought"
  ]);
  const entropy = IMMORTAL_SPHERES.find((sphere) => sphere.key === "entropy");
  assert.equal(entropy.aliasOf, "time");
  assert.match(entropy.note, /[Nn]ot a sixth sphere/);
  assert.ok(Object.isFrozen(IMMORTAL_SPHERES));
  assert.ok(IMMORTAL_SPHERES.every(Object.isFrozen));
});

check("paths carry level, patron, ability minimums and quest/task summaries", () => {
  assert.deepEqual(IMMORTAL_PATHS.map((path) => path.name), ["Dynamism", "Hierarchy", "Void"]);
  for (const path of IMMORTAL_PATHS) {
    assert.equal(path.level, 36);
    assert.ok(path.patron);
    assert.equal(Object.keys(path.abilities).length, 3);
    assert.ok(Object.values(path.abilities).every((minimum) => minimum === 20));
    assert.ok(path.quests.length >= 1 && path.tasks.length >= 1);
    assert.ok(Object.isFrozen(path.abilities) && Object.isFrozen(path.quests));
  }
  assert.ok(Object.isFrozen(IMMORTAL_PATHS));
});

check("rank table has WotI save anchors and interpolated thresholds", () => {
  assert.deepEqual(IMMORTAL_RANKS.map((rank) => rank.name), [
    "Initiate", "Temporal", "Celestial", "Empyreal", "Eternal", "Hierarch"
  ]);
  assert.deepEqual(IMMORTAL_RANKS.map((rank) => rank.minPP), [
    0, 100, 200, 400, 800, 1600
  ]);
  assert.ok(IMMORTAL_RANKS.every((rank, index) => index === 0 || rank.minPP > IMMORTAL_RANKS[index - 1].minPP));
  assert.ok(IMMORTAL_RANKS.every(Object.isFrozen));
});

check("XP and PP convert at 10,000 XP per point", () => {
  assert.equal(PP_PER_XP.xpPerPP, 10000);
  assert.equal(PP_PER_XP.ppPerXp, 1 / 10000);
  assert.equal(xpToPowerPoints(9999), 0);
  assert.equal(xpToPowerPoints(10000), 1);
  assert.equal(xpToPowerPoints(25999), 2);
  assert.equal(xpToPowerPoints(-5000), 0);
  assert.equal(powerPointsToXp(3), 30000);
  assert.equal(powerPointsToXp(2.9), 20000);
  assert.equal(powerPointsToXp(0), 0);
});

check("rank lookup uses the PP thresholds", () => {
  assert.equal(immortalRankFor(0).key, "initiate");
  assert.equal(immortalRankFor(99).key, "initiate");
  assert.equal(immortalRankFor(100).key, "temporal");
  assert.equal(immortalRankFor(199).key, "temporal");
  assert.equal(immortalRankFor(200).key, "celestial");
  assert.equal(immortalRankFor(400).key, "empyreal");
  assert.equal(immortalRankFor(800).key, "eternal");
  assert.equal(immortalRankFor(1600).key, "hierarch");
  assert.equal(immortalRankFor(xpToPowerPoints(1000000)).key, "temporal");
});

check("path requirements resolve by key, name and patron", () => {
  assert.equal(pathRequirements("dynamism").patron, "Odin");
  assert.equal(pathRequirements("Hierarchy").patron, "Hel");
  assert.equal(pathRequirements("the Void").key, "void");
  assert.equal(pathRequirements("Odin").key, "dynamism");
  assert.equal(pathRequirements("unknown"), null);
  assert.deepEqual(pathRequirements("void").abilities, {
    intelligence: 20, wisdom: 20, dexterity: 20
  });
});

check("qualification accepts a completed 36th-level Initiate on each path", () => {
  const dynamism = immortalQualification({
    level: 36, xp: 100000, abilities: { str: 20, dex: 20, con: 20 },
    patron: "Odin", path: "Dynamism", questComplete: true
  });
  assert.equal(dynamism.qualified, true);
  assert.deepEqual(dynamism.reasons, []);
  assert.equal(dynamism.pp, 10);
  assert.equal(dynamism.rank.key, "initiate");
  assert.ok(Object.isFrozen(dynamism));

  const hierarchy = immortalQualification({
    level: 40, xp: 10000, abilities: { int: 21, wis: 20, cha: 22 },
    patron: "Hel", path: "hierarchy", questComplete: true, rank: "initiate"
  });
  assert.equal(hierarchy.qualified, true);

  const voidPath = immortalQualification({
    level: 36, xp: 0, abilities: { intelligence: 20, wisdom: 20, dexterity: 20 },
    patron: "the Void", path: "void", questComplete: true
  });
  assert.equal(voidPath.qualified, true);
});

check("qualification explains every failed gate", () => {
  const failed = immortalQualification({
    level: 35, xp: 0, abilities: { str: 18 }, patron: "Hel",
    path: "Dynamism", questComplete: false
  });
  assert.equal(failed.qualified, false);
  assert.ok(failed.reasons.some((reason) => reason.includes("36th level")));
  assert.ok(failed.reasons.some((reason) => reason.toLowerCase().includes("patron")));
  assert.ok(failed.reasons.some((reason) => reason.toLowerCase().includes("strength")));
  assert.ok(failed.reasons.some((reason) => reason.toLowerCase().includes("dexterity")));
  assert.ok(failed.reasons.some((reason) => reason.toLowerCase().includes("constitution")));
  assert.ok(failed.reasons.some((reason) => reason.includes("quest")));
  assert.ok(failed.reasons.some((reason) => reason.includes("Unknown path")) === false);

  assert.ok(immortalQualification({ path: "nonsense" }).reasons.some((reason) => reason.includes("Unknown")));
  assert.ok(immortalQualification({
    level: 36, xp: 100000, abilities: { str: 20, dex: 20, con: 20 },
    patron: "Odin", path: "dynamism", questComplete: true, rank: "temporal"
  }).reasons.some((reason) => reason.includes("Only Initiates")));
  assert.ok(immortalQualification({
    level: 36, xp: 1000000, abilities: { str: 20, dex: 20, con: 20 },
    patron: "Odin", path: "dynamism", questComplete: true
  }).reasons.some((reason) => reason.includes("Only Initiates")));
});

check("saving throws resolve by rank key or rank object", () => {
  assert.deepEqual(savingThrowsFor("initiate"), { physical: 15, mental: 13, power: 17 });
  assert.deepEqual(savingThrowsFor("temporal"), { physical: 13, mental: 11, power: 15 });
  assert.deepEqual(savingThrowsFor(IMMORTAL_RANKS[5]), { physical: 5, mental: 5, power: 4 });
  assert.deepEqual(savingThrowsFor("unknown"), savingThrowsFor("initiate"));
  const saves = savingThrowsFor("initiate");
  saves.physical = 99;
  assert.equal(savingThrowsFor("initiate").physical, 15);
});

check("ability costs rise with rank and respect the rank cap", () => {
  assert.equal(abilityIncreaseCost("initiate", 18, 20), 2000);
  assert.equal(abilityIncreaseCost("temporal", 20, 22), 4000);
  assert.equal(abilityIncreaseCost("celestial", 22, 24), 8000);
  assert.equal(abilityIncreaseCost("hierarch", 29, 30), 32000);
  assert.equal(abilityIncreaseCost("initiate", 20, 19), 0);
  assert.equal(abilityIncreaseCost("initiate", 20, 21), Infinity);
  assert.equal(abilityIncreaseCost("temporal", 21, 23), Infinity);
  assert.equal(abilityIncreaseCost("hierarch", 30, 31), Infinity);
  assert.equal(abilityIncreaseCost("initiate", 18, 19), 1000);
  assert.ok(abilityIncreaseCost("hierarch", 18, 19) > abilityIncreaseCost("initiate", 18, 19));
});

check("advancement requires a sponsor, won contest and the next PP threshold", () => {
  const eligible = {
    rank: "initiate", pp: 100, sponsorApproved: true, contestWon: true
  };
  const result = immortalAdvance(eligible);
  assert.equal(result.ok, true);
  assert.equal(result.currentRank.key, "initiate");
  assert.equal(result.nextRank.key, "temporal");
  assert.equal(result.reason, "");
  assert.equal(result.pp, 100);

  assert.match(immortalAdvance({ ...eligible, sponsorApproved: false }).reason, /sponsor/);
  assert.match(immortalAdvance({ ...eligible, contestWon: false }).reason, /contest/);
  assert.match(immortalAdvance({ ...eligible, pp: 99 }).reason, /100 PP/);
  assert.equal(immortalAdvance({ ...eligible, pp: 99 }).ok, false);
  assert.equal(immortalAdvance({ rank: "temporal", pp: 200, sponsorApproved: true, contestWon: true }).nextRank.key, "celestial");
  assert.equal(immortalAdvance({ rank: "initiate", xp: 1000000, sponsorApproved: true, contestWon: true }).ok, true);

  assert.equal(immortalAdvance({ rank: "hierarch", pp: 1600, sponsorApproved: true, contestWon: true }).nextRank, null);
  assert.equal(immortalAdvance({ rank: "hierarch", pp: 1600, sponsorApproved: true, contestWon: true }).ok, false);
});

check("advancement uses explicit rolls or the injected rng for the contest", () => {
  assert.equal(immortalAdvance({
    rank: "initiate", pp: 100, sponsorApproved: true, roll: 11
  }).ok, true);
  assert.equal(immortalAdvance({
    rank: "initiate", pp: 100, sponsorApproved: true, roll: 10
  }).ok, false);
  assert.equal(immortalAdvance({
    rank: "initiate", xp: 1000000, sponsorApproved: true, roll: 20, rng: () => 0
  }).ok, true);
  assert.equal(immortalAdvance({
    rank: "initiate", xp: 1000000, sponsorApproved: true, rng: () => 0.99
  }).ok, true);
  assert.equal(immortalAdvance({
    rank: "initiate", xp: 1000000, sponsorApproved: true, rng: () => 0
  }).ok, false);
});

check("rate of progress matches the WotI five-session figures", () => {
  assert.equal(immortalXpPerSession("temporal"), 44);
  assert.equal(immortalXpPerSession("celestial"), 180);
  assert.equal(immortalXpPerSession("empyreal"), 340);
  assert.equal(immortalXpPerSession("eternal"), 680);
  assert.equal(immortalXpPerSession("hierarch"), 680);
  assert.equal(immortalXpPerSession("temporal", 10), 22);
  assert.equal(immortalXpPerSession("celestial", 10), 90);
  assert.equal(immortalXpPerSession("empyreal", 10), 170);
  assert.equal(immortalXpPerSession("hierarch", 10), 340);
  assert.equal(immortalXpPerSession("temporal", 3), 73.33);
});

check("helpers never mutate their inputs", () => {
  const qualificationInput = {
    level: 36, xp: 100000, abilities: { str: 20, dex: 20, con: 20 },
    patron: "Odin", path: "dynamism", questComplete: true
  };
  const advanceInput = { rank: "initiate", pp: 100, sponsorApproved: true, contestWon: true };
  const before = JSON.stringify({ qualificationInput, advanceInput });
  immortalQualification(qualificationInput);
  immortalAdvance(advanceInput);
  savingThrowsFor("initiate");
  pathRequirements("dynamism");
  assert.equal(JSON.stringify({ qualificationInput, advanceInput }), before);
});
