// Bannerfall: The Ashen Ford — a complete three-battle turn-based tactics game.
// Select a hero, read the blue move tiles and red strike range, check the
// damage forecast, then commit. Terrain, flanking and abilities decide fights.

import { BATTLES, HEROES, CLASSES, COLS, ROWS } from './data.js';
import {
  makeUnit, reachable, pathTo, forecast, inRange, threatTiles,
  planEnemyMove, unitAt, terrainAt, key, dist,
} from './engine.js';
import { drawGame, tileCenter, OX, OY, TILE, PANEL_X } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

// Seeded RNG so a battle can be replayed and screenshots are stable.
let rngState = (Number(params.get('seed')) || 20261213) >>> 0;
function rng() {
  rngState = (rngState + 0x6d2b79f5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const G = {
  battleIndex: 0, battle: BATTLES[0], map: BATTLES[0].map, units: [],
  round: 1, level: 1, phase: 'player', mode: 'select',
  selected: null, activeEnemy: null, hover: { x: 2, y: 3 }, hoverUnit: null,
  reach: null, strikeTiles: null, threat: null, showThreat: false,
  targetable: new Set(), forecastInfo: null, pathPreview: null,
  log: [], floaters: [], particles: [], projectiles: [],
  banner: null, overlay: null, overlayButtons: [], buttons: [],
  hint: '', time: 0, shake: 0, muted: false, busy: false,
  stats: { kills: 0, damage: 0, heroesLost: 0 },
  moveStart: null, pierceArmed: false,
};

function log(line) {
  G.log.push(line);
  if (G.log.length > 30) G.log.shift();
  statusEl.textContent = line;
}

function banner(text, sub, color, seconds = 1.5) {
  G.banner = { text, sub, color, t: seconds };
}

function floater(x, y, text, color = '#ffffff', size = 21) {
  const [cx, cy] = tileCenter(x, y);
  G.floaters.push({ x: cx, y: cy - 42, text, color, size, life: shot ? 99 : 1.5, vy: -34 });
}

function burst(x, y, color, n = 16, speed = 130) {
  const [cx, cy] = tileCenter(x, y);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const v = speed * (0.35 + rng() * 0.85);
    G.particles.push({
      x: cx, y: cy - 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 55,
      r: 2 + rng() * 3.4, color, life: shot ? 99 : 0.55 + rng() * 0.4,
    });
  }
}

// --- animation helpers -------------------------------------------------------
const tweens = [];
function tween(seconds, onUpdate) {
  return new Promise((resolve) => {
    tweens.push({ t: 0, seconds, onUpdate, resolve });
  });
}
const wait = (seconds) => tween(seconds, () => {});

async function animateMove(unit, path) {
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    sfx.step();
    await tween(0.13, (k) => {
      unit.px = from.x + (to.x - from.x) * k;
      unit.py = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 0.08;
    });
    unit.x = to.x; unit.y = to.y; unit.px = to.x; unit.py = to.y;
  }
}

async function animateStrike(attacker, defender) {
  const ranged = dist(attacker, defender) > 1;
  attacker.lungeDir = [Math.sign(defender.x - attacker.x), Math.sign(defender.y - attacker.y)];
  if (ranged) {
    const [x0, y0] = tileCenter(attacker.x, attacker.y);
    const [x1, y1] = tileCenter(defender.x, defender.y);
    const kind = attacker.cls === 'mage' ? 'fire' : attacker.cls === 'hexer' ? 'hex' : 'arrow';
    if (kind === 'fire' || kind === 'hex') sfx.fire(); else sfx.bow();
    const proj = { x0, y0: y0 - 18, x1, y1: y1 - 14, t: 0, arc: kind === 'arrow' ? 46 : 26, kind };
    G.projectiles.push(proj);
    await tween(0.34, (k) => { proj.t = k; });
    G.projectiles = G.projectiles.filter((p) => p !== proj);
  } else {
    sfx.swing();
    const ox = attacker.px, oy = attacker.py;
    await tween(0.16, (k) => {
      const s = Math.sin(k * Math.PI) * 0.34;
      attacker.px = ox + attacker.lungeDir[0] * s;
      attacker.py = oy + attacker.lungeDir[1] * s;
      attacker.lunge = Math.sin(k * Math.PI);
    });
    attacker.px = ox; attacker.py = oy; attacker.lunge = 0;
  }
}

