// Deterministic screenshot scenes (?shot=start|battle|ability|victory).
// Each builds a real game state through the engine, then poses units so the
// render shows the grid, ranges, turn order and combat at a glance.
import { createGame, forecast, key } from './engine.js';
import { tileCenter } from './render.js';

function place(game, name, x, y, hp, facing) {
  const u = game.units.find((v) => v.name === name);
  if (!u) return null;
  u.x = x; u.y = y;
  if (hp !== undefined) u.hp = hp;
  if (facing) u.facing = facing;
  return u;
}

// Put `unit` at the front of the initiative queue as the active unit.
function makeActive(game, unit) {
  game.queue = game.units
    .filter((u) => u.alive && u.id !== unit.id)
    .sort((a, b) => b.speed - a.speed)
    .map((u) => u.id);
  game.activeId = unit.id;
  unit.moved = false; unit.acted = false; unit.cooldown = 0;
}

function floater(x, y, text, color, big = false) {
  const { px, py } = tileCenter(x, y);
  return { px, py: py - 26, text, color, big, age: 0.25, life: 1.6 };
}

export function buildShot(name, seed = 1) {
  if (name === 'start') {
    const game = createGame(0, seed);
    const branna = game.units.find((u) => u.name === 'Ser Branna');
    makeActive(game, branna);
    game.log = [{ text: game.level.briefing, tone: '', round: 1 }];
    return { game, screen: 'title', mode: 'move', hover: null, floaters: [], inspect: branna };
  }

  if (name === 'battle') {
    // Mid-battle at the ford: Tobin the archer, on high ground, lines up a
    // shot on Rook while the knight holds the bridge.
    const game = createGame(0, seed);
    game.round = 3; game.score = 240;
    place(game, 'Ser Branna', 6, 3, 27, 'E');
    const tobin = place(game, 'Tobin', 2, 3, 22, 'E'); // on the hill: +2 atk, +1 range
    place(game, 'Ysolt', 4, 5, 16, 'E');
    place(game, 'Perrin', 5, 4, 24, 'E');
    const rook = place(game, 'Cinder', 5, 2, 11, 'W');
    place(game, 'Rook', 7, 3, 15, 'W');
    place(game, 'Moss', 8, 5, 24, 'W');
    place(game, 'Vey', 9, 4, 20, 'W');
    makeActive(game, tobin);
    game.log = [
      { text: '— Round 3 —', tone: 'round', round: 3 },
      { text: 'Cinder bites Ser Branna for 6.', tone: 'bad', round: 3 },
      { text: 'Perrin mends Ysolt for 9.', tone: 'good', round: 3 },
      { text: 'Ser Branna hits Rook for 9 (flanked!).', tone: 'good', round: 3 },
      { text: 'Tobin takes the high ground…', tone: '', round: 3 },
    ];
    const dmg = forecast(game, tobin, rook);
    return {
      game, screen: 'battle', mode: 'move', hover: { x: rook.x, y: rook.y },
      inspect: rook,
      floaters: [floater(7, 3, '-9', '#ffd34d'), floater(4, 5, '+9', '#8fe388')],
      forecast: {
        ...tileCenter(rook.x, rook.y),
        lines: [
          `Tobin → Cinder: ${dmg} damage`,
          'High ground +2 atk, +1 range',
          `Cinder HP ${rook.hp} → ${Math.max(0, rook.hp - dmg)}`,
        ],
      },
    };
  }

  if (name === 'ability') {
    // Ysolt the mage targets Ember Nova into the ruins fight, level II.
    const game = createGame(1, seed);
    game.round = 4; game.score = 780;
    place(game, 'Ser Branna', 5, 3, 21, 'E');
    place(game, 'Tobin', 3, 1, 18, 'E');
    const ysolt = place(game, 'Ysolt', 5, 5, 20, 'E');
    place(game, 'Perrin', 4, 4, 13, 'E');
    place(game, 'Ash', 7, 2, 9, 'W');
    place(game, 'Soot', 7, 5, 18, 'W');
    place(game, 'Mother Vey', 8, 3, 14, 'W');
    place(game, 'Hask', 7, 4, 17, 'W');
    place(game, 'Ghor', 9, 4, 38, 'W');
    makeActive(game, ysolt);
    game.log = [
      { text: '— Round 4 —', tone: 'round', round: 4 },
      { text: 'Ash savages Tobin for 8.', tone: 'bad', round: 4 },
      { text: 'Ser Branna stuns Hask with Shield Bash!', tone: 'good', round: 4 },
      { text: 'Mother Vey hexes Perrin for 7.', tone: 'bad', round: 4 },
      { text: 'Ysolt gathers the embers…', tone: '', round: 4 },
    ];
    const hask = game.units.find((u) => u.name === 'Hask');
    hask.stunned = true;
    return {
      game, screen: 'battle', mode: 'ability', hover: { x: 7, y: 4 },
      inspect: ysolt,
      hint: 'Ember Nova: click a tile — everything in the 3×3 burns (allies too!).',
      floaters: [floater(7, 4, '✹', '#ffb347', true), floater(3, 1, '-8', '#ff8a70')],
    };
  }

  if (name === 'victory') {
    const game = createGame(2, seed);
    game.round = 9; game.score = 2140;
    place(game, 'Ser Branna', 8, 3, 18, 'E').kills = 4;
    place(game, 'Tobin', 7, 2, 15, 'E').kills = 3;
    place(game, 'Ysolt', 7, 5, 12, 'E').kills = 3;
    place(game, 'Perrin', 8, 4, 20, 'E').kills = 1;
    for (const u of game.units) {
      if (u.side === 'enemy') { u.alive = false; u.hp = 0; }
    }
    game.phase = 'won';
    game.queue = [];
    const branna = game.units.find((u) => u.name === 'Ser Branna');
    game.activeId = branna.id;
    game.log = [
      { text: 'Ysolt unleashes Ember Nova!', tone: 'good', round: 9 },
      { text: 'The Pale Lord falls!', tone: 'good', round: 9 },
      { text: 'Victory! The banner still flies.', tone: 'good', round: 9 },
    ];
    return {
      game, screen: 'won', mode: 'move', hover: null, inspect: branna,
      floaters: [floater(9, 3, '✹ -14', '#ffb347', true)],
      summaryLines: [
        'Campaign complete in 9 rounds · final score 2140',
        'Ser Branna 4 kills · Tobin 3 · Ysolt 3 · Perrin 1',
        'All four of the squad still standing.',
      ],
    };
  }

  return null;
}

export { key };
