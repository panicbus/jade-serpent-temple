# Jade Serpent Temple

A third-person 3D adventure about a stopped sun, made to play in a phone browser. You escape a Maya temple with a jade idol, find out that taking it has stopped the day, and set out to put things right. There is a prologue and four temples of five levels each.

![Three moments from a playthrough: crossing the spike pit, bending sunlight with bronze mirrors, and reaching the jungle](docs/screenshots.jpg)

## The levels

The full plot is in [docs/story.md](docs/story.md). It gives away the ending.

### Prologue: Jade Serpent Temple

1. **The Serpent Gate.** A pressure plate holds the gate shut, and you are not heavy enough to work it. Push the carved block onto it, one straight shove at a time; a lever by the entrance resets the block. Then get through a corridor of dart traps that fire in a steady rhythm, with a click before each volley.
2. **Hall of the Calendar.** Cross a spike pit on stepping stones, two of which crumble shortly after you land on them. Each of three glyph pillars has a Maya number on its base. A dot counts one and a bar counts five. Find the stela with the same number on the side walls and turn the pillar to its glyph. One stela is a decoy, and the numbers and glyphs are shuffled every game.
3. **Mirror of the Sun.** Sunlight enters through a slit in the wall. Turn the bronze mirrors to bounce it onto the sun door; a mirror only reflects off its polished face, and two of the five are not needed. Behind the door is the jade idol. Taking it drops a boulder behind you, and the only way out is forward, over pits and fallen columns, into daylight.

### Temple 1: House of Rain

1. **The Drowned Stair.** Open the sluices to raise the water, and ride rafts across.
2. **Hall of the Rain Drums.** Read the stelae and strike four drums in number order. Every mistake lets in more water.
3. **The Broken Aqueduct.** Turn channel stones in the floor to carry water to the gate, then cross what is left of the aqueduct.
4. **The Sluice Keeper's Room.** Drain the room, find what the water was hiding, and flood it again.
5. **The Rain Stone.** Take the stone and climb faster than the water.

### Temple 2: House of Night

1. **The Unlit Hall.** Your torch burns down. Get from brazier to brazier and light all five.
2. **The Listening Floor.** Tap each stone to hear whether it is solid or hollow.
3. **The Star Room.** Turn three star rings with wheels that each move more than one, then get past darts and gaps.
4. **The Two Shadows.** Pale slabs and dark slabs take turns being solid. First you ring the bells, then they swap by themselves.
5. **The Night Stone.** The lights go out and the bats come. Follow the blue lights.

### Temple 3: House of Fire

1. **The Kiln Gate.** Carry a dying flame across lava to three kilns.
2. **The Swinging Hall.** Nine blades over a narrow causeway.
3. **The Counterweights.** Make the weights add up to the number on the scale.
4. **The Furnace Floor.** Tiles heat in waves. Walk behind the heat.
5. **The Fire Stone.** Climb out ahead of rising lava.

### Temple 4: House of Sky

1. **The Long Stair.** Climb through gusts that push from alternating sides.
2. **The Broken Bridge.** Ride what still moves, then bend sunlight onto a door.
3. **The Hall of Four Stones.** One lock from each of the other houses.
4. **The Voice at the Door.** Someone on the other side gives you clues to the pillars.
5. **The Count of Days.** Put the stones back in order.

## Saving

The game saves when you arrive at a temple and at the start of every level. From the pause menu you can restart the current temple with the time, deaths and journal pages you arrived with. From the title screen you can continue, start over from any temple you have reached, or erase the save. Saves live in the browser, so they don't move between devices.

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
- Pages of a lost explorer's journal to find, most levels have one.
- A running time and death count for each temple.
- Bloom on torches and light beams, and real sun shadows in the House of Sky. The game drops to simpler graphics by itself if frames run slow, and the pause menu has a manual setting.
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

`npm test` runs `tests/smoke.mjs`, in which a small bot plays every level on a 390×844 phone viewport. It solves every puzzle, makes every jump, dies on purpose to check respawning, and tests saving, continuing and restarting. It drives the game at a fixed 1/30 s step, so results don't depend on how fast the test browser renders. The suite runs in four parts side by side; `PART=rain`, `night`, `fire` or `sky` runs one. Run it with `SHOTS=some/folder` to save screenshots as it goes.

The test uses a hook the game exposes on `window.__jst` to teleport the player and step the simulation. Anyone with the browser console can use it too, so remove it before a release where best times matter.

### Commit hooks

`npm install` sets up a Husky pre-commit hook that runs:

- **lint-staged:** `npm run check` on staged HTML, which syntax-checks the game's inline scripts, and `node --check` on staged JS. There is no TypeScript, so this stands in for a typecheck.
- **gitleaks** on staged changes. Install it first (`brew install gitleaks` on a Mac).

### Layout

```
index.html               the whole game: markup, styles and one inline module
tests/smoke.mjs          full-game Playwright test
scripts/check-inline.mjs syntax check used by the pre-commit hook
docs/story.md            the plot and level plan for all four temples
docs/screenshots.jpg     image for this README
```

Inside `index.html`, the script runs in this order: renderer, procedural textures, world building helpers, puzzle and trap kits, lights, the explorer model, audio, state and saving, input, physics, level loading, the main update loop, story text and levels, and menus.

### Adding a level

A level is one function that calls the kits (`hall`, `passage`, `stone`, `mover`, `raft`, `water`, `wheel`, `drums`, `channels`, `calendar`, `mirrorRoom`, `blockAndPlate`, `dartRow`, `torchBurn`, `brazier`, `listenFloor`, `starRings`, `phases`, `chaser`, `blade`, `scales`, `furnace`, `wind`, `clueLock` and so on), sets `L.exit`, and returns the starting position. Add it to `levels` on its temple in `TEMPLES`. Everything a level creates is freed when the next one loads, so only one is in memory at a time.

### Tuning

| Value | Where | Now |
|---|---|---|
| Run speed | `RUN` | 5.2 m/s |
| Jump strength and gravity | `JUMP`, `GRAV` | 6.7 m/s, 19 m/s² |
| Boulder top speed and acceleration | `B.v=Math.min(...)` in `prologue()` | 5.15 m/s, 3.4 m/s² |
| Dart volley period | `per` in `dartRow()` | 1.86 s |
| Crumbling stone delay | `t>1` in `stone()` | 1 s |
| Depth that drowns you | `dp>1.2` in `water()` | 1.2 m |
| How long the torch lasts | `torchBurn()` in `night1()` and `fire1()` | 12 s, 11 s |
| Lava speed in The Fire Stone | `lava(...)` in `fire5()` | 0.55 m/s |
| Bat speed | `chaser(...)` in `night5()` | 3.2 m/s |
| Flood speed in The Rain Stone | `water(...)` in `rain5()` | 0.36 m/s |

The boulder is only slightly slower than you, so a player who never stops escapes with about 2 m to spare. Hesitating gets you caught.

## Known gaps

- The prologue and part of the House of Rain have been played by hand on a phone. The Houses of Night, Fire and Sky have only been played by the test bot so far.
- Not yet tested on Android or on older phones.

## Credits

Built on [Three.js](https://threejs.org) (MIT). Fonts are [Marcellus](https://fonts.google.com/specimen/Marcellus) and [Inter](https://fonts.google.com/specimen/Inter) from Google Fonts (SIL Open Font License). The glyphs are original drawings inspired by Maya day signs, not copies of real inscriptions.

No license has been chosen yet, so all rights are reserved for now.
