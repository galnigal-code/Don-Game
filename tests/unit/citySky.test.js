import { describe, it, expect } from 'vitest';
import { CITY_SUN_DIR } from '../../src/render/CitySky.js';
import { LEVELS } from '../../src/render/quality.js';

describe('city sky (V6-A)', () => {
  it('the sun stands well above the road horizon, to the side of the road ahead (never glaring down the track)', () => {
    const elevation = Math.asin(CITY_SUN_DIR.y) * 180 / Math.PI;
    expect(elevation).toBeGreaterThan(12); expect(elevation).toBeLessThan(25);
  });
  it('clouds are off only on the lowest quality level', () => {
    expect(LEVELS.map((l) => l.clouds)).toEqual([false, true, true, true]);
  });
});
