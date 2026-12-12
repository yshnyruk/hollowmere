// Single source for the credits screen. CREDITS.md lists the same entries and
// scripts/check-credits.mjs (run by npm test and npm run check:credits) fails
// when a shipped music file or a key credit (Kenney, RandomMind, CC0) is missing.
export const CREDITS = [
  { heading: 'Art', lines: [
    'Tiny Town and Tiny Dungeon by Kenney (kenney.nl) - CC0',
  ] },
  { heading: 'Sound effects and font', lines: [
    'RPG Audio, Impact Sounds and Interface Sounds by Kenney - CC0',
    'Kenney Mini Square font by Kenney - CC0',
  ] },
  { heading: 'Music', lines: [
    '"Medieval: Market Day" by RandomMind - CC0 (village)',
    '"Medieval: Exploration" by RandomMind - CC0 (Whisperwood)',
    '"Medieval: Battle" by RandomMind - CC0 (Ashen Keep)',
    '"Medieval: Rejoicing" by RandomMind - CC0 (title and ending)',
    'All music from opengameart.org',
  ] },
  { heading: 'Made with', lines: [
    'Phaser 4 (MIT), Vite (MIT)',
    'Thank you for playing Hollowmere.',
  ] },
];

export const MUSIC_TRACKS = { village: 'Market Day', woods: 'Exploration', keep: 'Battle', title: 'Rejoicing' };
