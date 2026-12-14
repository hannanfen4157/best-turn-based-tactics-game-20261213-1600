// Ember Banner — browser shell: input, animation and turn flow around the
// pure engine. Click to move/strike, M/A/Q/Space on the keyboard.
import {
  createGame, activeUnit, movementRange, attackTargets, abilityTargets,
  doMove, doAttack, doAbility, endTurn, aiTakeTurn, forecast, unitAt,
  pathTo, key, manhattan,
} from './engine.js';
import { ABILITIES, LEVELS } from './data.js';
import { draw, tileAt, tileCenter, W, H } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';
import { buildShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1) || 1;
const shotName = params.get('shot');

const view = {
  game: null, screen: 'title', mode: 'move', hover: null, inspect: null,
  highlights: null, floaters: [], particles: [], positions: new Map(),
  hint: '', forecast: null, busy: false, summaryLines: [], overlayButton: null,
};
let buttons = [];
let carry = null;
let animQueue = [];
let anim = null; // {kind:'move', unit, path, t} tween in progress
let aiTimer = 0;

function syncPositions() {
  view.positions = new Map(view.game.units.map((u) => [u.id, tileCenter(u.x, u.y)]));
}

function newBattle(levelIndex) {
  view.game = createGame(levelIndex, seed, carry);
  view.screen = 'battle';
  view.mode = 'move';
  view.floaters = []; view.particles = []; animQueue = []; anim = null;
  syncPositions();
  view.hint = view.game.level.briefing;
  maybeAiTurn();
}

function summaryLines() {
  const g = view.game;
  const squad = g.units.filter((u) => u.side === 'player');
  const kills = squad.map((u) => `${u.name} ${u.kills} kill${u.kills === 1 ? '' : 's'}`).join(' · ');
  return [
    `${g.level.title} · ${g.round} rounds · score ${g.score}`,
    kills,
    `${squad.filter((u) => u.alive).length} of 4 still standing.`,
  ];
}

function onBattleEnd() {
  view.summaryLines = summaryLines();
  view.screen = view.game.phase; // 'won' | 'lost'
  if (view.game.phase === 'won') {
    sfx.victory();
    carry = view.game.units.filter((u) => u.side === 'player')
      .map((u) => ({ hp: u.hp, kills: u.kills }));
    carry.score = view.game.score;
  } else sfx.defeat();
}

// ------------------------------------------------------------ highlights
function computeHighlights() {
  const g = view.game;
  const active = activeUnit(g);
  view.highlights = null;
  view.forecast = null;
  if (!active || active.side !== 'player' || g.phase !== 'battle' || view.screen !== 'battle') return;
  const hl = {};
  if (view.mode === 'ability' && active.ability && !active.acted && active.cooldown <= 0) {
    const ab = ABILITIES[active.ability];
    if (ab.kind === 'aoe') {
      // Every tile in range is a valid centre; show centres + hovered blast.
      hl.ability = [];
      for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) {
        const d = Math.abs(x - active.x) + Math.abs(y - active.y);
        if (d >= ab.range[0] && d <= ab.range[1]) hl.ability.push({ x, y });
      }
      if (view.hover && hl.ability.some((t) => t.x === view.hover.x && t.y === view.hover.y)) {
        hl.aoe = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = view.hover.x + dx, y = view.hover.y + dy;
          if (x >= 0 && y >= 0 && x < 12 && y < 8) hl.aoe.push({ x, y });
        }
      }
    } else {
      hl.ability = abilityTargets(g, active).map((t) => ({ x: t.x, y: t.y }));
    }
  } else {
    if (!active.moved) {
      const range = movementRange(g, active);
      hl.move = [...range.keys()]
        .map((k) => { const [x, y] = k.split(',').map(Number); return { x, y }; })
        .filter((t) => !(t.x === active.x && t.y === active.y));
      if (view.hover && range.has(key(view.hover.x, view.hover.y))) {
        hl.path = pathTo(range, view.hover.x, view.hover.y);
      }
    }
    if (!active.acted) {
      hl.attack = attackTargets(g, active).map((t) => ({ x: t.x, y: t.y }));
    }
  }
  view.highlights = hl;

  // Damage forecast tooltip over a hovered enemy.
  if (view.hover && !active.acted) {
    const target = unitAt(g, view.hover.x, view.hover.y);
    if (target && target.side === 'enemy') {
      const inRange = attackTargets(g, active).includes(target);
      const ab = active.ability ? ABILITIES[active.ability] : null;
      const abilityReady = ab && active.cooldown <= 0 && ab.kind !== 'heal' &&
        manhattan(active, target) >= ab.range[0] && manhattan(active, target) <= ab.range[1];
      if (inRange || abilityReady) {
        const dmg = forecast(g, active, target);
        const lines = [`${active.name} → ${target.name}`];
        if (inRange) lines.push(`Attack: ~${dmg} damage${dmg >= target.hp ? ' — lethal!' : ''}`);
        if (abilityReady) lines.push(`${ab.icon} ${ab.name} ready — press Q`);
        view.forecast = { ...tileCenter(target.x, target.y), lines };
      }
    }
  }
}

