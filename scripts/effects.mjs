/**
 * BECMI conditions and temporary spell effects.
 *
 * Conditions are ordinary Foundry ActiveEffect documents flagged with
 * `flags.becmi.condition`; no new document type or data model is introduced.
 * Mechanical changes use BECMI's descending AC: a lower AC is better.
 */

const ADD = 2;
const OVERRIDE = 5;

/**
 * Curated conditions available on the Actor sheet's Effects tab.
 * `changes` are ActiveEffect changes; flags carry BECMI-only information.
 */
export const BECMI_CONDITIONS = Object.freeze({
  shielded: {
    label: "BECMI.conditions.shielded",
    icon: "icons/svg/shield.svg",
    description: "Shield spell: AC 4 against all attacks, AC 2 against missiles.",
    rounds: 20,
    changes: [
      { key: "system.attributes.acOverride", mode: OVERRIDE, value: "4" },
      { key: "system.attributes.acVsMissiles", mode: OVERRIDE, value: "2" }
    ]
  },
  protectedEvil: {
    label: "BECMI.conditions.protectedEvil",
    icon: "icons/svg/shield.svg",
    description: "Protection from Evil: +1 AC and +1 saving throws.",
    rounds: 12,
    changes: [
      { key: "system.attributes.acBonus", mode: ADD, value: "1" },
      ...saves(+1)
    ],
    statuses: ["blessed"]
  },
  blessed: {
    label: "BECMI.conditions.blessed",
    icon: "icons/svg/ankh.svg",
    description: "Bless: +1 attack, +1 damage and +1 morale.",
    rounds: 6,
    changes: [
      { key: "system.attributes.attackBonus", mode: ADD, value: "1" },
      { key: "system.attributes.damageBonus", mode: ADD, value: "1" },
      { key: "system.attributes.moraleBonus", mode: ADD, value: "1" }
    ]
  },
  hasted: {
    label: "BECMI.conditions.hasted",
    icon: "icons/svg/upgrade.svg",
    description: "Haste: double movement and double normal attacks.",
    rounds: 30,
    changes: [{ key: "system.attributes.initiativeBonus", mode: ADD, value: "1" }],
    flags: { extraAttacks: 1, movementMultiplier: 2 },
    statuses: ["hasted"]
  },
  slowed: {
    label: "BECMI.conditions.slowed",
    icon: "icons/svg/downgrade.svg",
    description: "Slow: half movement and half normal attacks.",
    rounds: 30,
    changes: [{ key: "system.attributes.initiativeBonus", mode: ADD, value: "-1" }],
    flags: { extraAttacks: -1, movementMultiplier: 0.5 },
    statuses: ["slowed"]
  },
  invisibility: {
    label: "BECMI.conditions.invisibility",
    icon: "icons/svg/eye.svg",
    description: "Invisible: attackers suffer a -4 penalty to hit.",
    rounds: 30,
    changes: [],
    flags: { invisible: true },
    statuses: ["invisible"]
  },
  resistFire: {
    label: "BECMI.conditions.resistFire",
    icon: "icons/svg/fire.svg",
    description: "Resist Fire: +2 saving throws against fire.",
    rounds: 10,
    changes: saves(+2)
  },
  resistCold: {
    label: "BECMI.conditions.resistCold",
    icon: "icons/svg/snowflake.svg",
    description: "Resist Cold: +2 saving throws against cold.",
    rounds: 10,
    changes: saves(+2)
  },
  protectionFromLightning: {
    label: "BECMI.conditions.protectionFromLightning",
    icon: "icons/svg/lightning.svg",
    description: "Protection from Lightning negates 1d6 damage per caster level.",
    rounds: 10,
    changes: [],
    flags: { lightningDiceNegated: "@level" }
  },
  paralyzed: {
    label: "BECMI.conditions.paralyzed",
    icon: "icons/svg/paralysis.svg",
    description: "Paralyzed: no movement or attacks.",
    rounds: 10,
    changes: [],
    flags: { incapacitated: true },
    statuses: ["paralysis"]
  },
  sleeping: {
    label: "BECMI.conditions.sleeping",
    icon: "icons/svg/sleep.svg",
    description: "Asleep: no actions until awakened.",
    rounds: 10,
    changes: [],
    flags: { incapacitated: true },
    statuses: ["sleeping", "unconscious"]
  },
  stunned: {
    label: "BECMI.conditions.stunned",
    icon: "icons/svg/stun.svg",
    description: "Stunned: no attacks or spellcasting.",
    rounds: 1,
    changes: [],
    flags: { incapacitated: true },
    statuses: ["stunned"]
  },
  blinded: {
    label: "BECMI.conditions.blinded",
    icon: "icons/svg/blind.svg",
    description: "Blinded: -4 attack and AC penalties.",
    rounds: 10,
    changes: [
      { key: "system.attributes.attackBonus", mode: ADD, value: "-4" },
      { key: "system.attributes.acBonus", mode: ADD, value: "-4" }
    ],
    statuses: ["blind"]
  },
  deafened: {
    label: "BECMI.conditions.deafened",
    icon: "icons/svg/deaf.svg",
    description: "Deafened: hearing-based checks fail.",
    rounds: 10,
    changes: [],
    flags: { deafened: true },
    statuses: ["deaf"]
  },
  charmed: {
    label: "BECMI.conditions.charmed",
    icon: "icons/svg/heart.svg",
    description: "Charmed: the victim regards the caster as a friend.",
    rounds: 10,
    changes: [],
    flags: { charmed: true },
    statuses: ["charmed"]
  },
  silenced: {
    label: "BECMI.conditions.silenced",
    icon: "icons/svg/silence.svg",
    description: "Silenced: no spellcasting or speech.",
    rounds: 10,
    changes: [],
    flags: { silenced: true },
    statuses: ["silence"]
  },
  entangled: {
    label: "BECMI.conditions.entangled",
    icon: "icons/svg/net.svg",
    description: "Entangled: movement is restricted.",
    rounds: 10,
    changes: [],
    flags: { immobilized: true }
  },
  webbed: {
    label: "BECMI.conditions.webbed",
    icon: "icons/svg/web.svg",
    description: "Webbed: movement is restricted until freed.",
    rounds: 10,
    changes: [],
    flags: { immobilized: true }
  },
  poisoned: {
    label: "BECMI.conditions.poisoned",
    icon: "icons/svg/poison.svg",
    description: "Poisoned: save vs. poison or suffer its effects.",
    rounds: 10,
    changes: [],
    flags: { poisoned: true }
  },
  diseased: {
    label: "BECMI.conditions.diseased",
    icon: "icons/svg/disease.svg",
    description: "Diseased: save vs. disease or suffer its effects.",
    rounds: 10,
    changes: [],
    flags: { diseased: true }
  }
});

