// Generates the Tiled JSON maps in public/maps. Maps are plain Tiled 1.x JSON
// (open them in Tiled to edit); this script exists so the layouts are
// reviewable as code. tests/unit/maps.test.js checks the generated JSON.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'maps');
const TOWN = 1; // firstgid of Tiny Town (132 tiles)
const DUN = 133; // firstgid of Tiny Dungeon
const t = (i) => TOWN + i;
const d = (i) => DUN + i;

const TOWN_SOLID = [
  ...range(3, 11), 15, 16, ...range(18, 23), ...range(27, 28), ...range(30, 35),
  ...range(44, 47), ...range(48, 79), 80, 81, 82, 83, ...range(84, 95), 104, 105, 106, 107, 130, 131,
];
const DUN_SOLID = [
  ...range(1, 11), ...range(13, 29), 31, 32, ...range(36, 47), ...range(54, 59), ...range(63, 83), ...range(89, 95), 0,
];
function range(a, b) { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; }

// Tile 4 (light-green pine) is the same colour as the grass and reads as a
// hollow outline, so borders use the dark round tree and the orange pine.
function TREE(x, y) { return (x * 3 + y * 5) % 7 === 0 ? 3 : 16; }

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}

class Map {
  constructor(id, w, h, baseGid) {
    this.id = id; this.w = w; this.h = h;
    this.ground = new Array(w * h).fill(baseGid);
    this.decor = new Array(w * h).fill(0);
    this.objects = [];
    this.nextId = 1;
  }
  i(x, y) { return y * this.w + x; }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  setG(x, y, g) { if (this.inb(x, y)) this.ground[this.i(x, y)] = g; }
  setD(x, y, g) { if (this.inb(x, y)) this.decor[this.i(x, y)] = g; }
  fillG(x, y, w, h, g) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.setG(x + i, y + j, g); }
  fillD(x, y, w, h, g) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.setD(x + i, y + j, g); }
  obj(type, name, tx, ty, props = {}, tw = 1, th = 1) {
    this.objects.push({
      id: this.nextId++, name, type, x: tx * 16, y: ty * 16, width: tw * 16, height: th * 16, rotation: 0, visible: true,
      properties: Object.entries(props).map(([k, v]) => ({ name: k, type: typeof v === 'number' ? 'int' : typeof v === 'boolean' ? 'bool' : 'string', value: v })),
    });
  }
  toTiled(tilesets) {
    const tileLayer = (id, name, data) => ({ id, name, type: 'tilelayer', width: this.w, height: this.h, x: 0, y: 0, opacity: 1, visible: true, data });
    return {
      compressionlevel: -1, width: this.w, height: this.h, tilewidth: 16, tileheight: 16, infinite: false, orientation: 'orthogonal',
      renderorder: 'right-down', tiledversion: '1.10.2', version: '1.10', type: 'map', nextlayerid: 4, nextobjectid: this.nextId,
      layers: [
        tileLayer(1, 'ground', this.ground), tileLayer(2, 'decor', this.decor),
        { id: 3, name: 'objects', type: 'objectgroup', draworder: 'topdown', x: 0, y: 0, opacity: 1, visible: true, objects: this.objects },
      ],
      tilesets,
    };
  }
}

function tileset(firstgid, name, image, w, h, solid) {
  return {
    firstgid, name, image, imagewidth: w, imageheight: h, tilewidth: 16, tileheight: 16, spacing: 1, margin: 0, columns: 12, tilecount: 132,
    tiles: solid.map((id) => ({ id, properties: [{ name: 'solid', type: 'bool', value: true }] })),
  };
}
const TILESETS = [tileset(TOWN, 'town', '../assets/img/town.png', 203, 186, TOWN_SOLID), tileset(DUN, 'dungeon', '../assets/img/dungeon.png', 203, 186, DUN_SOLID)];

function house(m, x, y, kind) {
  const grey = kind === 'forge';
  const roof = grey ? [48, 49, 49, 50] : [52, 53, 53, 54];
  const roof2 = grey ? [60, 61, 61, 62] : [64, 65, 65, 66];
  const wall = grey ? [76, 88, 89, 79] : [72, 84, 85, 75];
  roof.forEach((g, i) => m.setD(x + i, y, t(g)));
  roof2.forEach((g, i) => m.setD(x + i, y + 1, t(g)));
  wall.forEach((g, i) => m.setD(x + i, y + 2, t(g)));
  return { doorX: x + 2, doorY: y + 2 };
}

