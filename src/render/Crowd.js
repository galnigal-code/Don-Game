import * as THREE from 'three';
import { createRng } from '../sim/rng.js';
import { BARRIER_GAP, BARRIER_T, mouthPredicate } from './Barrier.js';

// The crowd of an illegal street race: people on the pavements (dancing, waving, some with chequered flags), red flares along the kerb.
// A few instanced meshes; only the people near the camera are animated; the number shown follows the quality level.

const HOODIES = [0x1b1b1f, 0xb3202a, 0x23324f, 0x4a5530, 0xe8e4dc, 0xff7a00, 0x3ad1ff, 0x6b2a7a];
const PANTS = [0x23324f, 0x1b1b1f, 0x4a4a52, 0x2a3e6a, 0xd8d0c0, 0x5a4a3a];
const SKINS = [0xf1c7a5, 0xd9a27a, 0xa86a45, 0x6e4126];
const FLAGS = [0xffffff, 0xff3b3b, 0xffd23f, 0x3ad1ff];

/** Where people may stand: on the pavements of the main road, thick near the start line, never near a branch (alley mouths, door, ramps). */
export function crowdPlaces(track, rng = createRng(21)) {
  const hw = track.samples[0].halfWidth, R = track.runoff, lat0 = hw + R + BARRIER_GAP + BARRIER_T + 0.7, lat1 = lat0 + 3.4;      // behind the crash barrier
  const avoid = [];
  for (const b of track.branches || []) for (let i = 0; i < b.samples.length; i += 2) { const p = b.samples[i]; if (p.py < 3) avoid.push(p); }
  for (const b of track.branches || []) if (b.building) for (let sv = b.building.s0 - 14; sv <= b.building.s1 + 14; sv += 6) { const q = track.sample(sv); avoid.push({ px: q.px + q.rx * b.building.dIn, pz: q.pz + q.rz * b.building.dIn }); }
  const places = [];
  for (let i = 0; i < track.samples.length - 1; i += 3) {
    const sm = track.samples[i], distStart = Math.min(sm.s, track.lapLength - sm.s);
    const dens = distStart < 90 ? 0.95 : distStart < 250 ? 0.62 : 0.5;
    for (const side of distStart < 90 ? [-1, 1, -1, 1] : [-1, 1]) {            // two rows of people near the start line
      if (rng() > dens) continue;
      const lat = side * (lat0 + rng() * (lat1 - lat0)), x = sm.px + sm.rx * lat, z = sm.pz + sm.rz * lat;
      if (avoid.some((q) => (q.px - x) ** 2 + (q.pz - z) ** 2 < 15 * 15)) continue;
      places.push({ x, y: sm.py + 0.14, z, face: Math.atan2(-side * sm.rx, -side * sm.rz), ph: rng() * 6.28, sp: 4 + rng() * 5, flag: rng() < 0.12, wave: rng() < 0.6, side });
    }
  }
  for (let i = places.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [places[i], places[j]] = [places[j], places[i]]; }     // random order: any prefix is an even thinning
  return places;
}

