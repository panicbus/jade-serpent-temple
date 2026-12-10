# Jade Serpent Temple

A third-person 3D escape from a Maya temple, made to play in a phone browser. You have a torch, three sealed chambers ahead of you, and no way back. One round takes about 15 minutes.

![Three moments from a playthrough: crossing the spike pit, bending sunlight with bronze mirrors, and reaching the jungle](docs/screenshots.jpg)

## The chambers

1. **The Serpent Gate.** A pressure plate holds the gate shut, and you are not heavy enough to work it. Push the carved block onto it, one straight shove at a time; a lever by the entrance resets the block. Then get through a corridor of dart traps that fire in a steady rhythm, with a click before each volley.
2. **Hall of the Calendar.** Cross a spike pit on stepping stones, two of which crumble shortly after you land on them. Each of three glyph pillars has a Maya number on its base. A dot counts one and a bar counts five. Find the stela with the same number on the side walls and turn the pillar to its glyph. One stela is a decoy, and the numbers and glyphs are shuffled every game.
3. **Mirror of the Sun.** Sunlight enters through a slit in the wall. Turn the bronze mirrors to bounce it onto the sun door; a mirror only reflects off its polished face, and two of the five are not needed. Behind the door is the jade idol. Taking it drops a boulder behind you, and the only way out is forward, over pits and fallen columns, into daylight.

## Controls

| | Phone | Computer |
|---|---|---|
| Move | Drag anywhere on the left side | WASD or arrow keys |
| Look | Drag on the right side | Drag with the mouse |
| Jump | Arrow button | Space |
| Use | Hand button (glows green when something is in reach) | E |
| Hint | **?** button | **?** button |
| Pause | **II** button | Esc |

The camera drifts back behind you while you run forward, so you can play one-thumbed through the corridors.

## Features

- Checkpoints at each chamber and trap. Dying costs a few seconds, not the run.
- A hint for every objective, written to nudge rather than solve.
- A timer, a death count, and your best escape time, saved in the browser.
- Torchlight that flickers, dust in the air, ambient drips, and sounds for stone, darts and the boulder.
- Nothing to download. Every texture is drawn in code when the page loads, and every sound is synthesized with WebAudio.

## Play it

Open `index.html` in a mobile or desktop browser. There is no build step. Three.js and the fonts load from CDNs, so it needs an internet connection.

To play on a phone, serve the folder from your computer and open it on the same network:

```
npx serve .
```

Any static host works too, including GitHub Pages.

## Development

```
npm install                       # also installs the pre-commit hook
npx playwright install chromium   # first time only
npm test
```

`npm test` runs `tests/smoke.mjs`, which plays a full round on a 390×844 phone viewport: it pushes the block onto the plate, dies to a dart and the spike pit, respawns, solves the pillars and the mirrors, takes the idol and wins the chase. It drives the game at a fixed 1/30 s step, so results don't depend on how fast the test browser renders.

The test uses a hook the game exposes on `window.__jst` to teleport the player and step the simulation. Anyone with the browser console can use it too, so remove it before a release where best times matter.

### Commit hooks

`npm install` sets up a Husky pre-commit hook that runs:

- **lint-staged:** `npm run check` on staged HTML, which syntax-checks the game's inline script, and `node --check` on staged JS. There is no TypeScript, so this stands in for a typecheck.
- **gitleaks** on staged changes. Install it first (`brew install gitleaks` on a Mac).

### Layout

```
index.html               the whole game: markup, styles and one inline script
tests/smoke.mjs          full-round Playwright test
scripts/check-inline.mjs syntax check used by the pre-commit hook
docs/screenshots.jpg     image for this README
```

Inside `index.html`, the script runs in this order: renderer setup, procedural textures, level building (each chamber has its own block), lights, the explorer model, audio, game state and hints, interactions, input, physics, the beam tracer for the mirror puzzle, the main update loop, and menus.

### Tuning

| Value | Where | Now |
|---|---|---|
| Run speed | `RUN` | 5.2 m/s |
| Jump strength and gravity | `JUMP`, `GRAV` | 6.7 m/s, 19 m/s² |
| Boulder top speed and acceleration | `boul.v=Math.min(...)` | 5.15 m/s, 3.4 m/s² |
| Delay before the boulder drops | `boul.t` in `wake()` | 0.55 s |
| Dart volley period | `per` | 1.86 s |
| Crumbling stone delay | `s.t>` | 0.75 s |
| Sunlight needed to open the door | `S.litT>` | 1.1 s |

The boulder is only slightly slower than you, so a player who never stops escapes with about 2 m to spare. Hesitating gets you caught.

## Known gaps

- Played through on an iPhone. Not yet tested on Android or on older phones.
- Three.js is pinned at 0.149. The game loads the single-file `three.min.js` build, which Three.js removed in release 160, so upgrading past 159 means switching to ES modules.

## Credits

Built on [Three.js](https://threejs.org) (MIT). Fonts are [Marcellus](https://fonts.google.com/specimen/Marcellus) and [Inter](https://fonts.google.com/specimen/Inter) from Google Fonts (SIL Open Font License). The glyphs are original drawings inspired by Maya day signs, not copies of real inscriptions.

No license has been chosen yet, so all rights are reserved for now.
