// Static game data: terrain, unit archetypes, abilities and the three
// encounters of the Ember Banner campaign.

export const COLS = 12;
export const ROWS = 8;

// Terrain: move = movement-point cost to enter (Infinity = impassable),
// def = damage soaked by a defender standing here, atk = bonus damage
// dealt by an attacker standing here, rangeBonus extends ranged attacks.
export const TERRAIN = {
  '.': { name: 'Meadow', move: 1, def: 0, atk: 0, rangeBonus: 0 },
  f: { name: 'Pinewood', move: 2, def: 2, atk: 0, rangeBonus: 0 },
  h: { name: 'High ground', move: 2, def: 1, atk: 2, rangeBonus: 1 },
  r: { name: 'Old ruins', move: 1, def: 3, atk: 0, rangeBonus: 0 },
  w: { name: 'River', move: Infinity, def: 0, atk: 0, rangeBonus: 0 },
  b: { name: 'Stone bridge', move: 1, def: 0, atk: 0, rangeBonus: 0 },
};

// Abilities: kind drives the engine (damage / heal / aoe / stun / pierce),
// range is Manhattan distance, cooldown in the owner's own turns.
export const ABILITIES = {
  bash: {
    name: 'Shield Bash', icon: '◈', kind: 'stun', power: 4, range: [1, 1],
    cooldown: 3, blurb: 'Strike and stun: the foe loses its next turn.',
  },
  pierce: {
    name: 'Piercing Shot', icon: '➶', kind: 'pierce', power: 7, range: [2, 4],
    cooldown: 3, blurb: 'An arrow that ignores terrain defence.',
  },
  nova: {
    name: 'Ember Nova', icon: '✹', kind: 'aoe', power: 8, range: [1, 3],
    cooldown: 4, blurb: 'Fire blooms over a 3×3 patch of ground.',
  },
  mend: {
    name: 'Mend', icon: '✚', kind: 'heal', power: 14, range: [0, 3],
    cooldown: 2, blurb: 'Restore 14 health to an ally (or yourself).',
  },
  savage: {
    name: 'Savage Bite', icon: '✦', kind: 'damage', power: 9, range: [1, 1],
    cooldown: 3, blurb: 'A lunging bite for heavy damage.',
  },
  hex: {
    name: 'Wither Hex', icon: '☾', kind: 'stun', power: 5, range: [1, 3],
    cooldown: 4, blurb: 'Withering magic that also stuns.',
  },
};

// Unit archetypes. range = [min, max] Manhattan attack distance.
// glyph is drawn on the token; palette drives the token art.
export const ARCHETYPES = {
  knight: {
    name: 'Knight', glyph: '♞', hp: 36, atk: 10, def: 3, move: 4, speed: 6,
    range: [1, 1], ability: 'bash', side: 'player',
    cloak: '#b8452e', trim: '#f2c14e', skin: '#e8b48c',
    role: 'Front line · stuns with Shield Bash',
  },
  archer: {
    name: 'Archer', glyph: '➶', hp: 22, atk: 9, def: 1, move: 5, speed: 9,
    range: [2, 3], ability: 'pierce', side: 'player',
    cloak: '#3e7a4e', trim: '#d9e6a3', skin: '#c98a5e',
    role: 'Longbow · dead zone up close, loves hills',
  },
  mage: {
    name: 'Mage', glyph: '✹', hp: 20, atk: 11, def: 0, move: 4, speed: 7,
    range: [1, 2], ability: 'nova', side: 'player',
    cloak: '#5b4a9e', trim: '#ffb347', skin: '#e8b48c',
    role: 'Ember magic · area damage, fragile',
  },
  cleric: {
    name: 'Cleric', glyph: '✚', hp: 24, atk: 7, def: 2, move: 4, speed: 8,
    range: [1, 2], ability: 'mend', side: 'player',
    cloak: '#e8e0cc', trim: '#c9a227', skin: '#8a5a3b',
    role: 'Healer · keeps the banner standing',
  },
  brigand: {
    name: 'Brigand', glyph: '†', hp: 24, atk: 9, def: 1, move: 5, speed: 8,
    range: [1, 1], ability: null, side: 'enemy',
    cloak: '#6e5540', trim: '#a33b2e', skin: '#c98a5e',
    role: 'Roadside cutthroat',
  },
  wolf: {
    name: 'Ash Wolf', glyph: '♟', hp: 17, atk: 7, def: 0, move: 6, speed: 11,
    range: [1, 1], ability: 'savage', side: 'enemy',
    cloak: '#4a4a55', trim: '#c0392b', skin: '#777788',
    role: 'Fast pack hunter',
  },
  cultist: {
    name: 'Cultist', glyph: '☾', hp: 19, atk: 9, def: 0, move: 4, speed: 7,
    range: [1, 3], ability: 'hex', side: 'enemy',
    cloak: '#3a2b4f', trim: '#9b59b6', skin: '#d8c8b0',
    role: 'Hexes from the treeline',
  },
  brute: {
    name: 'Brute', glyph: '♜', hp: 38, atk: 12, def: 3, move: 3, speed: 4,
    range: [1, 1], ability: 'savage', side: 'enemy',
    cloak: '#7a3b2e', trim: '#2e2e2e', skin: '#a9714b',
    role: 'Slow wall of muscle',
  },
  wraith: {
    name: 'Wraith', glyph: '♝', hp: 21, atk: 11, def: 1, move: 5, speed: 10,
    range: [1, 2], ability: 'hex', side: 'enemy',
    cloak: '#22303c', trim: '#7fd4c1', skin: '#bfe8dd',
    role: 'Drifts over the ruins, striking first',
  },
};

