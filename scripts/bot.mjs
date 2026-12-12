// A keyboard-driven player for the browser checks. It reads the world through
// the read-only window.__hollowmere handle and acts only through real key
// events, so it exercises the same input path as a person.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createBot(page, { log = () => {} } = {}) {
  const down = new Set();
  const setKeys = async (want) => {
    for (const k of [...down]) if (!want.has(k)) { await page.keyboard.up(k); down.delete(k); }
    for (const k of want) if (!down.has(k)) { await page.keyboard.down(k); down.add(k); }
  };
  const world = () => page.evaluate(() => window.__hollowmere.world());
  const state = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__hollowmere.state())));
  const ui = () => page.evaluate(() => window.__hollowmere.ui());
  const tap = async (key) => { await page.keyboard.down(key); await sleep(40); await page.keyboard.up(key); };

  const bfs = (w, from, goal, blockedExtra = new Set()) => {
    const key = (x, y) => y * w.w + x;
    const prev = new Map([[key(from[0], from[1]), null]]);
    const q = [from];
    while (q.length) {
      const [x, y] = q.shift();
      if (x === goal[0] && y === goal[1]) {
        const path = [];
        for (let k = key(x, y); k !== null; k = prev.get(k)) path.push([k % w.w, Math.floor(k / w.w)]);
        return path.reverse();
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w.w || ny >= w.h) continue;
        const k = key(nx, ny);
        const isGoal = nx === goal[0] && ny === goal[1];
        if (prev.has(k) || (!isGoal && (w.grid[ny][nx] || blockedExtra.has(k)))) continue;
        prev.set(k, key(x, y));
        q.push([nx, ny]);
      }
    }
    return null;
  };
  const npcBlocks = (w, except) => new Set(w.npcs.filter((n) => n.id !== except).map((n) => Math.floor(n.y / 16) * w.w + Math.floor(n.x / 16)));

  // Steps toward a pixel target along a tile path; returns true when within `tol` px.
  const stepToward = async (w, px, py, tol, exceptNpc) => {
    const goal = [Math.floor(px / 16), Math.floor(py / 16)];
    const path = bfs(w, [w.player.tx, w.player.ty], goal, npcBlocks(w, exceptNpc));
    const d = Math.hypot(px - w.player.x, py - w.player.y);
    if (d <= tol) { await setKeys(new Set()); return true; }
    let tx = px, ty = py;
    if (path && path.length > 1) {
      const next = path[1];
      tx = next[0] * 16 + 8; ty = next[1] * 16 + 8;
      // Cut straight at the target once it is in the same tile run.
      if (path.length === 2) { tx = px; ty = py; }
    }
    const want = new Set();
    // The hero collision box sits 2.5 px below the sprite centre.
    const dx = tx - w.player.x, dy = ty - (w.player.y + 2.5);
    // Settle the off-axis first so the 10 px hero stays inside 1-tile corridors.
    // Small errors on an axis are always corrected, so the hero never brushes a tree corner.
    if (Math.abs(dx) > 1.5 && (Math.abs(dx) <= 12 || Math.abs(dx) >= Math.abs(dy))) want.add(dx < 0 ? 'ArrowLeft' : 'ArrowRight');
    if (Math.abs(dy) > 1.5 && (Math.abs(dy) <= 12 || Math.abs(dy) > Math.abs(dx))) want.add(dy < 0 ? 'ArrowUp' : 'ArrowDown');
    await setKeys(want);
    return false;
  };

  const bot = {
    page, setKeys, world, state, ui, tap, sleep,

    async walkTo(px, py, { tol = 6, timeout = 40000, exceptNpc } = {}) {
      const t0 = Date.now();
      let startMap = null;
      for (;;) {
        const w = await world();
        if (!w) { await sleep(100); continue; }
        // Walking through a map exit ends the walk.
        startMap ??= w.map;
        if (w.map !== startMap) { await setKeys(new Set()); return 'moved'; }
        if (await stepToward(w, px, py, tol, exceptNpc)) return true;
        if (Date.now() - t0 > timeout) { await setKeys(new Set()); throw new Error(`walkTo ${px},${py} timed out at ${w.player.x},${w.player.y}`); }
        await sleep(30);
      }
    },

    async advanceDialogue(choice = 0) {
      for (let i = 0; i < 80; i++) {
        const u = await ui();
        if (!u.modal || u.modal === 'shop') return;
        if (u.type === 'menu') {
          for (let k = 0; k < choice; k++) await tap('ArrowDown');
          await tap('Space');
        } else await tap('Space');
        await sleep(70);
      }
      throw new Error('dialogue never closed');
    },

    async talkTo(id, choice = 0) {
      const w = await world();
      const n = w.npcs.find((x) => x.id === id);
      // Stand on the tile south of the villager (all are placed on open roads).
      await bot.walkTo(n.x, n.y + 18, { tol: 5, exceptNpc: id });
      await setKeys(new Set());
      await tap('ArrowUp');
      await sleep(80);
      await tap('KeyE');
      await sleep(100);
      await bot.advanceDialogue(choice);
      await sleep(150);
    },

    async heal() {
      const s = await state();
      if (s.hp <= 4 && s.potions > 0) { await tap('KeyQ'); await sleep(100); }
    },

    // Kills every enemy matching `types` (all when omitted). Returns kills made.
    async fight(types, { timeout = 150000 } = {}) {
      const t0 = Date.now();
      let lastSwing = 0;
      for (;;) {
        const w = await world();
        if (!w || w.map === undefined) { await sleep(100); continue; }
        const u = await ui();
        if (u.modal === 'over') { await setKeys(new Set()); await tap('Space'); await sleep(800); return 'died'; }
        const foes = w.enemies.filter((e) => !types || types.includes(e.type));
        if (!foes.length) { await setKeys(new Set()); return 'clear'; }
        if (Date.now() - t0 > timeout) { await setKeys(new Set()); throw new Error('fight timed out'); }
        await bot.heal();
        foes.sort((a, b) => Math.hypot(a.x - w.player.x, a.y - w.player.y) - Math.hypot(b.x - w.player.x, b.y - w.player.y));
        const e = foes[0];
        const d = Math.hypot(e.x - w.player.x, e.y - w.player.y);
        const want = new Set();
        if (d > 19) {
          await stepToward(w, e.x, e.y, 0);
          continue;
        }
        // Close enough: face the enemy with a short tap, then swing.
        const dx = e.x - w.player.x, dy = e.y - w.player.y;
        const face = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'ArrowLeft' : 'ArrowRight') : (dy < 0 ? 'ArrowUp' : 'ArrowDown');
        want.add(face);
        await setKeys(want);
        await sleep(60);
        await setKeys(new Set());
        if (Date.now() - lastSwing > 360) { await tap('Space'); lastSwing = Date.now(); }
        await sleep(40);
      }
    },

    // Fights only enemies within striking range of where the hero stands.
    async fightNear(radius = 40) {
      const w = await world();
      const near = w.enemies.filter((e) => Math.hypot(e.x - w.player.x, e.y - w.player.y) < radius);
      if (!near.length) return 0;
      let lastSwing = 0;
      for (let i = 0; i < 200; i++) {
        const w2 = await world();
        const foes = w2.enemies.filter((e) => Math.hypot(e.x - w2.player.x, e.y - w2.player.y) < radius * 1.5);
        if (!foes.length) break;
        await bot.heal();
        const e = foes[0];
        const dx = e.x - w2.player.x, dy = e.y - w2.player.y;
        const face = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'ArrowLeft' : 'ArrowRight') : (dy < 0 ? 'ArrowUp' : 'ArrowDown');
        const d = Math.hypot(dx, dy);
        if (d > 19) await stepToward(w2, e.x, e.y, 0);
        else { await setKeys(new Set([face])); await sleep(60); await setKeys(new Set()); if (Date.now() - lastSwing > 360) { await tap('Space'); lastSwing = Date.now(); } }
        await sleep(40);
      }
      await setKeys(new Set());
      return near.length;
    },

    async waitMap(map, timeout = 15000) {
      await page.waitForFunction((m) => window.__hollowmere.world()?.map === m, map, { timeout });
      await sleep(500);
    },

    async toZone(kind, to) {
      const w = await world();
      const z = w.zones.find((x) => x.kind === kind && (!to || x.to === to));
      await bot.walkTo(z.x, z.y, { tol: 4 });
      await setKeys(new Set());
    },
  };
  void log;
  return bot;
}
