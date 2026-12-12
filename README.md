# Hollowmere

A short top-down pixel-art medieval RPG that runs in a browser, about 15 to 20 minutes from title screen to ending.
Walk the village of Hollowmere, clear Whisperwood of slimes, bats and spiders, return Hob's lost hammer, and face the Warlock of Ashen Keep.

**Play online:** https://yshnyruk.github.io/hollowmere/

## Play

Build it and open the `dist` folder from any static file host (or `npm run preview`). It needs no server-side code and every path is relative, so it also works from a sub-path.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | Arrow keys or WASD | On-screen d-pad |
| Attack | Space | Hit button |
| Talk, confirm | E (Space also confirms) | E button |
| Drink a potion | Q | Potion button |
| Pause, quest log | Esc | II button (top right) |
| Mute | M | Sound button (top right) |

The game saves automatically (in the browser's local storage). Choose Continue on the title screen to resume. If you fall in battle you wake in the village and lose a quarter of your gold.

## Develop

```
npm install
npm run dev          # local dev server
npm run build        # static build into dist/
npm test             # rules, saves, dialogue, maps, credits
npm run check:size   # dist must stay under 3 MB
npm run test:e2e     # headless browser: title to first quest, save, credits, mute (build first)
npm run test:e2e -- --touch   # phone-sized viewport with on-screen buttons
npm run test:e2e -- --full    # a keyboard bot plays title to ending (several minutes)
```

The browser checks use Playwright's Chromium (`npx playwright-core install chromium-headless-shell`). Chromium builds without AAC support play no sound; the game keeps running silently.

Maps are Tiled JSON in `public/maps`. They are generated from `scripts/build-maps.mjs` (`node scripts/build-maps.mjs`) and can also be opened and edited in Tiled.

## Credits

See [CREDITS.md](CREDITS.md): art and sound by Kenney (CC0), music by RandomMind via OpenGameArt (CC0).