// ------------------------------------------------------------ animation
function spawnFloater(x, y, text, color, big = false) {
  const { px, py } = tileCenter(x, y);
  view.floaters.push({ px, py: py - 28, text, color, big, age: 0, life: 1.25 });
}
function burst(x, y, color, n = 16) {
  const { px, py } = tileCenter(x, y);
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const speed = 26 + Math.random() * 66;
    view.particles.push({
      px, py: py - 8, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed - 34,
      r: 2 + Math.random() * 2.6, color, age: 0, life: 0.55 + Math.random() * 0.4,
    });
  }
}

// Turn engine events into tweens/floaters/sound, one at a time.
function drainEvents() {
  const g = view.game;
  for (const ev of g.events.splice(0)) animQueue.push(ev);
}
function playNextEvent() {
  const ev = animQueue.shift();
  if (!ev) { anim = null; return; }
  const unit = view.game.units.find((u) => u.id === ev.unit);
  if (ev.type === 'move' && ev.path.length > 1) {
    sfx.move();
    anim = { kind: 'move', unit, path: ev.path, t: 0, dur: 0.13 * (ev.path.length - 1) };
  } else if (ev.type === 'damage') {
    spawnFloater(ev.x, ev.y, `-${ev.amount}`, ev.label === 'nova' ? '#ffb347' : '#ffd34d', ev.amount >= 12);
    burst(ev.x, ev.y, ev.label === 'nova' ? '#ff8c3a' : '#e8d9ae', ev.label === 'nova' ? 22 : 10);
    if (ev.label === 'nova') sfx.nova();
    else if (unit && unit.kind === 'archer') sfx.bow();
    else sfx.sword();
    anim = { kind: 'pause', t: 0, dur: 0.34 };
  } else if (ev.type === 'heal') {
    spawnFloater(ev.x, ev.y, `+${ev.amount}`, '#8fe388');
    burst(ev.x, ev.y, '#8fe388', 12);
    sfx.heal();
    anim = { kind: 'pause', t: 0, dur: 0.34 };
  } else if (ev.type === 'death') {
    spawnFloater(ev.x, ev.y, '✝', '#ff8a70', true);
    burst(ev.x, ev.y, '#c0392b', 24);
    sfx.death();
    anim = { kind: 'pause', t: 0, dur: 0.42 };
  } else if (ev.type === 'ability') {
    if (ev.ability === 'bash' || ev.ability === 'hex') sfx.stun();
    anim = { kind: 'pause', t: 0, dur: 0.16 };
  } else if (ev.type === 'stun-skip' && unit) {
    spawnFloater(unit.x, unit.y, 'stunned', '#ffe27a');
    anim = { kind: 'pause', t: 0, dur: 0.3 };
  } else {
    anim = { kind: 'pause', t: 0, dur: 0.05 };
  }
}

