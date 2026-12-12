import Phaser from 'phaser';
import { audio } from '../audio.js';
import { controls } from '../controls.js';
import { questLog } from '../game/dialogue.js';
import { MAX_LEVEL, SHOP_ITEMS, XP_FOR_LEVEL, buyItem, maxHp, questProgress, QUESTS, activeQuests } from '../game/rules.js';
import { autosave, session } from '../session.js';
import { addText, panel } from '../ui-kit.js';

const CHAR_MS = 22;

export class UI extends Phaser.Scene {
  constructor() { super({ key: 'UI', active: false }); }

  create() {
    session.ui = this;
    this.hudSig = '';
    this.hud = this.add.container(0, 0).setDepth(10);
    this.layer = null; // current modal widgets
    this.modalState = null;
    this.toastText = addText(this, 160, 22, '', { fontSize: '8px', color: '#ffd966', backgroundColor: '#14101fcc', padding: { x: 4, y: 2 }, wordWrap: { width: 280 }, align: 'center' })
      .setOrigin(0.5, 0).setDepth(50).setVisible(false);
    this.toastUntil = 0;
    this.boss = null;
    this.events.on('shutdown', () => { if (session.ui === this) session.ui = null; session.modal = null; });
    document.getElementById('btn-pause').onclick = () => { if (!session.modal) this.pause(); else if (session.modal === 'pause') this.closeModal(); };
    this.drawHud();
  }

  // ---- HUD -------------------------------------------------------------
  drawHud() {
    const st = session.state;
    const quest = activeQuests(st)[0];
    const sig = [st.hp, st.level, st.xp, st.gold, st.potions, st.shield, quest, quest ? JSON.stringify(questProgress(st, quest).parts) : '', st.hasKey].join('|');
    if (sig === this.hudSig) return;
    this.hudSig = sig;
    this.hud.removeAll(true);
    this.hud.add(this.add.rectangle(0, 0, 86, 36, 0x14101f, 0.7).setOrigin(0));
    const cap = maxHp(st.level);
    for (let i = 0; i < cap / 2; i++) {
      const left = st.hp - i * 2;
      this.hud.add(this.add.image(5 + i * 9, 6, left >= 2 ? 'heart-full' : left === 1 ? 'heart-half' : 'heart-empty').setOrigin(0, 0));
    }
    this.hud.add(this.add.sprite(5, 16, 'items', 93).setOrigin(0, 0).setScale(0.5));
    this.hud.add(addText(this, 15, 17, String(st.gold), { color: '#ffd966' }));
    const next = st.level >= MAX_LEVEL ? 'MAX' : `${st.xp}/${XP_FOR_LEVEL[st.level + 1]}`;
    this.hud.add(addText(this, 5, 27, `Lv ${st.level}  XP ${next}`, { color: '#9fd3ff' }));
    let x = 62;
    if (st.potions > 0) {
      this.hud.add(this.add.sprite(x, 15, 'chars', 115).setOrigin(0, 0).setScale(0.5));
      this.hud.add(addText(this, x + 9, 17, 'x' + st.potions, { color: '#ff9a9a' })); x += 28;
    }
    if (st.shield) this.hud.add(this.add.sprite(x, 15, 'chars', 101).setOrigin(0, 0).setScale(0.5));
    if (st.hasKey) this.hud.add(this.add.sprite(x + 12, 15, 'items', 117).setOrigin(0, 0).setScale(0.5));
    if (quest) {
      const parts = questProgress(st, quest).parts.map(([n, have, need]) => `${n} ${have}/${need}`).join(', ');
      const t = addText(this, 316, 38, `${QUESTS[quest].title}\n${parts}`, { color: '#e8dcc0', align: 'right', backgroundColor: '#14101f99', padding: { x: 2, y: 1 } }).setOrigin(1, 0);
      this.hud.add(t);
    }
  }

  toast(text, ms = 2600) {
    this.toastText.setText(text).setVisible(true);
    this.toastUntil = this.time.now + ms;
  }

  bossBar(name, frac) {
    if (this.boss) { this.boss.destroy(true); this.boss = null; }
    if (!name) return;
    const c = this.add.container(0, 0).setDepth(20);
    c.add(this.add.rectangle(160, 168, 142, 8, 0x14101f).setStrokeStyle(1, 0x8b6f47));
    c.add(this.add.rectangle(90, 168, 140 * frac, 6, 0xb44bd6).setOrigin(0, 0.5));
    c.add(addText(this, 160, 160, name, { fontSize: '8px', color: '#f3c6ff' }).setOrigin(0.5, 1));
    this.boss = c;
  }

  // ---- modal helpers ---------------------------------------------------
  openModal(kind) {
    this.clearLayer();
    session.modal = kind;
    this.layer = this.add.container(0, 0).setDepth(30);
    controls.releaseAll();
  }

  clearLayer() {
    if (this.layer) { this.layer.destroy(true); this.layer = null; }
  }

