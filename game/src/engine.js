// Ember Banner engine: pure turn-based tactics logic with no DOM access,
// so the same code drives the browser game and headless AI-vs-AI tests.
//
// Rules in brief:
//  - Initiative: every round, living units act in speed order (ties broken
//    by the seeded RNG). A unit may move once and act once, in any order.
//  - Movement is Dijkstra over terrain costs; water is impassable, enemy
//    units block, allies can be passed through but not stopped on.
//  - Damage = attacker atk + terrain atk + facing/flank bonuses
//    - defender def - terrain def, with a small seeded variance.
//    Striking a foe from behind adds +3, from the side +1; an ally on the
//    opposite side of the target (a flank) adds +2.
//  - Abilities have cooldowns counted in the owner's own turns.

import { ARCHETYPES, ABILITIES, LEVELS, TERRAIN, COLS, ROWS } from './data.js';
import { makeRng } from './rng.js';

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

let nextId = 1;
function makeUnit(kind, name, x, y, facing) {
  const a = ARCHETYPES[kind];
  return {
    id: nextId++, kind, name, side: a.side, x, y,
    hp: a.hp, maxHp: a.hp, atk: a.atk, def: a.def, move: a.move,
    speed: a.speed, range: a.range.slice(), ability: a.ability,
    facing, cooldown: 0, stunned: false, alive: true,
    moved: false, acted: false, kills: 0,
  };
}

export function createGame(levelIndex = 0, seed = 1, carry = null) {
  const level = LEVELS[levelIndex];
  const rng = makeRng(seed * 7919 + levelIndex * 104729 + 13);
  const units = [];
  SQUAD_ORDER.forEach((slot, i) => {
    const [x, y] = level.spawns[i];
    const u = makeUnit(slot.kind, slot.name, x, y, 'E');
    if (carry && carry[i]) { // veterans keep wounds partially healed
      u.hp = Math.min(u.maxHp, Math.max(8, carry[i].hp + 10));
      u.kills = carry[i].kills;
    }
    units.push(u);
  });
  for (const e of level.enemies) {
    units.push(makeUnit(e.kind, e.name, e.at[0], e.at[1], 'W'));
  }
  const game = {
    levelIndex, level, seed, rng, units,
    terrain: level.map.map((row) => row.split('')),
    round: 0, queue: [], activeId: null,
    phase: 'battle', // battle | won | lost
    score: carry ? carry.score : 0,
    log: [], events: [],
  };
  startRound(game);
  return game;
}

const SQUAD_ORDER = [
  { kind: 'knight', name: 'Ser Branna' },
  { kind: 'archer', name: 'Tobin' },
  { kind: 'mage', name: 'Ysolt' },
  { kind: 'cleric', name: 'Perrin' },
];

export const unitAt = (game, x, y) =>
  game.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const activeUnit = (game) =>
  game.units.find((u) => u.id === game.activeId) || null;
export const terrainAt = (game, x, y) => TERRAIN[game.terrain[y][x]];
export const living = (game, side) =>
  game.units.filter((u) => u.alive && (side ? u.side === side : true));

function log(game, text, tone = '') {
  game.log.push({ text, tone, round: game.round });
  if (game.log.length > 60) game.log.shift();
}

export function startRound(game) {
  game.round += 1;
  const order = living(game)
    .map((u) => ({ u, jitter: game.rng.next() }))
    .sort((a, b) => b.u.speed - a.u.speed || a.jitter - b.jitter)
    .map((e) => e.u.id);
  game.queue = order.slice();
  log(game, `— Round ${game.round} —`, 'round');
  advance(game);
}

// Move to the next unit in the initiative queue, skipping the dead and
// burning a stunned unit's turn.
export function advance(game) {
  if (checkEnd(game)) return;
  while (game.queue.length) {
    const id = game.queue.shift();
    const u = game.units.find((v) => v.id === id);
    if (!u || !u.alive) continue;
    u.moved = false; u.acted = false;
    if (u.cooldown > 0) u.cooldown -= 1;
    if (u.stunned) {
      u.stunned = false;
      game.events.push({ type: 'stun-skip', unit: u.id });
      log(game, `${u.name} is stunned and loses the turn.`, 'bad');
      continue;
    }
    game.activeId = id;
    return;
  }
  startRound(game);
}

