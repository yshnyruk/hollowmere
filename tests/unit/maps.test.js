import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENEMIES, QUESTS, XP_FOR_LEVEL } from '../../src/game/rules.js';
import { NPCS } from '../../src/game/dialogue.js';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'maps');
const MAPS = Object.fromEntries(['village', 'woods', 'keep1', 'keep2', 'keep3'].map((id) => [id, JSON.parse(fs.readFileSync(path.join(DIR, id + '.json'), 'utf8'))]));

const prop = (o, k) => o.properties?.find((p) => p.name === k)?.value;
function solidGids(map) {
  const set = new Set();
  for (const ts of map.tilesets) for (const t of ts.tiles ?? []) if (t.properties?.some((p) => p.name === 'solid' && p.value)) set.add(ts.firstgid + t.id);
  return set;
}
function reachable(map) {
  const solid = solidGids(map);
  const [ground, decor] = ['ground', 'decor'].map((n) => map.layers.find((l) => l.name === n).data);
  const blocked = (x, y) => x < 0 || y < 0 || x >= map.width || y >= map.height || solid.has(decor[y * map.width + x]) || solid.has(ground[y * map.width + x]);
  const spawn = map.layers.find((l) => l.type === 'objectgroup').objects.find((o) => o.name === 'start');
  const seen = new Set([(spawn.y / 16) * map.width + spawn.x / 16]);
  const q = [[spawn.x / 16, spawn.y / 16]];
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!blocked(nx, ny) && !seen.has(ny * map.width + nx)) { seen.add(ny * map.width + nx); q.push([nx, ny]); }
    }
  }
  return (tx, ty) => seen.has(ty * map.width + tx);
}
const objects = (m) => m.layers.find((l) => l.type === 'objectgroup').objects;

// Intent: "Maps as Tiled JSON" with Hollowmere village, Whisperwood, and Ashen Keep with three rooms.
describe('Tiled maps', () => {
  it('are Tiled JSON with a ground layer, a decor layer and objects', () => {
    for (const [id, m] of Object.entries(MAPS)) {
      expect(m.type, id).toBe('map');
      expect(m.layers.map((l) => l.name), id).toEqual(['ground', 'decor', 'objects']);
      expect(m.layers[0].data, id).toHaveLength(m.width * m.height);
      expect(m.tilewidth).toBe(16);
    }
  });

  it('every portal, gate and lock leads to a map and spawn that exist', () => {
    for (const [id, m] of Object.entries(MAPS)) {
      for (const o of objects(m).filter((x) => ['portal', 'gate', 'lock'].includes(x.type))) {
        const target = MAPS[prop(o, 'to')];
        expect(target, `${id}:${o.name}`).toBeDefined();
        expect(objects(target).some((s) => s.type === 'spawn' && s.name === prop(o, 'spawn')), `${id}:${o.name} spawn`).toBe(true);
      }
    }
  });

  it('every spawn, NPC, enemy, pickup and exit can be reached on foot from the start', () => {
    for (const [id, m] of Object.entries(MAPS)) {
      const ok = reachable(m);
      for (const o of objects(m)) {
        let hit = false;
        for (let ty = o.y / 16; ty < (o.y + o.height) / 16; ty++) for (let tx = o.x / 16; tx < (o.x + o.width) / 16; tx++) {
          hit ||= ok(tx, ty) || ok(tx + 1, ty) || ok(tx - 1, ty) || ok(tx, ty + 1) || ok(tx, ty - 1);
        }
        expect(hit, `${id}: ${o.type} ${o.name} at ${o.x / 16},${o.y / 16}`).toBe(true);
      }
    }
  });

  it('all villagers stand in Hollowmere and have dialogue defined', () => {
    const ids = objects(MAPS.village).filter((o) => o.type === 'npc').map((o) => o.name).sort();
    expect(ids).toEqual(['bryn', 'hob', 'maren', 'tomas', 'wren']);
    for (const id of ids) expect(NPCS[id]).toBeDefined();
  });

  it('Whisperwood holds slimes, bats, spiders, the hammer and the keep gate; the keep holds the key and the boss', () => {
    const types = (m) => objects(m).filter((o) => o.type === 'enemy').map((o) => o.name);
    expect(new Set(types(MAPS.woods))).toEqual(new Set(['slime', 'bat', 'spider']));
    expect(objects(MAPS.woods).some((o) => o.type === 'pickup' && prop(o, 'kind') === 'hammer')).toBe(true);
    expect(objects(MAPS.woods).some((o) => o.type === 'gate' && prop(o, 'to') === 'keep1')).toBe(true);
    expect(objects(MAPS.keep2).some((o) => o.type === 'pickup' && prop(o, 'kind') === 'key')).toBe(true);
    expect(objects(MAPS.keep2).some((o) => o.type === 'lock' && prop(o, 'to') === 'keep3')).toBe(true);
    expect(types(MAPS.keep3)).toContain('warlock');
    expect(Object.keys(MAPS).filter((k) => k.startsWith('keep'))).toHaveLength(3);
  });

  it('every enemy name is a known enemy', () => {
    for (const m of Object.values(MAPS)) for (const o of objects(m).filter((x) => x.type === 'enemy')) expect(ENEMIES[o.name]).toBeDefined();
  });

  it('there are enough slimes in Whisperwood for the first quest', () => {
    expect(objects(MAPS.woods).filter((o) => o.name === 'slime').length).toBeGreaterThanOrEqual(5);
  });

  // Intent: "experience to level 5" inside a 15-20 minute run: one pass through
  // every enemy placed on the maps plus the quest rewards must reach level 5.
  it('one pass through every enemy and quest offers enough xp for level 5', () => {
    const enemyXp = Object.values(MAPS).flatMap(objects).filter((o) => o.type === 'enemy').reduce((t, o) => t + ENEMIES[o.name].xp, 0);
    const questXp = Object.values(QUESTS).reduce((t, q) => t + q.reward.xp, 0);
    expect(enemyXp + questXp).toBeGreaterThanOrEqual(XP_FOR_LEVEL[5]);
  });
});
