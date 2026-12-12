import { describe, it, expect } from 'vitest';
import { stepGlow, stepSchool } from '../../src/sim/aquaLife.js';
import { calmMusicStep, CALM_BPM, musicStep } from '../../src/audio/soundMath.js';

describe('the glow of the cave', () => {
  const lights = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
  it('lights the light a car is near and leaves the far one dark', () => {
    const lv = [0, 0]; for (let i = 0; i < 30; i++) stepGlow(lv, lights, [{ x: 2, z: 0 }], 1 / 60);
    expect(lv[0]).toBeGreaterThan(0.7); expect(lv[1]).toBe(0);
  });
  it('fades slowly after the car left, but fully', () => {
    const lv = [1, 0]; stepGlow(lv, lights, [{ x: 500, z: 0 }], 1); expect(lv[0]).toBeGreaterThan(0.4); expect(lv[0]).toBeLessThan(0.7);
    for (let i = 0; i < 300; i++) stepGlow(lv, lights, [], 1 / 60); expect(lv[0]).toBe(0);
  });
  it('stays within 0..1 for any input', () => {
    const lv = [0.5, 0.5]; for (let i = 0; i < 100; i++) stepGlow(lv, lights, [{ x: (i % 7) - 3, z: 0 }], 1 / 30); for (const v of lv) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
  });
});

describe('schools of fish', () => {
  const fresh = () => ({ ox: 0, oz: 0, oy: 0, spread: 1 });
  it('scatter away from a close car: pushed away from it, up, and spread out', () => {
    const st = fresh(); for (let i = 0; i < 60; i++) stepSchool(st, 0, 0, [{ x: -8, z: 0 }], 1 / 60);
    expect(st.ox).toBeGreaterThan(1); expect(st.oy).toBeGreaterThan(0); expect(st.spread).toBeGreaterThan(1.5);
  });
  it('ignore a far car, and regroup once the cars are gone', () => {
    const st = fresh(); for (let i = 0; i < 60; i++) stepSchool(st, 0, 0, [{ x: 300, z: 0 }], 1 / 60); expect(st.ox).toBe(0); expect(st.spread).toBe(1);
    st.ox = 10; st.spread = 2.6; for (let i = 0; i < 60 * 40; i++) stepSchool(st, 0, 0, [], 1 / 60); expect(Math.abs(st.ox)).toBeLessThan(0.1); expect(st.spread).toBeLessThan(1.05);
  });
});

describe('the calm music', () => {
  it('is slower than the race music, loops every 64 steps, and every melody note is a soft pentatonic bell', () => {
    expect(CALM_BPM).toBeLessThan(100);
    for (let i = 0; i < 64; i++) { const a = calmMusicStep(i), b = calmMusicStep(i + 64); expect(JSON.stringify(a)).toBe(JSON.stringify(b)); }
    let bells = 0, pads = 0, kicks = 0; for (let i = 0; i < 64; i++) { const n = calmMusicStep(i); if (n.bell) { bells++; expect(n.bell).toBeGreaterThan(100); expect(n.bell).toBeLessThan(2000); } if (n.pad) { pads++; expect(n.pad.length).toBe(4); } if (n.kick) kicks++; }
    expect(bells).toBeGreaterThan(16); expect(pads).toBe(4); expect(kicks).toBe(16);
    let raceBass = 0; for (let i = 0; i < 64; i++) if (musicStep(i).bass) raceBass++; let calmBass = 0; for (let i = 0; i < 64; i++) if (calmMusicStep(i).bass) calmBass++; expect(calmBass).toBeLessThan(raceBass);
  });
});
