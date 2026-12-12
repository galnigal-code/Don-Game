import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '../sim/rng.js';

/**
 * The aquarium's world (V8-B), all procedural: kelp, corals and rocks beside the road, the dark coral cave, the sunken ship's hull and mast,
 * the whale in the ship's gap, the temple arch behind a kelp curtain, and the tropical island with palms above the sea.
 * Everything lit goes into ONE vertex-coloured mesh (1 draw call), everything glowing into a second one; the whale is its own group.
 */
class Bag {
  constructor() { this.list = []; }
  add(geo, color, m) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (m) g.applyMatrix4(m);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.list.push(g); this.count = (this.count || 0) + n; return n;
  }
  mesh(mat) { return this.list.length ? new THREE.Mesh(mergeGeometries(this.list), mat) : null; }
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
const place = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz)).clone();

/** ov[i] = true where sample i of a branch still lies on the main road's footprint (the mouths): no walls, rails or rock may be drawn there. */
export function branchOverlap(track, b) {
  const main = track.samples.filter((_, i) => i % 2 === 0), hw = track.samples[0].halfWidth;
  return b.samples.map((p) => main.some((q) => Math.abs(p.py - q.py) < 3 && (p.px - q.px) ** 2 + (p.pz - q.pz) ** 2 < (hw + b.hw + 2.5) ** 2));
}

