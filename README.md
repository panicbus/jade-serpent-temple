# Jade Serpent Temple

A third-person 3D escape from a Maya temple, made to play in a phone browser. One round is three chambers and takes about 15 minutes.

1. **The Serpent Gate.** Push a carved block onto a pressure plate, then time your run through a corridor of dart traps.
2. **Hall of the Calendar.** Cross a spike pit on crumbling stones, then turn three glyph pillars to match the stelae, using Maya numerals (a dot is 1, a bar is 5). Shuffled every game.
3. **Mirror of the Sun.** Turn bronze mirrors to bounce sunlight onto the sun door, take the jade idol, and outrun the boulder.

## Play

Open `index.html` in a browser, or use the published artifact link. Touch: drag on the left to run, drag on the right to look, buttons to jump and use. Computer: WASD or arrows, mouse drag, Space, E.

## How it's built

- One file, `index.html`. Three.js 0.149 loads from the jsDelivr CDN.
- No asset files. Textures are drawn on canvases at load time, and sounds are synthesized with WebAudio.
- `window.__jst` is a test hook that teleports the player and steps the game at a fixed rate. Remove it before a wide release if cheating matters.

## Test

```
npm install
npx playwright install chromium   # first time only
npm test
```

`tests/smoke.mjs` plays a full round on a 390×844 phone viewport: block and gate, dart and spike deaths, respawn, pillars, mirrors, idol, chase and win.

## Commit hooks

`npm install` sets up a Husky pre-commit hook that runs:

- lint-staged: `npm run check` on staged HTML (syntax-checks the game's inline script) and `node --check` on staged JS. There is no TypeScript, so this stands in for a typecheck.
- gitleaks on staged changes. Install it first (`brew install gitleaks` on a Mac).
