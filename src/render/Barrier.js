import * as THREE from 'three';

// The crash barrier that keeps the cars away from the crowd: a low concrete wall along both sides of the city road, just outside the kerb.
// It is left open where a branch leaves the road (alley mouths, ramps), so it never cuts across a branch.
// The sim holds the car so that its side touches the line of this barrier (Car.js, sandLim = hw + runoff).

export const BARRIER_GAP = 1.0;          // the wall starts this far outside the kerb (= the car's half width, rounded up)
export const BARRIER_H = 0.95, BARRIER_T = 0.35;

/** True where a branch leaves or joins the road low down (alley mouths, ramps, the secret door): no barrier, no crowd, no flares there. */
export function mouthPredicate(track, radius = 9.5) {
  const near = [];                                          // low parts of the branches: the barrier must not cross them
  for (const br of track.branches || []) for (let i = 0; i < br.samples.length; i += 2) if (br.samples[i].py < 5) near.push(br.samples[i]);
  return (x, z) => near.some((q) => (q.px - x) ** 2 + (q.pz - z) ** 2 < radius * radius);
}

export function buildBarrier(track) {
  const hw = track.samples[0].halfWidth, a = hw + track.runoff + BARRIER_GAP, b = a + BARRIER_T;
  const open = mouthPredicate(track);
  const pos = [], idx = [], N = track.samples.length - 1, STEP = 2;
  let vtx = 0;
  const quad = (p0, p1, p2, p3) => { for (const p of [p0, p1, p2, p3]) pos.push(...p); idx.push(vtx, vtx + 1, vtx + 2, vtx + 1, vtx + 3, vtx + 2); vtx += 4; };
  for (const side of [-1, 1]) {
    for (let k = 0; k + STEP <= N; k += STEP) {
      const s0 = track.samples[k], s1 = track.samples[k + STEP];
      const P = (sm, lat, y) => [sm.px + sm.rx * side * lat, sm.py + y, sm.pz + sm.rz * side * lat];
      if (open(...[P(s0, a, 0)[0], P(s0, a, 0)[2]]) || open(P(s1, a, 0)[0], P(s1, a, 0)[2])) continue;
      quad(P(s0, a, 0), P(s0, a, BARRIER_H), P(s1, a, 0), P(s1, a, BARRIER_H));            // inner face
      quad(P(s0, b, 0), P(s0, b, BARRIER_H), P(s1, b, 0), P(s1, b, BARRIER_H));            // outer face
      quad(P(s0, a, BARRIER_H), P(s0, b, BARRIER_H), P(s1, a, BARRIER_H), P(s1, b, BARRIER_H));   // top
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xb9b2bc, side: THREE.DoubleSide }));
  mesh.userData.outer = b;
  return mesh;
}
