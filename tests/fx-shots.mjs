// Weapon effects contact sheets (V7-B). Run: npm run build && npm run preview &  then  node tests/fx-shots.mjs [outdir]
// For every weapon, two scenes (the player SHOOTS / the player is HIT) are captured at 4 moments after the shot.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const { chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright');
const base = process.argv[3] || 'http://localhost:4173/Don-Game/', out = process.argv[2] || '/tmp/fx';
execSync(`mkdir -p ${out}`);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 844, height: 390 } });
const errs = [];
p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto(`${base}?autopilot=1&fast=1&skipCalib=1&seed=1&track=city&quality=2`);
await p.waitForTimeout(9000);
const WEAPONS = ['lightning', 'ice', 'missile', 'gun', 'shield', 'oil', 'rocket', 'bowling', 'ink'];
const MOMENTS = [70, 330, 800, 1700];
let n = 0;
for (const mode of ['shoot', 'hit']) for (const it of WEAPONS) {
  if (mode === 'hit' && ['gun', 'shield', 'oil', 'rocket'].includes(it)) continue;
  await p.evaluate(({ it, mode }) => {
    const g = window.__game, w = g.world, pl = w.player; g.autopilot = false; w.entities.length = 0; g.rig.snap = true; g.fx.reset(); document.getAnimations().forEach((a) => a.cancel()); g.frozenDt = 1 / 30; window.__f0 = g.frames;
    const others = w.cars.filter((c) => c !== pl);
    const place = (c, s, d) => { c.route = 0; c.s = s; c.d = d; c.h = 0; c.vy = 0; c.speed = 30; c.state = 'driving'; c.hit.kind = null; c.hit.t = 0; c.invulnT = 0; c.shieldT = 0; c.rocketT = 0; c.shrinkT = 0; c.inkT = 0; c.gunShotsLeft = 0; c.oilTrailT = 0; c.item = null; };
    if (mode === 'shoot') { place(pl, 300, 0); others.forEach((o, k) => place(o, 330 + k * 22, (k % 2 ? 2.5 : -2.5))); w.cars.forEach((c) => { c.input.speedMult = 1; }); g.debugUse(it, w.cars.indexOf(pl), 3); }
    else { place(pl, 330, 0); others.forEach((o, k) => place(o, k === 0 ? 312 : 280 - k * 20, k === 0 ? 0 : 3)); g.debugUse(it, w.cars.indexOf(others[0]), 3); }
  }, { it, mode });
  // deterministic: fixed 1/30 s frames, and the CSS animations are put at exactly the moment that is captured
  const f0 = await p.evaluate(() => window.__f0);
  for (const m of MOMENTS) {
    await p.waitForFunction(({ f0, k }) => window.__game.frames >= f0 + k, { f0, k: Math.max(1, Math.round(m / 33.3)) }, { timeout: 60000 });
    await p.evaluate((m) => { for (const a of document.getAnimations()) { try { a.pause(); a.currentTime = m; } catch { /* ignore */ } } }, m);
    await p.screenshot({ path: `${out}/${mode}_${it}_${m}.png` }); n++;
  }
  await p.evaluate(() => { window.__game.frozenDt = null; });
  await p.waitForTimeout(1500);
}
console.log(`${n} screenshots in ${out}; console errors:`, errs.slice(0, 5));
await b.close();