function checkEnd(game) {
  if (game.phase !== 'battle') return true;
  if (living(game, 'enemy').length === 0) {
    game.phase = 'won';
    const survivors = living(game, 'player');
    game.score += 300 + survivors.length * 75 +
      survivors.reduce((s, u) => s + u.hp, 0) * 2;
    log(game, 'Victory! The banner still flies.', 'good');
    return true;
  }
  if (living(game, 'player').length === 0) {
    game.phase = 'lost';
    log(game, 'The banner has fallen…', 'bad');
    return true;
  }
  return false;
}

// Dijkstra movement range: map of "x,y" -> {cost, prev} for every tile the
// unit can stop on this turn.
export function movementRange(game, unit) {
  const dist = new Map([[key(unit.x, unit.y), { cost: 0, prev: null }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > dist.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const step = terrainAt(game, x, y).move;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(game, x, y);
      if (occupant && occupant.side !== unit.side) continue; // enemies block
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = key(x, y);
      if (!dist.has(k) || cost < dist.get(k).cost) {
        dist.set(k, { cost, prev: key(cur.x, cur.y) });
        frontier.push({ x, y, cost });
      }
    }
  }
  // Cannot stop on an ally or stay counted as a "move" to own tile.
  for (const [k] of [...dist]) {
    const [x, y] = k.split(',').map(Number);
    const occupant = unitAt(game, x, y);
    if (occupant && occupant.id !== unit.id) dist.delete(k);
  }
  return dist;
}

export function pathTo(range, x, y) {
  const path = [];
  let k = key(x, y);
  while (k) {
    const [px, py] = k.split(',').map(Number);
    path.unshift({ x: px, y: py });
    k = range.get(k)?.prev ?? null;
  }
  return path;
}

const DIR = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
export function facingToward(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'E' : 'W';
  return dy >= 0 ? 'S' : 'N';
}

// +3 from directly behind the target, +1 from its flank side, else 0.
export function facingBonus(attacker, target) {
  const [fx, fy] = DIR[target.facing];
  const dx = Math.sign(attacker.x - target.x);
  const dy = Math.sign(attacker.y - target.y);
  if (dx === -fx && dy === -fy) return 3;
  if (dx === fx && dy === fy) return 0;
  return 1;
}

// +2 when an ally of the attacker stands on the opposite side of target.
export function flankBonus(game, attacker, target) {
  const dx = Math.sign(attacker.x - target.x);
  const dy = Math.sign(attacker.y - target.y);
  if (!dx && !dy) return 0;
  const opposite = unitAt(game, target.x - dx, target.y - dy);
  return opposite && opposite.side === attacker.side && opposite.id !== attacker.id ? 2 : 0;
}

export function effectiveRange(game, unit) {
  const bonus = unit.range[1] > 1 ? terrainAt(game, unit.x, unit.y).rangeBonus : 0;
  return [unit.range[0], unit.range[1] + bonus];
}

export function attackTargets(game, unit) {
  const [lo, hi] = effectiveRange(game, unit);
  return living(game, unit.side === 'player' ? 'enemy' : 'player')
    .filter((t) => { const d = manhattan(unit, t); return d >= lo && d <= hi; });
}

// Forecast shown in the UI and used by the AI: expected damage of a strike.
export function forecast(game, attacker, target, opts = {}) {
  const power = opts.power ?? attacker.atk;
  const terrainDef = opts.ignoreTerrain ? 0 : terrainAt(game, target.x, target.y).def;
  const raw = power + terrainAt(game, attacker.x, attacker.y).atk +
    facingBonus(attacker, target) + flankBonus(game, attacker, target) -
    target.def - terrainDef;
  return Math.max(1, raw);
}

function dealDamage(game, attacker, target, amount, label) {
  target.hp -= amount;
  game.events.push({
    type: 'damage', unit: target.id, amount, x: target.x, y: target.y, label,
  });
  if (target.hp <= 0 && target.alive) {
    target.hp = 0; target.alive = false;
    attacker.kills += 1;
    if (attacker.side === 'player') game.score += 100;
    game.events.push({ type: 'death', unit: target.id, x: target.x, y: target.y });
    log(game, `${target.name} falls!`, target.side === 'enemy' ? 'good' : 'bad');
  }
}

export function doMove(game, unit, x, y) {
  const range = movementRange(game, unit);
  if (!range.has(key(x, y)) || (x === unit.x && y === unit.y)) return false;
  const path = pathTo(range, x, y);
  const from = { x: unit.x, y: unit.y };
  unit.x = x; unit.y = y; unit.moved = true;
  if (path.length > 1) {
    unit.facing = facingToward(path[path.length - 2], path[path.length - 1]);
  }
  game.events.push({ type: 'move', unit: unit.id, from, path });
  return true;
}

export function doAttack(game, attacker, target) {
  if (attacker.acted || !target.alive) return false;
  const [lo, hi] = effectiveRange(game, attacker);
  const d = manhattan(attacker, target);
  if (d < lo || d > hi) return false;
  attacker.acted = true;
  attacker.facing = facingToward(attacker, target);
  const variance = game.rng.range(-1, 2);
  const amount = Math.max(1, forecast(game, attacker, target) + variance);
  const notes = [];
  if (facingBonus(attacker, target) === 3) notes.push('from behind!');
  if (flankBonus(game, attacker, target)) notes.push('flanked!');
  log(game, `${attacker.name} hits ${target.name} for ${amount}${notes.length ? ' (' + notes.join(' ') + ')' : ''}.`,
    attacker.side === 'player' ? 'good' : 'bad');
  dealDamage(game, attacker, target, amount, 'hit');
  if (target.alive) target.facing = facingToward(target, attacker);
  checkEnd(game);
  return true;
}

// Ability targeting helpers shared by UI and AI.
export function abilityTargets(game, unit) {
  if (!unit.ability || unit.cooldown > 0 || unit.acted) return [];
  const ab = ABILITIES[unit.ability];
  const [lo, hi] = ab.range;
  const pool = ab.kind === 'heal' ? living(game, unit.side)
    : living(game, unit.side === 'player' ? 'enemy' : 'player');
  return pool.filter((t) => {
    const d = manhattan(unit, t);
    if (d < lo || d > hi) return false;
    if (ab.kind === 'heal' && t.hp >= t.maxHp) return false;
    return true;
  });
}

export function doAbility(game, unit, target) {
  if (!unit.ability || unit.cooldown > 0 || unit.acted) return false;
  const ab = ABILITIES[unit.ability];
  const d = manhattan(unit, target);
  if (d < ab.range[0] || d > ab.range[1]) return false;
  unit.acted = true;
  unit.cooldown = ab.cooldown;
  unit.facing = facingToward(unit, target);
  game.events.push({ type: 'ability', unit: unit.id, ability: unit.ability, x: target.x, y: target.y });
  if (ab.kind === 'heal') {
    const healed = Math.min(ab.power, target.maxHp - target.hp);
    target.hp += healed;
    game.events.push({ type: 'heal', unit: target.id, amount: healed, x: target.x, y: target.y });
    log(game, `${unit.name} mends ${target.name} for ${healed}.`, 'good');
  } else if (ab.kind === 'aoe') {
    log(game, `${unit.name} unleashes Ember Nova!`, unit.side === 'player' ? 'good' : 'bad');
    for (const t of living(game)) {
      if (Math.abs(t.x - target.x) <= 1 && Math.abs(t.y - target.y) <= 1 && t.id !== unit.id) {
        const amount = Math.max(1, ab.power + game.rng.range(-1, 2) - t.def);
        log(game, `  ${t.name} burns for ${amount}.`, t.side === 'enemy' ? 'good' : 'bad');
        dealDamage(game, unit, t, amount, 'nova');
      }
    }
  } else {
    const amount = Math.max(1,
      forecast(game, unit, target, { power: ab.power, ignoreTerrain: ab.kind === 'pierce' }) +
      game.rng.range(-1, 2));
    log(game, `${unit.name}'s ${ab.name} strikes ${target.name} for ${amount}.`,
      unit.side === 'player' ? 'good' : 'bad');
    dealDamage(game, unit, target, amount, ab.name);
    if (ab.kind === 'stun' && target.alive) {
      target.stunned = true;
      log(game, `${target.name} is stunned!`, target.side === 'enemy' ? 'good' : 'bad');
    }
    if (target.alive) target.facing = facingToward(target, unit);
  }
  checkEnd(game);
  return true;
}

export function endTurn(game) {
  const u = activeUnit(game);
  if (u) game.events.push({ type: 'wait', unit: u.id });
  game.activeId = null;
  advance(game);
}

// ---------------------------------------------------------------- enemy AI
// The AI scores every (destination, action) pair it can reach this turn:
// damage dealt (with kill and low-health bonuses), healing done, stun
// value, minus exposure to enemy counter-attacks and friendly-fire risk,
// plus a pull toward the nearest foe and a taste for defensive terrain.
// True walking distance to the nearest foe for every tile (multi-source
// Dijkstra over terrain, ignoring units). Manhattan distance would leave
// units pressed against a river they need to detour around.
function foeDistanceField(game, foes) {
  const dist = new Map(foes.map((f) => [key(f.x, f.y), 0]));
  const frontier = foes.map((f) => ({ x: f.x, y: f.y, cost: 0 }));
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > dist.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const step = terrainAt(game, x, y).move;
      if (!Number.isFinite(step)) continue;
      const cost = cur.cost + step;
      const k = key(x, y);
      if (!dist.has(k) || cost < dist.get(k)) {
        dist.set(k, cost);
        frontier.push({ x, y, cost });
      }
    }
  }
  return dist;
}

