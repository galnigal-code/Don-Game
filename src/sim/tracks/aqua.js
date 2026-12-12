// The aquarium in the sea: a closed loop of 2 laps, ~2 km (60 s) per lap, drawn from the city's flowing corner layout.
// The main road runs inside a glass tunnel with gentle hills (loopHeight). Three branches replace the road for a stretch:
//  - the dark coral CAVE (a corner-cutting shortcut, like an alley),
//  - the sunken SHIP: climb onto the deck, jump from the bow over a whale onto a landing ramp (a slow car lands on the whale, which bounces
//    it onto the ramp: nobody falls),
//  - the SECRET temple door: climbs out of the sea to a tropical island above the water, then dives back through a glass tunnel.
import { turtle, cornerCut, SEGMENTS } from './city.js';

export const AQUA_POINTS = turtle(SEGMENTS);
const sm01 = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
/** a straight-ish ramp with softened ends: 0 before `a`, 1 after `b` (max slope = 1.2 x the average) */
const ramp = (u, a, b) => { const t = Math.max(0, Math.min(1, (u - a) / (b - a))); return 0.6 * t + 0.4 * sm01(t); };

/** Gentle hills of the main road (metres above the sea-level road), only where no branch replaces it. Max slope ~8 %. */
export const HILLS = [{ from: 40, to: 320, amp: 7 }, { from: 880, to: 1110, amp: 5 }];
export function loopHeight(s) {
  let y = 0;
  for (const h of HILLS) if (s > h.from && s < h.to) y += (h.amp / 2) * (1 - Math.cos((2 * Math.PI * (s - h.from)) / (h.to - h.from)));
  return y;
}

/** Heights along a path as a function of its fraction u (0..1) of the arc length: sums of ramps. */
function heights(pts, fn) {
  const u = [0]; for (let i = 1; i < pts.length; i++) u.push(u[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  const U = u[u.length - 1]; pts.forEach((p, i) => { p.y = fn(u[i] / U); });
  return U;
}

const GAP_LEN = 28;                                   // the whale's gap (main metres)
const SHIP = { sa: 1130, sb: 1495, u0: 0.43 };
const gapS0 = SHIP.sa + SHIP.u0 * (SHIP.sb - SHIP.sa), gapS1 = gapS0 + GAP_LEN;
export const WHALE_GAP = { s0: gapS0, s1: gapS1, depth: 3.6 };

export const BRANCHES = [
  { id: 'cave', kind: 'cave', hw: 5.5, sa: 530, sb: 850, end: 'merge', entry: [3.2, 9.2], exact: true,
    boxes: [{ u: 0.55, d: -2 }, { u: 0.55, d: 2 }], pads: [{ u: 0.24, d: 0 }],
    path: (m) => cornerCut(m, 530, 850, 6.2, 75) },
  { id: 'ship', kind: 'ship', hw: 5.5, sa: SHIP.sa, sb: SHIP.sb, end: 'merge', entry: [2.6, 8.6], exact: true,
    boxes: [{ u: 0.25, d: -2 }, { u: 0.25, d: 2 }, { u: 0.7, d: 0 }], pads: [{ u: 0.2, d: 0 }],
    gap: WHALE_GAP,
    path: (m) => {
      const pts = cornerCut(m, SHIP.sa, SHIP.sb, 5.6, 75);
      const u1 = SHIP.u0 + GAP_LEN / (SHIP.sb - SHIP.sa);
      heights(pts, (u) => 7.5 * ramp(u, 0.08, 0.32) - 7.5 * (1 - 6 / 7.5) * sm01((u - SHIP.u0) / (u1 - SHIP.u0)) - 6 * ramp(u, u1 + 0.04, 0.88));
      return pts;
    } },
  { id: 'temple', kind: 'secret', hw: 5, sa: 1525, sb: 1860, end: 'merge', entry: [7.6, 10.6], exact: true,
    boxes: [{ u: 0.5, d: -2.2 }, { u: 0.5, d: 2.2 }], pads: [{ u: 0.3, d: 0 }, { u: 0.74, d: 0 }],
    path: (m) => {
      const pts = cornerCut(m, 1525, 1860, 9, 75);
      heights(pts, (u) => 11 * ramp(u, 0.06, 0.5) - 11 * ramp(u, 0.56, 0.98));
      return pts;
    } },
];

export const aqua = {
  id: 'aqua', name: 'אקווריום בים', style: 'aqua', loop: true, laps: 2,
  points: AQUA_POINTS, segments: [], ramps: [], branches: BRANCHES, loopHeight,
  mainPads: [{ s: 62, d: -4 }, { s: 1740, d: -4 }, { s: 1020, d: 4 }],
  obstacles: [], heightAt: () => 0,
  leadIn: 40, runOut: 120, runoff: 1.6,
};
