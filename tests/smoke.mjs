// Full-game smoke test on a phone viewport. Run: npm test
// A small bot solves every level through the window.__jst test hook with fixed 1/30 s steps,
// so results don't depend on how fast the headless browser renders.
// SHOTS=dir also saves a screenshot at key moments.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { spawn } from 'node:child_process';

// The suite is split into four parts that don't depend on each other. Without PART they all run side by side.
const PARTS = ['rain', 'night', 'fire', 'sky'], part = process.env.PART;
if (!part) {
  const codes = await Promise.all(PARTS.map(p => new Promise(done => {
    const c = spawn(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, PART: p } }); let out = '';
    c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d); c.on('close', code => { console.log(`${p}\n${out}`); done(code); });
  })));
  process.exit(codes.some(Boolean) ? 1 : 0);
}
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

if (part === 'rain') {
// Prologue
await shot('01-tunnel');
await check('block opens the Serpent Gate', await run(() => {
  const g = window.__jst, p = (n) => { g.keys.KeyW = true; g.step(n); g.keys.KeyW = false; };
  g.tp(-4.3, -7); g.setYaw(-Math.PI / 2); g.step(2); p(130); const b = g.S.f.block.position; g.tp(b.x, -5.4); g.setYaw(0); g.step(2); p(130); return !!g.S.f.gate1;
}));
await shot('02-gate', 0);
await check('the torch stays out of walls', await run(() => {
  const g = window.__jst, h = g.hero, V = g.P.constructor; let bad = 0;
  for (const [x, z] of [[-7, -10], [7, -10], [-7, -18.8], [1, -26]]) for (let k = 0; k < 16; k++) {
    const a = k * Math.PI / 8; g.tp(x, z); for (let i = 0; i < 25; i++) { g.setYaw(a); g.keys.KeyW = true; g.step(1); } g.keys.KeyW = false; g.step(5); if (g.S.dead) { g.step(60); continue; } h.root.updateMatrixWorld(true);
    for (const y of [-0.1, 0.2, 0.55]) { const q = h.torch.localToWorld(new V(0, y, 0)); if (g.colliders.some(c => !c.off && q.x > c.min.x && q.x < c.max.x && q.y > c.min.y && q.y < c.max.y && q.z > c.min.z && q.z < c.max.z)) bad++; }
  }
  g.run.deaths = 0; return bad === 0;
}));
await check('walking sideways turns the camera gently', await run(() => {
  const g = window.__jst; g.tp(-5, -10); g.setYaw(0); g.step(45); const r = []; g.inp.jx = 1; let a = g.yaw; for (let i = 0; i < 30; i++) g.step(1); g.inp.jx = 0; r.push(Math.abs(g.yaw - a)); g.step(20); return r[0] > 0.3 && r[0] < 1.2;
}));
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
    const d0 = g.run.deaths, dart = (z, ph) => b.until(() => { const t = (g.S.time + ph) % 2; return t > 0.8 && t < 1; }), leg = (...a) => g.run.deaths === d0 && b.go(...a);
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

await page.click('#stB');
await check('arriving at the House of Night tells its story', await run(() => document.getElementById('stT').textContent === 'House of Night'));
}

