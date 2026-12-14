// Bannerfall rules engine: movement, ranges, combat forecasts and enemy planning.
// Pure functions over plain unit objects, so the same code drives play and the AI.

import { COLS, ROWS, TERRAIN, CLASSES } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function makeUnit(spec, side, level = 1) {
  const c = CLASSES[spec.cls];
  const bonus = side === 'hero' ? level - 1 : 0;
  return {
    id: spec.id || (spec.name + '-' + spec.x + '-' + spec.y),
    name: spec.name, cls: spec.cls, side,
    x: spec.x ?? 0, y: spec.y ?? 0,
    px: spec.x ?? 0, py: spec.y ?? 0, // pixel-space position for animation (in tiles)
    maxHp: c.hp + bonus * 4, hp: c.hp + bonus * 4,
    atk: c.atk + bonus, def: c.def, move: c.move,
    minR: c.minR, maxR: c.maxR, hit: c.hit, crit: c.crit,
    shield: 0, cooldown: 0, acted: false, moved: false, alive: true,
    flash: 0, lunge: 0, lungeDir: [1, 0], fade: 1,
  };
}

export function terrainAt(map, x, y) {
  return TERRAIN[map[y][x]] || TERRAIN['.'];
}

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Dijkstra over terrain costs. Foes block passage; allies may be passed through
// but not stopped on. Returns Map key -> {x, y, cost, prev}.
export function reachable(map, units, unit, budget = unit.move) {
  const out = new Map();
  const start = key(unit.x, unit.y);
  out.set(start, { x: unit.x, y: unit.y, cost: 0, prev: null });
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > out.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(map, nx, ny);
      if (t.blocked) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (!out.has(k) || cost < out.get(k).cost) {
        out.set(k, { x: nx, y: ny, cost, prev: key(cur.x, cur.y) });
        queue.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot end the move on an occupied tile (other than the start).
  for (const [k, tile] of [...out]) {
    const occupant = unitAt(units, tile.x, tile.y);
    if (occupant && occupant !== unit) out.delete(k);
  }
  return out;
}

export function pathTo(reach, x, y) {
  const path = [];
  let k = key(x, y);
  while (k) {
    const node = reach.get(k);
    if (!node) return [];
    path.unshift({ x: node.x, y: node.y });
    k = node.prev;
  }
  return path;
}

// Effective max range: bows and staves reach one tile farther from high ground.
export function effectiveMaxRange(map, unit, from = unit) {
  const bonus = unit.maxR > 1 && terrainAt(map, from.x, from.y).rangeBonus ? 1 : 0;
  return unit.maxR + bonus;
}

export function inRange(map, attacker, target, from = attacker) {
  const d = Math.abs(from.x - target.x) + Math.abs(from.y - target.y);
  return d >= attacker.minR && d <= effectiveMaxRange(map, attacker, from);
}

// Every tile the unit could strike after moving (for the red threat overlay).
export function threatTiles(map, units, unit) {
  const reach = reachable(map, units, unit);
  const tiles = new Set();
  for (const tile of reach.values()) {
    const maxR = effectiveMaxRange(map, unit, tile);
    for (let dx = -maxR; dx <= maxR; dx++) {
      for (let dy = -(maxR - Math.abs(dx)); dy <= maxR - Math.abs(dx); dy++) {
        const x = tile.x + dx, y = tile.y + dy;
        const d = Math.abs(dx) + Math.abs(dy);
        if (inBounds(x, y) && d >= unit.minR) tiles.add(key(x, y));
      }
    }
  }
  return tiles;
}

// Flanking: an ally of the attacker stands on the far side of the defender.
export function isFlanked(units, attacker, defender, from = attacker) {
  const dx = Math.sign(defender.x - from.x), dy = Math.sign(defender.y - from.y);
  if (Math.abs(defender.x - from.x) + Math.abs(defender.y - from.y) !== 1) return false;
  const ally = unitAt(units, defender.x + dx, defender.y + dy);
  return !!ally && ally.side === attacker.side && ally !== attacker;
}

// The full combat forecast the player sees before committing — and the AI uses.
export function forecast(map, units, attacker, defender, opts = {}) {
  const from = opts.from || attacker;
  const terrain = terrainAt(map, defender.x, defender.y);
  const pierce = !!opts.pierce;
  const flank = isFlanked(units, attacker, defender, from);
  const terrainDef = pierce ? 0 : terrain.def;
  let damage = attacker.atk + (opts.bonus || 0) + (flank ? 2 : 0) - defender.def - terrainDef;
  damage = Math.max(1, damage);
  const hitChance = Math.max(35, Math.min(100, attacker.hit - (pierce ? 0 : terrain.avoid) + (flank ? 10 : 0)));
  const critChance = attacker.crit + (flank ? 10 : 0);
  const kills = damage >= defender.hp + defender.shield;
  let counter = null;
  if (!kills && defender.alive && inRange(map, defender, attacker, defender) &&
      Math.abs(defender.x - from.x) + Math.abs(defender.y - from.y) >= defender.minR &&
      Math.abs(defender.x - from.x) + Math.abs(defender.y - from.y) <= effectiveMaxRange(map, defender)) {
    const atkTerrain = terrainAt(map, from.x, from.y);
    const cDamage = Math.max(1, defender.atk - attacker.def - atkTerrain.def);
    const cHit = Math.max(35, Math.min(100, defender.hit - atkTerrain.avoid));
    counter = { damage: cDamage, hitChance: cHit };
  }
  return { damage, hitChance, critChance, flank, terrainName: terrain.name, terrainDef, kills, counter };
}

// Enemy planning: score every (destination, target) pair and take the best.
// Values kills and damage, fears counterattacks and standing in the open,
// and drifts toward the nearest hero when nobody is in reach.
export function planEnemyMove(map, units, enemy) {
  const heroes = units.filter((u) => u.alive && u.side === 'hero');
  const reach = reachable(map, units, enemy);
  let best = null;
  for (const tile of reach.values()) {
    const terrain = terrainAt(map, tile.x, tile.y);
    const nearest = Math.min(...heroes.map((h) => Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y)));
    let score = terrain.def * 1.6 + terrain.avoid * 0.04 - nearest * 0.55;
    let target = null;
    for (const hero of heroes) {
      if (!inRange(map, enemy, hero, tile)) continue;
      const f = forecast(map, units, enemy, hero, { from: tile });
      const expected = f.damage * f.hitChance / 100;
      let s = expected * 2.2 + (f.kills ? 26 : 0) + (hero.cls === 'cleric' ? 3 : 0);
      if (f.counter) s -= f.counter.damage * f.counter.hitChance / 100 * 1.1;
      if (target === null || s > target.score) target = { hero, score: s };
    }
    if (target) score += target.score;
    if (!best || score > best.score) best = { tile, target: target ? target.hero : null, score };
  }
  return best;
}