// --- battle setup ------------------------------------------------------------
function startBattle(index, heroHp = null) {
  G.battleIndex = index;
  G.battle = BATTLES[index];
  G.map = G.battle.map;
  G.round = 1;
  G.phase = 'player';
  G.mode = 'select';
  G.selected = null;
  G.activeEnemy = null;
  G.overlay = null;
  G.overlayButtons = [];
  G.floaters = []; G.particles = []; G.projectiles = [];
  G.showThreat = false;
  G.units = [];
  HEROES.forEach((h, i) => {
    const [x, y] = G.battle.heroes[i];
    const u = makeUnit({ ...h, x, y }, 'hero', G.level);
    if (heroHp && heroHp[h.id] != null) u.hp = Math.max(1, Math.min(u.maxHp, heroHp[h.id]));
    G.units.push(u);
  });
  for (const f of G.battle.foes) G.units.push(makeUnit(f, 'foe'));
  G.log = [];
  log(G.battle.name + ' — your move.');
  log(G.battle.objective);
  G.hint = 'Select a hero. Blue tiles are moves; red tiles are strike range. Hold T to see enemy threat.';
  refreshOverlays();
  if (!shot) banner('YOUR PHASE', G.battle.objective, '#8fd0ff', 1.6);
}

function heroes() { return G.units.filter((u) => u.side === 'hero'); }
function foes() { return G.units.filter((u) => u.side === 'foe'); }

// --- selection & overlays ----------------------------------------------------
function strikeTilesFrom(unit, from = unit) {
  const tiles = new Set();
  const maxR = unit.maxR + (unit.maxR > 1 && terrainAt(G.map, from.x, from.y).rangeBonus ? 1 : 0);
  for (let dx = -maxR; dx <= maxR; dx++) {
    for (let dy = -(maxR - Math.abs(dx)); dy <= maxR - Math.abs(dx); dy++) {
      const x = from.x + dx, y = from.y + dy, d = Math.abs(dx) + Math.abs(dy);
      if (x >= 0 && y >= 0 && x < COLS && y < ROWS && d >= unit.minR) tiles.add(key(x, y));
    }
  }
  return tiles;
}

function refreshOverlays() {
  G.reach = null;
  G.strikeTiles = null;
  G.targetable = new Set();
  G.pathPreview = null;
  const sel = G.selected;
  if (sel && G.phase === 'player' && !sel.acted) {
    if (G.mode === 'select' && !sel.moved) G.reach = reachable(G.map, G.units, sel);
    G.strikeTiles = strikeTilesFrom(sel);
    if (G.mode === 'act' || G.mode === 'pierce') {
      for (const f of foes()) if (f.alive && inRange(G.map, sel, f)) G.targetable.add(f.id);
    }
    if (G.mode === 'mend') {
      for (const h of heroes()) if (h.alive && h !== sel && dist(sel, h) <= 3) G.targetable.add(h.id);
    }
  }
  G.threat = G.showThreat
    ? new Set(foes().filter((f) => f.alive).flatMap((f) => [...threatTiles(G.map, G.units, f)]))
    : null;
  updateForecast();
  updateButtons();
}

function updateForecast() {
  G.forecastInfo = null;
  const sel = G.selected;
  if (!sel || G.phase !== 'player' || sel.acted) return;
  const target = G.hover ? unitAt(G.units, G.hover.x, G.hover.y) : null;
  if (!target || target.side !== 'foe' || !target.alive) return;
  if (inRange(G.map, sel, target)) {
    const f = forecast(G.map, G.units, sel, target, { pierce: G.mode === 'pierce', bonus: G.mode === 'pierce' ? 4 : 0 });
    G.forecastInfo = { ...f, attackerName: sel.name, defenderName: target.name };
  } else if (G.reach) {
    // Forecast from the best reachable tile that could strike this foe.
    let best = null;
    for (const tile of G.reach.values()) {
      if (!inRange(G.map, sel, target, tile)) continue;
      const f = forecast(G.map, G.units, sel, target, { from: tile });
      if (!best || f.damage > best.damage) best = f;
    }
    if (best) G.forecastInfo = { ...best, attackerName: sel.name + ' (after move)', defenderName: target.name };
  }
}

