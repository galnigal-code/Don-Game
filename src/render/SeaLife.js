import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '../sim/rng.js';

/**
 * Living sea (V8-B): schools of small fish, a few big fish and glowing jellyfish, all instanced (3 draw calls). Schools swim lazy loops beside
 * the road and SCATTER when the camera (= the player's car) comes close, then regroup. Purely visual: nothing here touches the simulation.
 */
const fishGeometry = () => {
  const body = new THREE.SphereGeometry(0.5, 8, 6); body.scale(1.5, 0.8, 0.5);
  const tail = new THREE.ConeGeometry(0.35, 0.7, 4); tail.rotateZ(Math.PI / 2); tail.translate(-0.95, 0, 0); tail.scale(1, 1, 0.3);
  const fin = new THREE.ConeGeometry(0.2, 0.4, 3); fin.translate(0, 0.45, 0); fin.scale(1.4, 1, 0.2);
  const g = mergeGeometries([body, tail, fin].map((x) => (x.index ? x.toNonIndexed() : x))); g.rotateY(Math.PI / 2);         // nose to +z
  return g;
};
const jellyGeometry = () => {
  const dome = new THREE.SphereGeometry(0.8, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); const parts = [dome.index ? dome.toNonIndexed() : dome];
  for (let i = 0; i < 5; i++) { const t = new THREE.CylinderGeometry(0.03, 0.02, 1.6, 3); t.translate(Math.cos(i * 1.256) * 0.4, -0.8, Math.sin(i * 1.256) * 0.4); parts.push(t.toNonIndexed()); }
  return mergeGeometries(parts);
};

export function buildSeaLife(track, scene) {
  const rnd = createRng(77), rr = (a, b) => a + rnd() * (b - a);
  const group = new THREE.Group(), tmp = new THREE.Object3D(), col = new THREE.Color();
  const fishMat = new THREE.MeshLambertMaterial({ color: 0xffffff }), jellyMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 });
  const palette = [0xffa43a, 0xffd23f, 0x4fc3ff, 0xff6f91, 0x9cff6b, 0xffffff];
  const schools = [];
  const addSchool = (kind, n, size, speed) => {
    // a school's home: beside the main road (or over a branch) at a random lateral distance and height
    const p = track.samples[Math.floor(rnd() * (track.samples.length - 1))], side = rnd() < 0.5 ? -1 : 1, lat = side * rr(9, 24);
    const home = { x: p.px + p.rx * lat, y: p.py + rr(2, 7), z: p.pz + p.rz * lat };
    const colour = palette[Math.floor(rnd() * palette.length)];
    schools.push({ kind, n, size, speed, home, rx: rr(8, 22), rz: rr(8, 22), ph: rnd() * 6.28, w: rr(0.15, 0.3) * (rnd() < 0.5 ? -1 : 1), colour, spread: 1, off: new THREE.Vector3(), fish: Array.from({ length: n }, () => ({ a: rnd() * 6.28, r: rr(0.5, 1) * 3.2, y: rr(-1.6, 1.6), s: rr(0.8, 1.6), ph: rnd() * 6.28 })) });
  };
  for (let i = 0; i < 34; i++) addSchool("fish", 14, 0.85, 1.4);
  for (let i = 0; i < 6; i++) addSchool("big", 3, 2.2, 0.8);
  for (let i = 0; i < 12; i++) addSchool('jelly', 1, 1, 0);
  const total = (k) => schools.filter((s) => s.kind === k).reduce((a, s) => a + s.n, 0);
  const mk = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); return m; };
  const fishM = mk(fishGeometry(), fishMat, total('fish')), bigM = mk(fishGeometry(), fishMat, total('big')), jellyM = mk(jellyGeometry(), jellyMat, total('jelly'));
  const inst = { fish: fishM, big: bigM, jelly: jellyM };
  for (const k of Object.keys(inst)) { let i = 0; for (const s of schools) if (s.kind === k) for (let j = 0; j < s.n; j++) { inst[k].setColorAt(i++, col.setHex(k === 'jelly' ? [0xff8ad8, 0x8affea, 0xc8a2ff][j + schools.indexOf(s) % 3] : s.colour)); } inst[k].instanceColor.needsUpdate = true; }
  scene.add(group);

  const A = new THREE.Vector3(), B = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const pos = (s, f, t, out) => {
    const sp = s.spread, a = f.a + t * s.w * 2 * f.s + f.ph * 0.2;
    const cx = s.home.x + Math.cos(t * s.w + s.ph) * s.rx + s.off.x, cz = s.home.z + Math.sin(t * s.w + s.ph) * s.rz + s.off.z;
    return out.set(cx + Math.cos(a) * f.r * sp, s.home.y + f.y * sp + Math.sin(t * 0.7 + f.ph) * 0.5 + s.off.y, cz + Math.sin(a) * f.r * sp);
  };
  return {
    group,
    update(camera, t, dt = 1 / 60) {
      const idx = { fish: 0, big: 0, jelly: 0 }, cam = camera.position;
      for (const s of schools) {
        const m = inst[s.kind];
        // the scatter: a car (the camera) close to the school pushes it away and spreads the fish; they regroup slowly
        if (s.kind !== 'jelly') {
          const cx = s.home.x + Math.cos(t * s.w + s.ph) * s.rx + s.off.x, cz = s.home.z + Math.sin(t * s.w + s.ph) * s.rz + s.off.z, d = Math.hypot(cam.x - cx, cam.z - cz);
          if (d < 22) { const k = (22 - d) / 22; s.off.x -= ((cam.x - cx) / (d + 1)) * 14 * k * dt; s.off.z -= ((cam.z - cz) / (d + 1)) * 14 * k * dt; s.off.y += 4 * k * dt; s.spread += (2.6 - s.spread) * Math.min(1, dt * 5); }
          else { s.spread += (1 - s.spread) * Math.min(1, dt * 0.8); s.off.multiplyScalar(Math.max(0, 1 - dt * 0.25)); }
        }
        for (let j = 0; j < s.n; j++) {
          const f = s.fish[j], i = idx[s.kind]++;
          if (s.kind === 'jelly') {
            tmp.position.set(s.home.x + Math.sin(t * 0.2 + s.ph) * 4, s.home.y + 2 + Math.sin(t * 0.6 + s.ph) * 2.2, s.home.z + Math.cos(t * 0.17 + s.ph) * 4);
            const pulse = 1 + 0.15 * Math.sin(t * 2.4 + s.ph); tmp.scale.set(2.2 * pulse, 2.2 * (2 - pulse), 2.2 * pulse); tmp.rotation.set(0, 0, 0);
          } else {
            pos(s, f, t, A); pos(s, f, t + 0.08, B);
            tmp.position.copy(A); tmp.scale.setScalar(s.size * f.s * (1 + (s.spread - 1) * 0.0));
            tmp.lookAt(B.x, B.y, B.z); tmp.rotateZ(Math.sin(t * 9 * f.s + f.ph) * 0.12);
          }
          tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix);
        }
      }
      for (const k of Object.keys(inst)) inst[k].instanceMatrix.needsUpdate = true;
      void up;
    },
    stats: { fish: total('fish'), big: total('big'), jelly: total('jelly') },
  };
}
