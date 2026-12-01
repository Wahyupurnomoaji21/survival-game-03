// main.js — WHITEOUT game loop: state machine, crafting, beacon, wraith spawns,
// blizzard wind, score, and the deterministic ?shot= screenshot hook.
import { CFG, RECIPES, BEACON_COST, BEACON_NAME } from './config.js';
import { World } from './world.js';
import { Player, Wraith } from './entities.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { AudioSys } from './audio.js';
import { applyShot } from './shots.js';
import { makeRng } from './random.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || CFG.seed);

class Game {
  constructor() {
    this.world = new World(seed);
    this.player = new Player(this.world.camp.x, this.world.camp.y + 90);
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas);
    this.audio = new AudioSys();
    this.wraiths = [];
    this.cam = { x: 0, y: 0 };
    this.state = 'title';       // title | play | dead | win
    this.craftOpen = false;
    this.t = 0;
    this.score = 0;
    this.banner = '';
    this.bannerT = 0;
    this.winText = '';
    this.beaconLitAt = 0;
    this.lastDay = 1;
    this.spawnT = 0;
    this._lastWeather = this.world.weather;
    this.rng = makeRng(seed + 99);
  }

  get scoreNow() {
    const p = this.player, w = this.world;
    return (w.day - 1) * 100 + p.kills * 25 + p.gathered * 2 + p.built * 15 + p.crafted * 10 + (this.beaconLitAt > 0 ? 250 : 0);
  }

  start() {
    this.state = 'play';
    this.banner = 'DAY 1 — Gather before the storm';
    this.bannerT = 3;
    this.audio.ensure();
  }

  restart() {
    const fresh = new Game();
    Object.assign(this, fresh);
    this.renderer = fresh.renderer;
    this.input = fresh.input;
    this.audio = fresh.audio;
    this.state = 'title';
  }

  craft(recipe) {
    const p = this.player;
    if (Object.entries(recipe.cost).some(([k, v]) => (p.inv[k] || 0) < v)) {
      this.audio.denied();
      return false;
    }
    for (const [k, v] of Object.entries(recipe.cost)) p.inv[k] -= v;
    p.crafted += 1;
    if (recipe.id === 'axe') p.gear.axe = true;
    if (recipe.id === 'torch') p.gear.torch = true;
    if (recipe.id === 'shoes') p.gear.shoes = true;
    if (recipe.id === 'campfire') {
      this.world.fires.push({ x: p.x + 46, y: p.y + 20, lit: true, fuel: 240 });
      p.built.campfire += 1;
      this.audio.fire();
    }
    const shelterKind = { windbreak: 'windbreak', snowcave: 'snowcave', hut: 'hut', lodge: 'lodge' }[recipe.id];
    if (shelterKind) {
      const tier = { windbreak: 1, snowcave: 2, hut: 3, lodge: 4 }[recipe.id];
      this.world.shelters.push({ kind: shelterKind, tier, x: p.x + 52, y: p.y + 26, r: 74 + tier * 10 });
      p.built[shelterKind === 'snowcave' ? 'snowcave' : shelterKind] += 1;
    }
    if (recipe.id === 'bandage') { p.inv.bandage = (p.inv.bandage || 0) + 1; }
    if (recipe.id === 'stew') { p.inv.stew = (p.inv.stew || 0) + 1; }
    this.world.addFloater(p.x, p.y - 36, `CRAFTED: ${recipe.name.toUpperCase()}`, '#7ee787');
    this.world.burst(p.x, p.y - 10, '#7ee787', 12, 120);
    this.audio.craft();
    return true;
  }

  useConsumable() {
    const p = this.player;
    if (p.eatCd > 0) return;
    if ((p.inv.stew || 0) > 0) {
      p.inv.stew -= 1;
      p.hunger = Math.min(100, p.hunger + 45);
      p.warmth = Math.min(100, p.warmth + 10);
      p.eatCd = 0.5;
      this.world.addFloater(p.x, p.y - 34, '+45 FOOD +10 WARMTH', '#a8e063');
      this.audio.pickup();
      return;
    }
    if ((p.inv.bandage || 0) > 0 && p.hp < 100) {
      p.inv.bandage -= 1;
      p.heal(30);
      p.eatCd = 0.5;
      this.world.addFloater(p.x, p.y - 34, '+30 HP', '#7ee787');
      this.audio.pickup();
      return;
    }
    p.eat('berry', this.world);
  }

  tryBeacon() {
    const p = this.player, w = this.world;
    const d = Math.hypot(p.x - w.cairn.x, p.y - w.cairn.y);
    if (d > 130) return false;
    if (!w.beacon) {
      if (Object.entries(BEACON_COST).some(([k, v]) => (p.inv[k] || 0) < v)) {
        this.audio.denied();
        w.addFloater(w.cairn.x, w.cairn.y - 70, `NEED ${Object.entries(BEACON_COST).map(([k, v]) => `${v} ${k.toUpperCase()}`).join(' · ')}`, '#ff8a7a');
        return false;
      }
      for (const [k, v] of Object.entries(BEACON_COST)) p.inv[k] -= v;
      w.beacon = { x: w.cairn.x, y: w.cairn.y, lit: false };
      p.built.beacon += 1;
      this.world.addFloater(w.cairn.x, w.cairn.y - 70, 'BEACON BUILT — press B to light it', '#ffe9b0');
      this.audio.craft();
      return true;
    }
    if (!w.beacon.lit) {
      w.beacon.lit = true;
      this.beaconLitAt = this.t;
      this.banner = 'THE BEACON BURNS — rescue is coming!';
      this.bannerT = 4;
      this.audio.beacon();
      return true;
    }
    return false;
  }

  spawnWraiths(dt) {
    const w = this.world;
    if (!w.isNight()) return;
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    const cap = Math.min(2 + Math.floor(w.day / 2), 6);
    if (this.wraiths.length >= cap) { this.spawnT = 4; return; }
    // Spawn just outside the camera, upwind in the storm.
    const p = this.player;
    const ang = this.rng() * Math.PI * 2;
    const dist = 720 + this.rng() * 260;
    const x = Math.max(40, Math.min(CFG.worldW - 40, p.x + Math.cos(ang) * dist));
    const y = Math.max(40, Math.min(CFG.worldH - 40, p.y + Math.sin(ang) * dist));
    this.wraiths.push(new Wraith(x, y, this.rng));
    this.spawnT = Math.max(3, 11 - w.day);
    if (this.wraiths.length === 1 || this.rng() < 0.4) this.audio.wraith();
  }

  update(dt) {
    this.t += dt;
    this.bannerT = Math.max(0, this.bannerT - dt);
    const w = this.world, p = this.player;
    if (this.state === 'title') {
      w.update(dt, p);
      if (this.input.hit('Enter', ' ') || this.input.clicks.length > 0) this.start();
      this.input.poll();
      return;
    }
    if (this.state === 'dead' || this.state === 'win') {
      if (this.input.hit('r', 'R', 'Enter', ' ')) this.restart();
      this.input.poll();
      return;
    }
    // --- play ---
    if (this.input.hit('m', 'M')) this.audio.toggleMute();
    if (this.input.hit('c', 'C')) { this.craftOpen = !this.craftOpen; this.audio.ensure(); this.input.poll(); return; }
    if (this.input.hit('Escape') && this.craftOpen) { this.craftOpen = false; this.input.poll(); return; }
    if (this.craftOpen) {
      for (const r of RECIPES) if (this.input.hit(r.key)) this.craft(r);
      this.input.poll();
      return; // paused while crafting
    }
    if (this.input.hit('r', 'R')) { this.restart(); return; }
    if (this.input.hit('q', 'Q')) this.useConsumable();
    if (this.input.hit('b', 'B')) this.tryBeacon();
    if (this.input.hit(' ') || this.input.mouse.down) {
      if (p.gear.axe) {
        const hit = p.swingAxe(w, this.wraiths);
        this.audio.swing();
        if (hit) this.audio.hit();
      } else {
        this.audio.denied();
        w.addFloater(p.x, p.y - 36, 'CRAFT AN ICE AXE FIRST (C, then 1)', '#ff8a7a');
      }
    }
    // Movement + blizzard wind push.
    const ax = this.input.axis();
    w._sprintKey = this.input.down('Shift');
    p.move(ax.x, ax.y, dt, w);
    if (w.weather === 'blizzard') {
      p.x = Math.max(30, Math.min(CFG.worldW - 30, p.x + CFG.blizzardWind * w.windDir * dt * 0.5));
    }
    // Gather while holding E near a node.
    if (this.input.down('e', 'E')) p.gather(dt, w);
    else { p.gatherTarget = null; p.gatherT = 0; }
    // World + vitals.
    const prevWeather = w.weather;
    w.update(dt, p);
    p.update(dt, w);
    if (w.weather !== prevWeather) {
      if (w.weather === 'blizzard') { this.audio.rumble(); this.banner = '❄ BLIZZARD — get to fire or shelter!'; this.bannerT = 3.5; }
      if (prevWeather === 'blizzard') { this.banner = 'The storm passes… for now.'; this.bannerT = 2.5; }
    }
    if (w.avalanche.phase === 'warn' && w.avalanche.t > CFG.avalancheWarn - 0.1) this.audio.rumble();
    if (w.avalanche.phase === 'slide' && !w.avalanche._sounded) { w.avalanche._sounded = true; this.audio.avalanche(); }
    if (w.avalanche.phase === 'idle') w.avalanche._sounded = false;
    // Wraiths.
    this.spawnWraiths(dt);
    for (const wr of this.wraiths) wr.update(dt, this);
    this.wraiths = this.wraiths.filter((wr) => wr.hp > 0);
    // Wind audio follows the storm.
    this.audio._lastWind = w.weather === 'blizzard' ? 1 : w.weather === 'snow' ? 0.45 : 0.12;
    this.audio.setWind(this.audio._lastWind);
    // Dawn of a new day.
    if (w.day !== this.lastDay) {
      this.lastDay = w.day;
      this.banner = `DAY ${w.day} — You survived the night`;
      this.bannerT = 3;
      this.audio.pickup();
    }
    // Win / lose.
    if (p.dead) {
      this.state = 'dead';
      this.score = this.scoreNow;
      this.audio.lose();
    } else if (w.day > CFG.totalNights) {
      this.state = 'win';
      this.winText = 'DAWN OF DAY 8 — You outlasted the ridge.';
      this.score = this.scoreNow;
      this.audio.win();
    } else if (w.beacon && w.beacon.lit && this.t - this.beaconLitAt > 25) {
      this.state = 'win';
      this.winText = 'THE BEACON BURNS — rescue is coming down the ridge.';
      this.score = this.scoreNow + 250;
      this.audio.win();
    }
    this.score = this.scoreNow;
    // Camera follows the player, clamped to the world.
    this.cam.x = Math.max(0, Math.min(CFG.worldW - CFG.viewW, p.x - CFG.viewW / 2));
    this.cam.y = Math.max(0, Math.min(CFG.worldH - CFG.viewH, p.y - CFG.viewH / 2));
    this.input.poll();
  }

  frame(dt) {
    this.update(dt);
    this.renderer.draw(this, dt);
  }
}

const game = new Game();
window.__game = game;

if (shotName) {
  // Deterministic screenshot: build one settled frame, no loop, no audio.
  try {
    applyShot(game, shotName);
  } catch (err) {
    window.__shotReady = false;
    window.__shotError = String(err && err.stack || err);
  }
} else {
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    try { game.frame(dt); } catch (err) { console.error(err); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
