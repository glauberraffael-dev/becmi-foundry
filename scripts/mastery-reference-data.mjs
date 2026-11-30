/**
 * Foundry-safe reference tables for the optional Weapon Mastery rules.
 *
 * These are compact transcriptions from the Rules Cyclopedia chapters 4, 5
 * and 8 (PDF pp. 62-81 and 147). The build tools import the same constants, so
 * the journals and the macro API cannot drift apart. Static lookups stay here;
 * only explicit die rolls become RollTable documents.
 */

// Basic weapons table, PDF pp. 62-63 (save bonus and weapon effects).
export const BASIC_SPECIAL_EFFECTS = [
  ["Up to 1 HD", "Save bonus None; Blackjack Knockout; Bola/Net/Whip Entangle; Blowgun By poison"],
  ["1+1 to 3 HD", "Save +1; Knockout; Entangle; By poison"],
  ["3+1 to 6 HD", "Save +2; Stun; Slow; By poison"],
  ["6+1 to 9 HD", "Save +3; Stun; Slow; By poison"],
  ["9+1 to 12 HD", "Save +4; Delay; Delay; By poison"],
  ["12+ HD", "Save +5; Delay; Delay; By poison"]
];

// Travel by ship, Chapter 8 (passage fares are looked up, not rolled).
export const PASSAGE = [
  ["First class", "1 mile per sp, minimum 35 sp"],
  ["Second class", "5 miles per sp, minimum 10 sp"],
  ["Third class", "20 miles per sp, minimum 2 sp"]
];

// Two-weapon penalties from the Weapon Mastery chapter.
export const WEAPON_PENALTIES = [
  ["Basic second weapon", "Cannot be reduced below Basic"],
  ["Unskilled second weapon", "Cannot be used for the second attack"],
  ["Second attack", "-4 attack roll and -1 mastery level"],
  ["Cestus / shield weapons", "No off-hand penalty (horned, knife, sword shield)"],
  ["Tusked shield", "Two attacks, neither at an off-hand penalty"],
  ["Maximum extra attacks", "+1 attack per round from all optional rules combined"]
];

// The five "§" special-effect tables, PDF pp. 80-81.
export const EFFECTS_BLOWGUN_NET = [
  ["Up to 1 HD", "Save None; Blowgun death; Net entangle"],
  ["1+1 to 3 HD", "Save +1; Blowgun lose 75% hp + paralysis; Net entangle"],
  ["3+1 to 6 HD", "Save +2; Blowgun lose 50% hp + paralysis; Net slow"],
  ["6+1 to 9 HD", "Save +3; Blowgun lose 50% hp; Net slow"],
  ["9+1 to 12 HD", "Save +4; Blowgun lose 25% hp; Net delay"],
  ["12+1 to 16 HD", "Save +5; Blowgun lose 25% hp; Net delay"],
  ["16+1 HD", "Save +5; Blowgun lose 10% hp; Net delay"]
];

export const EFFECTS_BLACKJACK = [
  ["Up to 1 HD", "Save None; knockout at all mastery levels"],
  ["1+1 to 3 HD", "Save +1; knockout at all mastery levels"],
  ["3+1 to 6 HD", "Save +2; Basic/Skilled stun, Expert/GM knockout"],
  ["6+1 to 9 HD", "Save +3; Basic/Skilled stun, Expert stun, GM knockout"],
  ["9+1 to 12 HD", "Save +4; Basic/Skilled delay, Expert stun, GM stun"],
  ["12+1 to 16 HD", "Save +5; Basic/Skilled delay, Expert delay, GM stun"],
  ["16+1 HD", "Save +5; delay at all mastery levels"]
];

export const EFFECTS_BOLA_WHIP = [
  ["Up to 1 HD", "Save None; entangle at all mastery levels"],
  ["1+1 to 3 HD", "Save +1; entangle at all mastery levels"],
  ["3+1 to 6 HD", "Save +2; Basic/Skilled slow, Expert/GM entangle"],
  ["6+1 to 9 HD", "Save +3; Basic/Skilled slow, Expert slow, GM entangle"],
  ["9+1 to 12 HD", "Save +4; Basic/Skilled delay, Expert slow, GM slow"],
  ["12+1 to 16 HD", "Save +5; Basic/Skilled delay, Expert delay, GM slow"],
  ["16+1 HD", "Save +5; delay at all mastery levels"]
];

/** Lookup keys accepted by game.becmi.specialEffects.table(). */
export const SPECIAL_EFFECT_TABLES = Object.freeze({
  basic: BASIC_SPECIAL_EFFECTS,
  blowgun: EFFECTS_BLOWGUN_NET,
  net: EFFECTS_BLOWGUN_NET,
  blackjack: EFFECTS_BLACKJACK,
  bola: EFFECTS_BOLA_WHIP,
  whip: EFFECTS_BOLA_WHIP,
  penalties: WEAPON_PENALTIES
});
