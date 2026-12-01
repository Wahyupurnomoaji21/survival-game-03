// entities.js — the climber and the frost wraiths that hunt in the storm.
import { CFG } from './config.js';
import { rngRange } from './random.js';

export class Player {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.r = 17;
    this.facing = -Math.PI / 2;
    this.hp = CFG.hpMax; this.hunger = 92; this.warmth = 96; this.stamina = CFG.staminaMax;
    this.inv = { timber: 2, stone: 1, snow: 0, ice: 0, frostberry: 2, fiber: 1, rope: 0, iron: 0 };
    this.gear = { axe: false, torch: false, shoes: false };
    this.built = { campfire: 0, windbreak: 1, snowcave: 0, hut: 0, lodge: 0, beacon: 0 };
    this.gathered = 0; this.kills = 0; this.crafted = 0;
    this.swing = 0; this.swingAng = 0; this.swingCd = 0;
    this.gatherT = 0; this.gatherTarget = null;
    this.hurtT = 0; this.dead = false; this.deathCause = '';
    this.walkPh = 0; this.moving = false;
    this.eatCd = 0;
  }

  get speed() {
    let s = CFG.playerSpeed * (this.gear.shoes ? 1.15 : 1);
    return s;
  }

  hurt(amount, cause) {
    if (this.dead) return;
    this.hp -= amount;
    this.hurtT = 0.5;
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.deathCause = cause; }
  }
  heal(amount) { this.hp = Math.min(CFG.hpMax, this.hp + amount); }

  move(dx, dy, dt, world) {
    const sprinting = (dx !== 0 || dy !== 0) && this.stamina > 1 && world._sprintKey;
    let sp = this.speed * (sprinting ? CFG.sprintMult : 1);
    if (sprinting) this.stamina = Math.max(0, this.stamina - CFG.staminaSprintDrain * dt);
    else this.stamina = Math.min(CFG.staminaMax, this.stamina + CFG.staminaRegen * dt);
    // Deep snow slows you unless you wear snowshoes; climbing north costs stamina.
    const deep = world.snowDepthAt(this.x, this.y) > 0.72;
    if (deep && !this.gear.shoes) sp *= 0.72;
    if (dy < 0) {
      this.stamina = Math.max(0, this.stamina - CFG.climbCost * dt * 0.4);
      sp *= 0.92;
    }
    this.x = Math.max(30, Math.min(CFG.worldW - 30, this.x + dx * sp * dt));
    this.y = Math.max(30, Math.min(CFG.worldH - 30, this.y + dy * sp * dt));
    if (dx !== 0 || dy !== 0) {
      this.facing = Math.atan2(dy, dx);
      this.walkPh += dt * 11;
      this.moving = true;
    } else this.moving = false;
  }

  update(dt, world) {
    if (this.dead) return;
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.swingCd = Math.max(0, this.swingCd - dt);
    this.swing = Math.max(0, this.swing - dt * 3.2);
    this.eatCd = Math.max(0, this.eatCd - dt);
    // Hunger always drains; eat berries or stew to refill.
    this.hunger = Math.max(0, this.hunger - CFG.hungerDrain * dt);
    if (this.hunger <= 0) this.hurt(CFG.starveDamage * dt, 'starved');
    // Warmth: cold of the ridge + weather + night, eased by fire, shelter, torch, lowland.
    const alt = world.altitudeAt(this.y);
    let drain = CFG.warmthDrainClearDay
      + world.weatherCold() * (this.weatherBlizzard(world) ? CFG.warmthDrainBlizzard : CFG.warmthDrainSnow)
      + (world.isNight() ? CFG.warmthDrainNight : 0)
      + alt * CFG.coldPerAltitude
      - (1 - alt) * CFG.warmPerLowland * 0.5;
    const fire = world.nearestFire(this.x, this.y);
    const shelter = world.shelterAt(this.x, this.y);
    if (fire && fire.d < 190) {
      // Inside a fire's glow you warm up instead of freezing.
      this.warmth = Math.min(CFG.warmthMax, this.warmth + CFG.warmthNearFire * dt);
    } else if (shelter) {
      const gain = CFG.warmthInShelter * (0.5 + shelter.tier * 0.35);
      this.warmth = Math.min(CFG.warmthMax, this.warmth + gain * dt);
      drain = 0;
    } else {
      if (this.gear.torch) drain -= CFG.warmthTorch;
      this.warmth = Math.max(0, this.warmth - Math.max(0, drain) * dt);
    }
    if (this.warmth <= 0) this.hurt(CFG.coldDamage * dt, 'froze');
    // Gathering progress decays if you stop holding E.
    if (!this.gatherTarget) this.gatherT = 0;
  }

  weatherBlizzard(world) { return world.weather === 'blizzard'; }

  gather(dt, world) {
    const node = world.nearestNode(this.x, this.y, CFG.gatherRange);
    if (!node) { this.gatherTarget = null; return; }
    this.gatherTarget = node;
    const rate = this.gear.axe ? 1.5 : 1;
    this.gatherT += dt * rate;
    if (this.gatherT >= CFG.gatherTime) {
      this.gatherT = 0;
      node.hp -= 1;
      const y = { pine: 'timber', rock: 'stone', berry: 'frostberry', shrub: 'fiber', iron: 'iron', ice: 'ice', snow: 'snow' }[node.kind];
      const n = { pine: 3, rock: 3, berry: 3, shrub: 2, iron: 2, ice: 3, snow: 4 }[node.kind];
      this.inv[y] = (this.inv[y] || 0) + n;
      this.gathered += n;
      const label = { pine: '+3 TIMBER', rock: '+3 STONE', berry: '+3 FROSTBERRY', shrub: '+2 FIBER', iron: '+2 IRON', ice: '+3 ICE', snow: '+4 SNOW' }[node.kind];
      world.addFloater(node.x, node.y - 30, label, '#cfe8ff');
      world.burst(node.x, node.y - 8, '#dfefff', 8, 90);
      if (node.hp <= 0) {
        world.nodes.splice(world.nodes.indexOf(node), 1);
        world.burst(node.x, node.y, '#ffffff', 16, 150);
      }
    }
  }

  swingAxe(world, wraiths) {
    if (this.swingCd > 0 || !this.gear.axe) return false;
    this.swingCd = CFG.attackCooldown;
    this.swing = 1; this.swingAng = this.facing;
    let hitAny = false;
    for (const w of wraiths) {
      const d = Math.hypot(w.x - this.x, w.y - this.y);
      if (d > CFG.attackRange + w.r) continue;
      const ang = Math.atan2(w.y - this.y, w.x - this.x);
      let diff = Math.abs(ang - this.facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < CFG.attackArc) {
        w.hp -= CFG.attackDamage;
        w.flash = 0.3; w.kb = { x: Math.cos(ang) * 320, y: Math.sin(ang) * 320 };
        hitAny = true;
        world.burst(w.x, w.y, '#bfe9ff', 10, 140);
        if (w.hp <= 0) { this.kills += 1; world.addFloater(w.x, w.y - 30, 'WRAITH BANISHED', '#9fe8ff'); }
      }
    }
    return hitAny;
  }

  eat(kind, world) {
    if (this.eatCd > 0) return false;
    if (kind === 'berry' && this.inv.frostberry > 0) {
      this.inv.frostberry -= 1; this.hunger = Math.min(100, this.hunger + 14);
      this.warmth = Math.min(100, this.warmth + 2); this.eatCd = 0.5;
      world.addFloater(this.x, this.y - 34, '+14 FOOD', '#a8e063');
      return true;
    }
    return false;
  }

  score() {
    return 0; // filled by main.js (needs day + beacon state)
  }
}

