// Full-game smoke test on a phone viewport. Run: npm test
// A small bot solves every level through the window.__jst test hook with fixed 1/30 s steps,
// so results don't depend on how fast the headless browser renders.
// SHOTS=dir also saves a screenshot at key moments.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const shots = process.env.SHOTS;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const errors = [];
await ctx.route('https://cdn.jsdelivr.net/npm/three@*/**', r => r.fulfill({ body: readFileSync(path.join(root, 'node_modules/three', r.request().url().split(/three@[\d.]+\//)[1])), contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } }));
await ctx.route('**fonts.g**', r => r.abort());
await ctx.route('http://game.test/', r => r.fulfill({ body: readFileSync(path.join(root, 'index.html')), contentType: 'text/html' }));
const page = await ctx.newPage();
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errors.push(m.text()); });

const bot = () => {
  window.__hold = true; // only step() advances the game
  const g = window.__jst;
  window.bot = {
    steer(x, z) { g.setYaw(Math.atan2(-(x - g.P.x), -(z - g.P.z))); },
    edge(x, z) {
      const d = Math.hypot(x - g.P.x, z - g.P.z) || 1, ahead = (k, f) => g.colliders.some(c => {
        const ax = g.P.x + (x - g.P.x) / d * k, az = g.P.z + (z - g.P.z) / d * k;
        return !c.off && ax > c.min.x && ax < c.max.x && az > c.min.z && az < c.max.z && f(c.max.y - g.P.y);
      });
      return !ahead(0.3, h => Math.abs(h) < 0.38) || ahead(0.7, h => h > 0.38 && h < 1.4);
    },
    // walk to a point; jump: leap at an edge or in front of a low ledge
    go(x, z, { jump = false, near = 0.25, max = 200, at } = {}) {
      const d0 = g.run.deaths; let leapt = false;
      for (let i = 0; i < max; i++) {
        if (at) { x = at.x; z = at.z; }
        if (jump && g.grounded && !leapt && this.edge(x, z)) { g.inp.jump = true; leapt = true; }
        this.steer(x, z); const d = Math.hypot(x - g.P.x, z - g.P.z);
        g.keys.KeyW = d > near; g.step(1);
        if (g.run.deaths > d0) { g.keys.KeyW = false; return false; }
        if (d <= near && g.grounded && (!jump || leapt)) break;
      }
      g.keys.KeyW = false; g.step(3); return Math.hypot(x - g.P.x, z - g.P.z) < 1;
    },
    use(n = 1, wait = 12) { for (let i = 0; i < n; i++) { g.doAct(); g.step(wait); } },
    until(f, max = 900) { for (let i = 0; i < max && !f(); i++) g.step(1); return !!f(); },
    // wait for a carrier entity to satisfy f, then jump to where it is
    hop(e, f = () => true) { this.until(() => f(e.m.position)); return this.go(0, 0, { jump: true, near: 0.5, at: e.m.position }); },
    carriers() { return g.L.ents.filter(e => e.m && !e.open); },
    walkOut(z, x = 0) { this.go(x, z, { max: 400 }); g.step(40); },
  };
};
const boot = async () => {
  await page.goto('http://game.test/');
  await page.waitForFunction(() => window.__jst).catch(e => { console.log('the game did not start', errors); process.exit(1); });
  await page.evaluate(bot);
};
const shot = async (name, yaw, pitch) => {
  if (!shots) return;
  await page.evaluate(([y, p]) => { const g = window.__jst; if (y !== undefined) g.setYaw(y); g.setPitch(p ?? 0.3); g.step(12); if (y !== undefined) g.setYaw(y); g.step(1); }, [yaw, pitch]);
  await page.waitForTimeout(1500); await page.screenshot({ path: path.join(shots, name + '.png') });
};
const where = () => page.evaluate(() => { const g = window.__jst; return [g.run.t, g.run.l, +g.P.x.toFixed(1), +g.P.y.toFixed(1), +g.P.z.toFixed(1), g.run.deaths].join(' '); });
const checks = [];
const check = async (name, ok) => { checks.push(ok); console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${ok ? '' : '   at t l x y z deaths: ' + await where()}`); };
const run = fn => page.evaluate(fn);

await boot();
if (shots) await page.screenshot({ path: path.join(shots, '00-title.png') });
await page.click('#startB'); await page.click('#stB');

// Prologue
await shot('01-tunnel');
await check('block opens the Serpent Gate', await run(() => {
  const g = window.__jst, p = (n) => { g.keys.KeyW = true; g.step(n); g.keys.KeyW = false; };
  g.tp(-4.3, -7); g.setYaw(-Math.PI / 2); g.step(2); p(130); const b = g.S.f.block.position; g.tp(b.x, -5.4); g.setYaw(0); g.step(2); p(130); return !!g.S.f.gate1;
}));
await shot('02-gate', 0);
await check('darts kill, respawn at the corridor', await run(() => { const g = window.__jst; g.tp(0, -26.5); g.step(70); const d = g.run.deaths === 1; g.step(60); return d && Math.abs(g.P.z + 21) < 0.5; }));
await check('spike pit kills', await run(() => { const g = window.__jst; g.tp(0, -34); g.step(3); g.tp(0, -41); g.step(40); const d = g.run.deaths === 2; g.step(60); return d; }));
await check('pillars open the calendar gate', await run(() => {
  const g = window.__jst; for (const p of g.S.f.cal.list) { g.tp(p.x, p.z + 1.3); g.step(2); window.bot.use((p.want - p.k + 4) % 4, 45); } g.step(10); return !!g.S.f.g2;
}));
await check('mirrors light the sun door', await run(() => {
  const g = window.__jst; g.tp(0, -46); g.step(80); g.tp(0, -58); g.step(5);
  for (const [x, z, n] of [[-3, -59, 2], [-3, -67, 3], [0, -67, 3]]) { g.tp(x + 1.1, z + 0.6); g.step(2); window.bot.use(n, 30); }
  g.tp(5, -62); g.step(60); const ok = !!g.S.f.sun; g.step(100); return ok;
}));
await shot('03-mirrors', 0.5);
await check('the chase can be won', await run(() => {
  const g = window.__jst; g.tp(0, -81.6); g.step(2); g.doAct(); g.tp(1.9, -82.2); g.setYaw(0); g.keys.KeyW = true; const j = [-93.9, -100.2, -104.8, -114.2];
  for (let f = 0; f < 900 && !g.S.won && !g.S.dead; f++) { if (j.length && g.P.z < j[0]) { g.inp.jump = true; j.shift(); } g.step(1); }
  g.keys.KeyW = false; return g.S.won;
}));
await shot('04-jungle');
await run(() => window.__jst.step(70)); await page.click('#stB');
await check('arriving at the House of Rain saves', await run(() => { const s = JSON.parse(localStorage.getItem('jst-save')); return s.run.t === 1 && s.reached === 1 && !!s.starts[1] && document.getElementById('stT').textContent === 'House of Rain'; }));
if (shots) await page.screenshot({ path: path.join(shots, '05-story.png') });
await page.click('#stB');

// Rain 1
await check('rain 1: falling in the basin kills', await run(() => { const g = window.__jst, d = g.run.deaths; g.tp(0, -8); g.step(3); g.tp(4, -14); g.step(60); const ok = g.run.deaths === d + 1; g.step(60); return ok; }));
await run(() => { window.__jst.tp(0, -8); });
await shot('10-stair', 0, 0.35);
await check('rain 1: rafts reach the island', await run(() => {
  const g = window.__jst, b = window.bot; b.go(-4.2, -8.6); b.use(1, 150); b.go(0, -10.4); const [r1, r2] = b.carriers();
  b.hop(r1, p => Math.abs(p.x) < 0.4); b.until(() => r1.m.position.x > 0.6); b.hop(r2); return b.go(0.6, -20, { jump: true });
}));
await shot('11-island', 0.2, 0.35);
await check('rain 1: rising water lifts the last raft', await run(() => {
  const g = window.__jst, b = window.bot, r3 = b.carriers()[2]; b.use(1, 5); b.go(0.3, -21.6); b.hop(r3); b.until(() => r3.m.position.y > 1); b.go(0, -27.5, { jump: true }); return g.P.y > 1.5;
}));
await run(() => window.bot.walkOut(-39.8));

// Rain 2
await check('rain 2: loads after rain 1', await run(() => window.__jst.run.l === 1));
await run(() => window.bot.go(0, -13)); await shot('20-drums', 0, 0.3);
await check('rain 2: wrong drums flood, right order opens the gate', await run(() => {
  const g = window.__jst, b = window.bot, D = g.S.f.drums, hit = gl => { const d = D.list.find(q => q.gl === gl); g.tp(d.x, d.z + 1.2, g.P.y); g.step(3); b.use(1, 25); };
  hit(D.order[3]); g.step(30); const w = g.L.ents.find(e => e.target !== undefined); const flooded = w.y > 0; D.order.forEach(hit); g.step(110); return flooded && D.done && w.y < 0;
}));
await check('rain 2: darts and gaps can be crossed', await run(() => {
  const g = window.__jst, b = window.bot; g.tp(0, -25); let ok = false;
  for (let tries = 0; tries < 12 && !ok; tries++) {
    const d0 = g.run.deaths, dart = (z, ph) => b.until(() => { const t = (g.S.time + ph) % 2; return t > 0.4 && t < 0.6; }), leg = (...a) => g.run.deaths === d0 && b.go(...a);
    leg(0, -29.2); dart(-30.3, 0); leg(0, -31.6); leg(0, -34.7, { jump: true }); dart(-36, 0.7); leg(0, -37.6); leg(0, -40.6, { jump: true }); dart(-42.4, 1.3); ok = leg(0, -44); if (!ok) g.step(90);
  }
  return ok;
}));
await shot('21-darts', Math.PI, 0.3);
await run(() => window.bot.walkOut(-45.8));

// Rain 3
await run(() => window.bot.go(0, -8.2)); await shot('30-channels', 0, 0.75);
await check('rain 3: channel stones open the gate', await run(() => {
  const g = window.__jst, b = window.bot, want = { '0,0': 1, '0,1': 3, '1,1': 1, '1,2': 1, '1,3': 3, '2,3': 0 };
  for (const o of g.S.f.chan.list) { const k = want[o.r + ',' + o.c]; if (k === undefined) continue; g.tp(o.x, o.z); g.step(3); while (o.ty === 'I' ? (o.k - k) % 2 : o.k !== k) b.use(1, 20); }
  g.step(40); return g.S.f.chan.done;
}));
await shot('31-flow', 0, 0.8);
await check('rain 3: slabs, cracked stones and lift can be crossed', await run(() => {
  const g = window.__jst, b = window.bot; g.step(80); g.tp(0, -22.5); g.step(5); const [m1, lift] = b.carriers();
  b.go(0, -23.6); b.hop(m1, p => Math.abs(p.x) < 0.5); b.until(() => Math.abs(m1.m.position.x) < 1 ); b.go(0.8, -29.3, { jump: true, near: 0.5 });
  const lp = () => lift.m.position.y + 0.2; b.go(-0.8, -32.1, { jump: true, near: 0.5 }); b.until(() => lp() > 0.6); b.until(() => lp() < 0.25); b.go(0, -34.8, { jump: true, near: 0.5 }); if (!g.grounded) return false; b.until(() => lp() > 2.05); return b.go(0, -38.5, { jump: true }) && g.P.y > 2;
}));
await shot('32-lift', Math.PI, 0.3);
await run(() => window.bot.walkOut(-50.5));

// Rain 4
await check('rain 4: loads after rain 3', await run(() => window.__jst.run.l === 3));
await run(() => window.bot.go(0, -7.5)); await shot('40-sluice', 0, 0.35);
await check('rain 4: drain, then the block locks the plate', await run(() => {
  const g = window.__jst, b = window.bot, f = g.S.f; b.go(2.2, -6.6); b.use(1, 110);
  b.go(-7.4, -8); b.go(-7.4, -19.5, { max: 300 }); if (g.P.y > -2.9) return false; b.go(-4.6, -13); b.go(1.4, -13.2); b.go(2.2, -12);
  const push = (yaw, done) => { g.setYaw(yaw); for (let i = 0; i < 400 && !done(); i++) { g.setYaw(yaw); g.keys.KeyW = true; g.step(1); } g.keys.KeyW = false; }, B = f.bp.block.position;
  push(-Math.PI / 2, () => B.x > 6.6); b.go(5, -10.3); b.go(B.x, -10.4); push(0, () => f.plate); return !!f.plate;
}));
await shot('41-plate', 0.6, 0.4);
await check('rain 4: flood and ride the rafts out', await run(() => {
  const g = window.__jst, b = window.bot, r = b.carriers(); b.go(2, -13.4); b.go(-4.6, -13); b.go(-4.6, -20); b.go(-7.4, -20); b.go(-7.4, -8, { max: 300 }); b.go(2.2, -6.6); b.use(1, 160); b.go(-1.6, -8.4);
  b.hop(r[0]); b.hop(r[1]); b.hop(r[2], p => Math.abs(p.x + 1.6) < 0.6); b.until(() => Math.abs(r[2].m.position.x + 1.6) < 0.6); b.hop(r[3]); b.go(-1, -26, { jump: true }); return g.P.y > 1.4;
}));
await shot('42-flooded', Math.PI, 0.3);
await run(() => window.bot.walkOut(-38.5));

// Rain 5
await run(() => window.bot.go(0, -12)); await shot('50-altar', 0, 0.2);
await check('rain 5: standing still drowns you', await run(() => { const g = window.__jst, b = window.bot, d = g.run.deaths; b.go(0, -15.2); b.use(1, 5); b.until(() => g.run.deaths > d, 400); const ok = g.run.deaths > d; g.step(50); return ok && g.S.f.took; }));
await check('rain 5: the climb can be won', await run(() => {
  const g = window.__jst, b = window.bot; g.step(3); b.go(3, -13.4); b.go(3, -11);
  for (const [x, z] of g.S.f.steps) { if (!b.go(x, z, { jump: true, near: 0.45, max: 60 })) return false; }
  return b.go(5, -26, { jump: true }) && g.P.y > 15;
}));
await shot('51-top', Math.PI, 0.6);
await run(() => { window.bot.walkOut(-34.6, 5); window.__jst.step(60); });
await check('the Rain Stone ends the temple and unlocks the next', await run(() => document.getElementById('storyS').classList.contains('on') && document.getElementById('stT').textContent === 'The stone is yours' && JSON.parse(localStorage.getItem('jst-save')).reached === 2));
if (shots) await page.screenshot({ path: path.join(shots, '60-end.png') });

// Saving
await boot();
await check('a reload offers Continue', await run(() => /Continue: House of Rain, level 5/.test(document.getElementById('startB').textContent)));
if (shots) await page.screenshot({ path: path.join(shots, '61-continue.png') });
await page.click('#startB');
await run(() => window.__jst.step(3)); await page.click('#pauseB');
if (shots) await page.screenshot({ path: path.join(shots, '62-pause.png') });
await page.click('#restartB'); await page.click('#restartB'); await page.click('#stB');
await check('restarting the temple restores the state you arrived with', await run(() => { const g = window.__jst, s = JSON.parse(localStorage.getItem('jst-save')); return g.run.t === 1 && g.run.l === 0 && g.run.deaths === s.starts[1].deaths && g.run.deaths === 2; }));
await check('no page errors', errors.length === 0);
if (errors.length) console.log([...new Set(errors)].slice(0, 5));
await browser.close();
process.exit(checks.every(Boolean) ? 0 : 1);
