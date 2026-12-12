// V8-A: the aquarium track: a closed loop with hills, the coral cave, the ship deck with the whale jump, the secret temple door.
import { describe, it, expect } from 'vitest';
import { CONFIG } from '../../src/config.js';
import { createTrack } from '../../src/sim/TrackModel.js';
import { createWorld } from '../../src/sim/World.js';
import { createCar, stepCar } from '../../src/sim/Car.js';
import { driveSimple, drivePlayerProxy, createBrain } from '../../src/sim/BotDriver.js';
import { createRng } from '../../src/sim/rng.js';
import { isTrackId } from '../../src/sim/tracks/index.js';

const aqua = createTrack('aqua'), L = aqua.lapLength, C = CONFIG.car, DT = 1 / 60;
const B = Object.fromEntries(aqua.branches.map((b) => [b.id, b]));
const tmpA = {}, tmpB = {};

describe('the aquarium track', () => {
  it('is a registered closed loop of 2 laps, about a minute per lap', () => {
    expect(isTrackId('aqua')).toBe(true); expect(aqua.loop).toBe(true); expect(aqua.laps).toBe(2);
    expect(L / C.CRUISE_SPEED).toBeGreaterThan(55); expect(L / C.CRUISE_SPEED).toBeLessThan(68);
  });
  it('the hills: gentle (<= 10 %), above sea level only, and the lap closes at the same height', () => {
    let slope = 0, maxY = 0; for (let i = 1; i < aqua.samples.length; i++) { slope = Math.max(slope, Math.abs(aqua.samples[i].py - aqua.samples[i - 1].py) / aqua.step); maxY = Math.max(maxY, aqua.samples[i].py); }
    expect(slope).toBeLessThan(0.1); expect(maxY).toBeGreaterThan(4);
    const a = aqua.sample(0, tmpA), b = aqua.sample(L, tmpB); expect(Math.abs(a.py - b.py)).toBeLessThan(0.05);
    expect(Math.hypot(a.px - b.px, a.pz - b.pz)).toBeLessThan(0.05);
  });
  it('three branches: the cave, the ship, the temple (secret door); none overlap on the lap and each lies on flat ground where it leaves the road', () => {
    expect(aqua.branches.map((b) => b.id)).toEqual(['cave', 'ship', 'temple']); expect(aqua.branches.map((b) => b.kind)).toEqual(['cave', 'ship', 'secret']);
    for (const b of aqua.branches) { expect(b.end).toBe('merge'); expect(b.entry[1] - b.entry[0]).toBeLessThanOrEqual(8); }
    const s = [...aqua.branches].sort((p, q) => p.sa - q.sa); for (let i = 1; i < s.length; i++) expect(s[i].sa).toBeGreaterThan(s[i - 1].sb + 20);
  });
  it('they leave and rejoin the road in the same place and heading; slopes <= 15 %; bends R >= 45 m', () => {
    for (const b of aqua.branches) {
      const m0 = aqua.sample(b.sa, tmpA), b0 = aqua.sample(b.sa, tmpB, b.index);
      expect(Math.hypot(b0.px - (m0.px + m0.rx * b.entryCenter), b0.pz - (m0.pz + m0.rz * b.entryCenter)), `${b.id} start`).toBeLessThan(0.5); expect(Math.abs(b0.py - m0.py)).toBeLessThan(0.05);
      expect(Math.abs(b0.heading - m0.heading)).toBeLessThan(0.08);
      const m1 = aqua.sample(b.sb, tmpA), b1 = aqua.sample(b.sb, tmpB, b.index);
      expect(Math.hypot(b1.px - (m1.px + m1.rx * b.exitD), b1.pz - (m1.pz + m1.rz * b.exitD)), `${b.id} end`).toBeLessThan(1.2); expect(Math.abs(b1.py - m1.py)).toBeLessThan(0.05);
      expect(Math.abs(b1.heading - m1.heading)).toBeLessThan(0.06);
      let kmax = 0, slope = 0; for (let i = 0; i < b.samples.length; i++) { kmax = Math.max(kmax, Math.abs(b.samples[i].curvature)); if (i) slope = Math.max(slope, Math.abs(b.samples[i].py - b.samples[i - 1].py)); }
      expect(1 / kmax, `${b.id} radius`).toBeGreaterThanOrEqual(45); expect(slope, `${b.id} slope`).toBeLessThanOrEqual(0.15);
    }
    expect(B.temple.samples.reduce((m, p) => Math.max(m, p.py), 0)).toBeGreaterThan(9);       // the island is high above the sea
    expect(B.ship.samples.reduce((m, p) => Math.max(m, p.py), 0)).toBeGreaterThan(6);
  });
  it('every branch is a real shortcut (>= 1.4 s faster than the road)', () => { for (const b of aqua.branches) expect((b.sb - b.sa - b.length) / C.CRUISE_SPEED, b.id).toBeGreaterThan(1.4); });
});

