// Bannerfall: The Ashen Ford — classes, terrain and the three battles.
// Every name, map and number here is original to this game.

export const COLS = 12;
export const ROWS = 8;

export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, avoid: 0 },
  '=': { name: 'Old Road', cost: 1, def: 0, avoid: 0 },
  'F': { name: 'Pinewood', cost: 2, def: 2, avoid: 15 },
  'H': { name: 'High Ground', cost: 2, def: 1, avoid: 10, rangeBonus: 1 },
  'R': { name: 'Broken Ruins', cost: 2, def: 3, avoid: 10 },
  '~': { name: 'Ashen River', cost: 99, def: 0, avoid: 0, blocked: true },
  '^': { name: 'Cinder Crag', cost: 99, def: 0, avoid: 0, blocked: true },
  'S': { name: 'Wayshrine', cost: 1, def: 1, avoid: 0, heal: 4 },
};

export const CLASSES = {
  knight:  { label: 'Knight',  hp: 34, atk: 10, def: 5, move: 4, minR: 1, maxR: 1, hit: 92, crit: 5,
             ability: 'Bulwark', abilityText: 'Shield yourself (8) and adjacent allies (4).',
             color: '#3e6fb0', trim: '#f2c14e', skin: '#e8b48c', weapon: 'sword' },
  archer:  { label: 'Archer',  hp: 24, atk: 9,  def: 2, move: 4, minR: 2, maxR: 3, hit: 94, crit: 15,
             ability: 'Piercing Shot', abilityText: 'Next shot: +4 damage, ignores terrain defence.',
             color: '#3f8f5f', trim: '#ffe9a8', skin: '#c98a5e', weapon: 'bow' },
  mage:    { label: 'Ember Mage', hp: 22, atk: 11, def: 1, move: 4, minR: 1, maxR: 2, hit: 90, crit: 10,
             ability: 'Ember Nova', abilityText: 'Blast a tile: full damage there, half to neighbours.',
             color: '#7a4fa3', trim: '#ff9a3c', skin: '#f0c8a0', weapon: 'staff' },
  cleric:  { label: 'Cleric',  hp: 25, atk: 7,  def: 3, move: 4, minR: 1, maxR: 2, hit: 92, crit: 5,
             ability: 'Mend', abilityText: 'Heal an ally within 3 tiles for 13.',
             color: '#e8e2d2', trim: '#d9a441', skin: '#8a5a3c', weapon: 'mace' },
  scout:   { label: 'Scout',   hp: 26, atk: 8,  def: 3, move: 6, minR: 1, maxR: 1, hit: 96, crit: 25,
             ability: 'Second Wind', abilityText: 'Move again this turn, even after striking.',
             color: '#b0563a', trim: '#ffd9b0', skin: '#e0a878', weapon: 'dagger' },
  raider:  { label: 'Raider',  hp: 26, atk: 9,  def: 3, move: 5, minR: 1, maxR: 1, hit: 88, crit: 10,
             color: '#5a4a52', trim: '#c0392b', skin: '#c98a5e', weapon: 'axe' },
  crossbow:{ label: 'Crossbow', hp: 22, atk: 9, def: 2, move: 4, minR: 2, maxR: 3, hit: 90, crit: 10,
             color: '#4a5568', trim: '#e67e22', skin: '#e8b48c', weapon: 'crossbow' },
  hexer:   { label: 'Hexer',   hp: 21, atk: 10, def: 1, move: 4, minR: 1, maxR: 2, hit: 88, crit: 10,
             color: '#2e5e4e', trim: '#9be15d', skin: '#a8c8a0', weapon: 'staff' },
  brute:   { label: 'Brute',   hp: 42, atk: 12, def: 4, move: 3, minR: 1, maxR: 1, hit: 84, crit: 10,
             color: '#6e3b2a', trim: '#f39c12', skin: '#b07850', weapon: 'club' },
  warden:  { label: 'Ash Warden', hp: 52, atk: 13, def: 6, move: 4, minR: 1, maxR: 2, hit: 90, crit: 15,
             color: '#33333f', trim: '#ff5a3c', skin: '#d8c8b8', weapon: 'halberd' },
};

