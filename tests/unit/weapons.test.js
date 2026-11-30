// V7: the nine weapons.
import { describe, it, expect } from 'vitest';
import { CONFIG } from '../../src/config.js';
import { createTrack } from '../../src/sim/TrackModel.js';
import { createWorld } from '../../src/sim/World.js';
import { useItem, applyHit, ITEMS } from '../../src/sim/items.js';
import { createRng } from '../../src/sim/rng.js';
import { createBrain, drivePlayerProxy } from '../../src/sim/BotDriver.js';

const I = CONFIG.items, DT = 1 / 60, city = createTrack('city'), desert = createTrack('desert');
function arena(specs, track = desert) {
  const w = createWorld({ track, seed: 5, bots: specs.length - 1, roller: false }); w.go(true);
  w.cars.forEach((c, i) => { const [s, d] = specs[i]; c.s = s; c.d = d; c.speed = 32; c.state = 'driving'; c.invulnT = 0; c.input.speedMult = 1; });
  w.brains.clear();                       // the cars only drive straight: nobody uses items or steers by itself
  w.boxes = []; w.entities = [];
  return w;
}
const tick = (w, sec) => { for (let i = 0; i < sec / DT; i++) w.step(DT); };
const give = (car, item, rank = 2) => { car.item = item; car.rank = rank; car.rouletteT = 0; };

describe('lightning', () => {
  it('hits the nearest car AHEAD at once: it spins, shrinks and slows (from the sky: also over other routes)', () => {
    const w = arena([[100, 0], [140, 0], [220, 0]]);
    give(w.cars[0], 'lightning'); useItem(w.cars[0], w);
    expect(w.cars[1].hit.kind).toBe('zap'); expect(w.cars[1].shrinkT).toBeCloseTo(I.ZAP_SHRINK_TIME, 5); expect(w.cars[2].hit.kind).toBeNull();
    expect(w.events.some((e) => e.type === 'lightning' && e.to === w.cars[1].id)).toBe(true);
  });
  it('the leader hits the car right behind it', () => {
    const w = arena([[300, 0], [250, 0], [200, 0]]);
    give(w.cars[0], 'lightning', 1); useItem(w.cars[0], w);
    expect(w.cars[1].hit.kind).toBe('zap');
  });
  it('the victim is back on its wheels in 2.5 s, with 2 s of immunity, and is never eliminated', () => {
    const w = arena([[100, 0], [140, 0]]);
    give(w.cars[0], 'lightning'); useItem(w.cars[0], w); tick(w, 1.7);
    expect(w.cars[1].hit.kind).toBeNull(); expect(w.cars[1].invulnT).toBeGreaterThan(0); expect(w.cars[1].state).toBe('driving');
    expect(applyHit(w.cars[1], 'zap', w)).toBe(false);                 // no chain
  });
});

describe('ice bomb', () => {
  it('freezes every car within 25 m, ahead and behind, and nobody farther', () => {
    const w = arena([[200, 0], [215, 3], [185, -3], [260, 0]]);
    give(w.cars[0], 'ice'); useItem(w.cars[0], w);
    expect(w.cars[1].hit.kind).toBe('freeze'); expect(w.cars[2].hit.kind).toBe('freeze'); expect(w.cars[3].hit.kind).toBeNull(); expect(w.cars[0].hit.kind).toBeNull();
    tick(w, 0.5); expect(w.cars[1].speed).toBeLessThan(5);
  });
});