describe('driving the branches', () => {
  const run = (b, d, { lap = 0, steps = 60 * 20, speed = C.CRUISE_SPEED, mult = 0 } = {}) => {
    const car = createCar({ s: b.sa + lap * L - 5, d }); car.speed = speed; car.state = 'driving'; car.lastCheckpointS = 0;
    const log = { routes: new Set(), walls: 0, falls: 0, maxH: 0, minH: 0 };
    for (let i = 0; i < steps; i++) {
      driveSimple(car, aqua, car.route ? 0 : d); if (mult) car.speed = Math.min(car.speed, speed); stepCar(car, DT, aqua, mult ? { steer: car.input?.steer || 0, speedMult: mult } : undefined);
      log.routes.add(car.route); if (car.wallHit) { log.walls++; car.wallHit = false; } if (car.state === 'falling' || car.state === 'respawning') log.falls++; log.maxH = Math.max(log.maxH, car.h); log.minH = Math.min(log.minH, car.h);
      if (car.s > b.sb + lap * L + 90) break;
    }
    return { car, log };
  };
  for (const b of aqua.branches) {
    it(`${b.id}: a car aiming at the entry takes it, drives it without a wall or a fall, and is back on the road (both laps)`, () => {
      for (const lap of [0, 1]) {
        const { car, log } = run(b, b.entryCenter, { lap });
        expect([...log.routes].sort()).toEqual([0, b.index]); expect(log.walls).toBe(0); expect(log.falls).toBe(0); expect(car.respawns).toBe(0); expect(car.route).toBe(0); expect(car.s).toBeGreaterThan(b.sb);
        expect(car.h).toBeLessThan(0.01);
      }
    });
  }
  it('the ship: a normal car flies over the whale and lands on the ramp (it never touches the whale)', () => {
    const { car } = run(B.ship, B.ship.entryCenter); expect(car.whaleHits || 0).toBe(0);
    const c = createCar({ s: 0, d: 0 }); c.route = B.ship.index; c.routeLap = 0; c.state = 'driving'; c.lastCheckpointS = 0; c.s = aqua.gapOf(B.ship.index).s0 - 6; c.speed = C.CRUISE_SPEED;
    let apex = 0; for (let i = 0; i < 60 * 3; i++) { stepCar(c, DT, aqua); apex = Math.max(apex, c.h); } expect(apex).toBeGreaterThan(1.5);       // a visible jump
  });
  it('the ship: every speed from a crawl to a boosted 60 m/s ends back on the road, nobody falls; the whale only bounces slow cars', () => {
    for (const v of [4, 8, 12, 16, 20, 24, 28, 32, 40, 48, 57, 62]) {
      const car = createCar({ s: B.ship.sa + B.ship.u0 * 0 + 200, d: 0 });                  // placed on the branch just before the bow
      car.route = B.ship.index; car.routeLap = 0; car.state = 'driving'; car.lastCheckpointS = 0; car.s = aqua.gapOf(B.ship.index).s0 - 6; car.speed = v;
      let t = 0;
      for (; t < 60 * 30 && car.route === B.ship.index; t++) { car.speed = v < 30 ? Math.min(car.speed, v + 2) : Math.max(car.speed, v); car.input.steer = 0; stepCar(car, DT, aqua); if (car.state !== 'driving') break; }
      expect(car.state, `v=${v}`).toBe('driving'); expect(car.route, `v=${v}`).toBe(0); expect(car.respawns, `v=${v}`).toBe(0);
      if (v >= 30) expect(car.whaleHits || 0, `v=${v} flies over`).toBe(0);
      if (v <= 12) expect(car.whaleHits || 0, `v=${v} bounces`).toBeGreaterThan(0);
    }
  });
});