export const HEROES = [
  { id: 'bram', name: 'Bram', cls: 'knight' },
  { id: 'yara', name: 'Yara', cls: 'archer' },
  { id: 'sol',  name: 'Sol',  cls: 'mage' },
  { id: 'mira', name: 'Mira', cls: 'cleric' },
  { id: 'fen',  name: 'Fen',  cls: 'scout' },
];

// Terrain rows are 12 wide, 8 tall. Heroes enter from the west, foes hold the east.
export const BATTLES = [
  {
    name: 'Battle I — The Ashen Ford',
    objective: 'Rout the ford raiders. The river can only be crossed at the bridge.',
    map: [
      '..FF..~~..F.',
      '.F....~~....',
      '...HH.~~.RR.',
      '============',
      '...F..~~..F.',
      '.S....~~....',
      '..FF.H~~.HH.',
      '.....F~~....',
    ],
    heroes: [[1, 2], [0, 3], [1, 4], [0, 5], [2, 3]],
    foes: [
      { name: 'Ghor', cls: 'raider', x: 8, y: 3 },
      { name: 'Pell', cls: 'crossbow', x: 10, y: 2 },
      { name: 'Vex', cls: 'raider', x: 9, y: 5 },
      { name: 'Moth', cls: 'hexer', x: 11, y: 4 },
      { name: 'Udo', cls: 'brute', x: 10, y: 4 },
      { name: 'Sable', cls: 'crossbow', x: 11, y: 1 },
    ],
  },
  {
    name: 'Battle II — Ruins of the Bell Tower',
    objective: 'Break the hexers\u2019 circle. Ruins blunt every blow struck into them.',
    map: [
      '.FF..RR...F.',
      '..F.R..R.H..',
      '.H..R..R....',
      '....====..F.',
      '.F..====....',
      '....R..R..H.',
      '..S.R..R.F..',
      '.FF...RR....',
    ],
    heroes: [[1, 3], [0, 2], [1, 4], [0, 5], [2, 4]],
    foes: [
      { name: 'Moth', cls: 'hexer', x: 8, y: 2 },
      { name: 'Ilsa', cls: 'hexer', x: 8, y: 5 },
      { name: 'Ghor', cls: 'raider', x: 7, y: 3 },
      { name: 'Vex', cls: 'raider', x: 7, y: 4 },
      { name: 'Pell', cls: 'crossbow', x: 11, y: 3 },
      { name: 'Udo', cls: 'brute', x: 9, y: 4 },
      { name: 'Sable', cls: 'crossbow', x: 10, y: 1 },
    ],
  },
  {
    name: 'Battle III — The Warden\u2019s Crag',
    objective: 'Defeat the Ash Warden. High ground stretches a bow\u2019s reach by one.',
    map: [
      '..F..^^..F..',
      '.H...^^..H..',
      '...FF....RR.',
      '.S..====....',
      '....====..F.',
      '...FF....HH.',
      '.H...^^.....',
      '..F..^^..F..',
    ],
    heroes: [[1, 3], [0, 2], [1, 4], [0, 5], [2, 3]],
    foes: [
      { name: 'Kaiz', cls: 'warden', x: 10, y: 3 },
      { name: 'Moth', cls: 'hexer', x: 9, y: 2 },
      { name: 'Ilsa', cls: 'hexer', x: 9, y: 5 },
      { name: 'Ghor', cls: 'raider', x: 7, y: 3 },
      { name: 'Vex', cls: 'raider', x: 7, y: 4 },
      { name: 'Pell', cls: 'crossbow', x: 11, y: 1 },
      { name: 'Udo', cls: 'brute', x: 8, y: 4 },
      { name: 'Sable', cls: 'crossbow', x: 11, y: 6 },
    ],
  },
];
