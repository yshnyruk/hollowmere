import Phaser from 'phaser';
import { audio } from '../audio.js';

const SFX = ['swing', 'hit', 'hurt', 'kill', 'coin', 'pickup', 'click', 'blip', 'door', 'levelup', 'nope', 'drink', 'lose'];
const MUSIC = ['title', 'village', 'woods', 'keep'];
const MAPS = ['village', 'woods', 'keep1', 'keep2', 'keep3'];

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    const bar = this.add.rectangle(160, 96, 0, 6, 0xffd966).setOrigin(0, 0.5).setX(80);
    this.add.rectangle(80, 96, 160, 8).setOrigin(0, 0.5).setStrokeStyle(1, 0x8b6f47);
    this.load.on('progress', (p) => { bar.width = 160 * p; });
    this.load.setPath('assets/');
    this.load.image('town', 'img/town.png');
    this.load.image('dungeon', 'img/dungeon.png');
    this.load.spritesheet('chars', 'img/dungeon.png', { frameWidth: 16, frameHeight: 16, spacing: 1 });
    this.load.spritesheet('items', 'img/town.png', { frameWidth: 16, frameHeight: 16, spacing: 1 });
    for (const s of SFX) this.load.audio(s, `sfx/${s}.m4a`);
    for (const m of MUSIC) this.load.audio('music-' + m, `music/${m}.m4a`);
    this.load.setPath('maps/');
    for (const m of MAPS) this.load.tilemapTiledJSON('map-' + m, `${m}.json`);
    // A track that fails to decode (for example AAC missing in a stripped-down
    // browser) must not stop the game: audio.sfx/music check the cache first.
    this.load.on('loaderror', (file) => console.warn('asset failed:', file.key));
  }

  create() {
    this.makeTextures();
    audio.init(this.game);
    this.scene.start('Title');
  }

  makeTextures() {
    const bitmap = (key, rows, palette) => {
      const h = rows.length, w = rows[0].length;
      const tex = this.textures.createCanvas(key, w, h);
      const ctx = tex.getContext();
      rows.forEach((row, y) => [...row].forEach((c, x) => { if (palette[c]) { ctx.fillStyle = palette[c]; ctx.fillRect(x, y, 1, 1); } }));
      tex.refresh();
    };
    const heart = [
      '.XX.XX.',
      'XRRXRRX',
      'XRRRRRX',
      'XRRRRRX',
      '.XRRRX.',
      '..XRX..',
      '...X...',
    ];
    bitmap('heart-full', heart, { X: '#2b1a24', R: '#e0373e' });
    bitmap('heart-half', heart.map((r) => [...r].map((c, i) => (c === 'R' && i > 3 ? 'E' : c)).join('')), { X: '#2b1a24', R: '#e0373e', E: '#5a3a46' });
    bitmap('heart-empty', heart, { X: '#2b1a24', R: '#5a3a46' });
    bitmap('orb', ['.PP.', 'PWWP', 'PWWP', '.PP.'], { P: '#b44bd6', W: '#f3c6ff' });
    bitmap('spark', ['W'], { W: '#ffffff' });
  }
}
