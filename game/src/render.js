// render.js — layered shaded drawing: snowfield gradients, altitude tint, pine snow
// caps, ice glints, fire glow, aurora, blizzard whiteout, and the full HUD.
// Nothing here is flat vector: every surface gets a gradient, a shadow, or a highlight.
import { CFG, RECIPES, BEACON_NAME } from './config.js';
import { smoothNoise } from './random.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function shade(ctx, x, y, r, color) {
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#06121f';
  ctx.beginPath(); ctx.ellipse(x + 4, y + r * 0.55, r * 0.95, r * 0.38, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.ground = null;   // pre-rendered terrain canvas
  }

  buildGround(world) {
    const g = document.createElement('canvas');
    g.width = CFG.worldW; g.height = CFG.worldH;
    const c = g.getContext('2d');
    // Base snowfield: cold blue-white at the ridge, softer cream-white at the treeline.
    const base = c.createLinearGradient(0, 0, 0, CFG.worldH);
    base.addColorStop(0, '#cdd9e8');
    base.addColorStop(0.35, '#dde7f2');
    base.addColorStop(0.7, '#e9eef4');
    base.addColorStop(1, '#dfe8dd');
    c.fillStyle = base; c.fillRect(0, 0, CFG.worldW, CFG.worldH);
    // Altitude bands + drifts: soft noise blotches.
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * CFG.worldW, y = Math.random() * CFG.worldH;
      const n = smoothNoise(x * 0.006, y * 0.006, CFG.seed + 3);
      const r = 26 + n * 90;
      const grd = c.createRadialGradient(x, y, 0, x, y, r);
      const tint = n > 0.62 ? 'rgba(255,255,255,0.55)' : n < 0.32 ? 'rgba(148,178,214,0.28)' : 'rgba(190,210,232,0.22)';
      grd.addColorStop(0, tint); grd.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = grd;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    // Slope shading: diagonal ridge shadows running down the mountain.
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * CFG.worldW;
      const grd = c.createLinearGradient(x, 0, x + 260, CFG.worldH);
      grd.addColorStop(0, 'rgba(90,120,160,0.10)');
      grd.addColorStop(0.5, 'rgba(90,120,160,0.0)');
      grd.addColorStop(1, 'rgba(255,255,255,0.06)');
      c.fillStyle = grd;
      c.fillRect(x - 60, 0, 340, CFG.worldH);
    }
    // Frozen stream winding down the slope.
    c.save();
    c.strokeStyle = 'rgba(150,205,235,0.85)'; c.lineWidth = 34; c.lineCap = 'round';
    c.beginPath();
    for (let y = 120; y <= CFG.worldH; y += 120) {
      const x = CFG.worldW * 0.22 + Math.sin(y * 0.0035) * 260;
      if (y === 120) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
    c.strokeStyle = 'rgba(220,242,255,0.7)'; c.lineWidth = 18; c.stroke();
    c.restore();
    // Treeline tint at the south edge: dark green wash under the pines.
    const tre = c.createLinearGradient(0, 1900, 0, CFG.worldH);
    tre.addColorStop(0, 'rgba(46,90,64,0)'); tre.addColorStop(1, 'rgba(46,90,64,0.22)');
    c.fillStyle = tre; c.fillRect(0, 1900, CFG.worldW, CFG.worldH - 1900);
    this.ground = g;
  }

  draw(game, dt) {
    const ctx = this.ctx, w = game.world, p = game.player;
    const cam = game.cam;
    ctx.clearRect(0, 0, CFG.viewW, CFG.viewH);
    if (!this.ground) this.buildGround(w);
    const light = w.daylight();
    const night = w.isNight();
    // --- ground ---
    ctx.drawImage(this.ground, -cam.x, -cam.y);
    // --- boulders ---
    for (const b of w.boulders) {
      const x = b.x - cam.x, y = b.y - cam.y;
      if (x < -90 || x > CFG.viewW + 90 || y < -90 || y > CFG.viewH + 90) continue;
      shade(ctx, x, y, b.r, '#000');
      const g = ctx.createRadialGradient(x - b.r * 0.3, y - b.r * 0.4, 4, x, y, b.r);
      g.addColorStop(0, '#aeb9c6'); g.addColorStop(0.6, '#7d8898'); g.addColorStop(1, '#5b6675');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.ellipse(x - b.r * 0.15, y - b.r * 0.5, b.r * 0.6, b.r * 0.34, -0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.ellipse(x + b.r * 0.4, y + b.r * 0.25, b.r * 0.28, b.r * 0.16, 0.4, 0, Math.PI * 2); ctx.fill();
    }
    // --- summit cairn (beacon site) ---
    this._drawCairn(ctx, w.cairn.x - cam.x, w.cairn.y - cam.y, w, game);
    // --- resource nodes ---
    for (const n of w.nodes) this._drawNode(ctx, n, cam, game.t);
    // --- shelters ---
    for (const s of w.shelters) this._drawShelter(ctx, s, cam);
    // --- fires ---
    for (const f of w.fires) this._drawFire(ctx, f, cam, game.t);
    // --- wraiths ---
    for (const wr of game.wraiths) this._drawWraith(ctx, wr, cam, game.t);
    // --- player ---
    this._drawPlayer(ctx, p, cam, game.t, w);
    // --- particles + floaters ---
    for (const pt of w.particles) {
      ctx.globalAlpha = Math.max(0, 1 - pt.t / pt.life);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x - cam.x, pt.y - cam.y, pt.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const f of w.floaters) {
      ctx.globalAlpha = Math.max(0, 1 - f.t / 1.4);
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(6,14,24,0.85)';
      ctx.strokeText(f.text, f.x - cam.x, f.y - cam.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
    }
    ctx.globalAlpha = 1;
    // --- gathering progress ring ---
    if (p.gatherTarget && p.gatherT > 0) {
      const n = p.gatherTarget, x = n.x - cam.x, y = n.y - cam.y - 34;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, y, 13, -Math.PI / 2, -Math.PI / 2 + (p.gatherT / CFG.gatherTime) * Math.PI * 2); ctx.stroke();
    }
    // --- avalanche wave ---
    const av = w.avalanche;
    if (av.phase === 'slide' || av.phase === 'warn') {
      const y = av.y - cam.y;
      if (av.phase === 'warn') {
        ctx.save();
        ctx.globalAlpha = 0.35 + 0.2 * Math.sin(game.t * 18);
        ctx.fillStyle = '#ff5d4d';
        ctx.fillRect(av.laneX - av.laneW / 2 - cam.x, 0, av.laneW, CFG.viewH);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 26px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('⚠ AVALANCHE — MOVE SIDEWAYS ⚠', CFG.viewW / 2, 84);
        ctx.restore();
      } else {
        const g = ctx.createLinearGradient(0, y - 130, 0, y + 60);
        g.addColorStop(0, 'rgba(240,246,252,0.25)');
        g.addColorStop(0.55, 'rgba(235,242,250,0.95)');
        g.addColorStop(1, 'rgba(200,216,235,0.95)');
        ctx.fillStyle = g;
        ctx.fillRect(av.laneX - av.laneW / 2 - cam.x, y - 130, av.laneW, 190);
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        for (let i = 0; i < 14; i++) {
          const px = av.laneX - av.laneW / 2 + ((i * 67 + game.t * 40) % av.laneW);
          ctx.beginPath(); ctx.arc(px - cam.x, y - 120 + (i % 3) * 14, 10 + (i % 4) * 5, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    // --- night + blizzard lighting ---
    this._drawAtmosphere(ctx, game, light, night);
    // --- HUD + screens ---
    this._drawHud(ctx, game);
    if (game.state === 'title') this._drawTitle(ctx, game);
    if (game.state === 'dead') this._drawDead(ctx, game);
    if (game.state === 'win') this._drawWin(ctx, game);
    if (game.craftOpen) this._drawCraft(ctx, game);
    if (game.bannerT > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, game.bannerT);
      ctx.fillStyle = 'rgba(8,18,30,0.72)';
      ctx.fillRect(0, 96, CFG.viewW, 52);
      ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 24px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(game.banner, CFG.viewW / 2, 130);
      ctx.restore();
    }
  }

  _drawCairn(ctx, x, y, w, game) {
    if (x < -120 || x > CFG.viewW + 120 || y < -120 || y > CFG.viewH + 120) return;
    shade(ctx, x, y + 6, 46, '#000');
    const g = ctx.createLinearGradient(x, y - 64, x, y + 18);
    g.addColorStop(0, '#7c8899'); g.addColorStop(1, '#454f5e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 42, y + 14); ctx.lineTo(x - 26, y - 34); ctx.lineTo(x - 12, y - 58);
    ctx.lineTo(x + 12, y - 58); ctx.lineTo(x + 26, y - 34); ctx.lineTo(x + 42, y + 14);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.ellipse(x, y - 52, 14, 7, 0, 0, Math.PI * 2); ctx.fill();
    if (w.beacon && w.beacon.lit) {
      const fl = 1 + Math.sin(game.t * 9) * 0.25;
      const fg = ctx.createRadialGradient(x, y - 78, 4, x, y - 78, 130 * fl);
      fg.addColorStop(0, 'rgba(255,214,120,0.95)'); fg.addColorStop(0.4, 'rgba(255,150,60,0.45)'); fg.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(x, y - 78, 130 * fl, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd678';
      ctx.beginPath(); ctx.moveTo(x, y - 118); ctx.quadraticCurveTo(x + 14, y - 82, x, y - 62);
      ctx.quadraticCurveTo(x - 14, y - 82, x, y - 118); ctx.fill();
    } else {
      ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(w.beacon ? 'BEACON — press B to light' : 'SUMMIT CAIRN — build the beacon here (B)', x, y + 44);
    }
  }

  _drawNode(ctx, n, cam, t) {
    const x = n.x - cam.x, y = n.y - cam.y;
    if (x < -90 || x > CFG.viewW + 90 || y < -90 || y > CFG.viewH + 90) return;
    const hpFrac = n.hp / n.maxHp;
    if (n.kind === 'pine') {
      shade(ctx, x, y, 26, '#000');
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 5, y - 6, 10, 26);
      const tiers = [[-34, 44], [-14, 34], [4, 24]];
      for (let i = 0; i < 3; i++) {
        const [dy, wdt] = tiers[i];
        const g = ctx.createLinearGradient(x - wdt / 2, y + dy, x + wdt / 2, y + dy);
        g.addColorStop(0, '#1e4d33'); g.addColorStop(0.5, '#2f6b47'); g.addColorStop(1, '#173d28');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(x, y + dy - 22); ctx.lineTo(x - wdt / 2, y + dy + 8); ctx.lineTo(x + wdt / 2, y + dy + 8); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.beginPath(); ctx.moveTo(x, y + dy - 22); ctx.lineTo(x - wdt / 2 + 5, y + dy + 4); ctx.lineTo(x + wdt / 2 - 5, y + dy + 4); ctx.closePath(); ctx.fill();
      }
      if (hpFrac < 1) { ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText('✕'.repeat(Math.max(1, Math.round((1 - hpFrac) * 3))), x, y - 42); }
    } else if (n.kind === 'rock' || n.kind === 'iron') {
      shade(ctx, x, y, 24, '#000');
      const g = ctx.createRadialGradient(x - 8, y - 10, 4, x, y, 26);
      if (n.kind === 'iron') { g.addColorStop(0, '#c98f5f'); g.addColorStop(0.6, '#7d5a40'); g.addColorStop(1, '#4a3524'); }
      else { g.addColorStop(0, '#9aa5b2'); g.addColorStop(0.6, '#66707d'); g.addColorStop(1, '#414a56'); }
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x - 24, y + 8); ctx.lineTo(x - 14, y - 20); ctx.lineTo(x + 10, y - 24); ctx.lineTo(x + 26, y + 2); ctx.lineTo(x + 12, y + 14); ctx.lineTo(x - 12, y + 16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.ellipse(x - 4, y - 18, 14, 6, -0.3, 0, Math.PI * 2); ctx.fill();
      if (n.kind === 'iron') { ctx.fillStyle = '#ffd9a0'; ctx.beginPath(); ctx.arc(x + 6, y - 4, 4, 0, Math.PI * 2); ctx.arc(x - 10, y + 4, 3, 0, Math.PI * 2); ctx.fill(); }
    } else if (n.kind === 'berry') {
      shade(ctx, x, y, 20, '#000');
      ctx.fillStyle = '#24402e';
      ctx.beginPath(); ctx.arc(x, y - 4, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2f5a3c';
      ctx.beginPath(); ctx.arc(x - 8, y - 10, 13, 0, Math.PI * 2); ctx.arc(x + 10, y - 8, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7ec8ff';
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26 + 0.4;
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * 12, y - 8 + Math.sin(a) * 9, 3.4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.arc(x - 10, y - 16, 6, 0, Math.PI * 2); ctx.fill();
    } else if (n.kind === 'shrub') {
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 3;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.quadraticCurveTo(x + i * 7, y - 12, x + i * 11, y - 22 - Math.abs(i)); ctx.stroke();
      }
      ctx.fillStyle = '#c9a86a';
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.arc(x + i * 11, y - 22 - Math.abs(i), 3, 0, Math.PI * 2); ctx.fill(); }
    } else if (n.kind === 'ice') {
      const g = ctx.createLinearGradient(x - 22, y - 10, x + 22, y + 10);
      g.addColorStop(0, '#bfe6ff'); g.addColorStop(0.5, '#6fb7e8'); g.addColorStop(1, '#3d84c2');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(x, y, 26, 15, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 14, y - 2); ctx.lineTo(x - 2, y - 6); ctx.lineTo(x + 12, y + 2); ctx.stroke();
    } else { // snow drift
      const g = ctx.createRadialGradient(x - 6, y - 6, 2, x, y, 30);
      g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#cfdeee');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(x, y, 30, 17, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(160,190,225,0.6)';
      ctx.beginPath(); ctx.ellipse(x + 8, y + 4, 14, 6, 0.2, 0, Math.PI * 2); ctx.fill();
    }
    if (n.hp < n.maxHp) {
      ctx.fillStyle = 'rgba(10,20,32,0.55)';
      ctx.fillRect(x - 16, y - 44, 32, 5);
      ctx.fillStyle = '#ffd678';
      ctx.fillRect(x - 16, y - 44, 32 * hpFrac, 5);
    }
  }

  _drawShelter(ctx, s, cam) {
    const x = s.x - cam.x, y = s.y - cam.y;
    if (x < -140 || x > CFG.viewW + 140 || y < -140 || y > CFG.viewH + 140) return;
    shade(ctx, x, y + 8, 52, '#000');
    if (s.kind === 'windbreak') {
      ctx.strokeStyle = '#5d4126'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath(); ctx.moveTo(x + i * 22, y + 18); ctx.lineTo(x + i * 20, y - 26 - Math.abs(i) * -2); ctx.stroke();
      }
      ctx.strokeStyle = '#7a5a35'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x - 52, y - 8); ctx.lineTo(x + 52, y - 14); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.ellipse(x, y - 18, 52, 8, -0.05, 0, Math.PI * 2); ctx.fill();
    } else if (s.kind === 'snowcave') {
      const g = ctx.createRadialGradient(x - 10, y - 22, 6, x, y, 58);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#dbe7f4'); g.addColorStop(1, '#a9bed6');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y - 6, 52, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#0c1a28';
      ctx.beginPath(); ctx.ellipse(x, y + 4, 16, 20, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,190,90,0.9)';
      ctx.beginPath(); ctx.ellipse(x, y + 6, 8, 10, 0, 0, Math.PI * 2); ctx.fill();
    } else if (s.kind === 'hut') {
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 46, y - 34, 92, 52);
      ctx.fillStyle = '#5d4126';
      for (let i = -2; i <= 2; i++) ctx.fillRect(x + i * 18 - 2, y - 34, 4, 52);
      const g = ctx.createLinearGradient(x, y - 62, x, y - 26);
      g.addColorStop(0, '#e8eef6'); g.addColorStop(1, '#b9c9dc');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x - 58, y - 30); ctx.lineTo(x, y - 66); ctx.lineTo(x + 58, y - 30); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2a1c10'; ctx.fillRect(x - 12, y - 2, 24, 20);
      ctx.fillStyle = 'rgba(255,190,90,0.95)'; ctx.fillRect(x - 9, y + 1, 18, 14);
    } else { // lodge
      const g = ctx.createLinearGradient(x - 60, y - 40, x + 60, y + 30);
      g.addColorStop(0, '#8b98a8'); g.addColorStop(1, '#4c5665');
      ctx.fillStyle = g;
      ctx.fillRect(x - 58, y - 40, 116, 62);
      ctx.strokeStyle = 'rgba(30,40,55,0.6)'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - 58, y - 22 + i * 16); ctx.lineTo(x + 58, y - 22 + i * 16); ctx.stroke(); }
      const rg = ctx.createLinearGradient(x, y - 78, x, y - 34);
      rg.addColorStop(0, '#f4f8fc'); rg.addColorStop(1, '#c3d2e2');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.moveTo(x - 72, y - 36); ctx.lineTo(x, y - 80); ctx.lineTo(x + 72, y - 36); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a2a18'; ctx.fillRect(x + 34, y - 96, 12, 34);
      ctx.fillStyle = 'rgba(255,190,90,0.95)'; ctx.fillRect(x - 14, y - 6, 28, 26);
      ctx.fillStyle = '#ffb84d';
      ctx.beginPath(); ctx.arc(x + 40, y - 62, 5 + Math.sin(Date.now() / 300) * 1.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  _drawFire(ctx, f, cam, t) {
    const x = f.x - cam.x, y = f.y - cam.y;
    if (x < -160 || x > CFG.viewW + 160 || y < -160 || y > CFG.viewH + 160) return;
    shade(ctx, x, y + 6, 30, '#000');
    const g = ctx.createRadialGradient(x - 6, y - 6, 2, x, y, 30);
    g.addColorStop(0, '#9aa5b2'); g.addColorStop(1, '#4a525e');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y, 32, 14, 0, 0, Math.PI * 2); ctx.fill();
    if (!f.lit) {
      ctx.fillStyle = '#2c2118';
      ctx.fillRect(x - 14, y - 8, 28, 6);
      return;
    }
    const fl = 1 + Math.sin(t * 11) * 0.14 + Math.sin(t * 23) * 0.07;
    const glow = ctx.createRadialGradient(x, y - 16, 4, x, y - 16, 110 * fl);
    glow.addColorStop(0, 'rgba(255,214,120,0.85)'); glow.addColorStop(0.45, 'rgba(255,140,50,0.35)'); glow.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y - 16, 110 * fl, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 16, y - 4); ctx.lineTo(x + 14, y - 12); ctx.moveTo(x + 16, y - 4); ctx.lineTo(x - 14, y - 12); ctx.stroke();
    ctx.fillStyle = '#ff9a2e';
    ctx.beginPath(); ctx.moveTo(x, y - 46 * fl); ctx.quadraticCurveTo(x + 13, y - 18, x, y - 4); ctx.quadraticCurveTo(x - 13, y - 18, x, y - 46 * fl); ctx.fill();
    ctx.fillStyle = '#ffd678';
    ctx.beginPath(); ctx.moveTo(x, y - 30 * fl); ctx.quadraticCurveTo(x + 8, y - 12, x, y - 4); ctx.quadraticCurveTo(x - 8, y - 12, x, y - 30 * fl); ctx.fill();
  }

  _drawWraith(ctx, wr, cam, t) {
    const x = wr.x - cam.x, y = wr.y - cam.y;
    if (x < -90 || x > CFG.viewW + 90 || y < -90 || y > CFG.viewH + 90) return;
    const bob = Math.sin(t * 3 + wr.ph) * 6;
    const aura = ctx.createRadialGradient(x, y + bob - 8, 4, x, y + bob - 8, 74);
    aura.addColorStop(0, 'rgba(140,210,255,0.5)'); aura.addColorStop(1, 'rgba(140,210,255,0)');
    ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(x, y + bob - 8, 74, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(x, y + bob);
    const g = ctx.createLinearGradient(0, -34, 0, 26);
    g.addColorStop(0, wr.flash > 0 ? '#ffffff' : '#cfeeff');
    g.addColorStop(0.6, 'rgba(120,190,240,0.85)');
    g.addColorStop(1, 'rgba(90,150,210,0.05)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.quadraticCurveTo(20, -20, 16, 2);
    ctx.quadraticCurveTo(10, 16, 6, 26);
    ctx.quadraticCurveTo(0, 18, -6, 26);
    ctx.quadraticCurveTo(-10, 16, -16, 2);
    ctx.quadraticCurveTo(-20, -20, 0, -34);
    ctx.fill();
    ctx.fillStyle = '#0a2036';
    ctx.beginPath(); ctx.arc(-7, -16, 3.4, 0, Math.PI * 2); ctx.arc(7, -16, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(160,225,255,0.9)';
    ctx.beginPath(); ctx.arc(-7, -16, 1.6, 0, Math.PI * 2); ctx.arc(7, -16, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (wr.hp < CFG.wraithHp) {
      ctx.fillStyle = 'rgba(10,20,32,0.6)'; ctx.fillRect(x - 16, y - 52, 32, 5);
      ctx.fillStyle = '#9fe8ff'; ctx.fillRect(x - 16, y - 52, 32 * (wr.hp / CFG.wraithHp), 5);
    }
  }

  _drawPlayer(ctx, p, cam, t, w) {
    const x = p.x - cam.x, y = p.y - cam.y;
    shade(ctx, x, y + 4, 18, '#000');
    const bob = p.moving ? Math.sin(p.walkPh) * 2.5 : Math.sin(t * 2) * 1;
    ctx.save();
    ctx.translate(x, y + bob * 0.4);
    // Parka: deep red-orange with cream fur trim — reads against white snow.
    const g = ctx.createLinearGradient(0, -26, 0, 16);
    g.addColorStop(0, '#c94f38'); g.addColorStop(0.6, '#a83a28'); g.addColorStop(1, '#7c2a1c');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, -4, 15, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2e6c8';
    ctx.beginPath(); ctx.ellipse(0, -18, 12, 6, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#e8c9a0';
    ctx.beginPath(); ctx.arc(0, -24, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2e6c8';
    ctx.beginPath(); ctx.arc(0, -24, 12.5, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    ctx.fillStyle = '#e8c9a0';
    ctx.beginPath(); ctx.arc(0, -24, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a1a12';
    ctx.beginPath(); ctx.arc(-3.6, -25, 1.6, 0, Math.PI * 2); ctx.arc(3.6, -25, 1.6, 0, Math.PI * 2); ctx.fill();
    // Backpack.
    ctx.fillStyle = '#5d4126';
    ctx.beginPath(); ctx.ellipse(-13, -2, 6, 9, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a5a35';
    ctx.fillRect(-17, -8, 8, 4);
    // Torch glow in hand.
    if (p.gear.torch) {
      ctx.strokeStyle = '#5d4126'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(12, 2); ctx.lineTo(20, -10); ctx.stroke();
      const fl = 1 + Math.sin(t * 13) * 0.2;
      ctx.fillStyle = '#ffb84d';
      ctx.beginPath(); ctx.arc(21, -13, 6 * fl, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9b0';
      ctx.beginPath(); ctx.arc(21, -13, 3 * fl, 0, Math.PI * 2); ctx.fill();
    }
    // Axe swing arc.
    if (p.swing > 0) {
      const a0 = p.swingAng - 1.2 + (1 - p.swing) * 2.4;
      ctx.save();
      ctx.rotate(a0);
      ctx.strokeStyle = 'rgba(230,240,250,0.9)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(40, 0); ctx.stroke();
      ctx.fillStyle = '#c8d4e2';
      ctx.beginPath(); ctx.moveTo(40, -8); ctx.lineTo(52, 0); ctx.lineTo(40, 8); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (p.gear.axe) {
      ctx.save();
      ctx.rotate(p.facing + 0.5);
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(14, 4); ctx.lineTo(30, 12); ctx.stroke();
      ctx.fillStyle = '#c8d4e2';
      ctx.beginPath(); ctx.moveTo(30, 6); ctx.lineTo(40, 12); ctx.lineTo(30, 18); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    // Hurt flash + low warmth shiver tint.
    if (p.hurtT > 0) {
      ctx.save(); ctx.globalAlpha = p.hurtT * 0.9; ctx.fillStyle = '#ff3b30';
      ctx.beginPath(); ctx.arc(x, y - 6, 26, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    if (p.warmth < 25 && !p.dead) {
      ctx.save(); ctx.globalAlpha = (0.25 - p.warmth / 100) * (0.6 + 0.4 * Math.sin(t * 9));
      ctx.strokeStyle = '#9fd8ff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y - 6, 24, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
  }

  _drawAtmosphere(ctx, game, light, night) {
    const w = game.world, p = game.player;
    const cam = game.cam;
    // Night darkness, softened near dawn/dusk.
    const dark = night ? 0.52 : (1 - light) * 0.3;
    if (dark > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(8,16,38,${dark})`;
      ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
      ctx.restore();
    }
    // Aurora on clear nights: slow green ribbons across the sky.
    if (night && w.weather === 'clear') {
      ctx.save();
      ctx.globalAlpha = 0.28 + 0.1 * Math.sin(game.t * 0.5);
      for (let i = 0; i < 3; i++) {
        const yb = 90 + i * 46 + Math.sin(game.t * 0.4 + i * 2) * 18;
        const g = ctx.createLinearGradient(0, yb - 26, 0, yb + 26);
        g.addColorStop(0, 'rgba(80,255,170,0)');
        g.addColorStop(0.5, 'rgba(80,255,170,0.55)');
        g.addColorStop(1, 'rgba(80,255,170,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, yb);
        for (let x = 0; x <= CFG.viewW; x += 64) ctx.lineTo(x, yb + Math.sin(x * 0.006 + game.t * 0.7 + i * 3) * 22);
        for (let x = CFG.viewW; x >= 0; x -= 64) ctx.lineTo(x, yb + 26 + Math.sin(x * 0.006 + game.t * 0.7 + i * 3) * 22);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    // Firelight pools cut through the dark (additive).
    if (dark > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const lights = [];
      for (const f of w.fires) if (f.lit) lights.push({ x: f.x - cam.x, y: f.y - cam.y - 12, r: 165, a: 0.5 });
      if (p.gear.torch) lights.push({ x: p.x - cam.x, y: p.y - cam.y - 10, r: 120, a: 0.34 });
      if (w.beacon && w.beacon.lit) lights.push({ x: w.cairn.x - cam.x, y: w.cairn.y - cam.y - 70, r: 210, a: 0.6 });
      for (const L of lights) {
        const g = ctx.createRadialGradient(L.x, L.y, 6, L.x, L.y, L.r);
        g.addColorStop(0, `rgba(255,190,90,${L.a})`);
        g.addColorStop(0.5, `rgba(255,140,50,${L.a * 0.4})`);
        g.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(L.x, L.y, L.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    // Blizzard whiteout: drifting fog bands + reduced visibility.
    if (w.weather === 'blizzard') {
      ctx.save();
      ctx.globalAlpha = 0.22 + 0.06 * Math.sin(game.t * 2.3);
      ctx.fillStyle = '#e8f0f8';
      for (let i = 0; i < 5; i++) {
        const y = ((game.t * (30 + i * 14) + i * 170) % (CFG.viewH + 240)) - 120;
        const g = ctx.createLinearGradient(0, y - 70, 0, y + 70);
        g.addColorStop(0, 'rgba(232,240,248,0)'); g.addColorStop(0.5, 'rgba(232,240,248,0.9)'); g.addColorStop(1, 'rgba(232,240,248,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, y - 70, CFG.viewW, 140);
      }
      ctx.restore();
    }
    // Snowfall flakes (screen space).
    const nFlakes = w.weather === 'blizzard' ? 260 : w.weather === 'snow' ? 150 : 40;
    ctx.save();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < nFlakes; i++) {
      const f = w.snowflakes[i];
      ctx.globalAlpha = w.weather === 'clear' ? 0.25 : 0.55 + f.s * 0.12;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // Cold vignette when freezing.
    if (p.warmth < 30) {
      const a = (30 - p.warmth) / 30 * 0.4;
      const vg = ctx.createRadialGradient(CFG.viewW / 2, CFG.viewH / 2, CFG.viewH * 0.32, CFG.viewW / 2, CFG.viewH / 2, CFG.viewH * 0.75);
      vg.addColorStop(0, 'rgba(120,180,255,0)');
      vg.addColorStop(1, `rgba(120,180,255,${a})`);
      ctx.fillStyle = vg; ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
    }
  }

  _bar(ctx, x, y, wdt, frac, color, label, val) {
    ctx.fillStyle = 'rgba(6,14,24,0.62)';
    rr(ctx, x, y, wdt, 16, 8); ctx.fill();
    const g = ctx.createLinearGradient(x, y, x + wdt, y);
    g.addColorStop(0, color); g.addColorStop(1, color);
    ctx.fillStyle = g;
    if (frac > 0) { rr(ctx, x + 2, y + 2, Math.max(8, (wdt - 4) * frac), 12, 6); ctx.fill(); }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`${label} ${val}`, x + 6, y + 12);
  }

  _drawHud(ctx, game) {
    const w = game.world, p = game.player;
    ctx.textAlign = 'left';
    // Top-left: vitals panel.
    ctx.fillStyle = 'rgba(6,14,24,0.6)';
    rr(ctx, 14, 12, 300, 108, 12); ctx.fill();
    this._bar(ctx, 24, 22, 280, p.hp / 100, '#e5484d', 'HP', Math.ceil(p.hp));
    this._bar(ctx, 24, 44, 280, p.hunger / 100, '#f5a623', 'FOOD', Math.ceil(p.hunger));
    this._bar(ctx, 24, 66, 280, p.warmth / 100, '#4db2ff', 'WARMTH', Math.ceil(p.warmth));
    this._bar(ctx, 24, 88, 280, p.stamina / 100, '#7ee787', 'STAMINA', Math.ceil(p.stamina));
    // Top-center: day + clock + weather.
    ctx.fillStyle = 'rgba(6,14,24,0.6)';
    rr(ctx, CFG.viewW / 2 - 190, 12, 380, 62, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 20px system-ui, sans-serif'; ctx.textAlign = 'center';
    const clockH = Math.floor(w.time * 24);
    const clockM = Math.floor((w.time * 24 - clockH) * 60);
    ctx.fillText(`DAY ${w.day}  ·  ${String(clockH).padStart(2, '0')}:${String(clockM).padStart(2, '0')}`, CFG.viewW / 2, 38);
    const wIcon = w.weather === 'blizzard' ? '❄ BLIZZARD' : w.weather === 'snow' ? '❄ SNOWFALL' : '☀ CLEAR';
    const wNext = w.forecast === 'blizzard' ? 'blizzard' : w.forecast === 'snow' ? 'snow' : 'clear';
    ctx.font = '13px system-ui, sans-serif'; ctx.fillStyle = '#cfe3ff';
    ctx.fillText(`${wIcon}   → next: ${wNext}`, CFG.viewW / 2, 60);
    // Clock arc.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(CFG.viewW / 2 + 168, 43, 15, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd678';
    ctx.beginPath(); ctx.arc(CFG.viewW / 2 + 168, 43, 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd678'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(CFG.viewW / 2 + 168, 43);
    const ca = -Math.PI / 2 + w.time * Math.PI * 2;
    ctx.lineTo(CFG.viewW / 2 + 168 + Math.cos(ca) * 11, 43 + Math.sin(ca) * 11); ctx.stroke();
    // Top-right: altitude + score.
    ctx.fillStyle = 'rgba(6,14,24,0.6)';
    rr(ctx, CFG.viewW - 214, 12, 200, 62, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'right';
    const alt = Math.round(w.altitudeAt(p.y) * 2840 + 620);
    ctx.fillText(`▲ ${alt} m`, CFG.viewW - 26, 36);
    ctx.font = '13px system-ui, sans-serif'; ctx.fillStyle = '#cfe3ff';
    ctx.fillText(`SCORE ${game.score}`, CFG.viewW - 26, 58);
    // Bottom-left: inventory strip.
    const inv = p.inv;
    const items = [['🪵', 'timber', inv.timber], ['🪨', 'stone', inv.stone], ['❄', 'snow', inv.snow], ['🧊', 'ice', inv.ice], ['🫐', 'berry', inv.frostberry], ['🌿', 'fiber', inv.fiber], ['🪢', 'rope', inv.rope], ['⛏', 'iron', inv.iron]];
    ctx.fillStyle = 'rgba(6,14,24,0.6)';
    rr(ctx, 14, CFG.viewH - 52, 460, 38, 10); ctx.fill();
    ctx.font = '15px system-ui, sans-serif'; ctx.textAlign = 'left';
    let ix = 24;
    for (const [icon, , n] of items) {
      ctx.fillStyle = '#fff';
      ctx.fillText(`${icon}${n}`, ix, CFG.viewH - 27);
      ix += 56;
    }
    // Bottom-right: controls hint.
    ctx.fillStyle = 'rgba(6,14,24,0.55)';
    rr(ctx, CFG.viewW - 344, CFG.viewH - 52, 330, 38, 10); ctx.fill();
    ctx.fillStyle = '#dbe9ff'; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'right';
    ctx.fillText('WASD move · E gather · SPACE attack · C craft · Q eat · B beacon · R restart', CFG.viewW - 24, CFG.viewH - 27);
    // Context prompt.
    if (game.state === 'play') {
      const near = w.nearestNode(p.x, p.y, CFG.gatherRange);
      const nearCairn = Math.hypot(p.x - w.cairn.x, p.y - w.cairn.y) < 110;
      let prompt = '';
      if (near) prompt = `Hold E — gather ${near.kind.toUpperCase()}`;
      else if (nearCairn && !w.beacon) prompt = 'Press B — build the Summit Beacon here';
      else if (nearCairn && w.beacon && !w.beacon.lit) prompt = 'Press B — light the beacon, call rescue';
      if (prompt) {
        ctx.fillStyle = 'rgba(6,14,24,0.7)';
        const pw = ctx.measureText(prompt).width + 28;
        rr(ctx, CFG.viewW / 2 - pw / 2, CFG.viewH - 96, pw, 30, 15); ctx.fill();
        ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(prompt, CFG.viewW / 2, CFG.viewH - 76);
      }
    }
    // Warnings.
    if (p.warmth < 25 && game.state === 'play') {
      ctx.fillStyle = '#9fd8ff'; ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('❄ YOU ARE FREEZING — find fire or shelter! ❄', CFG.viewW / 2, CFG.viewH - 116);
    }
    if (w.avalanche.phase === 'warn') {
      ctx.fillStyle = '#ff8a7a'; ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('⛰ AVALANCHE INCOMING — hide behind a boulder! ⛰', CFG.viewW / 2, CFG.viewH - 140);
    }
  }

  _drawCraft(ctx, game) {
    const p = game.player;
    ctx.fillStyle = 'rgba(4,10,18,0.72)'; ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
    const pw = 640, ph = 480, x0 = (CFG.viewW - pw) / 2, y0 = (CFG.viewH - ph) / 2;
    ctx.fillStyle = '#0e1c2c';
    rr(ctx, x0, y0, pw, ph, 16); ctx.fill();
    ctx.strokeStyle = '#3d5a78'; ctx.lineWidth = 2;
    rr(ctx, x0, y0, pw, ph, 16); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('❄ Crafting — survive the ridge', x0 + 24, y0 + 40);
    ctx.font = '13px system-ui, sans-serif'; ctx.fillStyle = '#9fb8d4';
    ctx.fillText('Press a number key to craft · C or Esc to close', x0 + 24, y0 + 62);
    let y = y0 + 92;
    ctx.textAlign = 'left';
    for (const r of RECIPES) {
      const can = Object.entries(r.cost).every(([k, v]) => (p.inv[k] || 0) >= v);
      const owned = r.id === 'axe' ? p.gear.axe : r.id === 'torch' ? p.gear.torch : r.id === 'shoes' ? p.gear.shoes : false;
      ctx.fillStyle = can ? 'rgba(126,231,135,0.12)' : 'rgba(255,255,255,0.04)';
      rr(ctx, x0 + 16, y - 20, pw - 32, 34, 8); ctx.fill();
      ctx.fillStyle = owned ? '#7ee787' : can ? '#fff' : '#8fa3b8';
      ctx.font = 'bold 14px system-ui, sans-serif';
      const costStr = Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
      ctx.fillText(`[${r.key}] ${r.name}${owned ? ' ✓' : ''}`, x0 + 28, y);
      ctx.font = '13px system-ui, sans-serif'; ctx.fillStyle = '#cfe3ff';
      ctx.fillText(costStr, x0 + 300, y);
      ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = '#8fa3b8';
      ctx.fillText(r.desc, x0 + 28, y + 14);
      y += 40;
      if (y > y0 + ph - 60) break;
    }
    ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 13px system-ui, sans-serif';
    const bc = Object.entries({ timber: 10, stone: 8, iron: 4, rope: 2 }).map(([k, v]) => `${v} ${k}`).join(' + ');
    ctx.fillText(`Summit Beacon (B at the cairn): ${bc}`, x0 + 28, y0 + ph - 18);
  }

  _screenBase(ctx, title, titleColor) {
    const g = ctx.createLinearGradient(0, 0, 0, CFG.viewH);
    g.addColorStop(0, 'rgba(6,14,26,0.82)');
    g.addColorStop(0.5, 'rgba(10,24,44,0.68)');
    g.addColorStop(1, 'rgba(6,14,26,0.86)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
    ctx.textAlign = 'center';
    ctx.fillStyle = titleColor; ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 18;
    ctx.fillText(title, CFG.viewW / 2, 190);
    ctx.shadowBlur = 0;
  }

  _drawTitle(ctx, game) {
    this._screenBase(ctx, 'WHITEOUT', '#eaf4ff');
    ctx.fillStyle = '#9fd8ff'; ctx.font = 'bold 22px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Seven Nights on the Frozen Ridge', CFG.viewW / 2, 232);
    ctx.fillStyle = '#dbe9ff'; ctx.font = '16px system-ui, sans-serif';
    const lines = [
      'A blizzard is coming down the mountain. You have seven nights to outlast it —',
      'or light the Summit Beacon and call the rescue down the ridge.',
      '',
      'Gather timber, stone, snow and iron. Build shelter before the storm hits.',
      'Dodge the avalanches. Keep the fire lit — the frost wraiths fear its glow.',
      'Your warmth is your life: fire and shelter are the only cure for the cold.',
    ];
    lines.forEach((ln, i) => ctx.fillText(ln, CFG.viewW / 2, 288 + i * 26));
    ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('WASD move · E gather · SPACE attack · C craft · Q eat berries · B beacon', CFG.viewW / 2, 480);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui, sans-serif';
    const pulse = 0.65 + 0.35 * Math.sin(game.t * 4);
    ctx.globalAlpha = pulse;
    ctx.fillText('— Press ENTER or click to begin —', CFG.viewW / 2, 536);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#8fa3b8'; ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('Survive 7 nights · Beware blizzards, avalanches and wraiths · Summit beacon = early rescue', CFG.viewW / 2, 580);
  }

  _drawDead(ctx, game) {
    this._screenBase(ctx, 'THE RIDGE KEEPS YOU', '#ff8a7a');
    const p = game.player, w = game.world;
    ctx.fillStyle = '#dbe9ff'; ctx.font = '18px system-ui, sans-serif'; ctx.textAlign = 'center';
    const cause = { froze: 'Your warmth reached zero in the storm.', starved: 'Hunger took you on the cold slope.', wraith: 'A frost wraith caught you in the dark.', avalanche: 'The mountain came down on you.' }[p.deathCause] || 'The ridge was stronger.';
    ctx.fillText(cause, CFG.viewW / 2, 250);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`You survived ${w.day - 1} night${w.day - 1 === 1 ? '' : 's'}  ·  Score ${game.score}`, CFG.viewW / 2, 300);
    ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('Press R to try the ridge again', CFG.viewW / 2, 360);
  }

  _drawWin(ctx, game) {
    this._screenBase(ctx, 'DAWN OF DAY 8', '#ffe9b0');
    const w = game.world;
    ctx.fillStyle = '#dbe9ff'; ctx.font = '18px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(game.winText, CFG.viewW / 2, 250);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`Final score ${game.score}  ·  ${game.player.kills} wraiths banished  ·  ${game.player.gathered} resources gathered`, CFG.viewW / 2, 300);
    ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('Press R to climb again', CFG.viewW / 2, 360);
  }
}