function select(unit) {
  G.selected = unit;
  G.mode = unit.moved && !unit.acted ? 'act' : 'select';
  G.moveStart = null;
  if (unit) {
    sfx.select();
    G.hint = unit.acted
      ? `${unit.name} has acted. ${unit.cls === 'scout' && unit.cooldown === 0 ? 'Second Wind (Q) lets Fen move again.' : ''}`
      : `${unit.name}: click a blue tile to move, a foe in red range to strike, Q for ${CLASSES[unit.cls].ability}.`;
  }
  refreshOverlays();
}

function updateButtons() {
  const y = 540, h = 40;
  const sel = G.selected;
  const canAct = G.phase === 'player' && !G.busy && !G.overlay;
  const abilityReady = canAct && sel && sel.cooldown === 0 && (!sel.acted || sel.cls === 'scout');
  const defs = [
    { id: 'ability', label: '\u2726 Ability', w: 72, enabled: !!abilityReady },
    { id: 'wait', label: 'Wait', w: 52, enabled: canAct && !!sel && !sel.acted },
    { id: 'undo', label: 'Undo', w: 52, enabled: canAct && !!sel && !!G.moveStart && G.mode === 'act' },
    { id: 'threat', label: G.showThreat ? 'Threat \u2713' : 'Threat', w: 64, enabled: canAct },
    { id: 'end', label: 'End Turn \u25b6', w: 80, enabled: canAct, primary: true },
  ];
  let x = PANEL_X + 16;
  G.buttons = defs.map((d) => {
    const b = { ...d, x, y, h };
    x += d.w + 5;
    return b;
  });
}

// --- combat ------------------------------------------------------------------
function applyDamage(target, amount) {
  let remaining = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, remaining);
    target.shield -= absorbed;
    remaining -= absorbed;
    if (absorbed) floater(target.x, target.y, 'Shield \u2212' + absorbed, '#7fd4ff', 16);
  }
  target.hp -= remaining;
  target.flash = 1;
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    sfx.death();
    burst(target.x, target.y, target.side === 'hero' ? '#8fd0ff' : '#ff8a70', 26, 160);
    floater(target.x, target.y, target.name + ' falls!', target.side === 'hero' ? '#ff9a80' : '#ffd94d', 20);
    log(`${target.name} (${CLASSES[target.cls].label}) is defeated.`);
    if (target.side === 'foe') G.stats.kills++;
    else G.stats.heroesLost++;
    tween(0.9, (k) => { target.fade = 1 - k; });
  }
  return remaining;
}

async function resolveAttack(attacker, defender, opts = {}) {
  const f = forecast(G.map, G.units, attacker, defender, opts);
  await animateStrike(attacker, defender);
  const hitRoll = rng() * 100;
  if (hitRoll >= f.hitChance) {
    sfx.miss();
    floater(defender.x, defender.y, 'MISS', '#d8dee8', 20);
    log(`${attacker.name} misses ${defender.name} (${f.hitChance}% to hit${f.terrainDef ? ', ' + f.terrainName + ' cover' : ''}).`);
  } else {
    const crit = rng() * 100 < f.critChance;
    const damage = crit ? Math.floor(f.damage * 1.5) : f.damage;
    if (crit) { sfx.crit(); G.shake = 7; } else sfx.hit();
    burst(defender.x, defender.y, crit ? '#ffd94d' : '#ff8a70', crit ? 24 : 14);
    floater(defender.x, defender.y, (crit ? 'CRIT ' : '') + '\u2212' + damage, crit ? '#ffd94d' : '#ffffff', crit ? 27 : 22);
    if (f.flank) floater(defender.x, defender.y, 'Flanked!', '#9be15d', 15);
    log(`${attacker.name} hits ${defender.name} for ${damage}${crit ? ' (critical!)' : ''}${f.flank ? ' — flanked' : ''}.`);
    if (attacker.side === 'hero') G.stats.damage += damage;
    applyDamage(defender, damage);
  }
  // Counterattack, if the defender stands and can reach back.
  if (defender.alive && attacker.alive && f.counter && !opts.noCounter) {
    await wait(0.22);
    const cf = forecast(G.map, G.units, defender, attacker);
    await animateStrike(defender, attacker);
    if (rng() * 100 >= cf.hitChance) {
      sfx.miss();
      floater(attacker.x, attacker.y, 'MISS', '#d8dee8', 18);
      log(`${defender.name}\u2019s counter misses ${attacker.name}.`);
    } else {
      sfx.hit();
      burst(attacker.x, attacker.y, '#ffb59d', 12);
      floater(attacker.x, attacker.y, '\u2212' + cf.damage, '#ffb59d', 20);
      log(`${defender.name} counters ${attacker.name} for ${cf.damage}.`);
      applyDamage(attacker, cf.damage);
    }
  }
}

