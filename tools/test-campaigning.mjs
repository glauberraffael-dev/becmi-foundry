/**
 * Foundry-independent tests for the RC campaign-management helpers.
 *
 * Usage: node tools/test-campaigning.mjs
 */
import assert from "node:assert/strict";
import {
  CAMPAIGN_EVENTS, FACTION_STANCES, RUMOR_QUALITY, campaignMonth, factionReaction,
  randomEvent, rumorCheck, sessionXp, watchSchedule
} from "../scripts/campaigning.mjs";

const check = (name, fn) => {
  fn();
  console.log(`ok - ${name}`);
};

check("event, stance and rumour tables are frozen and complete", () => {
  assert.ok(Object.isFrozen(CAMPAIGN_EVENTS) && CAMPAIGN_EVENTS.every(Object.isFrozen));
  assert.ok(Object.isFrozen(FACTION_STANCES) && FACTION_STANCES.every(Object.isFrozen));
  assert.ok(Object.isFrozen(RUMOR_QUALITY) && RUMOR_QUALITY.every(Object.isFrozen));

  assert.equal(CAMPAIGN_EVENTS.length, 20);
  assert.equal(CAMPAIGN_EVENTS[0].min, 1);
  assert.equal(CAMPAIGN_EVENTS.at(-1).max, 100);
  CAMPAIGN_EVENTS.forEach((event, index) => {
    assert.ok(["key", "title", "description", "consequence"].every((field) => typeof event[field] === "string"));
    assert.equal(event.max - event.min, 4);
    if (index > 0) assert.equal(event.min, CAMPAIGN_EVENTS[index - 1].max + 1);
  });

  assert.deepEqual(FACTION_STANCES.map((entry) => entry.key), [
    "hostile", "aggressive", "cautious", "friendly", "allied"
  ]);
  assert.equal(FACTION_STANCES[0].min, 2);
  assert.equal(FACTION_STANCES.at(-1).max, 12);
  FACTION_STANCES.forEach((entry, index) => {
    if (index > 0) assert.equal(entry.min, FACTION_STANCES[index - 1].max + 1);
    if (index > 0) assert.ok(entry.modifier > FACTION_STANCES[index - 1].modifier);
  });

  assert.deepEqual(RUMOR_QUALITY.map((entry) => entry.key), [
    "false", "exaggerated", "partial", "accurate", "true"
  ]);
  assert.equal(RUMOR_QUALITY[0].min, 1);
  assert.equal(RUMOR_QUALITY.at(-1).max, 100);
  RUMOR_QUALITY.forEach((entry, index) => {
    assert.ok(entry.truth);
    if (index > 0) assert.equal(entry.min, RUMOR_QUALITY[index - 1].max + 1);
  });
});

check("random events use a d100 table shifted by terrain and season", () => {
  assert.equal(randomEvent({ roll: 1 }).key, "harvest");
  assert.equal(randomEvent({ roll: 100 }).key, "rumors");
  assert.equal(randomEvent({ roll: 1, terrain: "forest" }).adjustedRoll, 6);
  assert.equal(randomEvent({ roll: 1, terrain: "forest" }).key, "bandits");
  assert.equal(randomEvent({ roll: 100, season: "winter" }).adjustedRoll, 97);
  assert.equal(randomEvent({ roll: 1, terrain: "forest", season: "winter" }).adjustedRoll, 3);
  assert.equal(randomEvent({ roll: 1, terrain: "unknown", season: "unknown" }).modifiers.length, 0);
  assert.equal(randomEvent({ roll: 0 }).roll, 1);
  assert.equal(randomEvent({ roll: 200 }).roll, 100);
  const event = randomEvent({ roll: 50 });
  assert.ok(["key", "title", "description", "consequence"].every((field) => typeof event[field] === "string"));
  assert.ok(Object.isFrozen(event) && Object.isFrozen(event.modifiers));
  assert.equal(randomEvent({ rng: () => 0.99 }).roll, 100);
  assert.equal(randomEvent({ rng: () => 0 }).roll, 1);
});

check("faction reactions use 2d6 and the RC reaction bands", () => {
  assert.equal(factionReaction({ stance: "cautious", roll: 7 }).reaction, "cautious");
  assert.equal(factionReaction({ stance: "cautious", roll: 12 }).reaction, "allied");
  assert.equal(factionReaction({ stance: "hostile", roll: 7 }).reaction, "hostile");
  assert.equal(factionReaction({ stance: "hostile", roll: 10 }).total, 6);
  assert.equal(factionReaction({ stance: "hostile", roll: 10 }).reaction, "aggressive");
  assert.equal(factionReaction({ stance: "friendly", roll: 11 }).reaction, "allied");
  assert.equal(factionReaction({ stance: "allied", roll: 7 }).reaction, "friendly");
  assert.equal(factionReaction({ roll: 7 }).stance, "cautious");

  const reaction = factionReaction({
    stance: "cautious", roll: 8, modifiers: [2, { label: "Gift", value: 1 }]
  });
  assert.equal(reaction.total, 11);
  assert.equal(reaction.reaction, "friendly");
  assert.deepEqual(reaction.modifiers.map((entry) => entry.value), [2, 1]);
  assert.ok(Object.isFrozen(reaction) && Object.isFrozen(reaction.band));
  const input = { stance: "cautious", roll: 8, modifiers: [{ label: "Gift", value: 1 }] };
  const before = JSON.stringify(input);
  factionReaction(input);
  assert.equal(JSON.stringify(input), before);
  assert.equal(factionReaction({ stance: "cautious", rng: () => 0 }).roll, 2);
  assert.equal(factionReaction({ stance: "cautious", rng: () => 0.99 }).roll, 12);
});

