import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '../sim/rng.js';
import { mouthPredicate, BARRIER_GAP, BARRIER_T } from './Barrier.js';

// Street life (V6-C): trees, street lamps, feather flags, and for every shop front awnings, café umbrellas and balconies.
// Everything is merged: 1 mesh of coloured solids, 1 of glowing lamp heads, 1 of flags = 3 draw calls for the whole city.
// All of it stands behind the roadside fence (and the crowd), never at the mouth of a branch.

export const FRONT_LAT = 22.5;           // lateral distance (from the road centre) of the shop fronts

const AWN = [0xc8202a, 0x1f6a3a, 0xf0ece4, 0x2a4f9a, 0xe0a020, 0x8a2a6a];
const LEAF = [0x5fa83e, 0x4f9a3a, 0x6fb84a, 0x7cc456];

export function buildStreetProps(track, fronts) {
  const rnd = createRng(11), group = new THREE.Group(), L = track.lapLength, step = track.step;
  const hw = track.samples[0].halfWidth, fence = hw + track.runoff + BARRIER_GAP + BARRIER_T / 2;
  const mouth = mouthPredicate(track, 14);
  const CH = 6, chunkOf = (m) => Math.max(0, Math.min(CH - 1, Math.floor((m / L) * CH)));
  const solids = Array.from({ length: CH }, () => []), heads = Array.from({ length: CH }, () => []), flagG = Array.from({ length: CH }, () => []);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
  const put = (list, geo, x, y, z, { ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1, color = 0xffffff } = {}) => {
    E.set(rx, ry, rz); Q.setFromEuler(E); M.compose(V.set(x, y, z), Q, S.set(sx, sy, sz));
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(M);
    const col = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); list.push(g);
  };
  const trunk = new THREE.CylinderGeometry(0.16, 0.26, 3.6, 6).translate(0, 1.8, 0), crown = new THREE.IcosahedronGeometry(1.5, 0), pole = new THREE.CylinderGeometry(0.07, 0.11, 6.2, 6).translate(0, 3.1, 0);
  const arm = new THREE.BoxGeometry(0.1, 0.1, 1.3).translate(0, 0, 0.65), head = new THREE.SphereGeometry(0.34, 8, 6);
  const side = (s, lat, i) => { const p = track.samples[Math.min(track.samples.length - 1, i)]; return { x: p.px + p.rx * s * lat, z: p.pz + p.rz * s * lat, y: p.py, p, h: Math.atan2(p.rx * s, p.rz * s) }; };

  // trees every ~21 m, between the crowd and the shop fronts; lamps every 32 m just behind the fence; planters are in Barrier.js
  for (const s of [-1, 1]) {
    for (let m = 6; m < L - 4; m += 21) {
      const i = Math.round(m / step), t = side(s, 18.6 + (rnd() - 0.5) * 0.8, i); if (mouth(t.x, t.z)) continue;
      const ch = chunkOf(m); put(solids[ch], trunk, t.x, t.y, t.z, { color: 0x5a3e2a });
      for (let k = 0; k < 2; k++) put(solids[ch], crown, t.x + (rnd() - 0.5) * 1.6, t.y + 4.4 + k * 0.9 + rnd() * 0.5, t.z + (rnd() - 0.5) * 1.6, { sx: 1 + rnd() * 0.4, sy: 0.9 + rnd() * 0.3, sz: 1 + rnd() * 0.4, ry: rnd() * 3, color: LEAF[(rnd() * 4) | 0] });
    }
    for (let m = 14; m < L - 4; m += 32) {
      const i = Math.round(m / step), t = side(s, fence + 0.9, i); if (mouth(t.x, t.z)) continue;
      const ch = chunkOf(m); put(solids[ch], pole, t.x, t.y, t.z, { color: 0x2a2d34 });
      const ax = t.p.rx * -s, az = t.p.rz * -s;               // the arm reaches over the fence toward the road
      put(solids[ch], arm, t.x, t.y + 6.1, t.z, { ry: Math.atan2(ax, az), color: 0x2a2d34 });
      put(heads[ch], head, t.x + ax * 1.2, t.y + 5.98, t.z + az * 1.2, { sy: 0.7, color: 0xffffff });
    }
    // feather flags on a pole behind the fence
    for (let m = 30 + (s > 0 ? 18 : 0); m < L - 4; m += 36) {
      const i = Math.round(m / step), t = side(s, fence + 1.4, i); if (mouth(t.x, t.z)) continue;
      const ch = chunkOf(m); put(solids[ch], new THREE.CylinderGeometry(0.035, 0.04, 4.6, 5).translate(0, 2.3, 0), t.x, t.y, t.z, { color: 0x222222 });
      const cloth = new THREE.PlaneGeometry(0.8, 3.0, 1, 6); const pp = cloth.attributes.position;
      for (let v = 0; v < pp.count; v++) { const y = pp.getY(v); pp.setX(v, pp.getX(v) + 0.4 + Math.sin((y + 1.5) * 0.9) * 0.1 + (y > 0.9 ? (1.5 - y) * 0.25 : 0)); pp.setY(v, y + 2.9); }
      cloth.rotateY(Math.atan2(t.p.tx, t.p.tz));
      const u0 = rnd() < 0.5 ? 0 : 0.5, uv = cloth.attributes.uv; for (let v = 0; v < uv.count; v++) uv.setX(v, u0 + uv.getX(v) * 0.5);
      cloth.translate(t.x, t.y, t.z); flagG[ch].push(cloth);
    }
  }

  // shop fronts: awnings, café umbrellas with a table, and balconies on some floors
  const awning = new THREE.BoxGeometry(2.6, 0.08, 1.7), umbrella = new THREE.ConeGeometry(1.35, 0.55, 6), upole = new THREE.CylinderGeometry(0.035, 0.035, 2.3, 5).translate(0, 1.15, 0), table = new THREE.CylinderGeometry(0.38, 0.38, 0.05, 8);
  const slab = new THREE.BoxGeometry(2.2, 0.14, 1.0), rail = new THREE.BoxGeometry(2.2, 0.8, 0.05), flower = new THREE.BoxGeometry(2.0, 0.28, 0.28);
  for (const f of fronts) {
    const ch = chunkOf(f.s);
    const c = Math.cos(f.rot), sn = Math.sin(f.rot), W = (lx, lz) => [f.cx + lx * c - lz * sn, f.cz + lx * sn + lz * c];       // local +x points to the road
    const n = Math.max(1, Math.floor(f.d / 5)), col = AWN[(rnd() * AWN.length) | 0], cafe = rnd() < 0.4;
    for (let k = 0; k < n; k++) {
      const lz = -f.d / 2 + (k + 0.5) * (f.d / n), [x, z] = W(f.w / 2 + 0.85, lz);
      put(solids[ch], awning, x, f.y0 - 0.45, z, { ry: Math.PI / 2 - f.rot, color: col });
    }
    if (cafe) for (let k = 0; k < 2; k++) { const lz = (k - 0.5) * f.d * 0.5, [x, z] = W(f.w / 2 + 3.0, lz);
      put(solids[ch], upole, x, f.y0 - 4.5 + 0.0, z, { color: 0x333333 }); put(solids[ch], umbrella, x, f.y0 - 4.5 + 2.55, z, { color: k ? 0xf4f1ea : AWN[(rnd() * AWN.length) | 0] }); put(solids[ch], table, x, f.y0 - 4.5 + 0.75, z, { color: 0xffffff }); }
    // balconies on the upper floors
    for (let fl = 1; fl * 3.5 + f.y0 < f.h + f.y0 - 3; fl++) if (rnd() < 0.32) {
      const lz = (rnd() - 0.5) * (f.d - 4), [x, z] = W(f.w / 2 + 0.5, lz), y = f.y0 + fl * 3.5 + 0.2, ry = Math.PI / 2 - f.rot;
      put(solids[ch], slab, x, y, z, { ry, color: 0xe6dfd4 }); const [rx2, rz2] = W(f.w / 2 + 1.0, lz);
      put(solids[ch], rail, rx2, y + 0.5, rz2, { ry, color: 0x1c1c22 }); put(solids[ch], flower, x, y + 0.2, z, { ry, color: rnd() < 0.5 ? 0xe04a7a : 0xf0b020 });
    }
  }
  const chunks = [];
  const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), headMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.2, 1.5, 0.8) });
  const flagMat = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#d4202a'; g.fillRect(0, 0, 64, 256); g.fillStyle = '#fff'; for (let y = 90; y < 220; y += 16) for (let x = 0; x < 64; x += 16) if (((x + y) / 16) % 2) g.fillRect(x, y, 16, 16);
    g.fillStyle = '#2a63c8'; g.fillRect(64, 0, 64, 256); g.fillStyle = '#fff'; for (let y = 130; y < 240; y += 14) for (let x = 64; x < 128; x += 14) if (((x + y) / 14) % 2) g.fillRect(x, y, 14, 14);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({ map: t, color: 0xe8d8c8, side: THREE.DoubleSide }); })();
  for (let c = 0; c < CH; c++) {
    const part = new THREE.Group(); let any = false;
    for (const [list, mat] of [[solids[c], solidMat], [heads[c], headMat], [flagG[c].map((x) => (x.index ? x.toNonIndexed() : x)), flagMat]]) {
      if (!list.length) continue; part.add(new THREE.Mesh(mergeGeometries(list, false), mat)); any = true;
    }
    if (!any) continue;
    part.children[0].geometry.computeBoundingSphere(); const bs = part.children[0].geometry.boundingSphere;
    part.userData.center = bs.center.clone(); group.add(part); chunks.push(part);
  }
  let on = true;
  return {
    group,
    setDetail(f) { on = f > 0; group.visible = on; },
    /** Only the pieces of the city near the camera are drawn (the whole lap would be ~190 k triangles). */
    update(camera) { if (!on) return; for (const p of chunks) p.visible = p.userData.center.distanceToSquared(camera.position) < 420 * 420; },
  };
}
