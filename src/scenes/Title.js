import Phaser from 'phaser';
import { audio } from '../audio.js';
import { controls } from '../controls.js';
import { hasSave } from '../game/save.js';
import { continueGame, startNewGame, autosave, session } from '../session.js';
import { addText, TEXT } from '../ui-kit.js';

export class Title extends Phaser.Scene {
  constructor() { super('Title'); }

  create() {
    session.ui = null;
    session.world = null;
    session.modal = null;
    controls.releaseAll();
    this.map = this.make.tilemap({ key: 'map-village' });
    const town = this.map.addTilesetImage('town', 'town', 16, 16, 0, 1);
    const dun = this.map.addTilesetImage('dungeon', 'dungeon', 16, 16, 0, 1);
    // Shift the layers instead of scrolling the camera so everything else stays in screen space.
    this.map.createLayer('ground', [town, dun], -6 * 16, -5 * 16);
    this.map.createLayer('decor', [town, dun], -6 * 16, -5 * 16);
    this.add.rectangle(0, 0, 320, 180, 0x14101f, 0.55).setOrigin(0);
    this.add.rectangle(160, 40, 220, 44, 0x14101f, 0.7).setStrokeStyle(1, 0x8b6f47);
    this.add.sprite(160, 94, 'chars', 112).setScale(2);
    addText(this, 160, 28, 'HOLLOWMERE', { fontSize: '24px', color: '#ffd966' }).setOrigin(0.5);
    addText(this, 160, 48, 'A small adventure of swords and slimes', { fontSize: '8px', color: '#e8dcc0' }).setOrigin(0.5);

    this.confirmOverwrite = false;
    this.items = [
      { id: 'new', label: 'New game' },
      { id: 'continue', label: 'Continue', disabled: !hasSave() },
      { id: 'credits', label: 'Credits' },
    ];
    this.index = this.items[1].disabled ? 0 : 1;
    this.texts = this.items.map((it, i) => {
      const t = addText(this, 160, 120 + i * 14, it.label, { fontSize: '10px' }).setOrigin(0.5);
      t.setInteractive({ useHandCursor: !it.disabled });
      t.on('pointerover', () => { if (!it.disabled) { this.index = i; this.refresh(); } });
      t.on('pointerdown', () => { if (!it.disabled) { this.index = i; this.choose(); } });
      return t;
    });
    this.hint = addText(this, 160, 168, 'Arrows/WASD: choose   Space/E: select', { fontSize: '8px', color: '#b9ad90' }).setOrigin(0.5);
    this.refresh();
    audio.music('title');
  }

  refresh() {
    this.items.forEach((it, i) => {
      const sel = i === this.index;
      let label = it.label;
      if (it.id === 'new' && this.confirmOverwrite) label = 'Erase save? Select again';
      this.texts[i].setText((sel ? '> ' : '  ') + label + (sel ? ' <' : '  '));
      this.texts[i].setColor(it.disabled ? '#6d6478' : sel ? '#ffd966' : '#f4ecd8');
    });
  }

  move(d) {
    let i = this.index;
    do { i = (i + d + this.items.length) % this.items.length; } while (this.items[i].disabled);
    this.index = i;
    this.confirmOverwrite = false;
    audio.sfx('click');
    this.refresh();
  }

  choose() {
    const it = this.items[this.index];
    if (it.disabled) return;
    audio.sfx('pickup');
    if (it.id === 'new') {
      if (hasSave() && !this.confirmOverwrite) { this.confirmOverwrite = true; this.refresh(); return; }
      startNewGame();
      autosave();
      this.go();
    } else if (it.id === 'continue') {
      if (continueGame()) this.go(true);
    } else {
      this.scene.start('Credits', { from: 'Title' });
    }
  }

  go(resume = false) {
    audio.music(null);
    this.cameras.main.fadeOut(250);
    this.time.delayedCall(260, () => {
      this.scene.start('World', { spawn: 'start', resume });
      this.scene.launch('UI');
    });
  }

  update() {
    if (controls.consume('navUp')) this.move(-1);
    if (controls.consume('navDown')) this.move(1);
    if (controls.consume('confirm')) this.choose();
    if (controls.consume('mute')) audio.toggle();
  }
}
