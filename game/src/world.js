// world.js — the frozen ridge: altitude terrain, weather, avalanches, day clock,
// resource nodes, shelters and campfires. Everything the player gathers, builds
// or hides from lives here.
import { CFG } from './config.js';
import { makeRng, rngRange, rngInt, rngPick, rngChance, smoothNoise } from './random.js';

export const NODE_YIELD = {
  pine:  { res: 'timber', n: 3, label: '+3 TIMBER' },
  rock:  { res: 'stone',  n: 3, label: '+3 STONE' },
  berry: { res: 'frostberry', n: 3, label: '+3 FROSTBERRY' },
  shrub: { res: 'fiber',  n: 2, label: '+2 FIBER' },
  iron:  { res: 'iron',   n: 2, label: '+2 IRON' },
  ice:   { res: 'ice',    n: 3, label: '+3 ICE' },
  snow:  { res: 'snow',   n: 4, label: '+4 SNOW' },
};

export class World {
  constructor(seed) {
    this.rng = makeRng(seed);
    this.time = 0.08;              // 0 = dawn, 1 = next dawn
    this.day = 1;
    this.weather = 'clear';
    this.weatherT = 26;            // seconds left in this weather
    this.forecast = 'snow';        // what comes next (shown on HUD)
    this.windDir = 1;              // -1 or +1, flips with the weather
    this.snowflakes = [];          // screen-space storm particles, spawned in render range
    for (let i = 0; i < 260; i++) this.snowflakes.push(this._flake(true));
    this.nodes = [];
    this.shelters = [];            // {kind, tier, x, y, r}
    this.fires = [];               // {x, y, lit, fuel}
    this.boulders = [];            // avalanche cover: {x, y, r}
    this.floaters = [];            // {x, y, text, color, t}
    this.particles = [];           // {x, y, vx, vy, color, t, life, size}
    this.avalanche = { phase: 'idle', t: 0, laneX: 0, laneW: 420, y: 0, hitDone: false };
    this.avalancheCooldown = 55;   // seconds until the first slide can start
    this.beacon = null;            // {x, y, lit} — built at the summit cairn
    this.cairn = { x: CFG.worldW / 2 + 260, y: 300 };  // summit beacon site
    this.camp = { x: CFG.worldW / 2, y: 1560 };        // base camp, mid-slope
    this._genTerrain();
    this._seedCamp();
  }

  _flake(anywhere) {
    return {
      x: this.rng() * CFG.viewW, y: anywhere ? this.rng() * CFG.viewH : -8,
      s: rngRange(this.rng, 1, 3.4), v: rngRange(this.rng, 42, 130),
      drift: rngRange(this.rng, -22, 22), ph: this.rng() * Math.PI * 2,
    };
  }