export function aiTakeTurn(game, unit) {
  const foes = living(game, unit.side === 'player' ? 'enemy' : 'player');
  if (!foes.length) return;
  const foeDist = foeDistanceField(game, foes);
  const start = { x: unit.x, y: unit.y };
  const range = movementRange(game, unit);
  const destinations = [...range.keys()].map((k) => {
    const [x, y] = k.split(',').map(Number);
    return { x, y, cost: range.get(k).cost };
  });

  let best = null;
  const consider = (plan) => { if (!best || plan.score > best.score) best = plan; };

  for (const dest of destinations) {
    const ghost = { ...unit, x: dest.x, y: dest.y };
    const terrain = terrainAt(game, dest.x, dest.y);
    const nearest = foeDist.get(key(dest.x, dest.y)) ?? 24;
    // The longer a battle drags on, the harder both sides press in —
    // this breaks late-game kiting stalemates.
    const press = 2.4 + Math.min(3.2, game.round * 0.22);
    let base = terrain.def * 1.4 + terrain.atk * 1.2 - nearest * press - dest.cost * 0.15;
    // Exposure: foes who could hit this tile next turn (kept modest so
    // units still advance across the map instead of camping).
    for (const f of foes) {
      const reach = f.move + f.range[1];
      if (manhattan(dest, f) <= reach) base -= Math.max(0, f.atk - unit.def) * 0.12;
    }
    consider({ dest, action: null, score: base });

    // Basic attacks from here.
    const savedPos = { x: unit.x, y: unit.y };
    unit.x = dest.x; unit.y = dest.y;
    for (const t of attackTargets(game, unit)) {
      const dmg = forecast(game, unit, t);
      let s = base + dmg * 2.2;
      if (dmg >= t.hp) s += 40;                       // secure the kill
      s += (1 - t.hp / t.maxHp) * 10;                 // focus the wounded
      if (t.kind === 'cleric' || t.kind === 'mage') s += 6; // hunt casters
      consider({ dest, action: { type: 'attack', target: t }, score: s });
    }
    // Ability from here.
    if (unit.ability && unit.cooldown <= 0) {
      const ab = ABILITIES[unit.ability];
      for (const t of abilityTargets(game, unit)) {
        let s = base;
        if (ab.kind === 'heal') {
          s += Math.min(ab.power, t.maxHp - t.hp) * 2.4;
        } else if (ab.kind === 'aoe') {
          for (const v of living(game)) {
            if (Math.abs(v.x - t.x) <= 1 && Math.abs(v.y - t.y) <= 1 && v.id !== unit.id) {
              const dmg = Math.max(1, ab.power - v.def);
              s += (v.side === unit.side ? -dmg * 3 : dmg * 2.2 + (dmg >= v.hp ? 40 : 0));
            }
          }
        } else {
          const dmg = forecast(game, unit, t, {
            power: ab.power, ignoreTerrain: ab.kind === 'pierce',
          });
          s += dmg * 2.2 + (dmg >= t.hp ? 40 : 0) + (ab.kind === 'stun' ? 14 : 0);
        }
        consider({ dest, action: { type: 'ability', target: t }, score: s });
      }
    }
    unit.x = savedPos.x; unit.y = savedPos.y;
    void ghost;
  }

  if (!best) return;
  if (best.dest.x !== start.x || best.dest.y !== start.y) {
    doMove(game, unit, best.dest.x, best.dest.y);
  }
  if (best.action?.type === 'attack') doAttack(game, unit, best.action.target);
  else if (best.action?.type === 'ability') doAbility(game, unit, best.action.target);
}