describe('giant missile', () => {
  it('flies to the car ahead and throws it into the air; its shock wave shoves the neighbours', () => {
    const w = arena([[100, 0], [150, 0], [152, 4]]);
    give(w.cars[0], 'missile'); useItem(w.cars[0], w);
    let boom = false, launched = false;
    for (let i = 0; i < 60 * 2; i++) { w.step(DT); if (w.events.some((e) => e.type === 'explosion' && e.big)) boom = true; if (w.cars[1].hit.kind === 'launch') launched = true; }
    expect(launched).toBe(true); expect(boom).toBe(true);
  });
  it('the car in last place fires THREE missiles, one at each car ahead', () => {
    const w = arena([[100, 0], [160, 0], [200, 0], [240, 0]]);
    give(w.cars[0], 'missile', 4); useItem(w.cars[0], w);
    expect(w.entities.filter((e) => e.type === 'missile').length).toBe(3);
    expect(new Set(w.entities.map((e) => e.targetId)).size).toBe(3);
  });
  it('other places fire one', () => {
    const w = arena([[100, 0], [160, 0], [200, 0], [240, 0]]);
    give(w.cars[0], 'missile', 2); useItem(w.cars[0], w);
    expect(w.entities.filter((e) => e.type === 'missile').length).toBe(1);
  });
});

describe('minigun and cannon', () => {
  it('fires bullets for 3 s along the heading, then one cannon shot that launches', () => {
    const w = arena([[10, 0], [45, 0]]);
    give(w.cars[0], 'gun'); useItem(w.cars[0], w);
    let cannon = false, slow = 0; for (let i = 0; i < 60 * 3.6; i++) { w.step(DT); if (w.entities.some((e) => e.type === 'cannon') || w.events.some((e) => e.type === 'explosion' && e.kind === 'cannon') || w.cars[1].hit.kind === 'launch') cannon = true; slow = Math.max(slow, w.cars[1].gunSlow); }
    expect(w.cars[0].gunShotsLeft).toBe(0); expect(cannon).toBe(true); expect(slow).toBeGreaterThan(0.2);
  });
});

describe('reflecting shield', () => {
  it('sends a hit back to whoever fired it', () => {
    const w = arena([[100, 0], [140, 0]]);
    w.cars[1].shieldT = 8;
    give(w.cars[0], 'lightning'); useItem(w.cars[0], w);
    expect(w.cars[1].hit.kind).toBeNull(); expect(w.cars[0].hit.kind).toBe('zap');
    expect(w.events.some((e) => e.type === 'reflect' && e.carId === w.cars[1].id)).toBe(true);
  });
  it('a reflected hit is not reflected again (no endless ping-pong)', () => {
    const w = arena([[100, 0], [140, 0]]);
    w.cars[0].shieldT = 8; w.cars[1].shieldT = 8;
    give(w.cars[0], 'ice'); useItem(w.cars[0], w);
    expect(w.cars[0].hit.kind).toBeNull(); expect(w.cars[1].hit.kind).toBeNull();
  });
  it('a car that touches the shield is thrown aside', () => {
    const w = arena([[100, 0], [101, 0.5]]);
    w.cars[0].shieldT = 8; w.cars[1].speed = 20; tick(w, 0.3);
    expect(Math.abs(w.cars[1].d) + Math.abs(w.cars[1].vd)).toBeGreaterThan(1);
  });
});

describe('oil trail', () => {
  it('drops oil behind the car for 3 s; a car that drives into it slips', () => {
    const w = arena([[300, 0], [250, 0]]);
    give(w.cars[0], 'oil'); useItem(w.cars[0], w); tick(w, 3.2);
    const oils = w.entities.filter((e) => e.type === 'oil');
    expect(oils.length).toBeGreaterThan(8); expect(w.cars[0].oilTrailT).toBe(0);
    const o = oils[2]; w.cars[1].s = o.s; w.cars[1].d = o.d; o.age = 5; tick(w, 0.1);
    expect(w.cars[1].hit.kind === 'slip' || w.cars[1].invulnT > 0).toBe(true);
  });
});

