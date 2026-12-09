// Full-round smoke test on a phone viewport. Run: npm test
// Drives the game's own logic with fixed 1/30 s steps through the window.__jst test hook,
// so results don't depend on how fast the headless browser renders.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const three = readFileSync(path.join(root, 'node_modules/three/build/three.min.js'));

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route('**/three.min.js', r => r.fulfill({ body: three, contentType: 'application/javascript' }));
await page.route('**fonts.g**', r => r.abort());
await page.goto('file://' + path.join(root, 'index.html'));
await page.waitForFunction(() => window.__jst);
await page.click('#startB');

const r = await page.evaluate(() => {
  const g = window.__jst, o = {};
  const run = (n, k) => { g.keys[k] = true; g.step(n); g.keys[k] = false; };
  // Chamber 1: push the block onto the plate
  g.tp(-4.3, -7); g.setYaw(-Math.PI / 2); g.step(2); run(130, 'KeyW');
  g.tp(g.block.position.x, -5.4); g.setYaw(0); g.step(2); run(130, 'KeyW');
  o.gate1 = g.S.gate1;
  // Darts kill, then respawn at the corridor checkpoint
  g.tp(0, -26.5); g.step(70); o.dartDeath = g.S.deaths === 1; g.step(60); o.respawnZ = g.P.z;
  // Chamber 2: spike pit kills; pillars solved through the Use action
  g.tp(0, -41); g.step(40); o.pitDeath = g.S.deaths === 2; g.step(60);
  for (const p of g.pillars) { g.tp(p.x, p.z + 1.3); g.step(2); const n = (p.want - p.k + 4) % 4; for (let i = 0; i < n; i++) { g.doAct(); g.step(45); } }
  g.step(10); o.pillars = g.S.g2;
  // Chamber 3: mirrors (A x2, B x3, C x3), then the idol and the chase
  g.tp(0, -46); g.step(80); g.tp(0, -58); g.step(5);
  for (const [x, z, n] of [[-3, -59, 2], [-3, -67, 3], [0, -67, 3]]) { g.tp(x + 1.1, z + 0.6); g.step(2); for (let i = 0; i < n; i++) { g.doAct(); g.step(30); } }
  g.tp(5, -62); g.step(60); o.sun = g.S.sun; g.step(100);
  g.tp(0, -81.6); g.step(2); g.doAct(); o.idol = g.S.idol; g.tp(1.9, -82.2); g.setYaw(0);
  g.keys.KeyW = true; const jumps = [-93.9, -100.2, -104.8, -114.2]; let f = 0;
  while (f < 900 && !g.S.won && !g.S.dead) { if (jumps.length && g.P.z < jumps[0]) { g.inp.jump = true; jumps.shift(); } g.step(1); f++; }
  g.keys.KeyW = false; o.won = g.S.won;
  return o;
});
await browser.close();

const checks = {
  'block opens the Serpent Gate': r.gate1,
  'darts kill': r.dartDeath,
  'respawn at dart checkpoint': Math.abs(r.respawnZ + 21) < 0.5,
  'spike pit kills': r.pitDeath,
  'pillars open the calendar gate': r.pillars,
  'mirrors light the sun door': r.sun,
  'idol can be taken': r.idol,
  'chase can be won': r.won,
  'no page errors': errors.length === 0,
};
let failed = 0;
for (const [name, ok] of Object.entries(checks)) { console.log(`${ok ? 'pass' : 'FAIL'}  ${name}`); if (!ok) failed++; }
if (errors.length) console.log(errors);
process.exit(failed ? 1 : 0);
