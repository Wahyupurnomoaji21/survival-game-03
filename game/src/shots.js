// shots.js — deterministic staged scenes for the 4 screenshots (?shot=start|day|night|dawn).
// Each scene sets the ridge, the climber, wraiths and buildings to a fixed, readable
// moment, renders once, and raises window.__shotReady so the capture script knows.
import { CFG } from './config.js';
import { Wraith } from './entities.js';

function placeWraiths(game, spots) {
  game.wraiths = spots.map(([x, y]) => {
    const w = new Wraith(x, y, game.world.rng);
    return w;
  });
}

export function applyShot(game, name) {
  const w = game.world, p = game.player;
  const camp = w.camp;
  // Shared: a lived-in base camp with fire, shelter tiers, and a stocked pack.
  p.inv = { timber: 14, stone: 9, snow: 12, ice: 4, frostberry: 6, fiber: 5, rope: 2, iron: 3 };
  p.gathered = 26; p.built = 4; p.kills = 2; p.crafted = 5;
  p.gear.axe = true; p.gear.torch = true; p.gear.shoes = true;
  w.shelters = [
    { kind: 'windbreak', tier: 1, x: camp.x - 90, y: camp.y + 40, r: 74 },
    { kind: 'snowcave', tier: 2, x: camp.x + 190, y: camp.y + 110, r: 84 },
    { kind: 'hut', tier: 3, x: camp.x - 290, y: camp.y + 170, r: 96 },
  ];
  w.fires = [
    { x: camp.x + 60, y: camp.y - 30, lit: true, fuel: 999 },
    { x: camp.x - 160, y: camp.y + 130, lit: true, fuel: 999 },
  ];
  p.x = camp.x; p.y = camp.y + 90;

  if (name === 'start') {
    game.state = 'title';
    w.time = 0.08; w.day = 1; w.weather = 'clear'; w.forecast = 'snow';
    p.hp = 100; p.hunger = 92; p.warmth = 96;
    placeWraiths(game, []);
  } else if (name === 'day') {
    game.state = 'play';
    w.time = 0.28; w.day = 2; w.weather = 'snow'; w.forecast = 'blizzard';
    p.hp = 96; p.hunger = 78; p.warmth = 88;
    // Mid-chop: climber beside a frozen pine in open ground, axe swung, timber flying.
    // Pick a pine clear of boulders so the player and the floater stay visible.
    const clearPines = w.nodes.filter((n) => n.kind === 'pine' && !w.boulders.some((b) => Math.hypot(b.x - n.x, b.y - n.y) < 150));
    const pool = clearPines.length > 0 ? clearPines : w.nodes.filter((n) => n.kind === 'pine');
    const pine = pool.sort((a, b) => Math.hypot(a.x - (camp.x + 170), a.y - (camp.y - 80)) - Math.hypot(b.x - (camp.x + 170), b.y - (camp.y - 80)))[0];
    p.x = pine.x - 58; p.y = pine.y + 24;
    p.facing = Math.atan2(pine.y - p.y, pine.x - p.x);
    p.swing = 0.65; p.swingAng = p.facing;
    pine.hp = 1;
    w.burst(pine.x, pine.y - 10, '#ffffff', 10, 90);
    w.addFloater(pine.x, pine.y - 72, '+3 TIMBER', '#cfe8ff');
    placeWraiths(game, []);
    game.banner = 'DAY 2 — The storm is gathering';
    game.bannerT = 1;
  } else if (name === 'night') {
    game.state = 'play';
    w.time = 0.78; w.day = 3; w.weather = 'blizzard'; w.forecast = 'snow';
    p.hp = 71; p.hunger = 52; p.warmth = 58;
    p.x = camp.x + 30; p.y = camp.y + 70;
    p.facing = Math.atan2(camp.y - 160 - p.y, camp.x + 180 - p.x);
    p.swing = 0.7; p.swingAng = p.facing;
    // Three wraiths closing in on the firelight — the threat reads through the whiteout.
    placeWraiths(game, [
      [camp.x + 185, camp.y - 45],
      [camp.x + 235, camp.y + 60],
      [camp.x + 130, camp.y - 155],
    ]);
    game.wraiths[0].hp = 1;
    w.addFloater(camp.x + 185, camp.y - 90, '!', '#9fe8ff');
    game.banner = 'BLIZZARD — NIGHT 3';
    game.bannerT = 1;
  } else { // dawn — at the summit: the beacon burns, Day 4 begins
    game.state = 'play';
    w.time = 0.02; w.day = 4; w.weather = 'clear'; w.forecast = 'snow';
    w.beacon = { x: w.cairn.x, y: w.cairn.y, lit: true };
    p.hp = 88; p.hunger = 64; p.warmth = 84;
    // Camp gear hauled up to the summit for the shot: fire, windbreak, stocked pack.
    w.fires = [{ x: w.cairn.x - 150, y: w.cairn.y + 130, lit: true, fuel: 999 }];
    w.shelters = [
      { kind: 'windbreak', tier: 1, x: w.cairn.x + 170, y: w.cairn.y + 150, r: 74 },
      { kind: 'snowcave', tier: 2, x: w.cairn.x - 260, y: w.cairn.y + 60, r: 84 },
    ];
    p.x = w.cairn.x - 60; p.y = w.cairn.y + 130;
    p.facing = -Math.PI / 2;
    p.kills = 5;
    placeWraiths(game, [[w.cairn.x + 380, w.cairn.y - 120]]);
    game.banner = 'DAY 4 — The beacon burns. You survived the night';
    game.bannerT = 1;
  }
  game.score = game.scoreNow;
  // Frame the shot on the player, then render one settled frame.
  game.cam.x = p.x - CFG.viewW / 2;
  game.cam.y = p.y - CFG.viewH / 2;
  game.cam.x = Math.max(0, Math.min(CFG.worldW - CFG.viewW, game.cam.x));
  game.cam.y = Math.max(0, Math.min(CFG.worldH - CFG.viewH, game.cam.y));
  game.renderer.draw(game, 1200);
  window.__shotReady = true;
  window.__shotError = null;
}
