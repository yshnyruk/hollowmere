import Phaser from 'phaser';
import { audio } from '../audio.js';
import { controls } from '../controls.js';
import { talk, NPCS } from '../game/dialogue.js';
import {
  ENEMIES, maxHp, QUESTS, acceptQuest, applyGameOver, attackPower, completeQuest, gainXp, goldLostOnDeath, recordKill,
  takeDamage, usePotion, canAccept, questStatus,
} from '../game/rules.js';
import { saveGame } from '../game/save.js';
import { autosave, session } from '../session.js';
import { addText } from '../ui-kit.js';

const SPEED = 72;
const ATTACK_COOLDOWN = 340;
const INVULN_MS = 800;
const ENEMY_FRAMES = { slime: 108, bat: 120, spider: 122, rat: 123, ghost: 121, warlock: 84 };
const MUSIC_BY_MAP = { village: 'village', woods: 'woods', keep1: 'keep', keep2: 'keep', keep3: 'keep' };
const FACING = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export class World extends Phaser.Scene {
  constructor() { super('World'); }

  init(data) { this.startData = data || {}; }

  create() {
    session.world = this;
    const st = session.state;
    this.mapId = st.map;
    // The village is a safe place: coming home restores full health.
    if (this.mapId === 'village' && this.startData.spawn === 'west' && st.hp < maxHp(st.level)) {
      st.hp = maxHp(st.level);
      this.time.delayedCall(500, () => session.ui?.toast('The village air restores you.'));
    }
    this.transitioning = false;
    this.dead = false;
    this.enemies = [];
    this.npcs = [];
    this.signs = [];
    this.pickups = [];
    this.facing = 'down';
    this.lastAttack = 0;
    this.invulnUntil = 0;
    this.stunUntil = 0;
    this.nextSave = this.time.now + 20000;

    const map = this.make.tilemap({ key: 'map-' + this.mapId });
    this.map = map;
    const town = map.addTilesetImage('town', 'town', 16, 16, 0, 1);
    const dun = map.addTilesetImage('dungeon', 'dungeon', 16, 16, 0, 1);
    this.groundLayer = map.createLayer('ground', [town, dun]).setDepth(-2);
    this.decorLayer = map.createLayer('decor', [town, dun]).setDepth(-1);
    this.decorLayer.setCollisionByProperty({ solid: true });
    if (this.mapId === 'woods') this.add.rectangle(0, 0, map.widthInPixels, map.heightInPixels, 0x101a30, 0.22).setOrigin(0).setDepth(9000);
    this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels);

    const objs = map.getObjectLayer('objects').objects;
    const prop = (o, k) => o.properties?.find((p) => p.name === k)?.value;
    const spawnObj = (name) => objs.find((o) => o.type === 'spawn' && o.name === name);
    let sx, sy;
    if (this.startData.resume && st.x != null) { sx = st.x; sy = st.y; } else {
      const sp = spawnObj(this.startData.spawn) || spawnObj('start');
      sx = sp.x + 8; sy = sp.y + 8;
    }
    this.player = this.physics.add.sprite(sx, sy, 'chars', 112);
    this.player.body.setSize(10, 9).setOffset(3, 6);
    this.player.setCollideWorldBounds(true);
    this.physics.add.collider(this.player, this.decorLayer);

    this.zones = [];
    for (const o of objs) {
      const cx = o.x + o.width / 2, cy = o.y + o.height / 2;
      if (o.type === 'npc') this.addNpc(o.name, cx, cy);
      else if (o.type === 'enemy') this.addEnemy(o.name, cx, cy);
      else if (o.type === 'sign') this.addSign(cx, cy, prop(o, 'text'));
      else if (o.type === 'pickup') this.addPickup(prop(o, 'kind'), cx, cy);
      else if (o.type === 'portal' || o.type === 'gate' || o.type === 'lock') {
        this.zones.push({ kind: o.type, to: prop(o, 'to'), spawn: prop(o, 'spawn'), needs: prop(o, 'needs'),
          rect: new Phaser.Geom.Rectangle(o.x, o.y, o.width, o.height) });
      }
    }
    this.orbs = this.physics.add.group();
    this.physics.add.collider(this.orbs, this.decorLayer, (orb) => orb.destroy());
    this.physics.add.overlap(this.player, this.orbs, (_p, orb) => { orb.destroy(); this.hurtPlayer(2); });
    this.physics.add.collider(this.enemies.map((e) => e.sprite), this.decorLayer);

    this.swing = this.add.sprite(0, 0, 'chars', 103).setVisible(false).setDepth(9500);
    this.prompt = addText(this, 0, 0, 'E', { fontSize: '8px', color: '#ffd966' }).setOrigin(0.5).setDepth(9600).setVisible(false);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    cam.startFollow(this.player, true, 0.2, 0.2);
    cam.setRoundPixels(true);
    cam.fadeIn(250);
    audio.music(MUSIC_BY_MAP[this.mapId]);
    // The UI scene outlives World restarts, so the boss bar is set (or cleared) on every entry.
    const boss = this.enemies.some((e) => e.type === 'warlock');
    this.time.delayedCall(300, () => session.ui?.bossBar(boss ? 'Warlock Vexmoor' : null, 1));
    if (!this.scene.isActive('UI')) this.scene.launch('UI');
    this.events.on('shutdown', () => { if (session.world === this) session.world = null; });
    if (this.mapId === 'village' && this.startData.spawn === 'start' && !this.startData.resume && !st.quests.slimes) {
      this.time.delayedCall(400, () => session.ui?.toast('Find Elder Maren: walk up and press E to talk'));
    }
  }

  addNpc(id, x, y) {
    const spr = this.physics.add.staticSprite(x, y, 'chars', NPCS[id].frame);
    spr.body.setSize(12, 12).setOffset(2, 4);
    this.physics.add.collider(this.player, spr);
    this.npcs.push({ id, sprite: spr, baseY: y });
  }

  addSign(x, y, text) {
    this.signs.push({ x, y, text, sprite: null });
  }

  addPickup(kind, x, y) {
    const st = session.state;
    if (kind === 'hammer' && (st.hasHammer || st.swordTier > 0)) return;
    const frame = kind === 'hammer' ? 117 : st.hasKey ? 91 : 89;
    const spr = this.physics.add.sprite(x, y, 'chars', frame);
    spr.body.setAllowGravity(false);
    this.pickups.push({ kind, sprite: spr });
    this.tweens.add({ targets: spr, y: y - 2, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    if (kind === 'key' && st.hasKey) return;
    this.physics.add.overlap(this.player, spr, () => this.collect(kind, spr));
  }

  collect(kind, spr) {
    const st = session.state;
    if (kind === 'hammer' && !st.hasHammer) {
      st.hasHammer = true;
      spr.destroy();
      audio.sfx('pickup');
      session.ui.toast("You found Hob's hammer! Bring it back to Hob.");
      autosave();
    } else if (kind === 'key' && !st.hasKey) {
      st.hasKey = true;
      spr.setFrame(91);
      audio.sfx('pickup');
      session.ui.toast('You found the Keep key! Open the inner door.');
      autosave();
    }
  }

  addEnemy(type, x, y) {
    const st = session.state;
    if (type === 'warlock' && st.bossDefeated) return;
    const def = ENEMIES[type];
    const spr = this.physics.add.sprite(x, y, 'chars', ENEMY_FRAMES[type]);
    const big = type === 'warlock';
    if (big) { spr.setScale(1.6); spr.body.setSize(12, 12).setOffset(2, 3); } else spr.body.setSize(11, 10).setOffset(2.5, 4);
    spr.setCollideWorldBounds(true);
    const e = { type, sprite: spr, hp: def.hp, maxHp: def.hp, def, stunUntil: 0, wanderUntil: 0, wx: 0, wy: 0, phase: Math.random() * 6, nextShot: 0, nextSummon: 0 };
    spr.enemy = e;
    this.enemies.push(e);
    this.physics.add.overlap(this.player, spr, () => this.hurtPlayer(def.touch));
  }

  hurtPlayer(raw) {
    const now = this.time.now;
    if (now < this.invulnUntil || this.dead || this.transitioning || session.modal) return;
    const { dead } = takeDamage(session.state, raw);
    this.invulnUntil = now + INVULN_MS;
    this.stunUntil = now + 140;
    audio.sfx('hurt');
    this.cameras.main.shake(90, 0.004);
    // Knock the hero away from the nearest enemy
    let src = null, best = 1e9;
    for (const e of this.enemies) {
      const d = Phaser.Math.Distance.Between(e.sprite.x, e.sprite.y, this.player.x, this.player.y);
      if (e.sprite.active && d < best) { best = d; src = e.sprite; }
    }
    if (src) {
      const a = Math.atan2(this.player.y - src.y, this.player.x - src.x);
      this.player.setVelocity(Math.cos(a) * 150, Math.sin(a) * 150);
    }
    if (dead) this.die();
  }

  die() {
    this.dead = true;
    this.player.setVelocity(0, 0);
    this.player.setTint(0x555555);
    audio.sfx('lose');
    const lost = goldLostOnDeath(session.state.gold);
    session.ui.gameOver(lost, () => {
      applyGameOver(session.state);
      saveGame(session.state);
      this.scene.restart({ spawn: 'respawn' });
    });
  }

  attack() {
    const now = this.time.now;
    if (now - this.lastAttack < ATTACK_COOLDOWN) return;
    this.lastAttack = now;
    audio.sfx('swing');
    const [fx, fy] = FACING[this.facing];
    const cx = this.player.x + fx * 13, cy = this.player.y + fy * 13;
    const rect = new Phaser.Geom.Rectangle(cx - 11, cy - 11, 22, 22);
    const tier = session.state.swordTier > 0;
    this.swing.setFrame(tier ? 107 : 104).setVisible(true).setPosition(this.player.x + fx * 10, this.player.y + fy * 10 - 1);
    const base = { up: 0, right: 90, down: 180, left: 270 }[this.facing];
    this.swing.setAngle(base - 70);
    this.tweens.add({ targets: this.swing, angle: base + 70, duration: 150, onComplete: () => this.swing.setVisible(false) });
    for (const e of [...this.enemies]) {
      if (!e.sprite.active) continue;
      const b = e.sprite.body;
      if (Phaser.Geom.Intersects.RectangleToRectangle(rect, new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height))) this.hitEnemy(e);
    }
  }

  hitEnemy(e) {
    const dmg = attackPower(session.state);
    e.hp -= dmg;
    audio.sfx('hit');
    const spr = e.sprite;
    spr.setTint(0xff7070);
    this.time.delayedCall(110, () => spr.active && spr.clearTint());
    const a = Math.atan2(spr.y - this.player.y, spr.x - this.player.x);
    const kb = e.type === 'warlock' ? 60 : 140;
    spr.setVelocity(Math.cos(a) * kb, Math.sin(a) * kb);
    e.stunUntil = this.time.now + (e.type === 'warlock' ? 90 : 220);
    this.floatText(spr.x, spr.y - 10, `-${dmg}`, '#ffffff');
    if (e.type === 'warlock') session.ui.bossBar('Warlock Vexmoor', Math.max(0, e.hp / e.maxHp));
    if (e.hp <= 0) this.killEnemy(e);
  }

  killEnemy(e) {
    const st = session.state;
    audio.sfx('kill');
    const spr = e.sprite;
    this.enemies = this.enemies.filter((x) => x !== e);
    this.tweens.add({ targets: spr, alpha: 0, scale: spr.scale * 0.4, duration: 200, onComplete: () => spr.destroy() });
    spr.body.enable = false;
    recordKill(st, e.type);
    const [lo, hi] = e.def.gold;
    const gold = lo + Math.floor(Math.random() * (hi - lo + 1));
    st.gold += gold;
    this.floatText(spr.x, spr.y - 4, `+${gold}g`, '#ffd966');
    const levels = gainXp(st, e.def.xp);
    if (levels > 0) {
      audio.sfx('levelup');
      session.ui.toast(`Level ${st.level}! Hearts restored.`);
    } else audio.sfx('coin');
    if (e.type === 'warlock') this.win();
  }

  floatText(x, y, str, color) {
    const t = addText(this, x, y, str, { fontSize: '8px', color }).setOrigin(0.5).setDepth(9700);
    this.tweens.add({ targets: t, y: y - 14, alpha: 0, duration: 700, onComplete: () => t.destroy() });
  }

  win() {
    const st = session.state;
    session.modal = 'over';
    st.bossDefeated = true;
    st.ended = true;
    for (const o of this.orbs.getChildren()) o.destroy();
    session.ui.bossBar(null);
    this.cameras.main.flash(500, 255, 255, 255);
    audio.sfx('levelup');
    if (questStatus(st, 'warlock') === 'active') completeQuest(st, 'warlock');
    st.map = 'village'; st.x = null; st.y = null;
    saveGame(st);
    this.time.delayedCall(1800, () => {
      session.modal = null;
      this.scene.stop('UI');
      this.scene.start('Ending');
    });
  }

  // Walks the player through a map exit, saving the new location first.
  travel(to, spawn) {
    if (this.transitioning) return;
    this.transitioning = true;
    audio.sfx('door');
    const st = session.state;
    st.map = to; st.x = null; st.y = null;
    saveGame(st);
    this.cameras.main.fadeOut(220);
    this.time.delayedCall(230, () => this.scene.restart({ spawn }));
  }

  checkZones() {
    const p = new Phaser.Geom.Rectangle(this.player.body.x, this.player.body.y, this.player.body.width, this.player.body.height);
    const st = session.state;
    for (const z of this.zones) {
      if (!Phaser.Geom.Intersects.RectangleToRectangle(p, z.rect)) continue;
      if (z.kind === 'portal') return this.travel(z.to, z.spawn);
      const now = this.time.now;
      if (z.kind === 'gate') {
        if (questStatus(st, z.needs) === 'active' || st.ended) return this.travel(z.to, z.spawn);
        if (now > (this.gateMsg || 0)) {
          this.gateMsg = now + 2500;
          audio.sfx('nope');
          session.ui.toast('The gate is sealed. Elder Maren may know how to open it.');
          this.player.y += 6;
        }
      } else if (z.kind === 'lock') {
        if (st.hasKey || st.ended) return this.travel(z.to, z.spawn);
        if (now > (this.gateMsg || 0)) {
          this.gateMsg = now + 2500;
          audio.sfx('nope');
          session.ui.toast('The inner door is locked. A key must be somewhere in this keep.');
          this.player.y += 6;
        }
      }
    }
  }

  nearestInteractable() {
    let best = null, bd = 26;
    for (const n of this.npcs) {
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, n.sprite.x, n.sprite.y);
      if (d < bd) { bd = d; best = { type: 'npc', ref: n, x: n.sprite.x, y: n.sprite.y }; }
    }
    for (const s of this.signs) {
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, s.x, s.y);
      if (d < bd) { bd = d; best = { type: 'sign', ref: s, x: s.x, y: s.y }; }
    }
    return best;
  }

  interact(target) {
    const st = session.state;
    audio.sfx('blip');
    if (target.type === 'sign') { session.ui.say('Signpost', [target.ref.text]); return; }
    const script = talk(st, target.ref.id);
    session.ui.say(script.name, script.lines, () => {
      if (script.offer) {
        const q = QUESTS[script.offer];
        session.ui.choose(`Accept "${q.title}"?`, ['Accept', 'Not now'], (i) => {
          if (i === 0 && canAccept(st, script.offer) && acceptQuest(st, script.offer)) {
            audio.sfx('pickup');
            session.ui.toast(`Quest accepted: ${q.title}`);
            autosave();
          }
        });
      } else if (script.complete) {
        const r = completeQuest(st, script.complete);
        if (r) {
          audio.sfx(r.levels ? 'levelup' : 'coin');
          session.ui.toast(`Quest complete! +${r.gold} gold, +${r.xp} xp${r.levels ? ` Level ${st.level}!` : ''}`);
          autosave();
          if (script.complete === 'hammer') session.ui.say(NPCS.hob.name, ['Your sword is reforged. It hits harder now!']);
        }
      } else if (script.shop) {
        session.ui.shop();
      }
    });
  }

  update(time) {
    const frozen = session.modal || this.transitioning || this.dead;
    // Arcade physics keeps stepping on its own, so menus and cutscenes pause it.
    if (frozen) {
      if (!this.physics.world.isPaused) this.physics.world.pause();
      if (!this.dead) this.player.setVelocity(0, 0);
      this.animate(time, false);
      return;
    }
    if (this.physics.world.isPaused) this.physics.world.resume();

    if (controls.consume('pause')) { session.ui.pause(); return; }
    if (controls.consume('potion')) {
      const r = usePotion(session.state);
      if (r.ok) { audio.sfx('drink'); this.floatText(this.player.x, this.player.y - 12, '+3 hearts', '#7be07b'); autosave(); } else audio.sfx('nope');
    }

    let vx = 0, vy = 0;
    if (controls.held.left) vx -= 1;
    if (controls.held.right) vx += 1;
    if (controls.held.up) vy -= 1;
    if (controls.held.down) vy += 1;
    if (time >= this.stunUntil) {
      const len = Math.hypot(vx, vy) || 1;
      this.player.setVelocity((vx / len) * SPEED, (vy / len) * SPEED);
    }
    if (vx || vy) {
      if (Math.abs(vx) >= Math.abs(vy)) this.facing = vx < 0 ? 'left' : 'right'; else this.facing = vy < 0 ? 'up' : 'down';
    }
    this.player.setFlipX(this.facing === 'left');
    this.player.setAlpha(time < this.invulnUntil && Math.floor(time / 80) % 2 ? 0.4 : 1);
    this.animate(time, !!(vx || vy));

    if (controls.consume('attack')) this.attack();
    const target = this.nearestInteractable();
    if (target) {
      this.prompt.setVisible(true).setPosition(target.x, target.y - 14);
      if (controls.consume('talk')) this.interact(target);
    } else this.prompt.setVisible(false);

    this.checkZones();
    this.updateEnemies(time);
    this.player.setDepth(this.player.y);
    for (const n of this.npcs) n.sprite.setDepth(n.sprite.y);
    this.cameras.main.setRoundPixels(true);
    if (time > this.nextSave) { this.nextSave = time + 20000; autosave(); }
  }

  animate(time, moving) {
    const bounce = moving ? Math.abs(Math.sin(time * 0.016)) : 0;
    this.player.setScale(1 + bounce * 0.05, 1 - bounce * 0.07);
    for (const n of this.npcs) n.sprite.setScale(1, 1 + Math.sin(time * 0.004 + n.baseY) * 0.025);
  }

  updateEnemies(time) {
    const pl = this.player;
    for (const e of this.enemies) {
      const spr = e.sprite;
      if (!spr.active) continue;
      spr.setDepth(spr.y);
      const dx = pl.x - spr.x, dy = pl.y - spr.y;
      const dist = Math.hypot(dx, dy) || 1;
      spr.setFlipX(dx < 0);
      const bob = Math.abs(Math.sin(time * 0.012 + e.phase));
      spr.setScale((e.type === 'warlock' ? 1.6 : 1) * (1 + bob * 0.05), (e.type === 'warlock' ? 1.6 : 1) * (1 - bob * 0.08));
      if (time < e.stunUntil) continue;
      const aggro = e.type === 'bat' ? 110 : e.type === 'warlock' ? 400 : 90;
      let speed = e.def.speed;
      if (e.type === 'warlock') {
        const enraged = e.hp < e.maxHp / 2;
        speed *= enraged ? 1.5 : 1;
        const want = dist > 70 ? 1 : dist < 44 ? -1 : 0;
        spr.setVelocity((dx / dist) * speed * want, (dy / dist) * speed * want);
        if (time > e.nextShot) {
          e.nextShot = time + (enraged ? 1500 : 2400);
          for (const off of [-0.32, 0, 0.32]) {
            const a = Math.atan2(dy, dx) + off;
            const orb = this.orbs.create(spr.x, spr.y, 'orb');
            orb.setVelocity(Math.cos(a) * 80, Math.sin(a) * 80).setDepth(9400);
            this.time.delayedCall(3200, () => orb.active && orb.destroy());
          }
        }
        if (time > e.nextSummon) {
          e.nextSummon = time + 9000;
          const alive = this.enemies.filter((x) => x.type === 'bat').length;
          for (let i = 0; i < Math.min(2, 4 - alive); i++) this.addEnemy('bat', spr.x + (i ? 24 : -24), spr.y + 10);
        }
        continue;
      }
      if (dist < aggro) {
        let a = Math.atan2(dy, dx);
        if (e.type === 'bat') a += Math.sin(time * 0.008 + e.phase) * 0.9;
        spr.setVelocity(Math.cos(a) * speed, Math.sin(a) * speed);
      } else {
        if (time > e.wanderUntil) {
          e.wanderUntil = time + 900 + Math.random() * 1500;
          const a = Math.random() * Math.PI * 2;
          const still = Math.random() < 0.35;
          e.wx = still ? 0 : Math.cos(a) * speed * 0.5; e.wy = still ? 0 : Math.sin(a) * speed * 0.5;
        }
        spr.setVelocity(e.wx, e.wy);
      }
    }
  }

  // Read by the end-to-end bot: a snapshot of the tile grid and what stands where.
  snapshot() {
    const m = this.map;
    const grid = [];
    for (let y = 0; y < m.height; y++) {
      const row = [];
      for (let x = 0; x < m.width; x++) { const t = this.decorLayer.getTileAt(x, y); row.push(t && t.collides ? 1 : 0); }
      grid.push(row);
    }
    return {
      map: this.mapId, lastAttack: this.lastAttack, now: this.time.now, w: m.width, h: m.height, grid,
      player: { x: this.player.x, y: this.player.y, tx: Math.floor(this.player.x / 16), ty: Math.floor(this.player.y / 16), facing: this.facing },
      npcs: this.npcs.map((n) => ({ id: n.id, x: n.sprite.x, y: n.sprite.y })),
      enemies: this.enemies.map((e) => ({ type: e.type, x: e.sprite.x, y: e.sprite.y, hp: e.hp })),
      pickups: this.pickups.filter((p) => p.sprite.active).map((p) => ({ kind: p.kind, x: p.sprite.x, y: p.sprite.y })),
      zones: this.zones.map((z) => ({ kind: z.kind, to: z.to, x: z.rect.centerX, y: z.rect.centerY })),
    };
  }
}