function village() {
  const m = new Map('village', 38, 28, t(0));
  const r = rng(11);
  for (let i = 0; i < m.ground.length; i++) { const v = r(); m.ground[i] = t(v < 0.82 ? 0 : v < 0.93 ? 1 : 2); }
  // Roads
  m.fillG(0, 13, 38, 2, t(13));
  const road = (x, y0, y1) => m.fillG(x, y0, 2, y1 - y0 + 1, t(13));
  const a = house(m, 4, 3, 'home'); road(a.doorX, 6, 12);
  const b = house(m, 13, 3, 'forge'); road(b.doorX, 6, 12);
  const c = house(m, 22, 3, 'shop'); road(c.doorX, 6, 12);
  const e = house(m, 6, 18, 'home'); road(e.doorX, 15, 20);
  house(m, 28, 18, 'home');
  m.setD(21, 5, t(83)); // shop sign
  m.setD(17, 5, t(92)); m.setD(18, 5, t(94)); // forge clutter
  // Tree border (north rows, south rows, west column); east is open at the road
  for (let x = 0; x < 38; x++) for (let y = 0; y < 2; y++) m.setD(x, y, t(TREE(x, y)));
  for (let x = 0; x < 38; x++) for (let y = 26; y < 28; y++) m.setD(x, y, t(TREE(x, y)));
  for (let y = 0; y < 28; y++) { m.setD(0, y, t(TREE(0, y))); }
  for (let y = 0; y < 28; y++) if (y < 12 || y > 15) { m.setD(37, y, t(TREE(1, y))); m.setD(36, y, t(TREE(0, y))); }
  // Scattered trees and flowers away from roads and houses
  for (let k = 0; k < 70; k++) {
    const x = 1 + Math.floor(r() * 35), y = 2 + Math.floor(r() * 24);
    const nearRoad = y >= 12 && y <= 15;
    const free = !nearRoad && [-1, 0, 1].every((dx) => [-1, 0, 1].every((dy) => !m.decor[m.i(Math.min(37, Math.max(0, x + dx)), Math.min(27, Math.max(0, y + dy)))] && m.ground[m.i(x + dx, y + dy)] !== t(13)));
    if (free && y > 6) m.setD(x, y, t(r() < 0.5 ? 16 : r() < 0.5 ? 15 : 5));
  }
  m.obj('spawn', 'start', 18, 14);
  m.obj('spawn', 'west', 35, 13);
  m.obj('spawn', 'respawn', 18, 14);
  m.obj('npc', 'maren', a.doorX, 8);
  m.obj('npc', 'hob', b.doorX, 8);
  m.obj('npc', 'wren', c.doorX, 8);
  m.obj('npc', 'tomas', e.doorX, 21);
  m.obj('npc', 'bryn', 33, 12);
  m.obj('portal', 'to-woods', 37, 13, { to: 'woods', spawn: 'village' }, 1, 2);
  return m;
}

function woods() {
  const m = new Map('woods', 50, 40, t(0));
  const r = rng(29);
  for (let i = 0; i < m.ground.length; i++) { const v = r(); m.ground[i] = t(v < 0.8 ? 0 : v < 0.9 ? 1 : 2); }
  const keep = (x, y, w, h) => ({ x, y, w, h });
  // Free corridors and clearings: no trees inside
  const free = [
    keep(0, 19, 26, 3), keep(22, 1, 3, 21), keep(22, 19, 24, 3), keep(42, 19, 3, 16),
    keep(3, 14, 10, 12), keep(15, 7, 9, 7), keep(28, 6, 11, 9), keep(30, 23, 9, 8), keep(37, 30, 11, 8),
  ];
  const inFree = (x, y) => free.some((f) => x >= f.x - 0 && x < f.x + f.w && y >= f.y && y < f.y + f.h);
  for (const f of free) if (f.w <= 3 || f.h <= 3) m.fillG(f.x, f.y, f.w, f.h, t(13));
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const edge = x < 1 || y < 1 || x >= 49 || y >= 39;
    if (edge && !(x === 0 && y >= 19 && y <= 21) && !(y === 0 && x >= 22 && x <= 24)) { m.setD(x, y, t(r() < 0.75 ? 16 : 3)); continue; }
    if (!inFree(x, y) && r() < 0.34) m.setD(x, y, t(r() < 0.12 ? 15 : r() < 0.2 ? 5 : r() < 0.8 ? 16 : 3));
    else if (!m.decor[m.i(x, y)] && r() < 0.025) m.setD(x, y, t(29));
  }
  m.obj('spawn', 'start', 2, 20);
  m.obj('spawn', 'village', 2, 20);
  m.obj('spawn', 'keep', 23, 3);
  m.obj('portal', 'to-village', 0, 19, { to: 'village', spawn: 'west' }, 1, 3);
  m.obj('gate', 'keep-gate', 22, 0, { to: 'keep1', spawn: 'south', needs: 'warlock' }, 3, 1);
  m.obj('pickup', 'hammer', 44, 34, { kind: 'hammer' });
  const enemies = [
    ['slime', 6, 16], ['slime', 9, 23], ['slime', 11, 17], ['slime', 5, 24], ['slime', 17, 10], ['slime', 20, 9], ['slime', 31, 8], ['slime', 34, 12],
    ['bat', 24, 12], ['bat', 18, 20], ['bat', 33, 10], ['bat', 35, 26], ['bat', 31, 21], ['bat', 40, 20],
    ['spider', 39, 32], ['spider', 43, 31], ['spider', 45, 35], ['spider', 40, 36], ['spider', 36, 27],
  ];
  for (const [type, x, y] of enemies) m.obj('enemy', type, x, y);
  m.obj('sign', 'sign1', 4, 18, { text: 'Hollowmere lies west. Ashen Keep lies north. Beware the spiders to the south-east.' });
  m.setD(3, 18, t(83));
  return m;
}