  closeModal() {
    // Phaser updates the UI scene before the world, so the press that closed
    // this modal must not also reach the world this frame (Esc would reopen
    // the pause menu, Space would swing the sword).
    controls.endFrame();
    this.clearLayer();
    this.modalState = null;
    session.modal = null;
  }

  // ---- dialogue --------------------------------------------------------
  say(name, lines, onDone) {
    this.openModal('dialogue');
    const l = this.layer;
    l.add(panel(this, 6, 118, 308, 58));
    l.add(addText(this, 12, 122, name, { color: '#ffd966', fontSize: '8px' }));
    this.dlgText = addText(this, 12, 134, '', { wordWrap: { width: 292 }, lineSpacing: 2 });
    l.add(this.dlgText);
    this.dlgMore = addText(this, 304, 168, '>', { color: '#ffd966' }).setOrigin(1, 1);
    l.add(this.dlgMore);
    this.modalState = { type: 'dialogue', lines, i: 0, shown: 0, last: 0, onDone };
    const hit = this.add.zone(160, 90, 320, 180).setInteractive();
    hit.on('pointerdown', () => this.advanceDialogue());
    l.add(hit);
  }

  advanceDialogue() {
    const s = this.modalState;
    if (!s || s.type !== 'dialogue') return;
    const line = s.lines[s.i];
    if (s.shown < line.length) { s.shown = line.length; return; }
    audio.sfx('blip');
    s.i += 1;
    if (s.i >= s.lines.length) { const cb = s.onDone; this.closeModal(); cb?.(); return; }
    s.shown = 0;
  }

  // ---- list menus (choice, shop, pause) ---------------------------------
  menu(kind, x, y, w, rows, opts = {}) {
    this.openModal(kind);
    const l = this.layer;
    const h = opts.height ?? 14 + rows.length * 12 + (opts.header ? 14 : 0);
    l.add(panel(this, x, y, w, h));
    let ty = y + 6;
    if (opts.header) { l.add(addText(this, x + 8, ty, opts.header, { color: '#ffd966', wordWrap: { width: w - 16 } })); ty += 14; }
    const texts = rows.map((r, i) => {
      const t = addText(this, x + 8, ty + i * 12, '', {});
      t.setInteractive();
      t.on('pointerover', () => { this.modalState.index = i; this.paintMenu(); });
      t.on('pointerdown', () => { this.modalState.index = i; this.paintMenu(); this.selectRow(); });
      l.add(t);
      return t;
    });
    this.modalState = { type: 'menu', rows, texts, index: 0, cancelIndex: opts.cancelIndex, w, onCancel: opts.onCancel, footer: opts.footer ? addText(this, x + 8, y + h - 12, '', { color: '#b9ad90' }) : null };
    if (this.modalState.footer) l.add(this.modalState.footer);
    this.paintMenu();
  }

  paintMenu() {
    const s = this.modalState;
    s.rows.forEach((r, i) => {
      const label = typeof r.label === 'function' ? r.label() : r.label;
      s.texts[i].setText((i === s.index ? '> ' : '  ') + label);
      s.texts[i].setColor(r.disabled?.() ? '#6d6478' : i === s.index ? '#ffd966' : '#f4ecd8');
    });
    const r = s.rows[s.index];
    if (s.footer) s.footer.setText(r?.note ? (typeof r.note === 'function' ? r.note() : r.note) : '');
  }

  selectRow() {
    const s = this.modalState;
    const r = s.rows[s.index];
    if (!r) return;
    if (r.disabled?.()) { audio.sfx('nope'); return; }
    audio.sfx('click');
    r.select();
  }

  choose(prompt, options, cb) {
    this.menu('dialogue', 6, 100, 308, options.map((label, i) => ({ label, select: () => { this.closeModal(); cb(i); } })), { header: prompt, cancelIndex: options.length - 1, onCancel: () => { this.closeModal(); cb(options.length - 1); } });
  }

  shop() {
    const st = session.state;
    const note = (id) => SHOP_ITEMS[id].blurb;
    const rows = Object.values(SHOP_ITEMS).map((it) => ({
      label: () => `${it.name}  ${it.price}g${it.id === 'shield' && st.shield ? '  (owned)' : ''}`,
      note: () => note(it.id),
      select: () => {
        const r = buyItem(st, it.id);
        if (r.ok) { audio.sfx('coin'); autosave(); this.hudSig = ''; this.paintMenu(); this.shopMsg('Thank you!'); }
        else this.shopMsg(r.reason === 'gold' ? 'Not enough gold.' : r.reason === 'owned' ? 'You already own one.' : 'Your bag is full.');
      },
    }));
    rows.push({ label: 'Leave', select: () => this.closeModal() });
    this.menu('shop', 40, 40, 240, rows, { header: 'Wren\'s Wares', cancelIndex: rows.length - 1, onCancel: () => this.closeModal(), footer: true, height: 84 });
    this.goldText = addText(this, 272, 46, '', { color: '#ffd966' }).setOrigin(1, 0);
    this.layer.add(this.goldText);
    this.shopMsg('');
  }