function saves(bonus) {
  return ["deathRay", "magicWand", "paralysis", "breath", "spells"].map((key) => ({
    key: `system.saveDetail.${key}.mod`,
    mode: ADD,
    value: String(bonus)
  }));
}

/** Spells that apply a condition to the caster when cast from a sheet. */
export const SPELL_EFFECTS = Object.freeze({
  shield: "shielded",
  "protection from evil": "protectedEvil",
  bless: "blessed",
  haste: "hasted",
  slow: "slowed",
  invisibility: "invisibility",
  "invisibility 10' radius": "invisibility",
  "resist fire": "resistFire",
  "resist cold": "resistCold",
  "protection from lightning": "protectionFromLightning",
  "hold person": "paralyzed",
  "hold monster": "paralyzed",
  "hold animal": "paralyzed",
  sleep: "sleeping",
  web: "webbed",
  entangle: "entangled",
  "silence 15' radius": "silenced",
  blindness: "blinded",
  "power word blind": "blinded",
  "power word stun": "stunned",
  fear: "stunned",
  charm: "charmed",
  "charm person": "charmed",
  "charm monster": "charmed",
  "faerie fire": "invisibility"
});

export function conditionKeyForSpell(name) {
  return SPELL_EFFECTS[String(name ?? "").toLocaleLowerCase("en")] ?? "";
}

/** Translate the printed duration into effect rounds (1 turn = 10 rounds). */
export function durationRoundsFromText(text) {
  const value = String(text ?? "").toLocaleLowerCase("en");
  // "X turns per level" is a per-level duration: one turn (10 rounds) per level.
  const scaledTurns = value.match(/(\d+)\s*turns?\s+per\s+level/);
  if (scaledTurns) return Number(scaledTurns[1]) * 10;
  const turns = value.match(/(\d+)\s*turns?/);
  if (turns) return Number(turns[1]) * 10;
  const rounds = value.match(/(\d+)\s*rounds?/);
  if (rounds) return Number(rounds[1]);
  const turnsPerLevel = value.match(/turns?\s+per\s+level/);
  if (turnsPerLevel) return 10;
  return 0;
}

/** Build the ActiveEffect payload for a BECMI condition. */
export function conditionEffectData(key, { rounds, name, source } = {}) {
  const condition = BECMI_CONDITIONS[key];
  if (!condition) return null;
  const effectRounds = Number(rounds) > 0 ? Number(rounds) : condition.rounds;
  return {
    name: name ?? game.i18n.localize(condition.label),
    img: condition.icon,
    description: condition.description,
    changes: foundry.utils.deepClone(condition.changes ?? []),
    statuses: [...(condition.statuses ?? [])],
    duration: effectRounds ? { rounds: effectRounds, seconds: effectRounds * 60 } : {},
    transfer: false,
    flags: {
      becmi: {
        condition: key,
        source: source ?? "condition"
      }
    }
  };
}

/** Create or refresh a condition effect on an actor. */
export async function applyCondition(actor, key, options = {}) {
  if (!actor || !BECMI_CONDITIONS[key]) return null;
  const existing = [...(actor.effects ?? [])].find((effect) =>
    effect.flags?.becmi?.condition === key || effect.name === options.name);
  if (existing) {
    if (options.rounds && existing.duration?.rounds !== options.rounds) {
      await existing.update({ "duration.rounds": options.rounds });
    }
    return existing;
  }
  const data = conditionEffectData(key, options);
  if (!data) return null;
  if (typeof actor.createEmbeddedDocuments === "function") {
    const [created] = await actor.createEmbeddedDocuments("ActiveEffect", [data]);
    return created ?? null;
  }
  if (typeof actor.effects?.create === "function") return actor.effects.create(data);
  return null;
}

/** Remove a condition effect (or any ActiveEffect) from an actor. */
export async function removeCondition(actor, key) {
  if (!actor?.effects) return false;
  const effect = typeof key === "string"
    ? [...actor.effects].find((entry) => entry.id === key
      || entry.flags?.becmi?.condition === key)
    : key;
  if (!effect) return false;
  if (typeof effect.delete === "function") await effect.delete();
  else if (typeof actor.deleteEmbeddedDocuments === "function") {
    await actor.deleteEmbeddedDocuments("ActiveEffect", [effect.id]);
  } else return false;
  return true;
}

/** Apply the condition associated with a cast spell, if any. */
export async function applySpellEffect(actor, spell) {
  const key = conditionKeyForSpell(spell?.name);
  if (!key) return null;
  const rounds = durationRoundsFromText(spell?.system?.duration);
  return applyCondition(actor, key, {
    rounds,
    name: spell.name,
    source: `spell:${spell.name}`
  });
}
