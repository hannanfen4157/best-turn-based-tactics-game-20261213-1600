// Canvas renderer for Ember Banner. The whole game is one 1280x480 canvas:
// a 12x8 battlefield on the left, command panels on the right. All art is
// drawn with paths — no image assets.
import { ARCHETYPES, ABILITIES, COLS, ROWS } from './data.js';
import { activeUnit, terrainAt, key } from './engine.js';

export const W = 1280;
export const H = 480;
export const TILE = 50;
export const OX = 16;
export const OY = 56;
export const PANEL_X = OX + COLS * TILE + 14; // 630

export const tileCenter = (x, y) => ({
  px: OX + x * TILE + TILE / 2,
  py: OY + y * TILE + TILE / 2,
});
export function tileAt(px, py) {
  const x = Math.floor((px - OX) / TILE);
  const y = Math.floor((py - OY) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

const INK = '#f3e9d2';
const DIM = '#b8a888';
const GOLD = '#f2c14e';
const PANEL = 'rgba(26,20,16,0.92)';
const PANEL_EDGE = '#6b543a';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1.5; ctx.stroke();
}

function text(ctx, str, x, y, { size = 14, color = INK, bold = false, align = 'left', font = 'Georgia, serif' } = {}) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

// Deterministic per-tile decoration jitter (no RNG state to disturb).
const jitter = (x, y, n) => {
  const v = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

function drawTerrain(ctx, game, time) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const px = OX + x * TILE, py = OY + y * TILE;
      const kind = game.terrain[y][x];
      const checker = (x + y) % 2 === 0;
      let base = checker ? '#7d9b52' : '#74924b';
      if (kind === 'w') base = '#2e6b8a';
      if (kind === 'b') base = '#8a6b48';
      if (kind === 'r') base = checker ? '#9a8f78' : '#8f846c';
      if (kind === 'h') base = checker ? '#a8a05e' : '#9d9557';
      if (kind === 'f') base = checker ? '#5d7f45' : '#55763f';
      ctx.fillStyle = base;
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = 'rgba(30,40,20,0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);

      if (kind === '.') {
        ctx.strokeStyle = 'rgba(46,74,32,0.5)';
        for (let i = 0; i < 3; i++) {
          const gx = px + 8 + jitter(x, y, i) * 34;
          const gy = py + 12 + jitter(y, x, i + 3) * 30;
          ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6);
          ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 7); ctx.stroke();
        }
      } else if (kind === 'f') {
        for (let i = 0; i < 3; i++) {
          const tx = px + 12 + jitter(x, y, i) * 26;
          const ty = py + 14 + jitter(y, x, i + 5) * 24;
          const s = 9 + jitter(x, y, i + 9) * 5;
          ctx.fillStyle = '#5a4230';
          ctx.fillRect(tx - 1.5, ty + s * 0.7, 3, 6);
          ctx.fillStyle = i % 2 ? '#2f5d33' : '#38693c';
          for (let tier = 0; tier < 3; tier++) {
            const wTier = s * (1 - tier * 0.24);
            const yTier = ty + s * 0.75 - tier * s * 0.42;
            ctx.beginPath();
            ctx.moveTo(tx - wTier / 2, yTier);
            ctx.lineTo(tx + wTier / 2, yTier);
            ctx.lineTo(tx, yTier - s * 0.62);
            ctx.closePath(); ctx.fill();
          }
        }
      } else if (kind === 'h') {
        ctx.strokeStyle = 'rgba(90,78,40,0.75)';
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 2; i++) {
          const hy = py + 20 + i * 13;
          ctx.beginPath();
          ctx.moveTo(px + 10, hy + 7);
          ctx.lineTo(px + TILE / 2, hy - 6);
          ctx.lineTo(px + TILE - 10, hy + 7);
          ctx.stroke();
        }
        ctx.lineWidth = 1;
      } else if (kind === 'r') {
        ctx.fillStyle = '#cfc4a8';
        const cols = [[10, 26], [24, 18], [37, 30]];
        for (const [cx, ch] of cols) {
          ctx.fillRect(px + cx, py + TILE - 8 - ch, 7, ch);
          ctx.fillRect(px + cx - 2, py + TILE - 10 - ch, 11, 4);
        }
        ctx.fillStyle = 'rgba(70,60,45,0.5)';
        ctx.fillRect(px + 6, py + TILE - 9, TILE - 12, 4);
      } else if (kind === 'w') {
        ctx.strokeStyle = 'rgba(190,230,245,0.65)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 2; i++) {
          const wy = py + 15 + i * 20;
          const phase = time / 600 + x * 0.9 + i * 2.1;
          ctx.beginPath();
          for (let sx = 0; sx <= TILE - 8; sx += 4) {
            const yy = wy + Math.sin(phase + sx / 7) * 2.4;
            if (sx === 0) ctx.moveTo(px + 4 + sx, yy); else ctx.lineTo(px + 4 + sx, yy);
          }
          ctx.stroke();
        }
        ctx.lineWidth = 1;
      } else if (kind === 'b') {
        ctx.fillStyle = '#2e6b8a';
        ctx.fillRect(px, py, 5, TILE); ctx.fillRect(px + TILE - 5, py, 5, TILE);
        ctx.fillStyle = '#9c7a52';
        for (let i = 0; i < 5; i++) ctx.fillRect(px + 5, py + 3 + i * 10, TILE - 10, 7);
        ctx.strokeStyle = 'rgba(60,40,20,0.6)';
        for (let i = 0; i < 5; i++) ctx.strokeRect(px + 5.5, py + 3.5 + i * 10, TILE - 11, 6);
      }
    }
  }
  // Board frame.
  ctx.strokeStyle = '#3a2c1c'; ctx.lineWidth = 3;
  ctx.strokeRect(OX - 2, OY - 2, COLS * TILE + 4, ROWS * TILE + 4);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1;
  ctx.strokeRect(OX - 4.5, OY - 4.5, COLS * TILE + 9, ROWS * TILE + 9);
}