function checkBattleEnd() {
  if (G.overlay) return true;
  if (foes().every((f) => !f.alive)) {
    G.phase = 'over';
    sfx.victory();
    const last = G.battleIndex >= BATTLES.length - 1;
    const survivors = heroes().filter((h) => h.alive).map((h) => h.name).join(', ');
    G.overlay = {
      title: last ? 'THE FORD IS FREE' : 'VICTORY',
      color: '#ffd94d',
      lines: last
        ? ['The Ash Warden falls, and the banner rises over the ford.',
           `Campaign complete in ${G.round} rounds on the final field.`,
           `Foes defeated: ${G.stats.kills}   \u00b7   Damage dealt: ${G.stats.damage}`,
           `Heroes standing: ${survivors || 'none'}`]
        : [`${G.battle.name} is won in ${G.round} rounds.`,
           'The company levels up: +1 ATK, +4 max HP, and mends half its wounds.',
           `Heroes standing: ${survivors || 'none'}`],
    };
    G.overlayButtons = [{
      id: last ? 'again' : 'next', label: last ? 'Play Again' : 'Next Battle \u25b6',
      x: 640 - 110, y: 720 / 2 + 92, w: 220, h: 48, primary: true,
    }];
    banner('VICTORY', '', '#ffd94d', 0.1);
    refreshOverlays();
    return true;
  }
  if (heroes().every((h) => !h.alive)) {
    G.phase = 'over';
    sfx.defeat();
    G.overlay = {
      title: 'THE BANNER FALLS',
      color: '#ff8a70',
      lines: ['Every hero is down. The ford keeps its secrets — this time.',
              'Tip: hold the bridge, flank with Fen, and keep Mira behind Bram.'],
    };
    G.overlayButtons = [{ id: 'retry', label: 'Retry Battle', x: 640 - 110, y: 720 / 2 + 92, w: 220, h: 48, primary: true }];
    refreshOverlays();
    return true;
  }
  return false;
}

function finishUnit(unit) {
  unit.acted = true;
  G.moveStart = null;
  G.mode = 'select';
  const next = heroes().find((h) => h.alive && !h.acted);
  if (next && !checkBattleEnd()) select(next);
  else { G.selected = null; refreshOverlays(); }
  if (!checkBattleEnd() && heroes().every((h) => !h.alive || h.acted)) {
    G.hint = 'Every hero has acted — press End Turn (E).';
    refreshOverlays();
  }
}

async function heroAttack(target, opts = {}) {
  const sel = G.selected;
  if (!sel || G.busy) return;
  G.busy = true;
  refreshOverlays();
  await resolveAttack(sel, target, opts);
  G.busy = false;
  if (!checkBattleEnd()) finishUnit(sel);
}

async function useAbility() {
  const sel = G.selected;
  if (!sel || sel.cooldown > 0 || G.busy || G.phase !== 'player') return;
  if (sel.acted && sel.cls !== 'scout') return;
  const ability = CLASSES[sel.cls].ability;
  if (sel.cls === 'knight') {
    sel.cooldown = 3;
    sel.shield += 8;
    sfx.shield();
    burst(sel.x, sel.y, '#7fd4ff', 20, 90);
    floater(sel.x, sel.y, 'Bulwark +8', '#7fd4ff', 19);
    for (const h of heroes()) {
      if (h.alive && h !== sel && dist(sel, h) === 1) {
        h.shield += 4;
        floater(h.x, h.y, '+4 shield', '#7fd4ff', 15);
      }
    }
    log(`${sel.name} raises Bulwark: shields for the front line.`);
    finishUnit(sel);
  } else if (sel.cls === 'scout') {
    sel.cooldown = 3;
    sel.acted = false;
    sel.moved = false;
    G.mode = 'select';
    G.moveStart = null;
    sfx.turn();
    burst(sel.x, sel.y, '#9be15d', 16, 100);
    floater(sel.x, sel.y, 'Second Wind!', '#9be15d', 19);
    log(`${sel.name} catches a Second Wind and moves again.`);
    G.hint = `${sel.name} can move again${sel.attacked ? ' (already struck this turn)' : ''}.`;
    refreshOverlays();
  } else if (sel.cls === 'archer') {
    G.mode = 'pierce';
    G.hint = 'Piercing Shot: click a foe in range — +4 damage, ignores terrain defence.';
    sfx.select();
    refreshOverlays();
  } else if (sel.cls === 'mage') {
    G.mode = 'nova';
    G.hint = 'Ember Nova: click any tile in range 2 — full damage there, half beside it.';
    sfx.select();
    refreshOverlays();
  } else if (sel.cls === 'cleric') {
    G.mode = 'mend';
    G.hint = 'Mend: click a wounded ally within 3 tiles to heal 13.';
    sfx.select();
    refreshOverlays();
  }
  void ability;
}