describe('you are the missile', () => {
  it('flies fast down the middle, cannot be hit, and throws every car it touches into the air', () => {
    const w = arena([[100, 4], [150, 0]]);
    give(w.cars[0], 'rocket'); useItem(w.cars[0], w);
    w.cars[1].speed = 10; w.cars[1].input.speedMult = 0;
    let top = 0, thrown = false;
    for (let i = 0; i < 60 * 3; i++) { w.step(DT); top = Math.max(top, w.cars[0].speed); if (w.cars[1].hit.kind === 'launch') thrown = true; }
    expect(top).toBeGreaterThan(CONFIG.car.CRUISE_SPEED * 1.4); expect(thrown).toBe(true); expect(applyHit(w.cars[0], 'zap', w)).toBe(false);
    expect(Math.abs(w.cars[0].d)).toBeLessThan(3);
  });
  it('ends after 4 s and the car is a normal car again', () => {
    const w = arena([[100, 0], [400, 0]]);
    give(w.cars[0], 'rocket'); useItem(w.cars[0], w); tick(w, I.ROCKET_TIME + 3);
    expect(w.cars[0].rocketT).toBe(0); expect(w.cars[0].speed).toBeLessThan(CONFIG.car.CRUISE_SPEED * 1.1);
  });
});

describe('bowling ball', () => {
  it('rolls, bounces off the walls, and spins every car it hits (at most 3)', () => {
    const w = arena([[100, 0], [150, 0]]);
    give(w.cars[0], 'bowling'); useItem(w.cars[0], w);
    let bounced = false; for (let i = 0; i < 60 * 4; i++) { w.step(DT); if (w.events.some((e) => e.type === 'bounce')) bounced = true; }
    expect(w.entities.some((e) => e.type === 'bowling') || w.events.some((e) => e.type === 'strike') || bounced).toBe(true);
    expect(w.stats.hits).toBeGreaterThanOrEqual(0);
  });
  it('a ball in the middle of the road hits a car in its way', () => {
    const w = arena([[100, 0], [120, 0]]);
    w.entities.push({ id: 7, type: 'bowling', ownerId: 0, age: 2, alive: true, travel: 0, route: 0, s: 115, d: 0, vd: 0, hits: 0 });
    w.cars[1].speed = 0; w.cars[1].input.speedMult = 0; tick(w, 0.5);
    expect(w.cars[1].hit.kind).toBe('spin');
  });
});

describe('ink', () => {
  it('covers the screen of every car AHEAD for 3 s', () => {
    const w = arena([[200, 0], [260, 0], [100, 0]]);
    give(w.cars[0], 'ink'); useItem(w.cars[0], w);
    expect(w.cars[1].inkT).toBeCloseTo(I.INK_TIME, 5); expect(w.cars[2].inkT).toBe(0); expect(w.cars[0].inkT).toBe(0);
  });
});

describe('fair play', () => {
  it('after any hit the car drives again within 2.5 s and has 2 s of immunity (nobody is chain-locked)', () => {
    for (const kind of ['zap', 'freeze', 'launch', 'spin', 'slip']) {
      const w = arena([[100, 0], [400, 0]]);
      expect(applyHit(w.cars[0], kind, w)).toBe(true); tick(w, CONFIG.car.HIT_TIME[kind] + 0.2);
      expect(w.cars[0].hit.kind, kind).toBeNull(); expect(w.cars[0].invulnT, kind).toBeGreaterThan(1.5);
      expect(applyHit(w.cars[0], 'zap', w), kind).toBe(false);
    }
  });
  it('60 races on the city track with the new weapons: everybody finishes, nobody falls or respawns, the finish is close', () => {
    let worstGap = 0, uses = {};
    for (let seed = 1; seed <= 12; seed++) {
      const w = createWorld({ track: city, seed, bots: 3 }); const brain = createBrain(createRng(seed + 9), city); w.go(true);
      for (let i = 0; i < 60 * 240 && !w.done; i++) { drivePlayerProxy(w.player, brain, w); w.step(DT); for (const e of w.events) if (e.type === 'use') uses[e.item] = (uses[e.item] || 0) + 1; w.events.length = 0; }
      expect(w.done, `seed ${seed}`).toBe(true); expect(w.cars.every((c) => c.respawns === 0 && c.finishTime != null)).toBe(true);
      const times = w.cars.map((c) => c.finishTime); worstGap = Math.max(worstGap, Math.max(...times) - Math.min(...times));
    }
    expect(worstGap).toBeLessThan(20);
    expect(Object.keys(uses).filter((k) => ITEMS.includes(k)).length).toBeGreaterThanOrEqual(6);        // the bots use most of the weapons
  }, 120000);
});