  _genTerrain() {
    const rng = this.rng;
    const scatter = (kind, count, yLo, yHi, minGap) => {
      const placed = [];
      let guard = 0;
      while (placed.length < count && guard++ < count * 30) {
        const x = rngRange(rng, 90, CFG.worldW - 90);
        const y = rngRange(rng, yLo, yHi);
        if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < minGap)) continue;
        if (Math.hypot(x - this.camp.x, y - this.camp.y) < 190) continue;
        placed.push({ kind, x, y, hp: kind === 'pine' ? 3 : kind === 'iron' ? 4 : 2, maxHp: 0 });
        placed[placed.length - 1].maxHp = placed[placed.length - 1].hp;
      }
      this.nodes.push(...placed);
    };
    scatter('pine', 64, 1150, 2350, 110);   // frozen pines crowd the treeline
    scatter('pine', 14, 700, 1150, 130);    // a few hardy pines higher up
    scatter('rock', 46, 500, 2300, 120);
    scatter('berry', 26, 1000, 2200, 130);  // frostberry bushes
    scatter('shrub', 30, 900, 2300, 120);   // alpine fiber shrubs
    scatter('iron', 16, 180, 700, 140);     // iron veins on the high ridge
    scatter('ice', 22, 350, 1500, 130);     // blue ice patches
    scatter('snow', 30, 300, 2300, 110);    // deep snow drifts to pack
    for (let i = 0; i < 22; i++) {
      this.boulders.push({ x: rngRange(rng, 120, CFG.worldW - 120), y: rngRange(rng, 260, 2200), r: rngRange(rng, 26, 46) });
    }
  }

  _seedCamp() {
    // Base camp starts with one lit fire and a windbreak so night one is survivable.
    this.fires.push({ x: this.camp.x + 60, y: this.camp.y - 30, lit: true, fuel: 999 });
    this.shelters.push({ kind: 'windbreak', tier: 1, x: this.camp.x - 90, y: this.camp.y + 40, r: 74 });
  }

  altitudeAt(y) {
    // 0 at the treeline (warm), 1 at the summit ridge (bitter).
    const t = (CFG.treelineY - y) / (CFG.treelineY - CFG.ridgeY);
    return Math.max(0, Math.min(1, t));
  }
  snowDepthAt(x, y) {
    return 0.35 + 0.65 * smoothNoise(x * 0.004, y * 0.004, CFG.seed + 7);
  }
  isNight() { return this.time >= 0.55; }
  daylight() {
    // 1 at noon, 0 deep at night — drives the light level.
    if (this.time < 0.55) return 0.25 + 0.75 * Math.sin((this.time / 0.55) * Math.PI);
    const nt = (this.time - 0.55) / 0.45;
    return 0.22 * (1 - Math.sin(nt * Math.PI) * 0.55);
  }
  weatherCold() {
    return this.weather === 'blizzard' ? 1 : this.weather === 'snow' ? 0.45 : 0;
  }

  nearestNode(x, y, range) {
    let best = null, bd = range;
    for (const n of this.nodes) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  nearestFire(x, y) {
    let best = null, bd = Infinity;
    for (const f of this.fires) {
      if (!f.lit) continue;
      const d = Math.hypot(f.x - x, f.y - y);
      if (d < bd) { bd = d; best = f; }
    }
    return best ? { fire: best, d: bd } : null;
  }
  shelterAt(x, y) {
    let best = null;
    for (const s of this.shelters) {
      if (Math.hypot(s.x - x, s.y - y) < s.r && (!best || s.tier > best.tier)) best = s;
    }
    return best;
  }
  behindBoulder(x, y) {
    return this.boulders.some((b) => Math.hypot(b.x - x, b.y - y) < b.r + 26);
  }

  addFloater(x, y, text, color) { this.floaters.push({ x, y, text, color, t: 0 }); }
  burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2, v = rngRange(this.rng, 20, speed);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, color, t: 0, life: rngRange(this.rng, 0.4, 0.9), size: rngRange(this.rng, 2, 4.5) });
    }
  }

  update(dt, player) {
    // Day clock.
    this.time += dt / CFG.dayLength;
    if (this.time >= 1) { this.time -= 1; this.day += 1; }
    // Weather.
    this.weatherT -= dt;
    if (this.weatherT <= 0) this._rollWeather();
    // Fires burn down (the camp's starter fire is endless).
    for (const f of this.fires) if (f.lit && f.fuel < 900) { f.fuel -= dt; if (f.fuel <= 0) f.lit = false; }
    // Avalanche schedule: from day 2, slides come more often.
    this.avalancheCooldown -= dt;
    const av = this.avalanche;
    if (av.phase === 'idle' && this.avalancheCooldown <= 0 && this.day >= 2) {
      av.phase = 'warn'; av.t = CFG.avalancheWarn;
      av.laneX = rngRange(this.rng, 300, CFG.worldW - 300);
      av.laneW = rngRange(this.rng, 340, 520);
      av.y = -80; av.hitDone = false;
    } else if (av.phase === 'warn') {
      av.t -= dt;
      if (av.t <= 0) { av.phase = 'slide'; av.y = 0; }
    } else if (av.phase === 'slide') {
      av.y += CFG.avalancheSpeed * dt;
      if (!av.hitDone && player && Math.abs(player.x - av.laneX) < av.laneW / 2 && Math.abs(player.y - av.y) < 60) {
        if (!this.behindBoulder(player.x, player.y)) {
          player.hurt(CFG.avalancheDamage, 'avalanche');
          this.addFloater(player.x, player.y - 40, 'AVALANCHE!', '#ff6b5e');
          this.burst(player.x, player.y, '#ffffff', 26, 260);
        } else {
          this.addFloater(player.x, player.y - 40, 'SHELTERED!', '#9fe8ff');
        }
        av.hitDone = true;
      }
      if (av.y > CFG.worldH + 200) {
        av.phase = 'idle';
        this.avalancheCooldown = rngRange(this.rng, 55, 95) - Math.min(30, (this.day - 2) * 8);
      }
    }
    // Floaters + particles.
    for (const f of this.floaters) { f.t += dt; f.y -= 26 * dt; }
    this.floaters = this.floaters.filter((f) => f.t < 1.4);
    for (const p of this.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt; }
    this.particles = this.particles.filter((p) => p.t < p.life);
    // Storm flakes drift (screen space, wrapped in render).
    const wind = this.weather === 'blizzard' ? 190 * this.windDir : this.weather === 'snow' ? 45 * this.windDir : 12;
    for (const f of this.snowflakes) {
      f.y += f.v * dt * (this.weather === 'clear' ? 0.25 : 1);
      f.x += (wind + f.drift + Math.sin(f.ph + performance.now() / 900) * 18) * dt;
      if (f.y > CFG.viewH + 8) { Object.assign(f, this._flake(false)); f.y = -8; }
      if (f.x < -10) f.x = CFG.viewW + 8;
      if (f.x > CFG.viewW + 10) f.x = -8;
    }
  }

  _rollWeather() {
    const opts = { clear: ['snow', 'clear'], snow: ['blizzard', 'clear', 'snow'], blizzard: ['snow', 'clear'] }[this.weather];
    const next = rngPick(this.rng, opts);
    // Blizzards get likelier and longer as the week goes on.
    const table = { clear: [22, 40], snow: [18, 32], blizzard: [14, 26] }[next];
    this.weather = next;
    this.weatherT = rngRange(this.rng, table[0], table[1]) * (next === 'blizzard' ? 1 + this.day * 0.06 : 1);
    if (rngChance(this.rng, 0.5)) this.windDir *= -1;
    this.forecast = rngPick(this.rng, { clear: ['snow', 'clear'], snow: ['blizzard', 'clear'], blizzard: ['snow', 'clear'] }[next]);
  }
}