// Night, Fire and Sky. Each level is loaded on its own, so one failure does not hide the rest
await run(() => {
  const g = window.__jst, b = window.bot;
  b.load = (t, l) => { g.S.paused = false; document.getElementById('storyS').classList.remove('on'); g.loadLevel(t, l); g.step(3); };
  b.at = (x, z, n = 1, wait = 12) => { g.tp(x, z, g.P.y); g.step(3); b.use(n, wait); };
  b.path = (list, o) => list.every(([x, z]) => b.go(x, z, o));
  // cross a slab bridge that swaps by itself
  b.phase = (c, list) => list.every(([x, z], i) => { b.until(() => (i % 2 ? c.c >= 2.05 && c.c < 2.3 : c.c < 0.3)); return b.go(x, z, { jump: true, near: 0.4 }); });
  // wait until a blade has passed the middle and is moving away, then walk past it
  b.pass = (bl, x = 0) => { let p = 0; b.until(() => { const n = Math.abs(bl.bx), ok = n > 0.75 && n > p && p > 0; p = n; return ok; }); return b.go(x, bl.z - 1, { near: 0.2 }); };
  b.calm = w => b.until(() => w.c > 0.05 && w.c < 0.5);
  b.rings = r => { // wheels: 0 turns outer+middle, 1 middle+inner, 2 inner
    const W = g.L.inter.filter(i => /ring/.test(i.label)), n = [0, 0, 0], p = r.rs.map(q => q.p); n[0] = (8 - p[0] % 8) % 8; n[1] = (16 - (p[1] + n[0]) % 8) % 8; n[2] = (16 - (p[2] + n[1]) % 8) % 8;
    W.forEach((w, i) => { if (n[i]) b.at(w.x, w.z + 0.8, n[i], 14); }); g.step(140); return r.done; };
  b.scale = s => { const k = s.its.length; let pick = 0; for (let m = 0; m < 1 << k; m++) if (s.its.reduce((a, q, i) => a + (m >> i & 1 ? q.n : 0), 0) === s.want) pick = m;
    s.its.forEach((q, i) => { if (pick >> i & 1) b.at(q.x, q.z + 0.8); }); g.step(60); return s.done; };
  b.out = () => { const l = [g.run.t, g.run.l].join(); for (let i = 0; i < 300 && !g.S.won; i++) { b.steer(0, -999); g.keys.KeyW = true; g.step(1); } g.keys.KeyW = false; return g.S.won && [g.run.t, g.run.l].join() === l; };
});
const level = async (t, l, name, fn) => { await run(`window.bot.load(${t}, ${l})`); await run(() => window.__jst.step(30)); await shot(`${t}${l}-start`, 0, 0.3); let ok = false; try { ok = await run(fn); } catch (e) { console.log(e.message.split('\n')[0]); } await check(`${name}`, ok); await shot(`${t}${l}-end`, Math.PI, 0.35); };