export class Wraith {
  constructor(x, y, rng) {
    this.x = x; this.y = y;
    this.r = 20;
    this.hp = CFG.wraithHp;
    this.speed = rngRange(rng, CFG.wraithSpeed * 0.85, CFG.wraithSpeed * 1.15);
    this.ph = rngRange(rng, 0, Math.PI * 2);
    this.flash = 0; this.kb = null;
    this.attackCd = 0; this.drift = rngRange(rng, -0.4, 0.4);
  }
  update(dt, game) {
    const p = game.player, w = game.world;
    this.flash = Math.max(0, this.flash - dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.ph += dt * 2;
    if (this.kb) {
      this.x += this.kb.x * dt; this.y += this.kb.y * dt;
      this.kb.x *= 0.86; this.kb.y *= 0.86;
      if (Math.hypot(this.kb.x, this.kb.y) < 12) this.kb = null;
    }
    // Wraiths will not close inside a lit fire's glow — they circle it instead.
    const fire = w.nearestFire(this.x, this.y);
    const dx = p.x - this.x, dy = p.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    let mx = dx / d, my = dy / d;
    if (fire && fire.d < CFG.wraithFireFear) {
      const fx = this.x - fire.fire.x, fy = this.y - fire.fire.y;
      const fd = Math.hypot(fx, fy) || 1;
      mx = fx / fd; my = fy / fd;   // pushed away from the fire
    }
    // Blizzard nights make them faster; clear nights they drift.
    const boost = w.weather === 'blizzard' ? 1.35 : 1;
    this.x += (mx * this.speed * boost + this.drift * 30) * dt;
    this.y += my * this.speed * boost * dt;
    this.x = Math.max(30, Math.min(CFG.worldW - 30, this.x));
    this.y = Math.max(30, Math.min(CFG.worldH - 30, this.y));
    if (d < p.r + this.r + 4 && this.attackCd <= 0) {
      this.attackCd = 1.1;
      p.hurt(CFG.wraithDamage, 'wraith');
      w.addFloater(p.x, p.y - 40, `-${CFG.wraithDamage} HP`, '#ff6b5e');
      w.burst(p.x, p.y, '#9fe8ff', 12, 160);
    }
  }
}
