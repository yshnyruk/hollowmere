import Phaser from 'phaser';
import { CREDITS } from '../credits.js';
import { audio } from '../audio.js';
import { controls } from '../controls.js';
import { addText } from '../ui-kit.js';

export class Credits extends Phaser.Scene {
  constructor() { super('Credits'); }

  init(data) { this.from = data?.from || 'Title'; }

  create() {
    this.add.rectangle(0, 0, 320, 180, 0x14101f).setOrigin(0);
    this.scrolling = this.add.container(0, 0);
    let y = 12;
    const title = addText(this, 160, y, 'Credits', { fontSize: '16px', color: '#ffd966' }).setOrigin(0.5, 0);
    this.scrolling.add(title);
    y += 26;
    for (const sec of CREDITS) {
      this.scrolling.add(addText(this, 160, y, sec.heading, { fontSize: '10px', color: '#ffd966' }).setOrigin(0.5, 0));
      y += 14;
      for (const line of sec.lines) {
        const t = addText(this, 160, y, line, { fontSize: '8px', wordWrap: { width: 290 }, align: 'center' }).setOrigin(0.5, 0);
        this.scrolling.add(t);
        y += t.height + 4;
      }
      y += 10;
    }
    this.contentHeight = y;
    this.offset = 0;
    this.add.rectangle(0, 164, 320, 16, 0x14101f, 0.95).setOrigin(0);
    addText(this, 160, 170, this.from === 'Ending' ? 'Space or E: back to title' : 'Space, E or Esc: back', { fontSize: '8px', color: '#b9ad90' }).setOrigin(0.5);
    this.input.on('pointerdown', () => this.leave());
    audio.music('title');
  }

  leave() {
    audio.sfx('click');
    this.scene.start('Title');
  }

  update(_, dt) {
    const max = Math.max(0, this.contentHeight - 156);
    if (controls.held.down) this.offset += dt * 0.06;
    else if (controls.held.up) this.offset -= dt * 0.06;
    else this.offset += dt * 0.012;
    this.offset = Phaser.Math.Clamp(this.offset, 0, max);
    this.scrolling.y = -this.offset;
    if (controls.consume('confirm') || controls.consume('cancel')) this.leave();
    if (controls.consume('mute')) audio.toggle();
  }
}