async function castNova(tx, ty) {
  const sel = G.selected;
  G.busy = true;
  sel.cooldown = 3;
  sfx.fire();
  const [cx, cy] = tileCenter(tx, ty);
  G.shake = 8;
  burst(tx, ty, '#ff9a3c', 42, 220);
  burst(tx, ty, '#ffe9a8', 24, 140);
  floater(tx, ty, 'EMBER NOVA', '#ff9a3c', 22);
  void cx; void cy;
  await wait(0.3);
  for (const u of G.units) {
    if (!u.alive) continue;
    const d = Math.abs(u.x - tx) + Math.abs(u.y - ty);
    if (d > 1) continue;
    const base = Math.max(1, sel.atk + 2 - u.def);
    const damage = d === 0 ? base : Math.ceil(base / 2);
    if (rng() * 100 < 92) {
      floater(u.x, u.y, '\u2212' + damage, '#ffb59d', 20);
      if (sel.side === 'hero' && u.side === 'foe') G.stats.damage += damage;
      applyDamage(u, damage);
    } else {
      floater(u.x, u.y, 'MISS', '#d8dee8', 17);
    }
  }
  log(`${sel.name}\u2019s Ember Nova scorches the field.`);
  G.busy = false;
  if (!checkBattleEnd()) finishUnit(sel);
}

async function castMend(target) {
  const sel = G.selected;
  G.busy = true;
  sel.cooldown = 3;
  sfx.heal();
  const healed = Math.min(13, target.maxHp - target.hp);
  target.hp += healed;
  burst(target.x, target.y, '#9be15d', 22, 90);
  floater(target.x, target.y, '+' + healed + ' HP', '#9be15d', 22);
  log(`${sel.name} mends ${target.name} for ${healed}.`);
  await wait(0.35);
  G.busy = false;
  finishUnit(sel);
}

// --- phases ------------------------------------------------------------------
function shrineHeal(side) {
  for (const u of G.units) {
    if (!u.alive || u.side !== side) continue;
    const t = terrainAt(G.map, u.x, u.y);
    if (t.heal && u.hp < u.maxHp) {
      const healed = Math.min(t.heal, u.maxHp - u.hp);
      u.hp += healed;
      floater(u.x, u.y, 'Shrine +' + healed, '#ffe9a8', 15);
      log(`The wayshrine mends ${u.name} for ${healed}.`);
    }
  }
}

async function enemyPhase() {
  if (G.phase !== 'player' || G.busy || G.overlay) return;
  G.phase = 'enemy';
  G.selected = null;
  G.reach = null; G.strikeTiles = null; G.forecastInfo = null;
  banner('ENEMY PHASE', 'Hold the line\u2026', '#ff8a70', 1.3);
  sfx.enemyTurn();
  log('— Enemy phase —');
  refreshOverlays();
  await wait(0.85);
  shrineHeal('foe');
  for (const foe of foes()) {
    if (!foe.alive || G.overlay) continue;
    if (heroes().every((h) => !h.alive)) break;
    G.activeEnemy = foe;
    const plan = planEnemyMove(G.map, G.units, foe);
    if (plan && (plan.tile.x !== foe.x || plan.tile.y !== foe.y)) {
      const reach = reachable(G.map, G.units, foe);
      const path = pathTo(reach, plan.tile.x, plan.tile.y);
      if (path.length > 1) await animateMove(foe, path);
    }
    refreshOverlays();
    if (plan && plan.target && plan.target.alive && inRange(G.map, foe, plan.target)) {
      await wait(0.16);
      await resolveAttack(foe, plan.target);
    } else {
      await wait(0.14);
    }
    if (checkBattleEnd()) break;
    await wait(0.12);
  }
  G.activeEnemy = null;
  if (G.overlay) return;
  G.round++;
  G.phase = 'player';
  for (const h of heroes()) {
    h.acted = false; h.moved = false; h.attacked = false;
    if (h.cooldown > 0) h.cooldown--;
  }
  shrineHeal('hero');
  banner('YOUR PHASE', 'Round ' + G.round, '#8fd0ff', 1.2);
  sfx.turn();
  log('— Round ' + G.round + ': your phase —');
  const first = heroes().find((h) => h.alive);
  if (first) select(first); else refreshOverlays();
}