check("rumour checks grade accuracy on d100 and compare against a DC", () => {
  assert.equal(rumorCheck({ roll: 3 }).quality.key, "false");
  assert.equal(rumorCheck({ roll: 20 }).quality.key, "exaggerated");
  assert.equal(rumorCheck({ roll: 21 }).quality.key, "partial");
  assert.equal(rumorCheck({ roll: 90 }).quality.key, "accurate");
  assert.equal(rumorCheck({ roll: 91 }).quality.key, "true");
  assert.equal(rumorCheck({ roll: 100 }).quality.key, "true");
  assert.equal(rumorCheck({ roll: 49, dc: 50 }).verified, false);
  assert.equal(rumorCheck({ roll: 50, dc: 50 }).verified, true);
  assert.equal(rumorCheck({ roll: 85, rumor: { text: "dragon", bonus: 10 } }).total, 95);
  assert.equal(rumorCheck({ roll: 85, rumor: { text: "dragon", bonus: 10 } }).quality.key, "true");
  assert.equal(rumorCheck({ rumor: "a warning", roll: 50 }).rumor, "a warning");

  const input = { rumor: { text: "a warning", modifier: 2 }, roll: 50 };
  const before = JSON.stringify(input);
  const result = rumorCheck(input);
  assert.equal(JSON.stringify(input), before);
  assert.notEqual(result.rumor, input.rumor);
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.quality));
  assert.equal(rumorCheck({ rng: () => 0.99 }).roll, 100);
  assert.equal(rumorCheck({ rng: () => 0 }).roll, 1);
});

check("monthly summary applies stances, events, shifts and hooks", () => {
  const input = {
    factions: [
      { name: "Duke", stance: "friendly", morale: 3, confidence: 2 },
      { name: "Guild", stance: "hostile", morale: 1, confidence: 1 }
    ],
    events: [
      { key: "plague", title: "Plague", faction: "Duke", morale: -2, confidence: -1, hook: "Find the source" },
      { key: "ruins", title: "Ruins", hook: "Already handled", resolved: true },
      { key: "bandits", title: "Bandits", faction: "Guild", morale: -1 }
    ],
    realmChanges: [
      { realm: "A", type: "border", shift: 2, hook: "Dispute with B" },
      { realm: "B", type: "tax", delta: -1, resolved: true, hook: "Old quarrel" },
      { realm: "C", magnitude: 4 }
    ]
  };
  const before = JSON.stringify(input);
  const month = campaignMonth(input);
  assert.equal(JSON.stringify(input), before);

  assert.deepEqual(month.factions[0], {
    name: "Duke", stance: "friendly", morale: 0, confidence: 2, moraleDelta: -3, confidenceDelta: 0
  });
  assert.deepEqual(month.factions[1], {
    name: "Guild", stance: "hostile", morale: 2, confidence: -1, moraleDelta: 1, confidenceDelta: -2
  });
  assert.equal(month.moraleDelta, -2);
  assert.equal(month.confidenceDelta, -2);
  assert.deepEqual(month.shifts, [
    { realm: "A", type: "border", magnitude: 2 },
    { realm: "B", type: "tax", magnitude: -1 },
    { realm: "C", type: "change", magnitude: 4 }
  ]);
  assert.deepEqual(month.unresolvedHooks, [
    { source: "Plague", text: "Find the source" },
    { source: "A", text: "Dispute with B" }
  ]);
  assert.equal(month.events.length, 3);
  assert.equal(month.realmChanges.length, 3);
  month.events[0].title = "changed";
  assert.equal(input.events[0].title, "Plague");

  const empty = campaignMonth();
  assert.deepEqual(empty.factions, []);
  assert.deepEqual(empty.shifts, []);
  assert.deepEqual(empty.unresolvedHooks, []);
  assert.equal(empty.moraleDelta, 0);
});

check("session XP rewards clever plans above combat", () => {
  assert.equal(sessionXp({ cleverPlan: true, xpBase: 100 }), 150);
  assert.equal(sessionXp({ combat: true, xpBase: 100 }), 100);
  assert.equal(sessionXp({ cleverPlan: true, combat: true, xpBase: 100 }), 150);
  assert.equal(sessionXp({ xpBase: 100 }), 0);
  assert.equal(sessionXp({ cleverPlan: true, xpBase: 101 }), 151);
  assert.equal(sessionXp({ combat: true, xpBase: -50 }), 0);
});

check("watch schedule divides time into four-hour watches", () => {
  assert.deepEqual(watchSchedule(10), { hours: 10, watchHours: 4, watches: 2, remainder: 2 });
  assert.deepEqual(watchSchedule(8), { hours: 8, watchHours: 4, watches: 2, remainder: 0 });
  assert.deepEqual(watchSchedule(3), { hours: 3, watchHours: 4, watches: 0, remainder: 3 });
  assert.deepEqual(watchSchedule(0), { hours: 0, watchHours: 4, watches: 0, remainder: 0 });
  assert.deepEqual(watchSchedule(-4), { hours: 0, watchHours: 4, watches: 0, remainder: 0 });
  assert.deepEqual(watchSchedule(10.5), { hours: 10.5, watchHours: 4, watches: 2, remainder: 2.5 });
});
