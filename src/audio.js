import { readMuted, writeMuted } from './session.js';

const MUSIC_VOLUME = 0.35;

// Thin wrapper so scenes never touch Phaser's sound manager directly and a
// missing or undecodable file never throws.
export const audio = {
  game: null,
  muted: readMuted(),
  current: null,
  currentKey: null,
  init(game) {
    this.game = game;
    game.sound.mute = this.muted;
    this.syncButton();
  },
  sfx(key) {
    const sm = this.game?.sound;
    if (!sm || this.muted || !this.game.cache.audio.exists(key)) return;
    sm.play(key, { volume: 0.7 });
  },
  music(key) {
    const sm = this.game?.sound;
    if (!sm || this.currentKey === key) return;
    this.current?.stop();
    this.current?.destroy();
    this.current = null;
    this.currentKey = key;
    if (!key || !this.game.cache.audio.exists('music-' + key)) return;
    this.current = sm.add('music-' + key, { loop: true, volume: MUSIC_VOLUME });
    this.current.play();
  },
  setMuted(m) {
    this.muted = m;
    writeMuted(m);
    if (this.game) this.game.sound.mute = m;
    this.syncButton();
  },
  toggle() { this.setMuted(!this.muted); return this.muted; },
  syncButton() {
    const b = document.getElementById('btn-mute');
    if (!b) return;
    b.textContent = this.muted ? 'Sound off' : 'Sound on';
    b.setAttribute('aria-pressed', String(this.muted));
  },
};