export function buildAquaDecor(track) {
  const rnd = createRng(21), lit = new Bag(), glow = new Bag(), group = new THREE.Group();
  const pick = (a) => a[Math.floor(rnd() * a.length)], rr = (a, b) => a + rnd() * (b - a);

  // road points to keep clear of (main road and branches)
  const near = [];
  for (let i = 0; i < track.samples.length; i += 3) near.push([track.samples[i].px, track.samples[i].pz, track.samples[i].halfWidth + track.runoff + 7]);
  for (const b of track.branches) for (let i = 0; i < b.samples.length; i += 2) near.push([b.samples[i].px, b.samples[i].pz, b.hw + 6]);
  const clear = (x, z, extra = 0) => { for (const [px, pz, r] of near) if ((px - x) ** 2 + (pz - z) ** 2 < (r + extra) ** 2) return false; return true; };
  const bounds = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
  for (const p of track.samples) { bounds.x0 = Math.min(bounds.x0, p.px); bounds.x1 = Math.max(bounds.x1, p.px); bounds.z0 = Math.min(bounds.z0, p.pz); bounds.z1 = Math.max(bounds.z1, p.pz); }

  // ---- the sea floor decor: kelp forests, coral heads, rocks, scattered over the whole area but never on a road
  const cone = new THREE.ConeGeometry(0.5, 1, 6), cyl = new THREE.CylinderGeometry(0.08, 0.22, 1, 5), rock = new THREE.DodecahedronGeometry(1, 0);
  const kelpC = [0x1f7a3a, 0x2f9a4a, 0x3fae5a, 0x2a8a52], coralC = [0xff6f91, 0xff9a52, 0xb36bff, 0xffd166, 0xff5a7a], rockC = [0x3a4a52, 0x4a5a5a, 0x2e3a44];
  let placed = 0;
  for (let tries = 0; tries < 2600 && placed < 320; tries++) {
    const x = rr(bounds.x0 - 140, bounds.x1 + 140), z = rr(bounds.z0 - 140, bounds.z1 + 140);
    if (!clear(x, z)) continue; placed++;
    const kind = rnd();
    if (kind < 0.5) {                                             // a kelp clump
      for (let k = 0; k < 4; k++) { const h = rr(5, 14), ox = rr(-1.2, 1.2), oz = rr(-1.2, 1.2); lit.add(cyl, pick(kelpC), place(x + ox, h / 2 - 0.5, z + oz, 0, 1, h, 1, rr(-0.12, 0.12), rr(-0.12, 0.12))); }
    } else if (kind < 0.85) {                                     // a coral head: a few cones
      const c = pick(coralC); for (let k = 0; k < 5; k++) { const h = rr(1.2, 3.2); lit.add(cone, c, place(x + rr(-1, 1), h / 2 - 0.4, z + rr(-1, 1), 0, rr(0.7, 1.3), h, rr(0.7, 1.3), rr(-0.35, 0.35), rr(-0.35, 0.35))); }
    } else lit.add(rock, pick(rockC), place(x, 0.2, z, rnd() * 6, rr(1.5, 4.5), rr(1, 3), rr(1.5, 4.5)));
  }

  // ---- the coral cave: purple rock walls and roof, stalactites, glowing crystals and lamps whose light pools lie on the road
  const cave = track.branches.find((b) => b.kind === 'cave'), pools = [], lights = []; let mouthBag = null;
  if (cave) {
    const S2 = cave.samples, pos = [], idx = []; let rows = 0, ov = branchOverlap(track, cave), iA = 0, iB = cave.n - 1;
    while (ov[iA]) iA++; while (ov[iB]) iB--; iA += 2; iB -= 2;
    const A = cave.hw + 2.4, H = 8.5, ROCK = 0x74629a;
    const shell = (i0, i1, bag) => {
      const pos = [], idx = []; let rows = 0;
      for (let i = i0; i < i1; i += 2) {
        const p = S2[i], P = (lat, y) => [p.px + p.rx * lat, p.py + y, p.pz + p.rz * lat], w = 1 + 0.12 * Math.sin(i * 0.7);      // a wobbling wall: not a perfect tube
        pos.push(...P(-A * w, -1), ...P(-A * w, H * 0.7), ...P(-A * 0.55, H), ...P(A * 0.55, H), ...P(A * w, H * 0.7), ...P(A * w, -1));
        if (rows) { const b0 = rows * 6; for (let j = 0; j < 5; j++) idx.push(b0 - 6 + j, b0 - 6 + j + 1, b0 + j, b0 - 6 + j + 1, b0 + j + 1, b0 + j); }
        rows++;
      }
      if (rows < 2) return;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); bag.add(g, ROCK);
      const inv = g.clone(); const a2 = inv.index.array; for (let i = 0; i < a2.length; i += 3) { const t0 = a2[i]; a2[i] = a2[i + 2]; a2[i + 2] = t0; } inv.computeVertexNormals(); bag.add(inv, ROCK);
    };
    shell(iA, iB, lit);
    mouthBag = new Bag(); shell(6, iA + 1, mouthBag); shell(iB - 1, cave.n - 6, mouthBag);       // the cave's mouths: rock walls that exist only while the player is inside the cave
    const crystal = new THREE.OctahedronGeometry(0.5, 0), tipC = [0x4ff0ff, 0xff5fb0, 0x9cff6b, 0xb58cff];
    for (const i of [iA, iB]) { const p = S2[i]; for (const sd of [-1, 1]) lit.add(rock, 0x5a4a80, place(p.px + p.rx * sd * (cave.hw + 2.2), p.py + 3, p.pz + p.rz * sd * (cave.hw + 2.2), rnd() * 6, 2.4, 5.5, 2.4)); }
    for (let i = iA + 6; i < iB - 6; i += 5) {
      const p = S2[i], sd = i % 10 === 2 ? 1 : -1;
      const at = (lat, y) => [p.px + p.rx * lat, p.py + y, p.pz + p.rz * lat];
      const c = pick(tipC), base = at(sd * (cave.hw + 1.4), 0), g0 = glow.count || 0;
      for (let k = 0; k < 3; k++) { const h = rr(0.8, 2.4); glow.add(crystal, c, place(base[0] + rr(-0.8, 0.8), p.py + h * 0.9, base[2] + rr(-0.8, 0.8), rnd() * 6, 0.45, h, 0.45)); }
      lit.add(rock, 0x5a4a80, place(base[0] + p.rx * sd * 1.4, p.py + 0.4, base[2] + p.rz * sd * 1.4, rnd() * 6, 1.1, 1.0, 1.1));
      if (i % 3 === 0) { const h = rr(1.5, 3.2), roof = at(rr(-3, 3), H - 0.3); lit.add(cone, 0x66548c, place(roof[0], p.py + H - 0.3 - h / 2, roof[2], 0, 0.9, h, 0.9, Math.PI, 0)); }
      if (i % 10 === 7) { const lamp = at(0, H - 0.7); glow.add(new THREE.SphereGeometry(0.55, 8, 6), c, place(lamp[0], lamp[1], lamp[2])); pools.push({ x: p.px, y: p.py + 0.1, z: p.pz, c }); }
      lights.push({ x: base[0], z: base[2], g0, g1: glow.count || 0, c: new THREE.Color(c), pool: i % 10 === 7 ? pools.length - 1 : -1 });
    }
  }

  // ---- the sunken ship: a hull under the deck, a mast with a torn sail, a wheel at the stern
  const ship = track.branches.find((b) => b.kind === 'ship');
  let whale = null;
  if (ship) {
    const gap = ship.gap, iAt = (s) => Math.round(((s - ship.sa) / (ship.sb - ship.sa)) * (ship.n - 1)), g0 = iAt(gap.s0), g1 = iAt(gap.s1);
    const sov = branchOverlap(track, ship), hullC = 0x8a5a32; const pos = [], idx = [], caps = []; let rows = 0, prev = -9;
    const seg = (i0, i1) => {
      for (let i = i0; i < i1; i += 2) {
        const p = ship.samples[i]; if (p.py < 1.5 || sov[i]) continue;
        const P = (lat, y) => [p.px + p.rx * lat, p.py + y, p.pz + p.rz * lat], W = ship.hw + 0.6;
        pos.push(...P(-W, 0), ...P(-W + 0.6, -p.py - 0.5), ...P(W - 0.6, -p.py - 0.5), ...P(W, 0));
        if (prev === i - 2) { const b = rows * 4; for (let j = 0; j < 3; j++) idx.push(b - 4 + j, b - 4 + j + 1, b + j, b - 4 + j + 1, b + j + 1, b + j); }
        if (prev !== i - 2) { if (rows) caps.push(rows - 1); caps.push(rows); } rows++; prev = i;
      }
    };
    seg(0, g0); seg(g1, ship.n);
    if (rows) caps.push(rows - 1);
    for (const r of new Set(caps)) { const b = r * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }       // every run of hull ends in a flat wall (no open black wedge)
    if (rows > 1) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const g2 = g.clone(); const a = g2.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 2]; a[i + 2] = t; } g2.computeVertexNormals();
      lit.add(g, hullC); lit.add(g2, hullC); }
    // wooden posts with a rope rail along the deck, and yellow-black ramps at the bow and the landing
    const post = new THREE.CylinderGeometry(0.1, 0.12, 1.3, 5);
    for (let i = 4; i < ship.n - 4; i += 7) { if ((i > g0 - 3 && i < g1 + 3) || sov[i]) continue; const q = ship.samples[i]; for (const sd of [-1, 1]) lit.add(post, 0x3a2410, place(q.px + q.rx * sd * (ship.hw + 0.2), q.py + 0.65, q.pz + q.rz * sd * (ship.hw + 0.2))); }
    const bar = new THREE.BoxGeometry(ship.hw * 2, 0.25, 1.8);
    for (const i of [Math.max(0, g0 - 2), Math.min(ship.n - 1, g1 + 2)]) { const q = ship.samples[i]; lit.add(bar, 0xf2c200, place(q.px, q.py + 0.18, q.pz, -q.heading)); const q2 = ship.samples[Math.max(0, i - 1)]; lit.add(new THREE.BoxGeometry(ship.hw * 2, 0.27, 0.5), 0x1b1b1b, place(q2.px, q2.py + 0.2, q2.pz, -q2.heading)); }
    // a mast and a torn sail beside the deck (outside the road), a bow post
    const mp = ship.samples[iAt(ship.sa + 0.2 * (ship.sb - ship.sa))];
    const mx = mp.px + mp.rx * (ship.hw + 2.5), mz = mp.pz + mp.rz * (ship.hw + 2.5);
    lit.add(cyl, 0x4a3018, place(mx, mp.py + 9, mz, 0, 5, 18, 5)); lit.add(new THREE.BoxGeometry(7, 0.5, 0.5), 0x4a3018, place(mx, mp.py + 15, mz, -mp.heading));
    lit.add(new THREE.PlaneGeometry(6, 7), 0xe8dcc0, place(mx, mp.py + 11.5, mz, -mp.heading + 0.4));
    lit.add(new THREE.PlaneGeometry(6, 7), 0xe8dcc0, place(mx, mp.py + 11.5, mz, -mp.heading + 0.4 + Math.PI));
    const bp = ship.samples[Math.max(0, g0 - 1)];
    lit.add(cyl, 0x4a3018, place(bp.px + bp.rx * (ship.hw + 0.3), bp.py + 1.2, bp.pz + bp.rz * (ship.hw + 0.3), 0, 4, 2.6, 4)); lit.add(cyl, 0x4a3018, place(bp.px - bp.rx * (ship.hw + 0.3), bp.py + 1.2, bp.pz - bp.rz * (ship.hw + 0.3), 0, 4, 2.6, 4));

    // ---- the whale: a body, a tail and fins under the gap; its back is at the gap's depth. V8-C animates `whale.userData.tail` and the spout.
    const sm = track.sample((gap.s0 + gap.s1) / 2, {}, ship.index);
    whale = new THREE.Group(); whale.position.set(sm.px, sm.py - gap.depth - 2.9, sm.pz); whale.rotation.y = -sm.heading;
    const wb = new Bag(), body = new THREE.SphereGeometry(1, 16, 10), fin = new THREE.SphereGeometry(1, 8, 6);
    wb.add(body, 0x6c93c4, place(0, 0, 0, 0, 3.8, 3.2, 12)); wb.add(body, 0xcfdceb, place(0, -1.4, 1, 0, 3.0, 1.8, 10));
    wb.add(fin, 0x57799f, place(4.2, -1.2, 3, 0, 3.2, 0.5, 1.2, 0, -0.5)); wb.add(fin, 0x57799f, place(-4.2, -1.2, 3, 0, 3.2, 0.5, 1.2, 0, 0.5));
    wb.add(new THREE.SphereGeometry(0.35, 6, 6), 0x111a24, place(3.4, 0.6, -8.5)); wb.add(new THREE.SphereGeometry(0.35, 6, 6), 0x111a24, place(-3.4, 0.6, -8.5));
    const bodyMesh = wb.mesh(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const tb = new Bag(); tb.add(cyl, 0x6c93c4, place(0, 0, 0, 0, 14, 7, 14, Math.PI / 2)); tb.add(fin, 0x57799f, place(0, 0, 5.2, 0, 6, 0.45, 2.2));
    const tail = tb.mesh(bodyMesh.material); tail.position.set(0, 0.2, 12); tail.rotation.x = 0.0;
    whale.add(bodyMesh, tail); whale.userData.tail = tail; whale.userData.base = whale.position.clone(); group.add(whale);
  }

  // ---- the temple: an arch behind a kelp curtain at the secret door, columns beside the climb, the island above the sea
  const tem = track.branches.find((b) => b.kind === 'secret');
  if (tem) {
    const P = (u) => tem.samples[Math.min(tem.n - 1, Math.round(u * (tem.n - 1)))], stone = 0xc9c0a8, stoneD = 0x9c9482;
    const a = P(0.09), cl = tem.hw + 1.3;
    for (const sd of [-1, 1]) lit.add(new THREE.CylinderGeometry(0.9, 1.1, 8, 8), stone, place(a.px + a.rx * sd * cl, a.py + 4, a.pz + a.rz * sd * cl));
    lit.add(new THREE.BoxGeometry(cl * 2 + 2.6, 1.3, 2.2), stoneD, place(a.px, a.py + 8.2, a.pz, -a.heading));
    lit.add(new THREE.ConeGeometry(cl + 2, 2.2, 3), stone, place(a.px, a.py + 9.8, a.pz, -a.heading + Math.PI / 2, 1, 1, 0.5, 0, 0));
    for (let i = 0; i < 36; i++) {                                   // the kelp curtain hides the door from the road (a car drives through it)
      const lat = rr(-tem.hw - 1, tem.hw + 1), p = P(0.045 + rnd() * 0.03), h = rr(6, 11);
      lit.add(cyl, pick(kelpC), place(p.px + p.rx * lat, p.py + h / 2, p.pz + p.rz * lat, 0, 1.3, h, 1.3, rr(-0.1, 0.1), rr(-0.1, 0.1)));
    }
    for (const u of [0.16, 0.22, 0.28, 0.34]) for (const sd of [-1, 1]) {
      const p = P(u), h = rr(5, 7); lit.add(new THREE.CylinderGeometry(0.7, 0.85, h, 8), stone, place(p.px + p.rx * sd * (tem.hw + 2.2), p.py + h / 2 - 1, p.pz + p.rz * sd * (tem.hw + 2.2), 0, 1, 1, 1, rr(-0.04, 0.04), rr(-0.04, 0.04)));
    }
    // the island: a sand dome the road runs across, palms and rocks on it
    const c = P(0.5), topY = c.py - 1.0;
    lit.add(new THREE.CylinderGeometry(24, 46, 17, 16), 0xf0d9a0, place(c.px, topY - 8.5, c.pz));
    lit.add(new THREE.CylinderGeometry(21, 24, 0.5, 16), 0x6fcf7a, place(c.px, topY + 0.1, c.pz));
    const trunk = new THREE.CylinderGeometry(0.22, 0.4, 1, 6), leaf = new THREE.ConeGeometry(1.1, 5, 4);
    let palms = 0;
    for (let t = 0; t < 200 && palms < 14; t++) {
      const ang = rnd() * 6.283, rad = rr(7, 19), x = c.px + Math.cos(ang) * rad, z = c.pz + Math.sin(ang) * rad;
      let ok = true; for (let i = 0; i < tem.n; i += 2) { const q = tem.samples[i]; if (Math.abs(q.py - c.py) < 3 && (q.px - x) ** 2 + (q.pz - z) ** 2 < 8 * 8) { ok = false; break; } }
      if (!ok) continue; palms++;
      const h = rr(7, 11), lean = rr(-0.25, 0.25), ry = rnd() * 6.283;
      lit.add(trunk, 0x8a5a30, place(x, topY + h / 2, z, ry, 1, h, 1, lean, 0));
      const tx = x - Math.sin(lean) * 0, ty = topY + h;
      for (let k = 0; k < 6; k++) { const a2 = k * 1.047 + ry; lit.add(leaf, 0x2f9a4a, place(tx + Math.cos(a2) * 2.2, ty - 0.3, z + Math.sin(a2) * 2.2, a2, 1, 0.8, 0.5, 0, Math.PI / 2 + 0.5)); }
    }
    for (let k = 0; k < 6; k++) { const ang = rnd() * 6.283, rad = rr(10, 20); lit.add(rock, 0xb0a890, place(c.px + Math.cos(ang) * rad, topY + 0.5, c.pz + Math.sin(ang) * rad, rnd() * 6, rr(1, 2), rr(0.7, 1.3), rr(1, 2))); }
  }

  let poolMesh = null;
  if (pools.length) {
    const g = [], poolMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const disc = new THREE.CircleGeometry(3.6, 24); disc.rotateX(-Math.PI / 2); const pb = new Bag();
    for (const q of pools) pb.add(disc, q.c, place(q.x, q.y, q.z));
    void g; poolMesh = pb.mesh(poolMat); if (poolMesh) { poolMesh.renderOrder = 2; group.add(poolMesh); }
  }
  const mouth = {};
  if (mouthBag) { const m = mouthBag.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); if (m) { m.visible = false; group.add(m); mouth[cave.index] = m; } }
  const litMesh = lit.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); if (litMesh) group.add(litMesh);
  const glowMesh = glow.mesh(new THREE.MeshBasicMaterial({ vertexColors: true })); if (glowMesh) group.add(glowMesh);
  // the cave lights: each glows (crystals, lamp and its light pool on the road) while a car is near; dim otherwise
  const POOL_VERTS = new THREE.CircleGeometry(3.6, 24).toNonIndexed().attributes.position.count;
  const DIM = 0.18, caveLights = lights.map((l) => ({ x: l.x, z: l.z }));
  const setGlow = (levels) => {
    const ga = glowMesh?.geometry.attributes.color, pa = poolMesh?.geometry.attributes.color;
    lights.forEach((l, k) => {
      const v = DIM + (1 - DIM) * levels[k];
      if (ga) for (let i = l.g0; i < l.g1; i++) ga.setXYZ(i, l.c.r * v, l.c.g * v, l.c.b * v);
      if (pa && l.pool >= 0) { const pv = levels[k]; for (let i = l.pool * POOL_VERTS; i < (l.pool + 1) * POOL_VERTS; i++) pa.setXYZ(i, l.c.r * pv, l.c.g * pv, l.c.b * pv); }
    });
    if (ga) ga.needsUpdate = true; if (pa) pa.needsUpdate = true;
  };
  setGlow(lights.map(() => 0));
  return { group, mouth, whale, glow: glowMesh, caveLights, caveRoute: cave ? cave.index : 0, setGlow };
}