if (part === 'night') {
await level(2, 0, 'night 1: five braziers before the torch dies', () => { const g = window.__jst, b = window.bot, d = g.run.deaths; b.go(0, -6.6); b.until(() => g.run.deaths > d, 600); const died = g.run.deaths > d; g.step(60);
  const ok = b.path([[-1.8, -8.6], [-5.8, -14]]); b.use(1); b.path([[-5.8, -9.6], [5.8, -9.6], [5.8, -13]]); b.use(1); b.path([[5.8, -16], [6, -19.5], [-5.8, -20.7]]); b.use(1); b.path([[-6, -25.6], [5.8, -26]]); b.use(1); b.go(0, -26.2); b.go(-3, -30.2, { jump: true }); b.go(-5, -30.6); b.use(1, 110); b.go(0, -31); return died && ok && b.out(); });
await level(2, 1, 'night 2: tapping finds a path over the listening floor', () => { const g = window.__jst, b = window.bot, f = g.S.f.floor, d = g.run.deaths; const bad = f.T.find(t => t.r === 0 && !t.ok); if (bad) { b.go(bad.x, -8.4); b.go(bad.x, bad.z); g.step(90); if (g.run.deaths === d) return false; }
  const key = t => t.r + ',' + t.k, ok = new Map(f.T.filter(t => t.ok).map(t => [key(t), t])), st = [...ok.values()].filter(t => t.r === 0), from = new Map(st.map(t => [key(t), null])), q = [...st]; let end;
  while (q.length) { const t = q.shift(); if (t.r === 6) { end = t; break; } for (const [a, c] of [[1, 0], [0, 1], [0, -1], [-1, 0]]) { const n = ok.get((t.r + a) + ',' + (t.k + c)); if (n && !from.has(key(n))) { from.set(key(n), t); q.push(n); } } }
  const path = []; for (let t = end; t; t = from.get(key(t))) path.unshift(t); b.go(path[0].x, -7.6); b.go(path[0].x, -8.6); b.use(1); const tapped = path[0].known; if (!path.every(t => b.go(t.x, t.z))) return false; b.go(end.x, -28); b.go(0, -30); return tapped && b.out(); });
await level(2, 2, 'night 3: star rings, darts and gaps', () => { const g = window.__jst, b = window.bot; b.go(0, -7); if (!b.rings(g.S.f.rings)) return false; g.step(90); g.tp(0, -30.4); let ok = false;
  for (let k = 0; k < 10 && !ok; k++) { const d0 = g.run.deaths, dart = ph => b.until(() => { const t = (g.S.time + ph) % 2; return t > 0.8 && t < 1; }), leg = (...a) => g.run.deaths === d0 && b.go(...a); leg(0, -31); dart(0); leg(0, -33); leg(0, -36.5, { jump: true }); dart(0.7); leg(0, -38.8); leg(0, -42.3, { jump: true }); dart(1.3); ok = leg(0, -45); if (!ok) g.step(90); } return ok && b.out(); });
await check('night 3: holding E turns the rings one step, and the wheel stops with them', await run(() => {
  const g = window.__jst, b = window.bot; b.load(2, 2); const r = g.S.f.rings, w = g.L.inter.find(i => /outer/.test(i.label)), spin = []; g.tp(w.x, w.z + 0.8); g.step(3);
  g.L.root.traverse(o => { if (o.geometry?.type === 'TorusGeometry' && Math.abs(o.geometry.parameters.radius - 0.42) < 0.001) spin.push(o.parent); }); const at = () => spin.map(o => o.rotation.z).join(), p = r.rs[0].p;
  for (let i = 0; i < 40; i++) { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', repeat: i > 0 })); g.step(1); } dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }));
  const one = r.rs[0].p === (p + 1) % 8; g.step(20); g.doAct(); const start = at(); g.step(5); g.doAct(); g.step(3); const moving = at() !== start; let ring = 0, wheel = 0;
  for (let i = 1; i < 60; i++) { const a = at(), q = r.rs[0].g.rotation.y; g.step(1); if (r.rs[0].g.rotation.y !== q) ring = i; if (at() !== a) wheel = i; }
  return spin.length === 3 && one && moving && r.rs[0].p === (p + 2) % 8 && ring > 0 && Math.abs(ring - wheel) <= 1;
}));
await level(2, 3, 'night 4: bells and swapping slabs', () => { const g = window.__jst, b = window.bot, j = { jump: true, near: 0.4 }; b.go(-1.6, -7); b.use(1); b.go(0, -8.4); if (!b.path([[0, -11.5], [0.2, -15]], j)) return false; b.use(1); if (!b.path([[0.6, -18.7], [0, -22.2]], j)) return false; b.use(1); if (!b.path([[-0.5, -25.9], [0, -29.4]], j)) return false; b.go(0, -31); if (!b.phase(g.S.f.cyc, [[0, -33.6], [1, -36.3], [0, -39], [-1, -41.7], [0, -44.4]])) return false; return b.go(0, -47.2, j) && b.out(); });
await level(2, 4, 'night 5: outrun the bats', () => { const g = window.__jst, b = window.bot; b.go(0, -10.4); b.use(1, 3); const d = g.run.deaths; b.until(() => g.run.deaths > d, 900); const caught = g.run.deaths > d; g.step(60); b.go(0, -16); const j = new Set([2, 5, 8]);
  for (const [i, [x, z]] of g.S.f.pts.entries()) { if (j.has(i)) { b.go(x, z + 1.9, { near: 0.4 }); if (!b.go(x, z - 1.6, { jump: true, near: 0.5 })) return false; } else if (i < 10 && !b.go(x, z - 0.6, { near: 0.4 })) return false; } return caught && b.out(); });
await run(() => window.__jst.step(70)); await check('the Night Stone ends the temple', await run(() => /stone is yours/.test(document.getElementById('stT').textContent) && JSON.parse(localStorage.getItem('jst-save')).reached === 3));

}
if (part === 'fire') {
await level(3, 0, 'fire 1: carry the flame over lava', () => { const g = window.__jst, b = window.bot, j = { jump: true, near: 0.35 }; b.go(0, -8); const [m1, m2] = b.carriers(); if (!b.go(0, -10.9, j)) return false; if (!b.hop(m1, p => Math.abs(p.x) < 0.4)) return false; b.until(() => Math.abs(m1.m.position.x) < 0.5); if (!b.go(0, -18.4, j)) return false; b.go(0.7, -18.6); b.use(1); b.go(0.6, -19.6); if (!b.path([[1, -22], [-0.6, -24.6]], j)) return false; if (!b.hop(m2, p => p.z > -27.6)) return false; b.until(() => m2.m.position.z < -28.8); if (!b.go(0, -32, j)) return false; b.go(-0.6, -32.4); b.use(1); b.go(0.6, -33.2); if (!b.go(1, -36.4, { jump: true })) return false; b.go(3.2, -37); b.use(1, 100); b.go(0, -38.4); return b.out(); });
await level(3, 1, 'fire 2: walk under the blades', () => { const g = window.__jst, b = window.bot, B = g.S.f.bl; b.go(0, -10.6); let ok = false; for (let k = 0; k < 8 && !ok; k++) { const d = g.run.deaths, leg = f => g.run.deaths === d && f(), z = g.P.z; ok = B.filter(q => q.z < z).every(q => { if (q.z < -17 && g.P.z > -17.2) leg(() => b.go(0, -19.4, { jump: true })); if (q.z < -29 && g.P.z > -27.7) leg(() => b.go(0, -29.8, { jump: true })); if (q.z < -40 && g.P.z > -37.2) leg(() => b.go(0, -39.6, { jump: true })); return leg(() => b.go(0, q.z + 1, { near: 0.2 })) && leg(() => b.pass(q)); }); if (!ok) g.step(60); } return ok && b.go(0, -46, { jump: false }) && b.out(); });
await level(3, 2, 'fire 3: balance the scale', () => { const g = window.__jst, b = window.bot, B = g.S.f.bl; b.go(0, -7); if (!b.scale(g.S.f.sc)) return false; g.step(90); g.tp(0, -25.6); let ok = false; for (let k = 0; k < 8 && !ok; k++) { const d = g.run.deaths, leg = f => g.run.deaths === d && f(); ok = leg(() => b.go(0, -26.8)) && leg(() => b.pass(B[0])) && leg(() => b.go(0, -33, { jump: true })) && leg(() => b.pass(B[1])) && leg(() => b.go(0, -40, { jump: true })) && leg(() => b.pass(B[2])); if (!ok) g.step(60); } return ok && b.out(); });
await level(3, 3, 'fire 4: cross the furnace floor', () => { const g = window.__jst, b = window.bot, { a, b: c } = g.S.f, d = g.run.deaths, k = (f, t, bt) => ((g.S.time / bt - t.p) % 4 + 4) % 4, tile = (f, r, q) => f.T[r * 5 + q]; b.go(0, -8.6); for (let r = 0; r < 4; r++) { const t = tile(a, r, 2); b.until(() => k(a, t, 1.1) < 0.4); if (!b.go(t.x, t.z)) return false; } b.go(0, -20.5);
b.go(tile(c, 0, 1).x, -22.2); for (let r = 0; r < 4; r++) { const t = tile(c, r, 1); b.until(() => k(c, t, 0.95) < 0.35); if (!b.go(t.x, t.z)) return false; } b.go(0, -34); return g.run.deaths === d && b.out(); });
await level(3, 4, 'fire 5: climb ahead of the lava', () => { const g = window.__jst, b = window.bot; b.go(0, -10.4); b.use(1, 3); const d = g.run.deaths; b.until(() => g.run.deaths > d, 600); const burned = g.run.deaths > d; g.step(60); b.go(1.4, -13); if (!b.path(g.S.f.steps, { jump: true, near: 0.4 })) return false; if (!b.go(0, -51, { jump: true })) return false; return b.pass(g.S.f.bl[0]) && burned && b.out(); });
await run(() => window.__jst.step(70)); await check('the Fire Stone ends the temple', await run(() => JSON.parse(localStorage.getItem('jst-save')).reached === 4));
}
if (part === 'sky') {
await run(() => window.__jst.step(1)); await run(() => { window.bot.load(3, 4); window.__jst.S.won = true; window.__jst.S.nextT = 0.01; window.__jst.step(2); }); await page.click('#stB'); await page.click('#stB'); // arrive properly, so the restart check has a start to compare with

await level(4, 0, 'sky 1: climb in the wind', () => { const g = window.__jst, b = window.bot; b.go(0, -5); for (const [x, z] of g.S.f.steps) { b.calm(g.S.f.w); if (!b.go(x, z, { jump: true, near: 0.35 })) return false; } return b.out(); });
await level(4, 1, 'sky 2: moving bridge and mirrors', () => { const g = window.__jst, b = window.bot, j = { jump: true, near: 0.4 }, [m1, m2] = b.carriers(); b.go(0, -4.2); if (!b.hop(m1, p => Math.abs(p.x) < 0.4)) return false; b.until(() => Math.abs(m1.m.position.x) < 0.4); if (!b.go(0, -10.6, j)) return false; if (!b.hop(m2, p => p.z > -13.6)) return false; b.until(() => m2.m.position.z < -14.5); if (!b.path([[0.6, -17.6], [0, -21]], j)) return false; for (const [x, z, n] of [[4, -26, 2], [4, -36, 3], [0, -36, 2]]) b.at(x + 0.9, z + 0.9, n, 30); g.tp(-1.5, -38); g.step(160); b.go(0, -41); return g.S.f.mir.done && b.out(); });
await level(4, 2, 'sky 3: three seals open the gate', () => { const g = window.__jst, b = window.bot, f = g.S.f; b.go(0, -7); f.drums.order.forEach(gl => { const d = f.drums.list.find(q => q.gl === gl); b.at(d.x, d.z + 1.2, 1, 20); }); if (!f.drums.done || !b.rings(f.rings) || !b.scale(f.sc)) return false; g.step(100); g.tp(0, -34); return b.out(); });
await level(4, 3, 'sky 4: the voice at the door', () => { const g = window.__jst, b = window.bot, L = g.S.f.lock; b.go(0, -3); b.at(2.6, -25.4); if (!g.S.paused) return false; window.clues = L.clues.length; document.getElementById('stB').click(); const G = ['sun', 'jaguar', 'serpent', 'moon']; L.list.forEach((p, i) => b.at(p.x, p.z + 1.3, (G.indexOf(L.ans[i]) - p.k + 4) % 4, 45)); g.step(100); if (!L.done) return false; b.at(0, -31.4); document.getElementById('stB').click(); b.go(2, -32); b.go(2, -36); return g.S.f.met && b.out(); });
await level(4, 4, 'sky 5: four stones, then the idol', () => { const g = window.__jst, b = window.bot, f = g.S.f, j = { jump: true, near: 0.35 }; b.go(0, -4.8); b.use(1, 90); b.go(1.6, -5); b.go(1.6, -8.5); b.go(0, -9.2); const w = g.L.ents.find(e => 'd' in e && 'c' in e); for (const [x, z] of [...f.s1, [0, -24.4]]) { b.calm(w); if (!b.go(x, z, j)) return false; } b.go(0, -25.8); b.use(1, 20); b.go(1.6, -26); b.go(1.6, -28.5); b.go(0, -30); if (!b.phase(f.cyc, f.s2) || !b.go(0, -43.8, j)) return false; b.go(0, -45.3); b.use(1, 60); b.go(1.6, -45.6); b.go(1.6, -48); b.go(0, -49.6); if (!b.path([[0, -52], [0, -54.3]], j)) return false; for (const q of f.bl) if (!b.go(0, q.z + 1, { near: 0.2 }) || !b.pass(q)) return false; b.go(0, -67.3); b.use(1, 20); b.go(1.8, -67.5); b.go(1.8, -73); b.go(0, -74.3); b.use(1, 160); return f.n === 5; });
await run(() => window.__jst.step(150)); await shot('44-night', 0, 0.05);
await run(() => window.__jst.step(120)); await check('the idol goes down and the story ends', await run(() => document.getElementById('stT').textContent === 'The end'));
if (shots) await page.screenshot({ path: path.join(shots, '45-theend.png') });
console.log('clues in the last lock', await run(() => window.clues));

// Saving
await boot();
await check('a reload offers Continue', await run(() => /Continue: House of Sky, level 5/.test(document.getElementById('startB').textContent)));
if (shots) await page.screenshot({ path: path.join(shots, '61-continue.png') });
await page.click('#startB');
await run(() => window.__jst.step(3)); await page.click('#pauseB');
if (shots) await page.screenshot({ path: path.join(shots, '62-pause.png') });
await page.click('#restartB'); await page.click('#restartB'); await page.click('#stB');
await check('restarting the temple restores the state you arrived with', await run(() => { const g = window.__jst, s = JSON.parse(localStorage.getItem('jst-save')); return g.run.t === 4 && g.run.l === 0 && g.run.deaths === s.starts[4].deaths; }));
}
await check('no page errors', errors.length === 0);
if (errors.length) console.log([...new Set(errors)].slice(0, 5));
await browser.close();
process.exit(checks.every(Boolean) ? 0 : 1);