export function createCrowd(track) {
  const rng = createRng(33), places = crowdPlaces(track, rng), N = places.length, group = new THREE.Group();
  const col = new THREE.Color(), mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  // A POOL of people: only the ones near the camera are drawn (the same slots are re-used as the car moves on), so the crowd can be
  // as dense as we like along the whole lap while the triangle count stays fixed.
  const POOL = 340, RADIUS = 230;
  const mk = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.frustumCulled = false; m.count = 0; group.add(m); return m; };
  const legs = mk(new THREE.BoxGeometry(0.36, 0.8, 0.26).translate(0, 0.4, 0), new THREE.MeshLambertMaterial(), POOL);
  const body = mk(new THREE.CylinderGeometry(0.26, 0.3, 0.72, 5), new THREE.MeshLambertMaterial(), POOL);
  const head = mk(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshLambertMaterial(), POOL);
  const arms = mk(new THREE.BoxGeometry(0.11, 0.7, 0.11).translate(0, 0.35, 0), new THREE.MeshLambertMaterial(), POOL * 2);
  const flagTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 40; const g = c.getContext('2d'); for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(i * 8, j * 8, 8, 8); } return new THREE.CanvasTexture(c); })();
  const FLAGP = 60;
  const poles = mk(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5).translate(0, 1.1, 0), new THREE.MeshLambertMaterial({ color: 0x222222 }), FLAGP);
  const cloth = mk(new THREE.PlaneGeometry(1.1, 0.7).translate(0.55, 0, 0), new THREE.MeshLambertMaterial({ map: flagTex, side: THREE.DoubleSide }), FLAGP);
  places.forEach((p, i) => { p.k = 0.92 + ((i * 37) % 17) / 100; p.sh = HOODIES[i % HOODIES.length]; p.sk = SKINS[(i * 7) % SKINS.length]; p.pa = PANTS[(i * 5) % PANTS.length]; p.fc = FLAGS[i % FLAGS.length]; });
  const slot = new Int32Array(POOL).fill(-1);                     // which person is in each slot

  // red flares held up behind the barrier: a thin stick with a glowing tip, never at a branch mouth (a red dot there looks like an obstacle)
  const stick = mk(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 5).translate(0, 0.45, 0), new THREE.MeshBasicMaterial({ color: 0x5a1010 }), 90);
  const tip = mk(new THREE.ConeGeometry(0.16, 0.5, 6).translate(0, 0.25, 0), new THREE.MeshBasicMaterial({ color: 0xff5a2a }), 90);
  { let nf = 0; const rr = createRng(5), lat = track.samples[0].halfWidth + track.runoff + BARRIER_GAP + BARRIER_T + 1.2, mouth = mouthPredicate(track, 14);
    for (let i = 0; i < track.samples.length - 1 && nf < 90; i += 17) for (const side of [-1, 1]) { if (nf >= 90 || rr() < 0.5) continue; const sm = track.samples[i];
      const x = sm.px + sm.rx * side * lat, z = sm.pz + sm.rz * side * lat; if (mouth(x, z)) continue;
      mtx.makeTranslation(x, sm.py + 1.15, z); stick.setMatrixAt(nf, mtx); mtx.makeTranslation(x, sm.py + 2.05, z); tip.setMatrixAt(nf, mtx); nf++; }
    stick.count = tip.count = nf; stick.instanceMatrix.needsUpdate = tip.instanceMatrix.needsUpdate = true; }

  let shown = POOL, drawn = 0, nearFlags = 0;
  const near = [];
  const setPose = (p, i, t) => {
    const hop = Math.max(0, Math.sin(t * p.sp + p.ph)) * 0.25;
    e.set(0, p.face, 0); q.setFromEuler(e);
    sc.set(1, p.k, 1);
    mtx.compose(v.set(p.x, p.y, p.z), q, sc); legs.setMatrixAt(i, mtx);
    mtx.compose(v.set(p.x, p.y + 1.16 * p.k + hop, p.z), q, sc); body.setMatrixAt(i, mtx);
    mtx.compose(v.set(p.x, p.y + 1.62 * p.k + hop, p.z), q, sc); head.setMatrixAt(i, mtx);
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1, swing = p.wave ? 2.4 + Math.sin(t * p.sp * 1.4 + p.ph + k) * 0.5 : 0.2;
      e.set(0, p.face, s * swing); q.setFromEuler(e);
      mtx.compose(v.set(p.x + Math.cos(p.face) * 0.3 * s, p.y + 1.1 * p.k + hop, p.z - Math.sin(p.face) * 0.3 * s), q, sc); arms.setMatrixAt(i * 2 + k, mtx);
    }
  };
  const setFlag = (p, i, t) => {
    const hop = Math.max(0, Math.sin(t * p.sp + p.ph)) * 0.25;
    e.set(0, p.face, 0); q.setFromEuler(e); sc.set(1, 1, 1); mtx.compose(v.set(p.x, p.y + 0.9 + hop, p.z), q, sc); poles.setMatrixAt(i, mtx);
    e.set(0, p.face + Math.sin(t * 3 + p.ph) * 0.6, 0); q.setFromEuler(e); mtx.compose(v.set(p.x, p.y + 2.75 + hop, p.z), q, sc); cloth.setMatrixAt(i, mtx);
  };
  const apply = () => { legs.count = body.count = head.count = drawn; arms.count = drawn * 2; poles.count = cloth.count = nearFlags; };

  return {
    group, count: N,
    /** Fraction of the pool to show (quality level). */
    setDetail(f) { shown = Math.floor(POOL * Math.max(0, Math.min(1, f))); group.visible = shown > 0; },
    /** Pick the people nearest the camera (within RADIUS) into the pool and animate them. */
    update(camera, t) {
      if (!group.visible) return;
      const cx = camera.position.x, cz = camera.position.z; near.length = 0;
      for (let i = 0; i < N; i++) { const p = places[i], d2 = (p.x - cx) ** 2 + (p.z - cz) ** 2; if (d2 < RADIUS * RADIUS) near.push([d2, i]); }
      if (near.length > shown) { near.sort((a, b) => a[0] - b[0]); near.length = shown; }
      drawn = near.length; nearFlags = 0;
      for (let k = 0; k < drawn; k++) {
        const j = near[k][1], p = places[j];
        if (slot[k] !== j) { slot[k] = j; legs.setColorAt(k, col.setHex(p.pa)); body.setColorAt(k, col.setHex(p.sh)); head.setColorAt(k, col.setHex(p.sk)); arms.setColorAt(k * 2, col.setHex(p.sh)); arms.setColorAt(k * 2 + 1, col.setHex(p.sh)); legs.instanceColor.needsUpdate = body.instanceColor.needsUpdate = head.instanceColor.needsUpdate = arms.instanceColor.needsUpdate = true; }
        setPose(p, k, t);
        if (p.flag && nearFlags < FLAGP) { cloth.setColorAt(nearFlags, col.setHex(p.fc)); setFlag(p, nearFlags++, t); }
      }
      if (cloth.instanceColor) cloth.instanceColor.needsUpdate = true;
      apply();
      for (const m of [legs, body, head, arms, poles, cloth]) m.instanceMatrix.needsUpdate = true;
    },
    places,
  };
}
