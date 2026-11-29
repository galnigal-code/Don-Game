import * as THREE from 'three';

// The crash barrier that keeps the cars away from the crowd: a low concrete wall along both sides of the city road, just outside the kerb.
// It is left open where a branch leaves the road (alley mouths, ramps), so it never cuts across a branch.
// The sim holds the car so that its side touches the line of this barrier (Car.js, sandLim = hw + runoff).

export const BARRIER_GAP = 1.0;          // the wall starts this far outside the kerb (= the car's half width, rounded up)
export const BARRIER_T = 0.35;

/** True where a branch leaves or joins the road low down (alley mouths, ramps, the secret door): no barrier, no crowd, no flares there. */
export function mouthPredicate(track, radius = 9.5) {
  const near = [];                                          // low parts of the branches: the barrier must not cross them
  for (const br of track.branches || []) for (let i = 0; i < br.samples.length; i += 2) if (br.samples[i].py < 5) near.push(br.samples[i]);
  return (x, z) => near.some((q) => (q.px - x) ** 2 + (q.pz - z) ** 2 < radius * radius);
}

/**
 * The roadside fence (V6-B): a low concrete foot with a see-through metal fence on top (the crowd shows through it), and a planter with a bush
 * every ~16 m on the outside. Same line as before (the sim holds the car's side at the foot), open at branch mouths. 3 draw calls.
 */
export function buildBarrier(track) {
  const hw = track.samples[0].halfWidth, a = hw + track.runoff + BARRIER_GAP, b = a + BARRIER_T;
  const open = mouthPredicate(track);
  const N = track.samples.length - 1, STEP = 2, FOOT = 0.32, FENCE_H = 0.95;
  const fp = [], fi = [], fu = [], mp = [], mi = [];
  let fv = 0, mv = 0, dist = 0;
  const addQuad = (pos, idx, v0, p0, p1, p2, p3, uv, uvs) => { for (const p of [p0, p1, p2, p3]) pos.push(...p); idx.push(v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2); if (uv) uv.push(...uvs); };
  const planters = [];
  for (const side of [-1, 1]) {
    for (let k = 0; k + STEP <= N; k += STEP) {
      const s0 = track.samples[k], s1 = track.samples[k + STEP], seg = Math.hypot(s1.px - s0.px, s1.pz - s0.pz);
      const P = (sm, lat, y) => [sm.px + sm.rx * side * lat, sm.py + y, sm.pz + sm.rz * side * lat];
      const d0 = k * track.step / 2.5, d1 = (k + STEP) * track.step / 2.5;
      if (open(P(s0, a, 0)[0], P(s0, a, 0)[2]) || open(P(s1, a, 0)[0], P(s1, a, 0)[2])) continue;
      addQuad(mp, mi, mv, P(s0, a, 0), P(s0, a, FOOT), P(s1, a, 0), P(s1, a, FOOT)); mv += 4;                                  // foot: inner face
      addQuad(mp, mi, mv, P(s0, b, 0), P(s0, b, FOOT), P(s1, b, 0), P(s1, b, FOOT)); mv += 4;                                  // outer face
      addQuad(mp, mi, mv, P(s0, a, FOOT), P(s0, b, FOOT), P(s1, a, FOOT), P(s1, b, FOOT)); mv += 4;                            // top
      const m = (a + b) / 2;                                                                                                    // the fence: one vertical panel on the foot
      addQuad(fp, fi, fv, P(s0, m, FOOT), P(s0, m, FOOT + FENCE_H), P(s1, m, FOOT), P(s1, m, FOOT + FENCE_H), fu, [d0, 0, d0, 1, d1, 0, d1, 1]); fv += 4;
      if (k % 8 === 0 && (k / 8) % 8 === 0) planters.push({ x: s0.px + s0.rx * side * (b + 0.9), z: s0.pz + s0.rz * side * (b + 0.9), y: s0.py });
      void seg; void dist;
    }
  }
  const group = new THREE.Group();
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3)); mg.setIndex(mi); mg.computeVertexNormals();
  group.add(new THREE.Mesh(mg, new THREE.MeshLambertMaterial({ color: 0xb4aeb6, side: THREE.DoubleSide })));
  const tex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); g.clearRect(0, 0, 128, 64);
    g.fillStyle = '#cdd3da'; g.fillRect(0, 4, 128, 5); g.fillRect(0, 55, 128, 5); for (let x = 6; x < 128; x += 14) g.fillRect(x, 4, 3, 56); g.fillRect(0, 0, 6, 64);
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2)); fg.setIndex(fi); fg.computeVertexNormals();
  group.add(new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide })));
  if (planters.length) {
    const box = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.7, 1.1), new THREE.MeshLambertMaterial({ color: 0x8a8580 }), planters.length);
    const bush = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.7, 1), new THREE.MeshLambertMaterial({ color: 0x4f9a3a }), planters.length);
    const M = new THREE.Matrix4(), S = new THREE.Matrix4().makeScale(1, 0.85, 1);
    planters.forEach((p, i) => { M.makeTranslation(p.x, p.y + 0.35, p.z); box.setMatrixAt(i, M); M.makeTranslation(p.x, p.y + 1.0, p.z).multiply(S); bush.setMatrixAt(i, M); });
    box.frustumCulled = bush.frustumCulled = false; group.add(box, bush);
  }
  group.userData.outer = b;
  return group;
}