  shopMsg(m) {
    this.goldText.setText(`${session.state.gold}g`);
    if (m) this.toast(m, 1200);
  }

  pause() {
    const rows = [
      { label: 'Resume', select: () => this.closeModal() },
      { label: 'Quest log', select: () => this.openLog() },
      { label: () => `Sound: ${audio.muted ? 'off' : 'on'}`, select: () => { audio.toggle(); this.paintMenu(); } },
      { label: 'Save and quit to title', select: () => { autosave(); this.closeModal(); this.scene.stop('World'); this.scene.stop('UI'); this.scene.start('Title'); } },
    ];
    autosave();
    this.menu('pause', 90, 40, 140, rows, { header: 'Paused', cancelIndex: 0, onCancel: () => this.closeModal() });
  }

  openLog() {
    this.toastText.setVisible(false);
    this.toastUntil = 0;
    this.openModal('log');
    const l = this.layer;
    l.add(panel(this, 16, 14, 288, 152));
    l.add(addText(this, 24, 19, 'Quest log', { color: '#ffd966', fontSize: '10px' }));
    let y = 34;
    const entries = questLog(session.state);
    if (!entries.length) l.add(addText(this, 24, y, 'No quests yet. Talk to the villagers.'));
    for (const q of entries) {
      const done = q.status === 'done';
      l.add(addText(this, 24, y, `${done ? '[x]' : '[ ]'} ${q.title}`, { color: done ? '#7be07b' : '#f4ecd8' }));
      y += 11;
      const t = addText(this, 34, y, done ? 'Complete' : q.goal + (q.progress.length ? '  (' + q.progress.map(([n, have, need]) => `${n} ${have}/${need}`).join(', ') + ')' : ''), { color: '#b9ad90', wordWrap: { width: 262 } });
      l.add(t);
      y += t.height + 6;
    }
    l.add(addText(this, 160, 156, 'Space, E or Esc to close', { color: '#b9ad90' }).setOrigin(0.5, 0));
    this.modalState = { type: 'log' };
    const hit = this.add.zone(160, 90, 320, 180).setInteractive();
    hit.on('pointerdown', () => this.pause());
    l.add(hit);
  }

  gameOver(lost, cb) {
    this.openModal('over');
    const l = this.layer;
    l.add(this.add.rectangle(0, 0, 320, 180, 0x14101f, 0.8).setOrigin(0));
    l.add(addText(this, 160, 66, 'You have fallen', { fontSize: '16px', color: '#e0373e' }).setOrigin(0.5));
    l.add(addText(this, 160, 90, lost > 0 ? `You wake in Hollowmere, ${lost} gold lighter.` : 'You wake in Hollowmere.', { fontSize: '8px' }).setOrigin(0.5));
    l.add(addText(this, 160, 110, 'Space or E to continue', { color: '#b9ad90' }).setOrigin(0.5));
    this.modalState = { type: 'over', cb };
    const hit = this.add.zone(160, 90, 320, 180).setInteractive();
    hit.on('pointerdown', () => this.finishOver());
    l.add(hit);
  }

  finishOver() {
    const cb = this.modalState?.cb;
    this.closeModal();
    cb?.();
  }

  // ---- frame -------------------------------------------------------------
  update(time, delta) {
    this.drawHud();
    if (this.toastUntil && time > this.toastUntil) { this.toastText.setVisible(false); this.toastUntil = 0; }
    if (controls.consume('mute')) audio.toggle();
    const s = this.modalState;
    if (!s) return;
    if (s.type === 'dialogue') {
      const line = s.lines[s.i] ?? '';
      s.last += delta;
      while (s.last > CHAR_MS && s.shown < line.length) { s.shown += 1; s.last -= CHAR_MS; }
      if (s.shown >= line.length) s.last = 0;
      this.dlgText.setText(line.slice(0, s.shown));
      this.dlgMore.setVisible(s.shown >= line.length && Math.floor(time / 400) % 2 === 0);
      if (controls.consume('confirm')) this.advanceDialogue();
      if (controls.consume('cancel')) { s.shown = line.length; }
    } else if (s.type === 'menu') {
      const n = s.rows.length;
      if (controls.consume('navUp')) { s.index = (s.index + n - 1) % n; audio.sfx('click'); this.paintMenu(); }
      if (controls.consume('navDown')) { s.index = (s.index + 1) % n; audio.sfx('click'); this.paintMenu(); }
      if (controls.consume('confirm')) this.selectRow();
      else if (controls.consume('cancel') || (session.modal === 'pause' && controls.consume('pause'))) s.onCancel?.();
    } else if (s.type === 'log') {
      if (controls.consume('confirm') || controls.consume('cancel') || controls.consume('pause')) this.pause();
    } else if (s.type === 'over') {
      if (controls.consume('confirm')) this.finishOver();
    }
  }
}