// --- input -------------------------------------------------------------------
async function clickTile(x, y) {
  if (G.busy || G.phase !== 'player' || G.overlay || shot) return;
  const clicked = unitAt(G.units, x, y);
  const sel = G.selected;

  if (G.mode === 'nova' && sel && Math.abs(sel.x - x) + Math.abs(sel.y - y) <= 2) {
    await castNova(x, y);
    return;
  }
  if (G.mode === 'mend' && sel && clicked && clicked.side === 'hero' && clicked !== sel && dist(sel, clicked) <= 3) {
    await castMend(clicked);
    return;
  }
  if (sel && !sel.acted && clicked && clicked.side === 'foe' && clicked.alive && inRange(G.map, sel, clicked)) {
    if (sel.attacked) { G.hint = sel.name + ' already struck this turn — move or Wait.'; refreshOverlays(); return; }
    sel.attacked = true;
    if (G.mode === 'pierce') {
      sel.cooldown = 3;
      await heroAttack(clicked, { pierce: true, bonus: 4 });
    } else {
      await heroAttack(clicked);
    }
    return;
  }
  if (clicked && clicked.side === 'hero' && clicked.alive) {
    select(clicked);
    return;
  }
  if (sel && !sel.acted && !sel.moved && G.reach && G.reach.has(key(x, y)) && !(x === sel.x && y === sel.y)) {
    G.busy = true;
    G.moveStart = { x: sel.x, y: sel.y };
    const path = pathTo(G.reach, x, y);
    G.reach = null; G.pathPreview = null;
    refreshOverlays();
    await animateMove(sel, path);
    sel.moved = true;
    G.mode = 'act';
    G.busy = false;
    const targets = foes().filter((f) => f.alive && inRange(G.map, sel, f));
    G.hint = targets.length
      ? `${sel.name}: click a foe in red range to strike, Q for ability, or Wait. Undo returns.`
      : `${sel.name}: no foe in range. Q for ability, Wait, or Undo the move.`;
    refreshOverlays();
    return;
  }
  if (clicked && clicked.side === 'foe') {
    G.hint = `${clicked.name} (${CLASSES[clicked.cls].label}): HP ${Math.ceil(clicked.hp)}/${clicked.maxHp}, ATK ${clicked.atk}, DEF ${clicked.def}, range ${clicked.minR}\u2013${clicked.maxR}. Press T for its threat zone.`;
    refreshOverlays();
  }
}

function pressButton(id) {
  if (shot) return;
  const b = G.buttons.find((btn) => btn.id === id);
  if (b && !b.enabled) return;
  if (id === 'end') enemyPhase();
  else if (id === 'wait' && G.selected) { log(G.selected.name + ' waits.'); finishUnit(G.selected); }
  else if (id === 'ability') useAbility();
  else if (id === 'threat') { G.showThreat = !G.showThreat; refreshOverlays(); }
  else if (id === 'undo' && G.selected && G.moveStart) {
    const sel = G.selected;
    sel.x = G.moveStart.x; sel.y = G.moveStart.y;
    sel.px = sel.x; sel.py = sel.y;
    sel.moved = false;
    G.moveStart = null;
    G.mode = 'select';
    sfx.select();
    log(sel.name + ' steps back (move undone).');
    refreshOverlays();
  }
}

function pressOverlay(id) {
  if (id === 'next') {
    const hp = {};
    for (const h of heroes()) hp[h.id] = h.alive ? h.hp + Math.ceil((h.maxHp - h.hp) / 2) + 4 : Math.ceil((h.maxHp + 4) * 0.6);
    G.level++;
    startBattle(G.battleIndex + 1, hp);
  } else if (id === 'retry') {
    startBattle(G.battleIndex);
  } else if (id === 'again') {
    G.level = 1;
    G.stats = { kills: 0, damage: 0, heroesLost: 0 };
    startBattle(0);
  }
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return [
    (event.clientX - rect.left) * (canvas.width / rect.width),
    (event.clientY - rect.top) * (canvas.height / rect.height),
  ];
}

