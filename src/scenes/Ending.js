import Phaser from 'phaser';
import { audio } from '../audio.js';
import { controls } from '../controls.js';
import { addText } from '../ui-kit.js';

const PAGES = [
  'The Warlock Vexmoor falls, and his dark spell breaks with a sound like a thousand bells.',
  'Across Whisperwood the slimes melt into dew, and the bats sleep. The air is still and kind again.',
  'In Hollowmere, Elder Maren lights the lanterns. Hob strikes the anvil. Wren hangs a new sign.',
  'And you, hero of the hollow, are welcome at every table in the village.',
  'THE END',
];

export class Ending extends Phaser.Scene {
  constructor() { super('Ending'); }

  create() {
    this.page = 0;
    this.add.rectangle(0, 0, 320, 180, 0x14101f).setOrigin(0);
    this.add.sprite(160, 56, 'chars', 112).setScale(3);
    this.text = addText(this, 160, 104, '', { fontSize: '10px', wordWrap: { width: 270 }, align: 'center' }).setOrigin(0.5, 0);
    addText(this, 160, 168, 'Space or E to continue', { fontSize: '8px', color: '#b9ad90' }).setOrigin(0.5);
    this.show();
    this.input.on('pointerdown', () => this.next());
    audio.music('title');
  }

  show() { this.text.setText(PAGES[this.page]); }

  next() {
    audio.sfx('click');
    this.page += 1;
    if (this.page >= PAGES.length) this.scene.start('Credits', { from: 'Ending' });
    else this.show();
  }

  update() {
    if (controls.consume('confirm')) this.next();
    if (controls.consume('mute')) audio.toggle();
  }
}
