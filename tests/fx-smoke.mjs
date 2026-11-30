// V7-B: the weapon effects really appear on the screen. Run: npm run build && npm run preview &  then  node tests/fx-smoke.mjs
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const { chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright');
const base = process.argv[2] || 'http://localhost:4173/Don-Game/';
const problems = [];
const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) problems.push(t); };
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 844, height: 390 } });
const errs = [];
p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/vibrate/.test(m.text())) errs.push(m.text()); });
await p.goto(`${base}?autopilot=1&fast=1&skipCalib=1&seed=1&track=city&quality=2`);
await p.waitForTimeout(9000);

async function scene(item, mode) {
  await p.evaluate(({ item, mode }) => {
    const g = window.__game, w = g.world, pl = w.player; g.autopilot = false; w.entities.length = 0; g.rig.snap = true; g.fx.reset(); document.getAnimations().forEach((a) => a.cancel()); g.frozenDt = 1 / 30; window.__f0 = g.frames;
    const others = w.cars.filter((c) => c !== pl);
    const place = (c, s, d) => { c.route = 0; c.s = s; c.d = d; c.h = 0; c.vy = 0; c.speed = 30; c.state = 'driving'; c.hit.kind = null; c.hit.t = 0; c.invulnT = 0; c.shieldT = 0; c.rocketT = 0; c.shrinkT = 0; c.inkT = 0; c.gunShotsLeft = 0; c.oilTrailT = 0; c.item = null; };
    if (mode === 'shoot') { place(pl, 300, 0); others.forEach((o, k) => place(o, 330 + k * 22, k % 2 ? 2.5 : -2.5)); g.debugUse(item, w.cars.indexOf(pl), 3); }
    else { place(pl, 330, 0); others.forEach((o, k) => place(o, k === 0 ? 312 : 280 - k * 20, k === 0 ? 0 : 3)); g.debugUse(item, w.cars.indexOf(others[0]), 3); }
  }, { item, mode });
  await p.waitForFunction(() => window.__game.frames >= window.__f0 + 6, null, { timeout: 60000 });
}
const dom = (sel) => p.evaluate((sel) => { const e = document.querySelector(sel); return e ? { text: e.textContent, cls: e.className, n: e.children.length, hidden: e.hidden } : null; }, sel);

await scene('lightning', 'hit'); let t = await dom('#fx-title'), f = await dom('#fx-flash');
ok(t.text.includes('זאפ') && t.cls.includes('go'), 'lightning on the player: the title "זאפ!"'); ok(f.cls.includes('go'), 'lightning on the player: a white flash');
ok(await p.evaluate(() => window.__game.world.player.hit.kind === 'zap' && window.__game.world.player.shrinkT > 0), 'lightning on the player: zap and shrink');
await scene('lightning', 'shoot'); ok((await dom('#fx-note')).text.includes('פגעת'), 'lightning by the player: a note says who was hit');
ok(await p.evaluate(() => { let n = 0; window.__game.scene.traverse((o) => { if (o.isMesh && o.visible && o.geometry.attributes.position && o.geometry.attributes.position.count === 60 && o.material.blending === 2) n++; }); return n; }) >= 1, 'lightning by the player: a bolt from the sky is on screen');
await scene('ice', 'hit'); ok((await dom('#fx-frost')).cls.includes('on'), 'ice on the player: frost on the screen'); ok((await dom('#fx-title')).text.includes('קפוא'), 'ice on the player: the title "קפוא!"');
await scene('missile', 'hit'); await p.waitForFunction(() => window.__game.frames >= window.__f0 + 40, null, { timeout: 60000 });
ok(await p.evaluate(() => window.__game.world.player.hit.kind === 'launch' || window.__game.world.player.invulnT > 0), 'a giant missile hits the player');
await scene('ink', 'hit'); ok((await dom('#fx-ink')).n === 6, 'ink on the player: 6 blobs on the screen'); ok((await dom('#fx-title')).text.includes('דיו'), 'ink on the player: the title');
await scene('ink', 'shoot'); await p.waitForFunction(() => window.__game.frames >= window.__f0 + 3, null, { timeout: 60000 });
ok((await dom('#fx-note')).text.includes('🦑'), 'ink by the player: a note says how many were hit');
await scene('rocket', 'shoot'); ok((await dom('#fx-speed')).cls.includes('on'), 'rocket: speed lines'); ok((await dom('#fx-title')).text.includes('טיל'), 'rocket: the title');
await scene('gun', 'shoot'); ok(await p.evaluate(() => window.__game.views[0].fx?.barrel.visible === true), 'minigun: the rotating barrel is on the roof');
await scene('shield', 'hit'); // the bot has no shield: nothing to reflect, but nothing must break
await scene('bowling', 'shoot'); await scene('oil', 'shoot');
ok(errs.length === 0, `no console errors ${errs.slice(0, 2).join(' | ')}`);
await b.close();
if (problems.length) { console.log('\nFX SMOKE FAILED (' + problems.length + ')'); process.exit(1); }
console.log('\nFX SMOKE OK');