function stepAnimation(dt) {
  if (!anim && animQueue.length) playNextEvent();
  if (!anim) return;
  anim.t += dt;
  if (anim.kind === 'move') {
    const segs = anim.path.length - 1;
    const ft = Math.min(1, anim.t / anim.dur) * segs;
    const i = Math.min(segs - 1, Math.floor(ft));
    const frac = ft - i;
    const a = tileCenter(anim.path[i].x, anim.path[i].y);
    const b = tileCenter(anim.path[i + 1].x, anim.path[i + 1].y);
    view.positions.set(anim.unit.id, {
      px: a.px + (b.px - a.px) * frac,
      py: a.py + (b.py - a.py) * frac - Math.sin(frac * Math.PI) * 5,
    });
  }
  if (anim.t >= anim.dur) {
    if (anim.kind === 'move') syncPositions();
    anim = null;
    if (animQueue.length) playNextEvent();
  }
}

// ------------------------------------------------------------ turn flow
function afterPlayerAction() {
  drainEvents();
  const g = view.game;
  if (g.phase !== 'battle') { onBattleEnd(); return; }
  const active = activeUnit(g);
  if (active && active.moved && active.acted) {
    endTurn(g); drainEvents();
    view.mode = 'move';
    maybeAiTurn();
  }
  computeHighlights();
}

function maybeAiTurn() {
  const g = view.game;
  if (!g || g.phase !== 'battle') return;
  const active = activeUnit(g);
  if (active && active.side === 'enemy') {
    view.busy = true;
    aiTimer = 0.55;
  } else {
    view.busy = false;
    if (active) { sfx.turn(); view.hint = `${active.name} to act — blue tiles move, red foes can be struck.`; }
  }
  computeHighlights();
}

function runAiStep(dt) {
  if (!view.busy || anim || animQueue.length) return;
  aiTimer -= dt;
  if (aiTimer > 0) return;
  const g = view.game;
  const active = activeUnit(g);
  if (!active || active.side !== 'enemy' || g.phase !== 'battle') {
    view.busy = false;
    if (g.phase !== 'battle') onBattleEnd();
    computeHighlights();
    return;
  }
  aiTakeTurn(g, active);
  drainEvents();
  if (g.phase === 'battle') endTurn(g);
  drainEvents();
  aiTimer = 0.45;
  const next = activeUnit(g);
  if (g.phase !== 'battle') { view.busy = false; onBattleEnd(); }
  else if (next && next.side === 'player') {
    view.busy = false;
    view.mode = 'move';
    sfx.turn();
    view.hint = `${next.name} to act — blue tiles move, red foes can be struck.`;
  }
  computeHighlights();
}

// ------------------------------------------------------------ input
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    px: (event.clientX - rect.left) * (W / rect.width),
    py: (event.clientY - rect.top) * (H / rect.height),
  };
}

function handleTileClick(tile) {
  const g = view.game;
  const active = activeUnit(g);
  if (!active || active.side !== 'player' || view.busy || anim || animQueue.length) return;
  const clicked = unitAt(g, tile.x, tile.y);

  if (view.mode === 'ability' && active.ability && !active.acted && active.cooldown <= 0) {
    const ab = ABILITIES[active.ability];
    if (ab.kind === 'aoe') {
      const d = manhattan(active, tile);
      if (d >= ab.range[0] && d <= ab.range[1]) {
        // Target the tile itself via a stand-in position object.
        if (doAbility(g, active, { x: tile.x, y: tile.y, id: -1 })) {
          view.mode = 'move'; afterPlayerAction(); return;
        }
      }
    } else if (clicked && abilityTargets(g, active).includes(clicked)) {
      if (doAbility(g, active, clicked)) { view.mode = 'move'; afterPlayerAction(); return; }
    }
    sfx.denied();
    return;
  }

  if (clicked && clicked.side === 'enemy' && !active.acted &&
      attackTargets(g, active).includes(clicked)) {
    if (doAttack(g, active, clicked)) { afterPlayerAction(); return; }
  }
  if (!active.moved && doMove(g, active, tile.x, tile.y)) {
    afterPlayerAction();
    return;
  }
  if (clicked) { view.inspect = clicked; sfx.select(); }
  else sfx.denied();
}

canvas.addEventListener('mousemove', (event) => {
  const { px, py } = canvasPos(event);
  view.hover = tileAt(px, py);
  if (view.hover) {
    const u = unitAt(view.game, view.hover.x, view.hover.y);
    if (u) view.inspect = u;
  }
  computeHighlights();
});