function drawHighlights(ctx, view, time) {
  const { highlights } = view;
  if (!highlights) return;
  const pulse = 0.55 + Math.sin(time / 260) * 0.18;
  const paint = (tiles, fill, edge) => {
    for (const t of tiles) {
      const px = OX + t.x * TILE, py = OY + t.y * TILE;
      ctx.fillStyle = fill; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = edge; ctx.lineWidth = 2;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
  };
  if (highlights.move) paint(highlights.move, `rgba(80,160,255,${pulse * 0.4})`, 'rgba(140,200,255,0.95)');
  if (highlights.attack) paint(highlights.attack, `rgba(255,70,50,${pulse * 0.45})`, 'rgba(255,120,90,0.95)');
  if (highlights.ability) paint(highlights.ability, `rgba(190,110,255,${pulse * 0.45})`, 'rgba(215,160,255,0.95)');
  if (highlights.aoe) paint(highlights.aoe, 'rgba(255,140,30,0.5)', 'rgba(255,190,80,1)');
  if (highlights.path && highlights.path.length > 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    for (const step of highlights.path.slice(1)) {
      const { px, py } = tileCenter(step.x, step.y);
      ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (view.hover) {
    const px = OX + view.hover.x * TILE, py = OY + view.hover.y * TILE;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
  }
}

const FACE_ANGLE = { E: 0, S: Math.PI / 2, W: Math.PI, N: -Math.PI / 2 };

function drawUnit(ctx, unit, pos, view, time) {
  const a = ARCHETYPES[unit.kind];
  const { px, py } = pos;
  const isActive = view.game.activeId === unit.id && view.game.phase === 'battle';
  const bob = isActive ? Math.sin(time / 240) * 2 : 0;
  const cy = py + bob;

  // Ground shadow + side ring.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(px, py + 17, 16, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? GOLD : '#e04a3a';
  ctx.lineWidth = isActive ? 3.5 : 2.2;
  ctx.beginPath(); ctx.ellipse(px, py + 16, 17, 6, 0, 0, Math.PI * 2); ctx.stroke();
  if (isActive) {
    ctx.strokeStyle = `rgba(255,255,255,${0.6 + Math.sin(time / 200) * 0.35})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, cy - 2, 23, 0, Math.PI * 2); ctx.stroke();
    // Bouncing turn arrow.
    const ay = cy - 34 + Math.sin(time / 200) * 3;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(px - 7, ay); ctx.lineTo(px + 7, ay); ctx.lineTo(px, ay + 9);
    ctx.closePath(); ctx.fill();
  }

  // Cloak body.
  const grad = ctx.createLinearGradient(px, cy - 20, px, cy + 16);
  grad.addColorStop(0, a.cloak); grad.addColorStop(1, shade(a.cloak, -42));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(px - 13, cy + 15);
  ctx.quadraticCurveTo(px - 14, cy - 6, px - 7, cy - 13);
  ctx.lineTo(px + 7, cy - 13);
  ctx.quadraticCurveTo(px + 14, cy - 6, px + 13, cy + 15);
  ctx.quadraticCurveTo(px, cy + 19, px - 13, cy + 15);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.2; ctx.stroke();
  // Trim sash.
  ctx.strokeStyle = a.trim; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(px - 9, cy + 2); ctx.lineTo(px + 9, cy + 8); ctx.stroke();
  // Head.
  ctx.fillStyle = a.skin;
  ctx.beginPath(); ctx.arc(px, cy - 17, 7.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1; ctx.stroke();
  // Hood / helm arc in trim colour.
  ctx.strokeStyle = a.trim; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.arc(px, cy - 17, 7.5, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  // Glyph badge.
  ctx.fillStyle = 'rgba(20,14,10,0.85)';
  ctx.beginPath(); ctx.arc(px + 11, cy - 8, 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = a.trim; ctx.lineWidth = 1.4; ctx.stroke();
  text(ctx, a.glyph, px + 11, cy - 7.5, { size: 11, color: a.trim, bold: true, align: 'center', font: 'sans-serif' });
  // Facing tick.
  const ang = FACE_ANGLE[unit.facing];
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px + Math.cos(ang) * 19, py + 16 + Math.sin(ang) * 6.5, 2.6, 0, Math.PI * 2);
  ctx.fill();

  if (unit.stunned) {
    text(ctx, '✶ ✶', px, cy - 30, { size: 13, color: '#ffe27a', bold: true, align: 'center', font: 'sans-serif' });
  }
  // Health bar.
  const w = 38, frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(px - w / 2 - 1, py + 18, w + 2, 8);
  ctx.fillStyle = frac > 0.5 ? '#6fce62' : frac > 0.25 ? '#f2c14e' : '#e04a3a';
  ctx.fillRect(px - w / 2, py + 19, w * frac, 6);
  text(ctx, `${unit.hp}`, px, py + 22.5, { size: 8.5, color: '#fff', bold: true, align: 'center', font: 'sans-serif' });
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amt), g = clamp(((n >> 8) & 0xff) + amt), b = clamp((n & 0xff) + amt);
  return `rgb(${r},${g},${b})`;
}

function drawTopBar(ctx, view) {
  const { game } = view;
  panel(ctx, 12, 8, W - 24, 40);
  text(ctx, '⚑ EMBER BANNER', 26, 28, { size: 21, color: GOLD, bold: true });
  text(ctx, game.level.title, 250, 28, { size: 15, color: INK, bold: true });
  const foes = game.units.filter((u) => u.alive && u.side === 'enemy').length;
  const allies = game.units.filter((u) => u.alive && u.side === 'player').length;
  text(ctx, `Round ${game.round}`, 560, 28, { size: 15, color: INK, bold: true, align: 'center' });
  text(ctx, `Squad ${allies}/4`, 660, 28, { size: 14, color: '#9fd48a', align: 'center' });
  text(ctx, `Foes ${foes}`, 745, 28, { size: 14, color: '#f0937f', align: 'center' });
  text(ctx, `Score ${game.score}`, 845, 28, { size: 15, color: GOLD, bold: true, align: 'center' });
  const active = activeUnit(game);
  if (active && game.phase === 'battle') {
    text(ctx, active.side === 'player' ? `▶ ${active.name} to act` : `▶ ${active.name} (enemy)`,
      W - 26, 28, { size: 15, color: active.side === 'player' ? '#9fd48a' : '#f0937f', bold: true, align: 'right' });
  }
}

function drawInitiative(ctx, view) {
  const { game } = view;
  const x = PANEL_X, y = OY, w = W - PANEL_X - 12;
  panel(ctx, x, y, w, 64);
  text(ctx, 'TURN ORDER', x + 12, y + 14, { size: 11, color: DIM, bold: true, font: 'sans-serif' });
  const order = [game.activeId, ...game.queue]
    .map((id) => game.units.find((u) => u.id === id))
    .filter((u) => u && u.alive);
  const seen = new Set();
  let cx = x + 12;
  for (const u of order) {
    if (seen.has(u.id) || cx > x + w - 46) continue;
    seen.add(u.id);
    const a = ARCHETYPES[u.kind];
    const isActive = u.id === game.activeId;
    roundRect(ctx, cx, y + 24, 40, 34, 7);
    ctx.fillStyle = isActive ? '#5a4326' : 'rgba(255,255,255,0.06)'; ctx.fill();
    ctx.strokeStyle = u.side === 'player' ? GOLD : '#e04a3a';
    ctx.lineWidth = isActive ? 2.6 : 1.4; ctx.stroke();
    ctx.fillStyle = a.cloak;
    ctx.beginPath(); ctx.arc(cx + 20, y + 38, 10, 0, Math.PI * 2); ctx.fill();
    text(ctx, a.glyph, cx + 20, y + 38.5, { size: 12, color: a.trim, bold: true, align: 'center', font: 'sans-serif' });
    text(ctx, u.name.split(' ').pop().slice(0, 7), cx + 20, y + 52.5,
      { size: 8.5, color: isActive ? '#fff' : DIM, align: 'center', font: 'sans-serif' });
    cx += 45;
  }
}

function statLine(ctx, x, y, label, value) {
  text(ctx, label, x, y, { size: 12, color: DIM, font: 'sans-serif' });
  text(ctx, value, x + 118, y, { size: 12.5, color: INK, bold: true, font: 'sans-serif' });
}

function drawUnitCard(ctx, view) {
  const x = PANEL_X, y = OY + 72, w = W - PANEL_X - 12, h = 150;
  panel(ctx, x, y, w, h);
  const u = view.inspect || activeUnit(view.game);
  if (!u) {
    text(ctx, 'Hover a unit to inspect it.', x + 14, y + 30, { size: 14, color: DIM });
    return;
  }
  const a = ARCHETYPES[u.kind];
  ctx.fillStyle = a.cloak;
  ctx.beginPath(); ctx.arc(x + 34, y + 36, 22, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.side === 'player' ? GOLD : '#e04a3a'; ctx.lineWidth = 2.4; ctx.stroke();
  text(ctx, a.glyph, x + 34, y + 37, { size: 24, color: a.trim, bold: true, align: 'center', font: 'sans-serif' });
  text(ctx, u.name, x + 66, y + 26, { size: 19, bold: true, color: INK });
  text(ctx, `${a.name} · ${u.side === 'player' ? 'your squad' : 'enemy'}${u.stunned ? ' · STUNNED' : ''}`,
    x + 66, y + 46, { size: 12.5, color: DIM, font: 'sans-serif' });
  // HP bar.
  const bw = w - 28;
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x + 14, y + 62, bw, 13);
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#6fce62' : frac > 0.25 ? '#f2c14e' : '#e04a3a';
  ctx.fillRect(x + 15, y + 63, (bw - 2) * frac, 11);
  text(ctx, `HP ${u.hp} / ${u.maxHp}`, x + w / 2, y + 68.5,
    { size: 11, color: '#fff', bold: true, align: 'center', font: 'sans-serif' });
  const range = u.range[0] === u.range[1] ? `${u.range[0]}` : `${u.range[0]}–${u.range[1]}`;
  statLine(ctx, x + 16, y + 92, 'Attack', `${u.atk}`);
  statLine(ctx, x + 16, y + 112, 'Defence', `${u.def}`);
  statLine(ctx, x + 16, y + 132, 'Move', `${u.move} tiles`);
  statLine(ctx, x + 190, y + 92, 'Range', range);
  statLine(ctx, x + 190, y + 112, 'Speed', `${u.speed}`);
  const terr = terrainAt(view.game, u.x, u.y);
  statLine(ctx, x + 190, y + 132, 'Ground', terr.name);
  if (u.ability) {
    const ab = ABILITIES[u.ability];
    const ready = u.cooldown <= 0;
    text(ctx, `${ab.icon} ${ab.name}${ready ? ' — ready' : ` — ${u.cooldown} turn${u.cooldown > 1 ? 's' : ''}`}`,
      x + 380, y + 92, { size: 13, color: ready ? '#d9a7ff' : DIM, bold: true, font: 'sans-serif' });
    wrapText(ctx, ab.blurb, x + 380, y + 112, w - 394, 15, 11.5, DIM);
  } else {
    text(ctx, 'No special ability.', x + 380, y + 92, { size: 12.5, color: DIM, font: 'sans-serif' });
  }
  text(ctx, a.role, x + 66, y + h - 4, { size: 0.1, color: 'transparent' }); // spacing anchor
}

function wrapText(ctx, str, x, y, maxWidth, lineHeight, size, color) {
  ctx.font = `${size}px sans-serif`;
  const words = str.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, { size, color, font: 'sans-serif' });
      line = word; cy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, { size, color, font: 'sans-serif' });
  return cy;
}

function drawButtons(ctx, view) {
  const x = PANEL_X, y = OY + 230, w = W - PANEL_X - 12;
  const buttons = [];
  const active = activeUnit(view.game);
  const mine = active && active.side === 'player' && view.game.phase === 'battle' && !view.busy;
  const defs = [
    { id: 'move', label: '⇢ Move  [M]', enabled: mine && !active.moved, active: view.mode === 'move' },
    { id: 'attack', label: '⚔ Attack  [A]', enabled: mine && !active.acted, active: view.mode === 'attack' },
    {
      id: 'ability',
      label: active?.ability ? `${ABILITIES[active.ability].icon} ${ABILITIES[active.ability].name}  [Q]` : '✦ Ability  [Q]',
      enabled: mine && !active.acted && !!active.ability && active.cooldown <= 0,
      active: view.mode === 'ability',
    },
    { id: 'end', label: '⏭ End turn  [Space]', enabled: !!mine, active: false },
  ];
  const bw = (w - 18) / 4;
  defs.forEach((def, i) => {
    const bx = x + i * (bw + 6);
    roundRect(ctx, bx, y, bw, 40, 9);
    ctx.fillStyle = def.active ? '#7a5a26' : def.enabled ? '#3d2f22' : 'rgba(60,50,40,0.5)';
    ctx.fill();
    ctx.strokeStyle = def.active ? GOLD : PANEL_EDGE;
    ctx.lineWidth = def.active ? 2.4 : 1.4; ctx.stroke();
    text(ctx, def.label, bx + bw / 2, y + 20, {
      size: 13.5, bold: true, align: 'center', font: 'sans-serif',
      color: def.enabled || def.active ? INK : '#7d7264',
    });
    buttons.push({ ...def, x: bx, y, w: bw, h: 40 });
  });
  // Context hint under the buttons.
  const hint = view.hint || '';
  if (hint) text(ctx, hint, x + 2, y + 56, { size: 13, color: '#e8d9ae', font: 'sans-serif' });
  return buttons;
}

function drawLog(ctx, view) {
  const x = PANEL_X, y = OY + 300, w = W - PANEL_X - 12, h = 102;
  panel(ctx, x, y, w, h);
  text(ctx, 'BATTLE LOG', x + 12, y + 14, { size: 11, color: DIM, bold: true, font: 'sans-serif' });
  const lines = view.game.log.slice(-5);
  lines.forEach((entry, i) => {
    const color = entry.tone === 'good' ? '#9fd48a' : entry.tone === 'bad' ? '#f0937f'
      : entry.tone === 'round' ? GOLD : INK;
    text(ctx, entry.text, x + 12, y + 34 + i * 15.5, { size: 12.5, color, font: 'sans-serif' });
  });
}

function drawFloaters(ctx, view) {
  for (const f of view.floaters) {
    const alpha = Math.max(0, 1 - f.age / f.life);
    ctx.globalAlpha = alpha;
    text(ctx, f.text, f.px, f.py - f.age * 34, {
      size: f.big ? 24 : 19, bold: true, align: 'center', color: f.color, font: 'sans-serif',
    });
    ctx.globalAlpha = 1;
  }
  for (const p of view.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.px, p.py, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawForecast(ctx, view) {
  if (!view.forecast) return;
  const { px, py, lines } = view.forecast;
  ctx.font = 'bold 12.5px sans-serif';
  const w = Math.max(170, ...lines.map((l) => ctx.measureText(l).width + 26));
  const h = 24 + lines.length * 17;
  const x = Math.min(px + 18, OX + COLS * TILE - w - 4);
  const y = Math.max(OY + 4, py - h - 14);
  panel(ctx, x, y, w, h);
  lines.forEach((line, i) => {
    text(ctx, line, x + 12, y + 16 + i * 17, {
      size: 12.5, font: 'sans-serif', bold: i === 0, color: i === 0 ? GOLD : INK,
    });
  });
}

function overlay(ctx, title, subtitle, bodyLines, buttonLabel, view) {
  ctx.fillStyle = 'rgba(12,9,7,0.45)';
  ctx.fillRect(0, 0, W, H);
  const w = 620, h = 330, x = (W - w) / 2, y = (H - h) / 2;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = 'rgba(24,17,12,0.88)'; ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
  roundRect(ctx, x + 6, y + 6, w - 12, h - 12, 8); ctx.stroke();
  text(ctx, title, W / 2, y + 52, { size: 44, color: GOLD, bold: true, align: 'center' });
  text(ctx, subtitle, W / 2, y + 92, { size: 16, color: INK, align: 'center' });
  bodyLines.forEach((line, i) => {
    text(ctx, line, W / 2, y + 130 + i * 24, { size: 14.5, color: DIM, align: 'center', font: 'sans-serif' });
  });
  const bw = 300, bh = 48, bx = (W - bw) / 2, by = y + h - 72;
  roundRect(ctx, bx, by, bw, bh, 10);
  ctx.fillStyle = '#7a5a26'; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.2; ctx.stroke();
  text(ctx, buttonLabel, W / 2, by + bh / 2, { size: 18, bold: true, align: 'center', color: '#fff7e0', font: 'sans-serif' });
  view.overlayButton = { x: bx, y: by, w: bw, h: bh };
}

// Main draw. `view` carries game + UI state; returns clickable buttons.
export function draw(ctx, view, time) {
  // Backdrop: dusk gradient with ember specks.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#241a20'); bg.addColorStop(0.55, '#2e2018'); bg.addColorStop(1, '#1c1410');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) {
    const ex = jitter(i, 3, 1) * W;
    const ey = (jitter(i, 7, 2) * H + time / (26 + (i % 5) * 9)) % H;
    ctx.fillStyle = `rgba(255,${140 + (i % 4) * 24},60,${0.14 + (i % 3) * 0.08})`;
    ctx.beginPath(); ctx.arc(ex, H - ey, 1.4 + (i % 3) * 0.7, 0, Math.PI * 2); ctx.fill();
  }

  drawTopBar(ctx, view);
  drawTerrain(ctx, view.game, time);
  drawHighlights(ctx, view, time);

  const sorted = view.game.units.filter((u) => u.alive)
    .sort((a, b) => (view.positions.get(a.id)?.py ?? a.y) - (view.positions.get(b.id)?.py ?? b.y));
  for (const unit of sorted) {
    const pos = view.positions.get(unit.id) || tileCenter(unit.x, unit.y);
    drawUnit(ctx, unit, pos, view, time);
  }
  drawFloaters(ctx, view);
  drawForecast(ctx, view);

  drawInitiative(ctx, view);
  drawUnitCard(ctx, view);
  const buttons = drawButtons(ctx, view);
  drawLog(ctx, view);
  text(ctx, 'Click: select / move / strike · M move · A attack · Q ability · Space end turn · Tab next · R restart · 🔊 sound',
    PANEL_X + 2, H - 12, { size: 11.5, color: DIM, font: 'sans-serif' });

  if (view.screen === 'title') {
    overlay(ctx, '⚑ EMBER BANNER', 'A turn-based tactics campaign in three battles',
      [
        'Lead Ser Branna, Tobin, Ysolt and Perrin across river, ruins and throne.',
        'Units act in speed order — watch the turn-order strip. Move, then strike,',
        'or strike first and slip away. Forest and ruins soak damage, high ground',
        'hits harder and shoots farther. Strike from behind (+3) or flank (+2).',
        'Abilities stun, pierce, burn a 3×3 patch, and mend — then cool down.',
      ], '▶  Begin the campaign', view);
  } else if (view.screen === 'won') {
    const last = view.game.levelIndex >= 2;
    overlay(ctx, 'VICTORY', view.game.level.title + ' — cleared',
      [
        ...view.summaryLines,
        last ? 'The Pale Lord is ash on the wind. The banner flies over a quiet land.'
          : 'The squad catches its breath. Wounds are bound; the road goes on.',
      ], last ? '▶  Play again' : '▶  Next battle', view);
  } else if (view.screen === 'lost') {
    overlay(ctx, 'THE BANNER FALLS', view.game.level.title,
      [...view.summaryLines, 'The embers gutter… but a banner can be raised again.'],
      '▶  Try the battle again', view);
  }
  return buttons;
}

export { key };
