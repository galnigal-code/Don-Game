import { describe, it, expect } from 'vitest';
import { createTrack } from '../../src/sim/TrackModel.js';
import { createWorld } from '../../src/sim/World.js';
import { stepBoxes } from '../../src/sim/items.js';

describe('boxes and pads on elevated decks can be collected', () => {
  const track = createTrack('city');
  const world = createWorld({ track, seed: 1, bots: 0 });
  it('every branch box is picked up by a car standing on its deck', () => {
    const boxes = world.boxes.filter((b) => b.route);
    expect(boxes.length).toBeGreaterThan(8);
    for (const b of boxes) {
      const car = world.player; world.boxes.forEach((x) => { x.t = 0; });
      car.state = 'driving'; car.route = b.route; car.s = b.s; car.d = b.d; car.item = null; car.rouletteT = 0;
      car.h = track.groundHeight(car.s, car.route); b.t = 0;
      stepBoxes(world, 0.016);
      expect(b.t, `box ${b.id} route ${b.route} h=${car.h.toFixed(1)}`).toBeGreaterThan(0);
    }
  });
});

describe('a fast or slow-frame car cannot skip over a box', () => {
  it('a car moving 8 m per step still picks the box up', () => {
    const track = createTrack('city'), world = createWorld({ track, seed: 3, bots: 0 }), car = world.player, b = world.boxes.find((x) => !x.route);
    world.boxes.forEach((x) => { x.t = 0; });
    car.state = 'driving'; car.route = 0; car.d = b.d; car.item = null; car.rouletteT = 0; car.h = 0;
    car.s = b.s - 5; stepBoxes(world, 0.03); expect(b.t).toBe(0);        // not there yet
    car.s = b.s + 3; stepBoxes(world, 0.03);                              // jumped over it in one step
    expect(b.t).toBeGreaterThan(0);
  });
});