canvas.addEventListener('pointermove', (event) => {
  const [mx, my] = canvasPos(event);
  const x = Math.floor((mx - OX) / TILE), y = Math.floor((my - OY) / TILE);
  if (x >= 0 && y >= 0 && x < COLS && y < ROWS) {
    if (!G.hover || G.hover.x !== x || G.hover.y !== y) {
      G.hover = { x, y };
      G.hoverUnit = unitAt(G.units, x, y);
      G.pathPreview = G.reach && G.reach.has(key(x, y)) ? pathTo(G.reach, x, y) : null;
      updateForecast();
    }
  }
});

canvas.addEventListener('pointerdown', (event) => {
  const [mx, my] = canvasPos(event);
  for (const b of G.overlayButtons) {
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) { pressOverlay(b.id); return; }
  }
  for (const b of G.buttons) {
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) { pressButton(b.id); return; }
  }
  const x = Math.floor((mx - OX) / TILE), y = Math.floor((my - OY) / TILE);
  if (x >= 0 && y >= 0 && x < COLS && y < ROWS) clickTile(x, y);
});

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'm') {
    G.muted = !G.muted;
    setMuted(G.muted);
    return;
  }
  if (G.overlay) {
    if (k === 'enter' || k === ' ') pressOverlay(G.overlayButtons[0]?.id);
    return;
  }
  const moves = { arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0], arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1] };
  if (moves[k]) {
    event.preventDefault();
    const [dx, dy] = moves[k];
    G.hover = {
      x: Math.max(0, Math.min(COLS - 1, (G.hover?.x ?? 0) + dx)),
      y: Math.max(0, Math.min(ROWS - 1, (G.hover?.y ?? 0) + dy)),
    };
    G.hoverUnit = unitAt(G.units, G.hover.x, G.hover.y);
    G.pathPreview = G.reach && G.reach.has(key(G.hover.x, G.hover.y)) ? pathTo(G.reach, G.hover.x, G.hover.y) : null;
    updateForecast();
  } else if (k === 'enter' || k === ' ') {
    event.preventDefault();
    if (G.hover) clickTile(G.hover.x, G.hover.y);
  } else if (k === 'tab') {
    event.preventDefault();
    const ready = heroes().filter((h) => h.alive && !h.acted);
    if (ready.length) {
      const i = ready.indexOf(G.selected);
      select(ready[(i + 1) % ready.length]);
    }
  } else if (k === 'e') pressButton('end');
  else if (k === 'q') pressButton('ability');
  else if (k === 't') pressButton('threat');
  else if (k === 'u' || k === 'backspace') pressButton('undo');
  else if (k === 'escape') {
    if (G.mode === 'pierce' || G.mode === 'nova' || G.mode === 'mend') {
      G.mode = G.selected?.moved ? 'act' : 'select';
      refreshOverlays();
    } else { G.selected = null; refreshOverlays(); }
  }
});

// --- screenshot staging --------------------------------------------------------
// ?shot=cover|play|enemy|victory stages a real mid-battle moment for the
// entry screenshots; normal play never passes through here.
function place(id, x, y, hp = null) {
  const u = G.units.find((unit) => unit.id === id || unit.name === id);
  if (!u) return null;
  u.x = x; u.y = y; u.px = x; u.py = y;
  if (hp != null) u.hp = hp;
  return u;
}