describe('time saved by each branch (a clean driver, with its pads)', () => {
  const saves = (b) => { const run = (take) => { const d = take ? b.entryCenter : 0, c = createCar({ s: b.sa - 60, d }); c.speed = C.CRUISE_SPEED; c.state = 'driving'; c.lastCheckpointS = 0; let tt = 0;
    for (let i = 0; i < 3000 && c.s < b.sb + 80; i++) { driveSimple(c, aqua, c.route ? 0 : d); stepCar(c, DT, aqua); if (c.wallHit) c.wallHit = false; tt += DT; } return tt; }; return run(false) - run(true); };
  it('every branch is >= 2.5 s faster, and the secret temple is the fastest of all', () => {
    const s = Object.fromEntries(aqua.branches.map((b) => [b.id, saves(b)]));
    for (const id in s) expect(s[id], id).toBeGreaterThan(2.5);
    expect(s.temple).toBeGreaterThan(s.cave + 0.8); expect(s.temple).toBeGreaterThan(s.ship + 0.8);
  });
});

describe('once on a branch the car stays inside it (no way out through the walls)', () => {
  for (const b of aqua.branches) for (const dir of [-1, 1, 0]) {
    it(`${b.id}: full steer ${dir || 'wobble'} for the whole branch never leaves the deck before its end`, () => {
      const car = createCar({ s: b.sa - 3, d: b.entryCenter }); car.speed = C.CRUISE_SPEED; car.state = 'driving'; car.lastCheckpointS = 0;
      let entered = false, maxD = 0;
      for (let i = 0; i < 60 * 25 && car.s < b.sb + 40; i++) {
        car.input.steer = dir || Math.sin(i / 20); stepCar(car, DT, aqua); if (car.wallHit) car.wallHit = false;
        if (car.route === b.index) { entered = true; maxD = Math.max(maxD, Math.abs(car.d)); expect(car.s).toBeLessThan(b.sb + 1); }
        else if (entered) { expect(car.s, 'left the branch early').toBeGreaterThanOrEqual(b.sb - 3); break; }
        expect(car.state).toBe('driving');
      }
      expect(entered).toBe(true); expect(maxD).toBeLessThanOrEqual(b.hw);
    });
  }
});

describe('races on the aquarium', () => {
  for (const seed of [1, 2, 3, 4]) {
    it(`seed ${seed}: 3 bots and a proxy player: everybody finishes both laps, nobody falls or respawns`, () => {
      const w = createWorld({ track: aqua, seed, bots: 3 }); const brain = createBrain(createRng(seed + 9), aqua); w.go(true); const used = new Set();
      for (let i = 0; i < 60 * 230 && !w.done; i++) { drivePlayerProxy(w.player, brain, w); w.step(DT); for (const c of w.cars) if (c.route) used.add(c.route); }
      expect(w.done).toBe(true); expect(w.cars.every((c) => c.respawns === 0 && c.finishTime != null)).toBe(true); expect(used.size).toBeGreaterThanOrEqual(1);
    });
  }
  it('wild driving: nobody falls, nobody leaves the world', () => {
    let bad = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const rng = createRng(seed * 5 + 1); const w = createWorld({ track: aqua, seed, bots: 3 }); w.brains.clear(); w.go(true); const plan = w.cars.map(() => ({ steer: 0, until: 0 }));
      for (let i = 0; i < 60 * 130 && !w.done; i++) {
        w.cars.forEach((c, k) => { if (w.time >= plan[k].until) { plan[k].steer = rng() < 0.3 ? 0 : (rng() < 0.5 ? -1 : 1) * (0.3 + rng() * 0.7); plan[k].until = w.time + 0.3 + rng() * 2.5; } c.input.steer = plan[k].steer; });
        w.step(DT); for (const c of w.cars) { if (c.state === 'falling') bad++; if (!Number.isFinite(c.s + c.d + c.h + c.speed)) bad++; if (c.h < -4) bad++; }
      }
    }
    expect(bad).toBe(0);
  }, 120000);
});
