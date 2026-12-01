// config.js — WHITEOUT tuning: a blizzard survival game on a frozen ridge.
// All numbers live here so the play-test can retune without touching logic.
export const CFG = {
  viewW: 1280, viewH: 720,
  worldW: 3200, worldH: 2400,
  seed: 20261130,
  dayLength: 90,            // seconds per full day (dawn -> dawn)
  totalNights: 7,          // survive 7 nights; dawn of day 8 = win
  playerSpeed: 205,
  sprintMult: 1.55,
  staminaMax: 100,
  staminaSprintDrain: 22,  // per second
  staminaRegen: 14,
  climbCost: 9,            // stamina per second while moving uphill (north)
  hpMax: 100, hungerMax: 100, warmthMax: 100,
  hungerDrain: 0.55,      // per second
  warmthDrainClearDay: 0.35,
  warmthDrainSnow: 0.9,
  warmthDrainBlizzard: 3.4,
  warmthDrainNight: 0.9,  // added at night
  warmthNearFire: 6.5,    // per second inside a lit fire's glow
  warmthInShelter: 5.0,   // per second inside any shelter, more for better tiers
  warmthTorch: 1.2,       // holding a lit torch slows the drain
  coldDamage: 2.2,        // hp per second while warmth is 0
  starveDamage: 1.6,      // hp per second while hunger is 0
  gatherTime: 0.55,       // seconds of holding E per yield tick
  gatherRange: 74,
  attackRange: 92,
  attackArc: 1.15,
  attackDamage: 1,
  attackCooldown: 0.42,
  wraithHp: 3,
  wraithSpeed: 118,
  wraithDamage: 9,
  wraithFireFear: 150,    // wraiths will not enter this radius of a lit fire
  avalancheWarn: 2.4,     // seconds of rumble before the wave
  avalancheSpeed: 460,
  avalancheDamage: 26,
  blizzardWind: 62,       // px/s sideways push during a blizzard
  // Altitude: y < 700 is the high ridge (colder, iron + crystal), y > 1700 the treeline (warmer).
  ridgeY: 700, treelineY: 1700,
  coldPerAltitude: 1.0,   // extra warmth drain at the ridge, scaled 0..1
  warmPerLowland: 0.55,   // less drain near the treeline
};

// Recipes: key -> { name, cost, desc }. Craft with C then the digit key.
export const RECIPES = [
  { key: '1', id: 'axe',      name: 'Ice Axe',      cost: { timber: 3, stone: 2 },            desc: 'Swing with SPACE. +gather, fights wraiths.' },
  { key: '2', id: 'torch',    name: 'Storm Torch',  cost: { timber: 2, fiber: 2 },            desc: 'Light in the whiteout. Slows freezing.' },
  { key: '3', id: 'shoes',    name: 'Snowshoes',    cost: { timber: 2, rope: 1 },             desc: 'No slowdown in deep snow. +15% speed.' },
  { key: '4', id: 'campfire', name: 'Campfire',     cost: { timber: 4, stone: 3 },            desc: 'Warmth + light. Wraiths fear its glow.' },
  { key: '5', id: 'windbreak', name: 'Windbreak',   cost: { timber: 3, fiber: 2 },            desc: 'Shelter tier 1. Blocks wind chill.' },
  { key: '6', id: 'snowcave', name: 'Snow Cave',    cost: { snow: 8, timber: 2 },             desc: 'Shelter tier 2. Warm inside, even in blizzard.' },
  { key: '7', id: 'hut',      name: 'Timber Hut',   cost: { timber: 8, stone: 4, rope: 2 },   desc: 'Shelter tier 3. Restores warmth fast.' },
  { key: '8', id: 'lodge',    name: 'Stone Lodge',  cost: { stone: 10, timber: 6, iron: 2 },  desc: 'Shelter tier 4. A real roof over the storm.' },
  { key: '9', id: 'bandage',  name: 'Frost Bandage', cost: { fiber: 3, ice: 1 },              desc: 'Press Q to heal +30 HP.' },
  { key: '0', id: 'stew',     name: 'Berry Stew',   cost: { frostberry: 3, ice: 1 },          desc: 'Press Q to eat: +45 hunger, +10 warmth.' },
];

export const BEACON_COST = { timber: 10, stone: 8, iron: 4, rope: 2 };
export const BEACON_NAME = 'Summit Beacon';

// Weather cycle: [weather, min seconds, max seconds] — the ridge never stays calm long.
export const WEATHER_TABLE = [
  { kind: 'clear',    min: 22, max: 40 },
  { kind: 'snow',     min: 18, max: 32 },
  { kind: 'blizzard', min: 14, max: 26 },
];
export const WEATHER_NEXT = { clear: ['snow', 'clear'], snow: ['blizzard', 'clear', 'snow'], blizzard: ['snow', 'clear'] };

export const WIN_TEXT = 'DAWN OF DAY 8 — You outlasted the ridge.';
export const BEACON_WIN_TEXT = 'THE BEACON BURNS — rescue is coming down the ridge.';