function room(id, w, h, openings) {
  const m = new Map(id, w, h, d(48));
  const r = rng(w * 7 + h);
  for (let i = 0; i < m.ground.length; i++) { const v = r(); m.ground[i] = d(v < 0.75 ? 48 : v < 0.85 ? 49 : v < 0.93 ? 50 : 51); }
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || (y === 1)) m.setD(x, y, d(y === 1 && x % 5 === 2 ? 29 : 57));
  }
  for (const [x, y] of openings) { m.setD(x, y, 0); m.setD(x, y, 0); }
  return m;
}

function keep1() {
  const m = room('keep1', 24, 16, [[11, 0], [12, 0], [11, 1], [12, 1], [11, 15], [12, 15]]);
  for (const [x, y] of [[6, 5], [6, 10], [17, 5], [17, 10]]) { m.setD(x, y, d(65)); m.setD(x, y + 1, d(65)); }
  m.obj('spawn', 'south', 12, 13);
  m.obj('spawn', 'north', 12, 3);
  m.obj('spawn', 'start', 12, 13);
  m.obj('portal', 'to-woods', 11, 15, { to: 'woods', spawn: 'keep' }, 2, 1);
  m.obj('portal', 'to-keep2', 11, 0, { to: 'keep2', spawn: 'south' }, 2, 1);
  for (const [type, x, y] of [['ghost', 5, 7], ['ghost', 18, 7], ['rat', 11, 8], ['rat', 4, 12], ['rat', 19, 12], ['ghost', 12, 5], ['spider', 20, 4]]) m.obj('enemy', type, x, y);
  return m;
}

function keep2() {
  const m = room('keep2', 26, 16, [[12, 0], [13, 0], [12, 1], [13, 1], [12, 15], [13, 15]]);
  for (const [x, y] of [[6, 6], [6, 10], [19, 6], [19, 10]]) { m.setD(x, y, d(65)); }
  m.setD(22, 3, d(54)); // stone slab by the key chest, decorative
  m.obj('spawn', 'south', 12, 13);
  m.obj('spawn', 'north', 12, 3);
  m.obj('spawn', 'start', 12, 13);
  m.obj('portal', 'to-keep1', 12, 15, { to: 'keep1', spawn: 'north' }, 2, 1);
  m.obj('lock', 'inner-door', 12, 0, { to: 'keep3', spawn: 'south' }, 2, 1);
  m.obj('pickup', 'key', 22, 4, { kind: 'key' });
  for (const [type, x, y] of [['spider', 21, 6], ['spider', 23, 3], ['rat', 20, 9], ['rat', 5, 5], ['ghost', 9, 12], ['ghost', 4, 10], ['ghost', 15, 9], ['spider', 7, 4]]) m.obj('enemy', type, x, y);
  return m;
}

function keep3() {
  const m = room('keep3', 24, 18, [[11, 17], [12, 17]]);
  for (const [x, y] of [[5, 6], [5, 11], [18, 6], [18, 11]]) m.setD(x, y, d(65));
  for (const x of [5, 18]) m.setD(x, 2, d(129));
  m.obj('spawn', 'south', 12, 15);
  m.obj('spawn', 'start', 12, 15);
  m.obj('portal', 'to-keep2', 11, 17, { to: 'keep2', spawn: 'north' }, 2, 1);
  m.obj('enemy', 'warlock', 12, 6);
  return m;
}

fs.mkdirSync(OUT, { recursive: true });
for (const m of [village(), woods(), keep1(), keep2(), keep3()]) {
  fs.writeFileSync(path.join(OUT, `${m.id}.json`), JSON.stringify(m.toTiled(TILESETS)));
  console.log('wrote', m.id, `${m.w}x${m.h}`);
}
