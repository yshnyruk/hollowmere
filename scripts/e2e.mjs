// Browser checks against the built game (npm run build first).
//   node scripts/e2e.mjs            title, first quest, save, credits, mute
//   node scripts/e2e.mjs --touch    on-screen buttons in a phone-sized viewport
//   node scripts/e2e.mjs --full     title to ending on the keyboard (several minutes)
// Screenshots go to $E2E_OUT when set.
import fs from 'node:fs';
import path from 'node:path';
import { serve, launch, waitScene } from './e2e-lib.mjs';
import { createBot } from './bot.mjs';

const OUT = process.env.E2E_OUT || path.join(process.env.TMPDIR || '/tmp', 'hollowmere-e2e');
fs.mkdirSync(OUT, { recursive: true });
const args = new Set(process.argv.slice(2));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`);
  if (!ok) failures += 1;
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png') });

async function openTitle(page, url) {
  await page.goto(url);
  await waitScene(page, 'Title');
  await sleep(300);
}

async function quick(url) {
  const { browser, page, errors } = await launch();
  await openTitle(page, url);
  const items = await page.evaluate(() => window.__hollowmere.game.scene.getScene('Title').items.map((i) => [i.label, !!i.disabled]));
  check('title offers New game, Continue, Credits', JSON.stringify(items.map((i) => i[0])) === '["New game","Continue","Credits"]');
  check('Continue is disabled with no save', items[1][1] === true);
  const box = await page.locator('#game canvas').boundingBox();
  check('on a desktop the game fills the window height, centred', box.height > 650 && Math.abs(box.x + box.width / 2 - 640) < 2, JSON.stringify(box));
  await shot(page, 'title');

  // Credits screen names Kenney and the music author with licences
  // Continue is disabled with no save and the menu skips it, so one ArrowDown reaches Credits.
  // Input edges last one frame, so keys pressed back to back can land in one frame.
  for (const key of ['ArrowDown', 'Space']) { await page.keyboard.press(key); await sleep(150); }
  await waitScene(page, 'Credits');
  await sleep(400);
  const credits = await page.evaluate(() => window.__hollowmere.game.scene.getScene('Credits').children.list.flatMap((c) => c.list ?? [c]).map((t) => t.text).filter(Boolean).join('\n'));
  check('credits screen names Kenney and RandomMind with CC0', /Kenney/.test(credits) && /RandomMind/.test(credits) && /CC0/.test(credits));
  await shot(page, 'credits');
  await page.keyboard.press('Escape');
  await waitScene(page, 'Title');

  // New game, walk to Elder Maren, accept the first quest
  await page.keyboard.press('Space');
  await waitScene(page, 'World');
  await sleep(600);
  const bot = createBot(page);
  let st = await bot.state();
  check('new game starts in the village with 3 hearts', st.map === 'village' && st.hp === 6 && st.level === 1);
  await shot(page, 'village');
  await bot.talkTo('maren');
  st = await bot.state();
  check('Elder Maren gives the first quest on Accept', st.quests.slimes === 'active');
  await shot(page, 'quest-accepted');
  await page.keyboard.press('Escape');
  await sleep(200);
  check('Esc opens the pause menu', (await bot.ui()).modal === 'pause');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Space');
  await sleep(200);
  check('quest log opens from the pause menu', (await bot.ui()).type === 'log');
  await shot(page, 'quest-log');
  await page.keyboard.press('Escape'); await sleep(100); await page.keyboard.press('Escape'); await sleep(200);
  check('pause menu closes', (await bot.ui()).modal === null);

  // Mute persists
  await page.click('#btn-mute');
  check('mute button silences the game', await page.evaluate(() => window.__hollowmere.game.sound.mute) === true);

  // Continue after a reload restores the quest
  await openTitle(page, url);
  const items2 = await page.evaluate(() => window.__hollowmere.game.scene.getScene('Title').items.map((i) => !!i.disabled));
  check('Continue is enabled after autosave', items2[1] === false);
  check('mute survives a reload', await page.evaluate(() => window.__hollowmere.game.sound.mute) === true);
  await page.keyboard.press('Space'); // selection starts on Continue
  await waitScene(page, 'World');
  await sleep(500);
  st = await bot.state();
  check('Continue restores the active quest', st.quests.slimes === 'active' && st.map === 'village');

  // A damaged save never loads
  await page.evaluate(() => localStorage.setItem('hollowmere-save-v1', '{broken'));
  await openTitle(page, url);
  const items3 = await page.evaluate(() => window.__hollowmere.game.scene.getScene('Title').items.map((i) => !!i.disabled));
  check('corrupt save disables Continue instead of crashing', items3[1] === true);
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}

async function touch(url, viewport, label) {
  const { browser, page, errors } = await launch({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await openTitle(page, url);
  check(`touch buttons are visible on a phone (${label})`, await page.isVisible('#touch'));
  const off = await page.evaluate(() => [...document.querySelectorAll('#touch button')].filter((b) => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight; }).map((b) => b.getAttribute('aria-label')));
  check(`every touch button is inside the screen (${label})`, off.length === 0, off.join(', '));
  await shot(page, `touch-${label}-title`);
  const canvas = await page.locator('#game canvas').boundingBox();
  const dpad = await page.locator('#dpad').boundingBox();
  check(`game and d-pad do not overlap (${label})`, label === 'portrait' ? canvas.y + canvas.height <= dpad.y + 1 : canvas.x + canvas.width <= dpad.x || dpad.x + dpad.width <= canvas.x + 1);
  // Tap New game on the canvas
  const box = await page.locator('#game canvas').boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * (120 / 180));
  await waitScene(page, 'World');
  await sleep(600);
  const bot = createBot(page);
  const before = (await bot.world()).player;
  await page.dispatchEvent('[data-hold=right]', 'pointerdown', { pointerId: 1, pointerType: 'touch' });
  await sleep(500);
  await page.dispatchEvent('[data-hold=right]', 'pointerup', { pointerId: 1, pointerType: 'touch' });
  const after = (await bot.world()).player;
  check(`d-pad right moves the hero (${label})`, after.x > before.x + 15, `${before.x} -> ${after.x}`);
  const w0 = await bot.world();
  await page.dispatchEvent('[data-press=attack]', 'pointerdown', { pointerId: 2, pointerType: 'touch' });
  await sleep(200);
  const w1 = await bot.world();
  check(`Hit button swings the sword (${label})`, w1.lastAttack > w0.lastAttack);
  // Stand beside Maren, then talk and accept using only the buttons
  const maren = w1.npcs.find((n) => n.id === 'maren');
  await page.evaluate(([x, y]) => { const w = window.__hollowmere.game.scene.getScene('World'); w.player.setPosition(x, y); }, [maren.x, maren.y + 14]);
  await sleep(300);
  await page.dispatchEvent('[data-press=talk]', 'pointerdown', { pointerId: 3, pointerType: 'touch' });
  for (let i = 0; i < 60 && (await bot.state()).quests.slimes !== 'active'; i++) {
    await sleep(150);
    await page.dispatchEvent('[data-press=talk]', 'pointerdown', { pointerId: 3, pointerType: 'touch' });
  }
  await sleep(600);
  check(`touch buttons talk to Maren and accept the quest (${label})`, (await bot.state()).quests.slimes === 'active');
  await shot(page, `touch-${label}-village`);
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}

async function full(url) {
  const { browser, page, errors } = await launch();
  const bot = createBot(page);
  const t0 = Date.now();
  const note = (m) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
  await openTitle(page, url);
  await page.keyboard.press('Space');
  await waitScene(page, 'World');
  await sleep(600);
  const shotAt = {};
  const snapOnce = async (name) => { if (!shotAt[name]) { shotAt[name] = true; await shot(page, name); } };
  let guard = 0;
  while (guard++ < 400) {
    const st = await bot.state();
    if (st.ended) break;
    if ((await bot.ui()).modal === 'over') { await bot.tap('Space'); await sleep(900); continue; }
    const w = await bot.world();
    if (!w) { await sleep(300); continue; }
    const q = st.quests;
    if (w.map === 'village') {
      if (!q.slimes) { await bot.talkTo('maren'); note('accepted Whisperwood Trouble'); await snapOnce('full-quest'); continue; }
      if (!q.hammer) { await bot.talkTo('hob'); note('accepted Hob\'s hammer'); continue; }
      const wantPotions = Math.min(4, st.potions + Math.floor(st.gold / 10));
      if ((st.gold >= 10 && st.potions < wantPotions) || (!st.shield && st.gold >= 40) || (st.gold >= 10 && st.potions < 2)) {
        await bot.talkTo('wren');
        // shop menu: rows are potion, shield, leave
        for (let i = 0; i < 12; i++) {
          const s2 = await bot.state();
          if ((await bot.ui()).modal !== 'shop') break;
          const shieldWanted = !s2.shield && s2.gold >= 40;
          if (shieldWanted) { await bot.tap('ArrowDown'); await bot.tap('Space'); await bot.tap('ArrowUp'); }
          else if (s2.gold >= 10 && s2.potions < 6) await bot.tap('Space');
          else break;
          await sleep(120);
        }
        await bot.tap('Escape'); await sleep(200);
        await snapOnce('full-shop');
        note(`shopping done (gold ${(await bot.state()).gold}, potions ${(await bot.state()).potions}, shield ${(await bot.state()).shield})`);
        if ((await bot.ui()).modal) { await bot.tap('Escape'); await sleep(200); }
        // Avoid shopping loops when nothing more can be bought
        const s3 = await bot.state();
        if (s3.gold < 10 || s3.potions >= 6) { /* fall through to the next goal */ } else continue;
      }
      if (q.slimes === 'active' && st.kills.slime >= 5) { await bot.talkTo('maren'); note('handed in slimes'); continue; }
      if (q.slimes === 'done' && !q.warlock) { await bot.talkTo('maren'); note('accepted the Warlock quest'); continue; }
      if (q.hammer === 'active' && st.hasHammer) { await bot.talkTo('hob'); note('hammer returned, sword upgraded'); await snapOnce('full-hammer'); continue; }
      await bot.toZone('portal', 'woods');
      await bot.waitMap('woods');
      note('entered Whisperwood');
      continue;
    }
    if (w.map === 'woods') {
      if (q.hammer === 'active' && !st.hasHammer && st.level >= 3 && w.pickups.some((p) => p.kind === 'hammer')) {
        const p = w.pickups.find((x) => x.kind === 'hammer');
        await fightToward(bot, p.x, p.y);
        note('found the hammer');
        await snapOnce('full-woods');
        continue;
      }
      const slimesLeft = w.enemies.some((e) => e.type === 'slime');
      if ((q.slimes === 'active' && st.kills.slime < 5) || slimesLeft && st.level < 3) { await bot.fight(['slime']); note(`slimes cleared (xp ${(await bot.state()).xp})`); continue; }
      if (w.enemies.length && st.level < 5) {
        const r = await bot.fight(); note(`cleared woods enemies: ${r} (lv ${(await bot.state()).level})`);
        continue;
      }
      if (q.warlock === 'active') { await bot.toZone('gate'); await bot.waitMap('keep1'); note('entered Ashen Keep'); continue; }
      await bot.toZone('portal', 'village');
      await bot.waitMap('village');
      note('back in the village');
      continue;
    }
    if (w.map === 'keep1') {
      await bot.fight(); note('keep hall cleared'); await snapOnce('full-keep');
      await bot.toZone('portal', 'keep2'); await bot.waitMap('keep2'); continue;
    }
    if (w.map === 'keep2') {
      if (w.pickups.some((p) => p.kind === 'key') && !st.hasKey) {
        const p = w.pickups.find((x) => x.kind === 'key');
        await fightToward(bot, p.x, p.y); note('got the key'); continue;
      }
      await bot.fight(); note('key hall cleared');
      await bot.toZone('lock'); await bot.waitMap('keep3'); note('entered the Warlock room'); continue;
    }
    if (w.map === 'keep3') {
      await snapOnce('full-boss');
      const r = await bot.fight(['warlock', 'bat']);
      note(`boss fight: ${r}`);
      if (r === 'died') { continue; }
      await sleep(4000);
      continue;
    }
    await sleep(500);
  }
  const fin = await bot.state();
  await waitScene(page, 'Ending', 20000);
  await shot(page, 'full-ending');
  check('reached the ending after defeating the Warlock', fin.ended === true && fin.bossDefeated === true, `level ${fin.level}, gold ${fin.gold}, ${Math.round((Date.now() - t0) / 1000)}s`);
  check('reached level 5', fin.level === 5, `level ${fin.level} xp ${fin.xp}`);
  check('all three quests complete', fin.quests.slimes === 'done' && fin.quests.hammer === 'done' && fin.quests.warlock === 'done', JSON.stringify(fin.quests));
  for (let i = 0; i < 40 && !(await page.evaluate(() => window.__hollowmere.scenes().includes('Credits'))); i++) { await bot.tap('Space'); await sleep(400); }
  await waitScene(page, 'Credits', 5000);
  await sleep(500);
  await shot(page, 'full-credits');
  check('ending leads to the credits', true);
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}

// Walks to a spot, fighting whatever is near, then stands on it.
async function fightToward(bot, x, y) {
  const t0 = Date.now();
  for (;;) {
    const w = await bot.world();
    if (!w) { await sleep(100); continue; }
    if (Math.hypot(x - w.player.x, y - w.player.y) < 8) return;
    const near = w.enemies.filter((e) => Math.hypot(e.x - w.player.x, e.y - w.player.y) < 26);
    if (near.length) { const killed = await bot.fightNear(); void killed; }
    try { await bot.walkTo(x, y, { tol: 6, timeout: 6000 }); } catch { /* an enemy blocked the way; fight and retry */ }
    if (Date.now() - t0 > 120000) throw new Error('fightToward timed out');
    const u = await bot.ui();
    if (u.modal === 'over') { await bot.tap('Space'); await sleep(900); return; }
  }
}

const { server, url } = await serve();
try {
  if (args.has('--full')) await full(url);
  else if (args.has('--touch')) {
    await touch(url, { width: 844, height: 390 }, 'landscape');
    await touch(url, { width: 390, height: 844 }, 'portrait');
  }
  else await quick(url);
} catch (e) {
  console.log('FAIL run aborted - ' + (e.stack || e));
  failures += 1;
}
server.close();
console.log(failures ? `${failures} check(s) failed` : 'all checks passed');
process.exit(failures ? 1 : 0);