function stageShot(name) {
  if (name === 'cover') {
    startBattle(0);
    G.round = 3;
    place('bram', 6, 3, 27); place('yara', 4, 2, 24); place('sol', 4, 4, 19);
    place('mira', 3, 5, 25); place('fen', 7, 4, 21);
    place('Ghor', 8, 3, 17); place('Pell', 10, 2, 22); place('Vex', 9, 5, 13);
    place('Moth', 10, 4, 21); place('Udo', 9, 3, 31); place('Sable', 11, 1, 22);
    const bram = G.units.find((u) => u.id === 'bram');
    bram.shield = 8;
    const yara = G.units.find((u) => u.id === 'yara');
    select(yara);
    G.hover = { x: 8, y: 3 };
    G.hoverUnit = unitAt(G.units, 8, 3);
    G.pathPreview = G.reach && G.reach.has(key(6, 2)) ? pathTo(G.reach, 6, 2) : null;
    updateForecast();
    log('Fen slips behind Vex — flanked!');
    log('Yara lines up Ghor on the bridge.');
    floater(7, 4, 'Flanked!', '#9be15d', 16);
  } else if (name === 'play') {
    G.level = 2;
    startBattle(1);
    G.round = 4;
    place('bram', 6, 3, 31); place('yara', 4, 2, 20); place('sol', 5, 4, 22);
    place('mira', 4, 5, 25); place('fen', 7, 5, 18);
    place('Moth', 8, 2, 12); place('Ilsa', 8, 5, 21); place('Ghor', 7, 3, 15);
    place('Vex', 7, 4, 19); place('Pell', 10, 3, 22); place('Udo', 9, 4, 28);
    place('Sable', 10, 1, 22);
    const sol = G.units.find((u) => u.id === 'sol');
    select(sol);
    G.mode = 'nova';
    G.hover = { x: 7, y: 4 };
    G.hoverUnit = unitAt(G.units, 7, 4);
    G.hint = 'Ember Nova: click any tile in range 2 — full damage there, half beside it.';
    refreshOverlays();
    G.strikeTiles = strikeTilesFrom(sol);
    log('Sol gathers embers over the ruins\u2026');
    log('Bram holds the road; Mira mends Fen.');
    floater(7, 5, '+9 HP', '#9be15d', 18);
    burst(7, 4, '#ff9a3c', 18, 120);
  } else if (name === 'enemy') {
    G.level = 3;
    startBattle(2);
    G.round = 5;
    place('bram', 6, 3, 24); place('yara', 4, 1, 18); place('sol', 4, 4, 16);
    place('mira', 3, 5, 21); place('fen', 6, 5, 15);
    place('Kaiz', 8, 3, 38); place('Moth', 9, 2, 21); place('Ilsa', 9, 5, 14);
    place('Ghor', 7, 3, 11); place('Vex', 7, 4, 17); place('Pell', 10, 1, 22);
    place('Udo', 8, 4, 26); place('Sable', 10, 6, 22);
    G.phase = 'enemy';
    G.selected = null;
    G.activeEnemy = G.units.find((u) => u.name === 'Kaiz');
    G.showThreat = true;
    G.hover = { x: 8, y: 3 };
    G.hoverUnit = G.activeEnemy;
    banner('ENEMY PHASE', 'The Ash Warden advances\u2026', '#ff8a70', 99);
    log('— Enemy phase —');
    log('Kaiz the Ash Warden bears down on Bram.');
    refreshOverlays();
    G.phase = 'enemy';
  } else if (name === 'victory') {
    G.level = 3;
    startBattle(2);
    G.round = 7;
    G.stats = { kills: 21, damage: 342, heroesLost: 0 };
    place('bram', 2, 3, 19); place('yara', 1, 2, 14); place('sol', 2, 4, 11);
    place('mira', 1, 5, 17); place('fen', 3, 4, 9);
    for (const f of foes()) { f.alive = false; f.hp = 0; f.fade = 0; }
    log('Kaiz the Ash Warden is defeated.');
    checkBattleEnd();
  }
  G.banner = name === 'enemy' ? G.banner : null;
  updateButtons();
}

// --- main loop -----------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  G.time = now;
  G.muted = isMuted();
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const k = Math.min(1, tw.t / tw.seconds);
    tw.onUpdate(k);
    if (k >= 1) { tweens.splice(i, 1); tw.resolve(); }
  }
  for (const u of G.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 3);
  if (!shot) {
    for (const f of G.floaters) { f.y += f.vy * dt; f.life -= dt * 0.75; }
    G.floaters = G.floaters.filter((f) => f.life > 0);
    for (const p of G.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt;
    }
    G.particles = G.particles.filter((p) => p.life > 0);
    if (G.banner) { G.banner.t -= dt; if (G.banner.t <= 0) G.banner = null; }
  }
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 26);
  drawGame(ctx, G);
  requestAnimationFrame(frame);
}

if (shot) stageShot(shot);
else {
  startBattle(0);
  select(heroes()[0]);
}
requestAnimationFrame(frame);
