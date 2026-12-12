import Phaser from 'phaser';
import { Boot } from './scenes/Boot.js';
import { Title } from './scenes/Title.js';
import { World } from './scenes/World.js';
import { UI } from './scenes/UI.js';
import { Ending } from './scenes/Ending.js';
import { Credits } from './scenes/Credits.js';
import { controls, installKeyboard, installTouchButtons, wantsTouchControls } from './controls.js';
import { audio } from './audio.js';
import { session } from './session.js';

installKeyboard();
installTouchButtons();
if (wantsTouchControls()) document.getElementById('touch').hidden = false;
// A first touch on a device that did not report a coarse pointer still reveals the buttons.
window.addEventListener('touchstart', () => { document.getElementById('touch').hidden = false; }, { once: true, passive: true });
document.getElementById('btn-mute').addEventListener('click', () => audio.toggle());

async function start() {
  try {
    const font = new FontFace('Mini Square', 'url(assets/fonts/mini-square.ttf)');
    document.fonts.add(await font.load());
  } catch { /* fall back to the monospace stack */ }
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: 320,
    height: 180,
    backgroundColor: '#0e0b16',
    pixelArt: true,
    roundPixels: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    physics: { default: 'arcade', arcade: { gravity: { y: 0 } } },
    scene: [Boot, Title, World, UI, Ending, Credits],
  });
  game.events.on(Phaser.Core.Events.POST_STEP, () => controls.endFrame());
  // Handle for the automated browser checks: they read state through it, and the touch check places the hero beside a villager.
  window.__hollowmere = {
    game,
    state: () => session.state,
    scenes: () => game.scene.getScenes(true).map((s) => s.scene.key),
    world: () => session.world?.snapshot() ?? null,
    ui: () => ({ modal: session.modal, type: session.ui?.modalState?.type ?? null }),
  };
}
start();