export const SQUAD = [
  { kind: 'knight', name: 'Ser Branna' },
  { kind: 'archer', name: 'Tobin' },
  { kind: 'mage', name: 'Ysolt' },
  { kind: 'cleric', name: 'Perrin' },
];

// Three hand-built encounters. Map rows are strings of terrain keys.
// Player spawns are shared; each level lists its enemy roster.
export const LEVELS = [
  {
    title: 'I · The Ford Ambush',
    briefing: 'Brigands hold the bridge. Cross the river and break them.',
    map: [
      '....f..w..f.',
      '.f....hw.f..',
      '....f.w...h.',
      '..h...b..f..',
      '.f....b...f.',
      '....r.w..h..',
      '..f...w.f...',
      '....h.w....f',
    ],
    spawns: [[1, 3], [0, 2], [0, 5], [1, 4]],
    enemies: [
      { kind: 'brigand', name: 'Rook', at: [8, 3] },
      { kind: 'brigand', name: 'Moss', at: [9, 5] },
      { kind: 'wolf', name: 'Cinder', at: [8, 1] },
      { kind: 'cultist', name: 'Vey', at: [10, 4] },
    ],
  },
  {
    title: 'II · Ruins of the Old Watch',
    briefing: 'Cultists nest in the ruins. Mind the high ground — and the wolves.',
    map: [
      '.f..rr...f..',
      '...r..h...f.',
      '.h..rr..w...',
      '....f...w.h.',
      '..f....bw...',
      '.r..h...w.f.',
      '...rr..fw...',
      '.f....h...f.',
    ],
    spawns: [[0, 3], [1, 2], [0, 5], [1, 4]],
    enemies: [
      { kind: 'wolf', name: 'Ash', at: [7, 2] },
      { kind: 'wolf', name: 'Soot', at: [7, 5] },
      { kind: 'cultist', name: 'Mother Vey', at: [9, 3] },
      { kind: 'brigand', name: 'Hask', at: [8, 4] },
      { kind: 'brute', name: 'Ghor', at: [10, 4] },
    ],
  },
  {
    title: 'III · The Ember Throne',
    briefing: 'The wraith-lord waits beyond the river. End the haunting.',
    map: [
      'f...w..rr.f.',
      '..h.w.r..h..',
      '....w....f..',
      '.f..b..rr...',
      '....b..r..h.',
      '..f.w....f..',
      '.h..w.rr....',
      '....w...f.h.',
    ],
    spawns: [[1, 3], [0, 2], [0, 5], [1, 4]],
    enemies: [
      { kind: 'wraith', name: 'The Pale Lord', at: [9, 3] },
      { kind: 'cultist', name: 'Sister Nix', at: [8, 1] },
      { kind: 'brigand', name: 'Brother Um', at: [8, 6] },
      { kind: 'brute', name: 'Ghor the Returned', at: [8, 4] },
      { kind: 'wolf', name: 'Ember', at: [7, 2] },
    ],
  },
];