canvas.addEventListener('click', (event) => {
  const { px, py } = canvasPos(event);
  if (view.screen !== 'battle') {
    const b = view.overlayButton;
    if (b && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
      sfx.select();
      if (view.screen === 'title') { carry = null; newBattle(0); }
      else if (view.screen === 'won') {
        if (view.game.levelIndex >= LEVELS.length - 1) { carry = null; newBattle(0); }
        else newBattle(view.game.levelIndex + 1);
      } else if (view.screen === 'lost') newBattle(view.game.levelIndex);
    }
    return;
  }
  for (const b of buttons) {
    if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
      pressButton(b.id);
      return;
    }
  }
  const tile = tileAt(px, py);
  if (tile) handleTileClick(tile);
});

function pressButton(id) {
  const g = view.game;
  const active = activeUnit(g);
  if (!active || active.side !== 'player' || view.busy) return;
  if (id === 'move' && !active.moved) { view.mode = 'move'; sfx.select(); }
  else if (id === 'attack' && !active.acted) {
    view.mode = 'attack';
    view.hint = 'Click a red-highlighted foe to strike.';
    sfx.select();
  } else if (id === 'ability' && active.ability && !active.acted && active.cooldown <= 0) {
    view.mode = view.mode === 'ability' ? 'move' : 'ability';
    const ab = ABILITIES[active.ability];
    view.hint = `${ab.name}: ${ab.blurb}`;
    sfx.select();
  } else if (id === 'end') {
    endTurn(g); drainEvents();
    view.mode = 'move';
    maybeAiTurn();
    return;
  } else { sfx.denied(); return; }
  computeHighlights();
}

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (view.screen !== 'battle') {
    if (k === 'enter' || k === ' ') {
      canvas.dispatchEvent(new MouseEvent('click', {
        clientX: canvas.getBoundingClientRect().left + (W / 2) * (canvas.getBoundingClientRect().width / W),
        clientY: canvas.getBoundingClientRect().top + 400 * (canvas.getBoundingClientRect().height / H),
      }));
    }
    return;
  }
  if (k === 'm') pressButton('move');
  else if (k === 'a') pressButton('attack');
  else if (k === 'q') pressButton('ability');
  else if (k === ' ') { event.preventDefault(); pressButton('end'); }
  else if (k === 'r') { carry = null; newBattle(view.game.levelIndex); }
  else if (k === 'tab') {
    event.preventDefault();
    const squad = view.game.units.filter((u) => u.alive && u.side === 'player');
    const i = squad.indexOf(view.inspect);
    view.inspect = squad[(i + 1) % squad.length];
  }
});

// Sound toggle lives in the page chrome (index.html button).
document.getElementById('sound')?.addEventListener('click', (event) => {
  setMuted(!isMuted());
  event.target.textContent = isMuted() ? '🔇 sound off' : '🔊 sound on';
});

// ------------------------------------------------------------ boot + loop
const shot = shotName ? buildShot(shotName, seed) : null;
if (shot) {
  // Screenshot scenes fill the frame exactly: no page chrome.
  document.querySelector('footer').style.display = 'none';
  document.querySelector('main').style.padding = '0';
  document.body.style.background = '#1c1410';
  view.game = shot.game;
  view.screen = shot.screen;
  view.mode = shot.mode || 'move';
  view.hover = shot.hover || null;
  view.inspect = shot.inspect || null;
  view.floaters = shot.floaters || [];
  view.hint = shot.hint || '';
  view.summaryLines = shot.summaryLines || [];
  syncPositions();
  computeHighlights();
  if (shot.forecast) view.forecast = shot.forecast;
} else {
  view.game = createGame(0, seed);
  view.screen = 'title';
  syncPositions();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    stepAnimation(dt);
    runAiStep(dt);
    for (const f of view.floaters) f.age += dt;
    view.floaters = view.floaters.filter((f) => f.age < f.life);
    for (const p of view.particles) {
      p.age += dt; p.px += p.vx * dt; p.py += p.vy * dt; p.vy += 190 * dt;
    }
    view.particles = view.particles.filter((p) => p.age < p.life);
  }
  buttons = draw(ctx, view, shot ? 1200 : now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
