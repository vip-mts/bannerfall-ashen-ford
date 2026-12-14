// Bannerfall renderer: painted terrain, distinct unit silhouettes, overlays
// that never hide the board, and a side panel that always shows turn order.

import { COLS, ROWS, CLASSES, TERRAIN } from './data.js';
import { key, terrainAt } from './engine.js';

export const W = 1280, H = 720;
export const OX = 28, OY = 104, TILE = 70;
export const PANEL_X = 892, PANEL_W = 360;

export const tileCenter = (x, y) => [OX + x * TILE + TILE / 2, OY + y * TILE + TILE / 2];

// Deterministic decoration hash so the board looks identical every frame.
function hash(x, y, salt = 0) {
  let n = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  n = (n ^ (n >> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTerrainTile(ctx, G, x, y) {
  const ch = G.map[y][x];
  const px = OX + x * TILE, py = OY + y * TILE;
  const v = hash(x, y);
  let base = (x + y) % 2 ? '#7fae56' : '#86b75e';
  if (ch === 'F') base = (x + y) % 2 ? '#5d8f4a' : '#639653';
  if (ch === 'H') base = '#a8a06a';
  if (ch === 'R') base = '#9a9484';
  if (ch === '=') base = '#c2a878';
  if (ch === '~') base = '#3d7ea6';
  if (ch === '^') base = '#8a7a68';
  if (ch === 'S') base = '#8fbf6a';
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);

  if (ch === '.' || ch === 'S') {
    ctx.strokeStyle = 'rgba(46,90,40,0.35)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      const gx = px + 8 + hash(x, y, i + 1) * (TILE - 16);
      const gy = py + 12 + hash(x, y, i + 11) * (TILE - 18);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 2.5, gy - 6);
      ctx.moveTo(gx + 3, gy);
      ctx.lineTo(gx + 5, gy - 7);
      ctx.stroke();
    }
    if (v > 0.72) {
      ctx.fillStyle = v > 0.88 ? '#f6d365' : '#f2f0e4';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(px + 12 + hash(x, y, i + 21) * 46, py + 14 + hash(x, y, i + 31) * 42, 2.4, 0, 7);
        ctx.fill();
      }
    }
  }
  if (ch === '=') {
    ctx.fillStyle = 'rgba(120,92,58,0.35)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 10 + hash(x, y, i + 3) * 50, py + 10 + hash(x, y, i + 7) * 50, 5, 3, hash(x, y, i) * 3, 0, 7);
      ctx.fill();
    }
    // Bridge planks where the road crosses water-adjacent rows.
    if (G.map[y][x - 1] === '~' || G.map[y][x + 1] === '~' || (G.map[y - 1] && G.map[y - 1][x] === '~') || (G.map[y + 1] && G.map[y + 1][x] === '~')) {
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(px, py + 6, TILE, TILE - 12);
      ctx.fillStyle = '#a5763f';
      for (let i = 0; i < 5; i++) ctx.fillRect(px + 3 + i * 14, py + 8, 10, TILE - 16);
      ctx.fillStyle = '#6e4c28';
      ctx.fillRect(px, py + 4, TILE, 5);
      ctx.fillRect(px, py + TILE - 9, TILE, 5);
    }
  }
  if (ch === '~') {
    const t = G.time * 0.0016;
    ctx.strokeStyle = 'rgba(210,240,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 20 + Math.sin(t + x * 1.3 + i) * 2.5;
      ctx.beginPath();
      for (let s = 0; s <= 4; s++) {
        const wx = px + 6 + s * 15;
        const yy = wy + Math.sin(t * 1.4 + s * 1.6 + y) * 2.2;
        s === 0 ? ctx.moveTo(wx, yy) : ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(px, py, 3, TILE);
    ctx.fillRect(px + TILE - 3, py, 3, TILE);
  }
  if (ch === 'F') {
    for (const [tx, ty, s] of [[20, 44, 1], [46, 38, 0.85], [33, 56, 0.7]]) {
      const cx = px + tx, cy = py + ty;
      ctx.fillStyle = 'rgba(30,60,30,0.25)';
      ctx.beginPath(); ctx.ellipse(cx, cy + 4, 15 * s, 5 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#6e4c28';
      ctx.fillRect(cx - 2.5 * s, cy - 8 * s, 5 * s, 12 * s);
      for (let layer = 0; layer < 3; layer++) {
        const wHalf = (17 - layer * 4.5) * s;
        const top = cy - (34 - layer * 9) * s;
        const bot = cy - (10 - layer * 2) * s;
        ctx.fillStyle = ['#2e6b3a', '#35804a', '#3f9455'][layer];
        ctx.beginPath();
        ctx.moveTo(cx - wHalf, bot);
        ctx.lineTo(cx, top);
        ctx.lineTo(cx + wHalf, bot);
        ctx.closePath(); ctx.fill();
      }
    }
  }
  if (ch === 'H') {
    ctx.fillStyle = '#b8ac78';
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 58); ctx.lineTo(px + 35, py + 16); ctx.lineTo(px + 64, py + 58);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#cabd8a';
    ctx.beginPath();
    ctx.moveTo(px + 35, py + 16); ctx.lineTo(px + 64, py + 58); ctx.lineTo(px + 35, py + 58);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,80,50,0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px + 22, py + 44); ctx.lineTo(px + 48, py + 44);
    ctx.moveTo(px + 28, py + 33); ctx.lineTo(px + 43, py + 33);
    ctx.stroke();
    // Range pennant: high ground stretches ranged attacks.
    ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 56, py + 34); ctx.lineTo(px + 56, py + 14); ctx.stroke();
    ctx.fillStyle = '#e8b13c';
    ctx.beginPath();
    ctx.moveTo(px + 56, py + 14); ctx.lineTo(px + 67, py + 18); ctx.lineTo(px + 56, py + 22);
    ctx.closePath(); ctx.fill();
  }
  if (ch === '^') {
    ctx.fillStyle = '#77685a';
    ctx.beginPath();
    ctx.moveTo(px + 2, py + 66); ctx.lineTo(px + 26, py + 10); ctx.lineTo(px + 44, py + 40);
    ctx.lineTo(px + 56, py + 18); ctx.lineTo(px + 68, py + 66);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#94836f';
    ctx.beginPath();
    ctx.moveTo(px + 26, py + 10); ctx.lineTo(px + 44, py + 40); ctx.lineTo(px + 34, py + 66); ctx.lineTo(px + 14, py + 66);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4f0e6';
    ctx.beginPath();
    ctx.moveTo(px + 19, py + 24); ctx.lineTo(px + 26, py + 10); ctx.lineTo(px + 33, py + 24);
    ctx.lineTo(px + 28, py + 20); ctx.lineTo(px + 24, py + 26);
    ctx.closePath(); ctx.fill();
  }
  if (ch === 'R') {
    ctx.fillStyle = 'rgba(70,64,54,0.25)';
    ctx.fillRect(px + 4, py + 52, TILE - 8, 12);
    for (const [rx, rh] of [[12, 34], [30, 46], [50, 26]]) {
      ctx.fillStyle = '#b8b0a0';
      ctx.fillRect(px + rx, py + 58 - rh, 10, rh);
      ctx.fillStyle = '#cfc8b8';
      ctx.fillRect(px + rx - 2, py + 54 - rh, 14, 6);
      ctx.strokeStyle = 'rgba(90,84,70,0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(px + rx + 3, py + 60 - rh); ctx.lineTo(px + rx + 3, py + 56);
      ctx.moveTo(px + rx + 7, py + 60 - rh); ctx.lineTo(px + rx + 7, py + 56);
      ctx.stroke();
    }
    ctx.fillStyle = '#a89f8c';
    ctx.save();
    ctx.translate(px + 40, py + 60);
    ctx.rotate(0.5);
    ctx.fillRect(-14, -4, 28, 8);
    ctx.restore();
  }
  if (ch === 'S') {
    const cx = px + TILE / 2, cy = py + TILE / 2;
    const glow = 0.5 + Math.sin(G.time * 0.004) * 0.18;
    ctx.fillStyle = `rgba(255,226,130,${glow * 0.5})`;
    ctx.beginPath(); ctx.arc(cx, cy, 24, 0, 7); ctx.fill();
    ctx.fillStyle = '#cfc8b8';
    ctx.fillRect(cx - 11, cy + 8, 22, 7);
    ctx.fillRect(cx - 7, cy - 8, 14, 17);
    ctx.fillStyle = '#8a6238';
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy - 8); ctx.lineTo(cx, cy - 22); ctx.lineTo(cx + 13, cy - 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(40,60,35,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawWeapon(ctx, weapon, color, trim, swing) {
  ctx.save();
  ctx.rotate(swing);
  ctx.lineCap = 'round';
  if (weapon === 'sword' || weapon === 'halberd') {
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(10, 2); ctx.lineTo(26, -16); ctx.stroke();
    ctx.strokeStyle = trim; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(6, -2); ctx.lineTo(14, 6); ctx.stroke();
    if (weapon === 'halberd') {
      ctx.fillStyle = '#ff5a3c';
      ctx.beginPath();
      ctx.moveTo(26, -16); ctx.lineTo(34, -8); ctx.lineTo(22, -6);
      ctx.closePath(); ctx.fill();
    }
  } else if (weapon === 'bow' || weapon === 'crossbow') {
    ctx.strokeStyle = '#7a4f28'; ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(14, -4, 15, -1.25, 1.25);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2;
    const top = [14 + 15 * Math.cos(-1.25), -4 + 15 * Math.sin(-1.25)];
    const bot = [14 + 15 * Math.cos(1.25), -4 + 15 * Math.sin(1.25)];
    ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.lineTo(6, -4); ctx.lineTo(bot[0], bot[1]); ctx.stroke();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(6, -4); ctx.lineTo(30, -4); ctx.stroke();
  } else if (weapon === 'staff') {
    ctx.strokeStyle = '#6e4c28'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(12, 14); ctx.lineTo(18, -22); ctx.stroke();
    const pulse = 1 + Math.sin(performance.now() * 0.006) * 0.15;
    ctx.fillStyle = trim;
    ctx.beginPath(); ctx.arc(18, -26, 6.5 * pulse, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(16, -28, 2.2, 0, 7); ctx.fill();
  } else if (weapon === 'mace') {
    ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(10, 6); ctx.lineTo(22, -12); ctx.stroke();
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath(); ctx.arc(24, -15, 6, 0, 7); ctx.fill();
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo(24 + Math.cos(a) * 6, -15 + Math.sin(a) * 6);
      ctx.lineTo(24 + Math.cos(a) * 10, -15 + Math.sin(a) * 10);
      ctx.stroke();
    }
  } else if (weapon === 'axe' || weapon === 'club') {
    ctx.strokeStyle = '#6e4c28'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(10, 8); ctx.lineTo(24, -14); ctx.stroke();
    ctx.fillStyle = weapon === 'axe' ? '#c8d2dc' : '#8a6238';
    ctx.beginPath();
    ctx.moveTo(24, -18); ctx.lineTo(34, -12); ctx.lineTo(30, 0); ctx.lineTo(20, -6);
    ctx.closePath(); ctx.fill();
  } else { // dagger
    ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(10, 4); ctx.lineTo(24, -8); ctx.stroke();
    ctx.strokeStyle = trim; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(13, 8); ctx.stroke();
  }
  ctx.restore();
}

// One chibi tactician: cloak, head, class silhouette and weapon.
export function drawUnitFigure(ctx, unit, cx, cy, scale = 1, opts = {}) {
  const c = CLASSES[unit.cls];
  const bob = opts.still ? 0 : Math.sin(performance.now() * 0.004 + unit.x * 2 + unit.y) * 1.6;
  const facing = unit.side === 'hero' ? 1 : -1;
  ctx.save();
  ctx.translate(cx, cy + bob * scale);
  ctx.scale(scale * facing, scale);
  if (unit.flash > 0) ctx.translate((Math.random() - 0.5) * 4, 0);

  // Shadow + team ring
  ctx.fillStyle = 'rgba(20,35,20,0.32)';
  ctx.beginPath(); ctx.ellipse(0, 24, 20, 6.5, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.side === 'hero' ? 'rgba(80,180,255,0.95)' : 'rgba(255,90,70,0.95)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 23, 19, 6, 0, 0, 7); ctx.stroke();

  const done = unit.side === 'hero' && unit.acted && !opts.portrait;
  const body = done ? '#7d838c' : c.color;
  // Cloak / robe
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-13, 23);
  ctx.quadraticCurveTo(-15, -2, -8, -10);
  ctx.lineTo(8, -10);
  ctx.quadraticCurveTo(15, -2, 13, 23);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.moveTo(2, -10); ctx.lineTo(8, -10);
  ctx.quadraticCurveTo(15, -2, 13, 23); ctx.lineTo(4, 23);
  ctx.closePath(); ctx.fill();
  // Belt + trim
  ctx.fillStyle = c.trim;
  ctx.fillRect(-10, 6, 20, 3.4);
  ctx.beginPath(); ctx.arc(0, 7.7, 3, 0, 7); ctx.fill();
  // Head
  ctx.fillStyle = c.skin;
  ctx.beginPath(); ctx.arc(0, -19, 10.5, 0, 7); ctx.fill();
  // Eyes
  ctx.fillStyle = '#26221e';
  ctx.beginPath(); ctx.arc(3.6, -19, 1.5, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(8.2, -19, 1.3, 0, 7); ctx.fill();
  // Class headgear: the silhouette tells the class at a glance.
  if (unit.cls === 'knight' || unit.cls === 'warden') {
    ctx.fillStyle = unit.cls === 'knight' ? '#b9c6d4' : '#454552';
    ctx.beginPath(); ctx.arc(0, -21, 11.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(-11.5, -22, 23, 4);
    ctx.fillStyle = c.trim;
    ctx.beginPath();
    ctx.moveTo(-2, -32); ctx.quadraticCurveTo(8, -40, 14, -30); ctx.quadraticCurveTo(6, -30, -2, -27);
    ctx.closePath(); ctx.fill();
    if (unit.cls === 'knight') { // shield
      ctx.fillStyle = '#3e6fb0';
      ctx.beginPath();
      ctx.moveTo(-20, -8); ctx.lineTo(-7, -8); ctx.lineTo(-7, 8);
      ctx.quadraticCurveTo(-13.5, 17, -20, 8);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath(); ctx.arc(-13.5, 1, 3.4, 0, 7); ctx.fill();
    }
  } else if (unit.cls === 'archer' || unit.cls === 'scout' || unit.cls === 'crossbow') {
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-11, -16);
    ctx.quadraticCurveTo(-11, -33, 1, -33);
    ctx.quadraticCurveTo(13, -32, 11, -15);
    ctx.quadraticCurveTo(0, -24, -11, -16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = c.trim;
    ctx.beginPath(); ctx.arc(1, -34, 3, 0, 7); ctx.fill();
  } else if (unit.cls === 'mage' || unit.cls === 'hexer') {
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-14, -24); ctx.lineTo(3, -46); ctx.lineTo(12, -24);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(-15, -26, 29, 4.5);
    ctx.fillStyle = c.trim;
    ctx.beginPath(); ctx.arc(3, -46, 3.2, 0, 7); ctx.fill();
  } else if (unit.cls === 'cleric') {
    ctx.fillStyle = '#f4eedd';
    ctx.beginPath(); ctx.arc(0, -21, 11.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(-11.5, -22, 5, 16);
    ctx.fillRect(6.5, -22, 5, 16);
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(0, -33, 8, 3, 0, 0, 7); ctx.stroke();
  } else if (unit.cls === 'brute') {
    ctx.fillStyle = '#4a3226';
    ctx.beginPath(); ctx.arc(0, -24, 11, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#e8dcc8';
    for (const hx of [-11, 11]) {
      ctx.beginPath();
      ctx.moveTo(hx, -24); ctx.lineTo(hx + Math.sign(hx) * 7, -34); ctx.lineTo(hx + Math.sign(hx) * 2, -20);
      ctx.closePath(); ctx.fill();
    }
  } else { // raider bandana
    ctx.fillStyle = c.trim;
    ctx.beginPath(); ctx.arc(0, -21, 11.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(-11.5, -23, 23, 5);
    ctx.beginPath();
    ctx.moveTo(-11, -20); ctx.lineTo(-19, -8); ctx.lineTo(-9, -13);
    ctx.closePath(); ctx.fill();
  }
  drawWeapon(ctx, c.weapon, body, c.trim, unit.lunge > 0 ? -0.9 * unit.lunge : 0);
  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, -6, 24, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawHpBar(ctx, unit, cx, cy) {
  const w = 46, h = 7, x = cx - w / 2, y = cy + 27;
  ctx.fillStyle = 'rgba(18,22,18,0.78)';
  roundRect(ctx, x - 1.5, y - 1.5, w + 3, h + 3, 4); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#57c84e' : frac > 0.25 ? '#f2b13c' : '#e84a3c';
  if (frac > 0) { roundRect(ctx, x, y, w * frac, h, 3); ctx.fill(); }
  if (unit.shield > 0) {
    ctx.fillStyle = '#7fd4ff';
    roundRect(ctx, x, y - 5, Math.min(w, unit.shield * 4), 3.6, 2); ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.ceil(unit.hp)), cx, y + h - 0.5);
}

function wrapText(ctx, text, x, y, maxW, lineH, maxLines = 3) {
  const words = String(text).split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      lines++; line = word;
      if (lines >= maxLines) return y + lines * lineH;
    } else line = test;
  }
  if (line && lines < maxLines) { ctx.fillText(line, x, y + lines * lineH); lines++; }
  return y + lines * lineH;
}

function drawPanel(ctx, G) {
  const x = PANEL_X, w = PANEL_W;
  ctx.fillStyle = '#20242e';
  roundRect(ctx, x, 104, w, 560, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(242,193,78,0.4)'; ctx.lineWidth = 1.6;
  roundRect(ctx, x, 104, w, 560, 14); ctx.stroke();

  // Turn order: heroes first (your phase), then the foe line-up.
  ctx.fillStyle = '#f2c14e';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TURN ORDER', x + 16, 130);
  ctx.fillStyle = G.phase === 'enemy' ? '#ff8a70' : '#8fd0ff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(G.phase === 'enemy' ? 'ENEMY PHASE' : 'YOUR PHASE', x + w - 16, 130);
  const order = [...G.units.filter((u) => u.side === 'hero'), ...G.units.filter((u) => u.side === 'foe')];
  order.forEach((u, i) => {
    const cx = x + 30 + (i % 7) * 48;
    const cy = 162 + Math.floor(i / 7) * 52;
    ctx.globalAlpha = u.alive ? 1 : 0.25;
    ctx.fillStyle = u.side === 'hero' ? 'rgba(80,160,255,0.18)' : 'rgba(255,90,70,0.16)';
    ctx.beginPath(); ctx.arc(cx, cy, 21, 0, 7); ctx.fill();
    if (G.selected === u || G.activeEnemy === u) {
      ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(cx, cy, 22.5, 0, 7); ctx.stroke();
    }
    drawUnitFigure(ctx, u, cx, cy + 8, 0.52, { still: true, portrait: true });
    if (u.side === 'hero' && u.acted && u.alive) {
      ctx.fillStyle = '#9be15d';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('\u2713', cx + 15, cy - 12);
    }
    ctx.globalAlpha = 1;
  });

  let y = 162 + Math.ceil(order.length / 7) * 52 + 8;
  const sel = G.selected || G.hoverUnit;
  if (sel) {
    const c = CLASSES[sel.cls];
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRect(ctx, x + 14, y, w - 28, 104, 10); ctx.fill();
    ctx.fillStyle = 'rgba(246,231,200,0.16)'; ctx.beginPath(); ctx.arc(x + 52, y + 52, 34, 0, 7); ctx.fill();
    drawUnitFigure(ctx, sel, x + 52, y + 58, 0.95, { still: true, portrait: true });
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(sel.name, x + 92, y + 30);
    ctx.fillStyle = sel.side === 'hero' ? '#8fd0ff' : '#ff9a80';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(c.label.toUpperCase() + (sel.side === 'hero' ? '  \u00b7  Lv ' + G.level : ''), x + 92, y + 50);
    ctx.fillStyle = '#d8dee8';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(`HP ${Math.ceil(sel.hp)}/${sel.maxHp}${sel.shield ? '  +' + sel.shield + ' shield' : ''}    ATK ${sel.atk}   DEF ${sel.def}`, x + 92, y + 72);
    ctx.fillText(`Move ${sel.move}    Range ${sel.minR}\u2013${sel.maxR}    Crit ${sel.crit}%`, x + 92, y + 92);
    y += 114;
    if (c.ability && sel.side === 'hero') {
      ctx.fillStyle = '#ffd94d';
      ctx.font = 'bold 13.5px system-ui, sans-serif';
      ctx.fillText('\u2726 ' + c.ability + (sel.cooldown > 0 ? `  (ready in ${sel.cooldown})` : '  (Q)'), x + 16, y + 4);
      ctx.fillStyle = '#b9c2d0';
      ctx.font = '13px system-ui, sans-serif';
      y = wrapText(ctx, c.abilityText, x + 16, y + 24, w - 32, 17, 2) + 2;
    }
  } else {
    ctx.fillStyle = '#b9c2d0';
    ctx.font = '14.5px system-ui, sans-serif';
    ctx.textAlign = 'left';
    y = wrapText(ctx, G.hint || 'Select a hero. Blue tiles are moves; red tiles are strike range.', x + 16, y + 16, w - 32, 20, 3) + 4;
  }

  // Combat forecast card.
  if (G.forecastInfo) {
    const f = G.forecastInfo;
    ctx.fillStyle = 'rgba(232,74,60,0.14)';
    roundRect(ctx, x + 14, y, w - 28, 86, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,120,90,0.55)'; ctx.lineWidth = 1.4;
    roundRect(ctx, x + 14, y, w - 28, 86, 10); ctx.stroke();
    ctx.fillStyle = '#ffb59d';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`FORECAST  ${f.attackerName} \u2192 ${f.defenderName}`, x + 26, y + 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(`${f.damage} dmg \u00b7 ${f.hitChance}% hit \u00b7 ${f.critChance}% crit${f.kills ? ' \u00b7 KILL' : ''}`, x + 26, y + 48);
    ctx.fillStyle = '#d8dee8';
    ctx.font = '13px system-ui, sans-serif';
    const bits = [];
    if (f.flank) bits.push('Flanked +2');
    if (f.terrainDef) bits.push(`${f.terrainName} \u2212${f.terrainDef}`);
    if (f.counter) bits.push(`Counter ${f.counter.damage} @ ${f.counter.hitChance}%`);
    else bits.push('No counter');
    ctx.fillText(bits.join('   \u00b7   '), x + 26, y + 70);
    y += 96;
  }

  // Buttons (geometry owned by main.js so clicks match pixels).
  for (const b of G.buttons) {
    ctx.fillStyle = !b.enabled ? '#333945' : b.primary ? '#c9862b' : '#39435a';
    roundRect(ctx, b.x, b.y, b.w, b.h, 9); ctx.fill();
    if (b.enabled) {
      ctx.strokeStyle = b.primary ? '#ffd94d' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.4;
      roundRect(ctx, b.x, b.y, b.w, b.h, 9); ctx.stroke();
    }
    ctx.fillStyle = b.enabled ? '#ffffff' : '#7d8595';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 5);
  }

  // Battle log.
  const logY = 664 - 52;
  ctx.fillStyle = '#f2c14e';
  ctx.font = 'bold 12.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('BATTLE LOG', x + 16, logY);
  ctx.fillStyle = '#aeb8c8';
  ctx.font = '13px system-ui, sans-serif';
  G.log.slice(-2).forEach((line, i) => {
    ctx.fillText(line.length > 46 ? line.slice(0, 45) + '\u2026' : line, x + 16, logY + 20 + i * 18);
  });
}

export function drawGame(ctx, G) {
  ctx.save();
  if (G.shake > 0) ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);

  // Backdrop
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#171c26');
  grad.addColorStop(1, '#10141c');
  ctx.fillStyle = grad;
  ctx.fillRect(-12, -12, W + 24, H + 24);

  // Header
  ctx.fillStyle = '#f6e7c8';
  ctx.font = 'bold 27px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('BANNERFALL', 28, 40);
  ctx.fillStyle = '#f2c14e';
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillText('The Ashen Ford', 214, 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(G.battle.name, 28, 68);
  ctx.fillStyle = '#aeb8c8';
  ctx.font = '13.5px system-ui, sans-serif';
  ctx.fillText(G.battle.objective, 28, 88);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('Round ' + G.round, W - 28, 40);
  ctx.fillStyle = '#aeb8c8';
  ctx.font = '13.5px system-ui, sans-serif';
  const foesLeft = G.units.filter((u) => u.side === 'foe' && u.alive).length;
  const heroesLeft = G.units.filter((u) => u.side === 'hero' && u.alive).length;
  ctx.fillText(`Heroes ${heroesLeft}/5   \u00b7   Foes ${foesLeft}   \u00b7   ${G.muted ? 'Muted (M)' : 'Sound (M)'}`, W - 28, 66);
  ctx.fillText('Click / arrows + Enter \u00b7 Tab cycle \u00b7 E end turn', W - 28, 88);

  // Board frame + tiles
  ctx.fillStyle = '#0d1016';
  roundRect(ctx, OX - 7, OY - 7, COLS * TILE + 14, ROWS * TILE + 14, 12); ctx.fill();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTerrainTile(ctx, G, x, y);

  // Threat overlay (enemy reach) under everything else, kept translucent.
  if (G.showThreat && G.threat) {
    ctx.fillStyle = 'rgba(232,74,60,0.25)';
    for (const k of G.threat) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(OX + x * TILE + 2, OY + y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  // Move tiles
  if (G.reach && G.phase === 'player') {
    for (const tile of G.reach.values()) {
      const px = OX + tile.x * TILE, py = OY + tile.y * TILE;
      ctx.fillStyle = 'rgba(70,160,255,0.23)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(160,215,255,0.8)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 3.5, py + 3.5, TILE - 7, TILE - 7);
    }
  }
  // Strike-range tiles from the selected unit's current (or hovered) tile.
  if (G.strikeTiles && G.phase === 'player') {
    for (const k of G.strikeTiles) {
      const [x, y] = k.split(',').map(Number);
      const px = OX + x * TILE, py = OY + y * TILE;
      ctx.fillStyle = 'rgba(255,70,50,0.20)';
      ctx.fillRect(px + 5, py + 5, TILE - 10, TILE - 10);
      ctx.strokeStyle = 'rgba(255,150,120,0.95)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 6, py + 6, TILE - 12, TILE - 12);
    }
  }
  // Path preview
  if (G.pathPreview && G.pathPreview.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3.4;
    ctx.setLineDash([2, 7]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    G.pathPreview.forEach((p, i) => {
      const [cx, cy] = tileCenter(p.x, p.y);
      i === 0 ? ctx.moveTo(cx, cy) : ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Hover / keyboard cursor
  if (G.hover && G.phase === 'player') {
    const px = OX + G.hover.x * TILE, py = OY + G.hover.y * TILE;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    const L = 15;
    for (const [cx, cy, sx, sy] of [[px, py, 1, 1], [px + TILE, py, -1, 1], [px, py + TILE, 1, -1], [px + TILE, py + TILE, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * L, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * L);
      ctx.stroke();
    }
    const t = terrainAt(G.map, G.hover.x, G.hover.y);
    if (t.def || t.avoid || t.heal) {
      ctx.fillStyle = 'rgba(16,20,28,0.85)';
      const label = `${t.name}${t.def ? '  DEF +' + t.def : ''}${t.avoid ? '  Avoid +' + t.avoid : ''}${t.heal ? '  Heal ' + t.heal : ''}`;
      ctx.font = 'bold 12.5px system-ui, sans-serif';
      const tw = ctx.measureText(label).width + 16;
      const tx = Math.min(px, OX + COLS * TILE - tw);
      roundRect(ctx, tx, py - 26, tw, 21, 6); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.textAlign = 'left';
      ctx.fillText(label, tx + 8, py - 11);
    }
  }

  // Units, back row first.
  const sorted = [...G.units].filter((u) => u.alive || u.fade > 0).sort((a, b) => a.py - b.py);
  for (const u of sorted) {
    const [cx, cy] = tileCenter(u.px, u.py);
    ctx.globalAlpha = Math.max(0, Math.min(1, u.fade));
    if (G.selected === u) {
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 24, 27 + Math.sin(G.time * 0.008) * 2.5, 9, 0, 0, 7);
      ctx.stroke();
    }
    if (G.targetable && G.targetable.has(u.id)) {
      ctx.strokeStyle = '#ff5a3c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy - 4, 30 + Math.sin(G.time * 0.01) * 3, 0, 7);
      ctx.stroke();
    }
    drawUnitFigure(ctx, u, cx, cy + 2, 1.08);
    if (u.alive) drawHpBar(ctx, u, cx, cy + 2);
    ctx.globalAlpha = 1;
  }

  // Projectiles
  for (const p of G.projectiles) {
    const x = p.x0 + (p.x1 - p.x0) * p.t;
    const y = p.y0 + (p.y1 - p.y0) * p.t - Math.sin(p.t * Math.PI) * p.arc;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(p.y1 - p.y0, p.x1 - p.x0));
    if (p.kind === 'fire') {
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(2, 0, 4, 0, 7); ctx.fill();
    } else if (p.kind === 'hex') {
      ctx.fillStyle = '#9be15d';
      ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, 7); ctx.fill();
    } else {
      ctx.strokeStyle = '#f2e7c8'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(11, 0); ctx.stroke();
      ctx.fillStyle = '#dfe6ee';
      ctx.beginPath();
      ctx.moveTo(11, -3.4); ctx.lineTo(18, 0); ctx.lineTo(11, 3.4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e84a3c';
      ctx.beginPath();
      ctx.moveTo(-13, 0); ctx.lineTo(-19, -4.6); ctx.lineTo(-17, 0); ctx.lineTo(-19, 4.6);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // Particles
  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Floating combat text
  for (const f of G.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.font = `bold ${f.size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,12,16,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  drawPanel(ctx, G);

  // Phase banner
  if (G.banner && G.banner.t > 0) {
    const a = Math.min(1, G.banner.t * 2.2);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(14,17,24,0.60)';
    ctx.fillRect(OX, OY + ROWS * TILE / 2 - 44, COLS * TILE, 88);
    ctx.fillStyle = G.banner.color || '#ffd94d';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(G.banner.text, OX + COLS * TILE / 2, OY + ROWS * TILE / 2 + 4);
    if (G.banner.sub) {
      ctx.fillStyle = '#e8e2d2';
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(G.banner.sub, OX + COLS * TILE / 2, OY + ROWS * TILE / 2 + 34);
    }
    ctx.globalAlpha = 1;
  }

  // End-of-battle / campaign overlay
  if (G.overlay) {
    ctx.fillStyle = 'rgba(10,13,20,0.66)';
    ctx.fillRect(0, 0, W, H);
    const bw = 620, bh = 330, bx = (W - bw) / 2, by = (H - bh) / 2;
    ctx.fillStyle = '#232936';
    roundRect(ctx, bx, by, bw, bh, 18); ctx.fill();
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2.2;
    roundRect(ctx, bx, by, bw, bh, 18); ctx.stroke();
    ctx.fillStyle = G.overlay.color;
    ctx.font = 'bold 46px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(G.overlay.title, W / 2, by + 76);
    ctx.fillStyle = '#e8e2d2';
    ctx.font = '17px system-ui, sans-serif';
    G.overlay.lines.forEach((line, i) => ctx.fillText(line, W / 2, by + 122 + i * 28));
    for (const b of G.overlayButtons) {
      ctx.fillStyle = b.primary ? '#c9862b' : '#39435a';
      roundRect(ctx, b.x, b.y, b.w, b.h, 10); ctx.fill();
      ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 1.6;
      roundRect(ctx, b.x, b.y, b.w, b.h, 10); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 6);
    }
  }
  ctx.restore();
}

export { TERRAIN, key };
