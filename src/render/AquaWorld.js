import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Ribbon, strip, wall, canvasTex } from './BranchMesh.js';
import { stepGlow } from '../sim/aquaLife.js';
import { buildSeaLife } from './SeaLife.js';
import { buildAquaDecor, branchOverlap } from './AquaDecor.js';
import { buildPadMesh } from './PadMesh.js';

// The aquarium track (V8-A, simple graphics): a dark road inside a glass tunnel on the sea floor, coral cave / ship deck / temple branches
// as plain decks with glowing edges, a placeholder whale in the ship's gap. V8-B adds the real world (corals, kelp, models, island).
const GLASS = 0x7fe9ff;
const plankTex = () => canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#7a5530'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { g.fillStyle = x % 32 ? '#6a4726' : '#865c34'; g.fillRect(x, 0, 15, h); g.fillStyle = '#3a2410'; g.fillRect(x + 15, 0, 1, h); } for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(30,15,5,.35)'; g.fillRect((i * 53) % w, (i * 29) % h, 2, 10); } });
const sandTex = () => canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#d9c68f'; g.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${i % 2 ? '255,245,200' : '170,140,80'},.25)`; g.fillRect((i * 37) % w, (i * 71) % h, 3, 2); } });

function checker(w, h) {
  return canvasTex(64, 16, (g) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#10202a' : '#f4fbff'; g.fillRect(x * 8, y * 8, 8, 8); } }, true);
}
function roadTex() {
  return canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#26323c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${150 + (i % 5) * 10},210,230,0.05)`; g.fillRect((i * 37) % w, (i * 91) % h, 2, 2); }
    g.fillStyle = '#d9f4ff'; g.fillRect(w / 2 - 2, 0, 4, h * 0.6);                           // dashed centre line
    g.fillStyle = '#5ce1ff'; g.fillRect(2, 0, 4, h); g.fillRect(w - 6, 0, 4, h);            // glowing edge lines
  });
}

export function buildAquaRoad(track) {
  const group = new THREE.Group(), mouth = {};        // mouth[route] = walls that show only while the player is on that branch
  const road = new THREE.MeshLambertMaterial({ map: roadTex(), emissive: 0x0a1a22, side: THREE.DoubleSide });
  const rail = new THREE.MeshBasicMaterial({ color: GLASS });
  const hw = track.samples[0].halfWidth, A = hw + track.runoff + 0.6;
  const P = (sm, lat, y) => [sm.px + sm.rx * lat, sm.py + y, sm.pz + sm.rz * lat];

  // the main road ribbon + glowing rails at the barrier line
  const R = new Ribbon(), RL = new Ribbon(), RR = new Ribbon(); let dist = 0;
  const S = track.samples;
  for (let k = 0; k < S.length; k += 2) {
    const sm = S[k]; if (k) dist += Math.hypot(sm.px - S[k - 2 < 0 ? 0 : k - 2].px, sm.pz - S[k - 2 < 0 ? 0 : k - 2].pz);
    R.row(P(sm, -sm.halfWidth, 0), P(sm, sm.halfWidth, 0), 0, 1, dist / 24);
    RL.row(P(sm, -A, 0.05), P(sm, -A + 0.5, 0.05), 0, 1, 0); RR.row(P(sm, A - 0.5, 0.05), P(sm, A, 0.05), 0, 1, 0);
  }
  for (const r of [R]) { const m = r.mesh(road); if (m) group.add(m); }
  const rails = []; for (const r of [RL, RR]) { const m = r.mesh(rail); if (m) rails.push(m.geometry); }
  if (rails.length) group.add(new THREE.Mesh(mergeGeometries(rails), rail));

  // the glass tunnel: a half pipe over the road, open where a branch leaves or rejoins (the span of every branch on the main road)
  const open = (s) => track.branches.some((b) => s > b.sa - 12 && s < b.sb + 12);
  const RAD = A + 0.4, N = 10, tp = [], ti = [], ribs = [];
  let rows = 0, prevOpen = true;
  for (let k = 0; k < S.length; k += 3) {
    const sm = S[k], isOpen = open(sm.s);
    if (isOpen) { prevOpen = true; continue; }
    for (let j = 0; j <= N; j++) { const a = Math.PI * j / N; tp.push(sm.px + sm.rx * Math.cos(a) * -RAD, sm.py + Math.sin(a) * (RAD * 0.85), sm.pz + sm.rz * Math.cos(a) * -RAD); }
    if (!prevOpen) { const b = rows * (N + 1); for (let j = 0; j < N; j++) ti.push(b - (N + 1) + j, b - (N + 1) + j + 1, b + j, b - (N + 1) + j + 1, b + j + 1, b + j); }
    if (k % 9 === 0) { const g = new THREE.TorusGeometry(RAD, 0.14, 4, 14, Math.PI); g.scale(1, 0.85, 1); g.rotateY(-sm.heading); g.translate(sm.px, sm.py, sm.pz); ribs.push(g); }
    rows++; prevOpen = false;
  }
  if (rows > 1) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); g.setIndex(ti); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: GLASS, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })));
  }
  if (ribs.length) group.add(new THREE.Mesh(mergeGeometries(ribs), new THREE.MeshBasicMaterial({ color: GLASS })));

  // branches: plain decks with glowing edges; the ship's deck is interrupted by the whale's gap
  const deckColor = { cave: 0x3a2a44, ship: 0x6b4a2e, secret: 0xd9c08a };
  const edge = new THREE.MeshBasicMaterial({ color: GLASS, side: THREE.DoubleSide });
  const glassWall = new THREE.MeshBasicMaterial({ color: GLASS, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false });
  for (const b of track.branches) {
    const deck = new THREE.MeshLambertMaterial({ color: b.kind === 'ship' || b.kind === 'secret' ? 0xffffff : (deckColor[b.kind] ?? 0x445566), map: b.kind === 'ship' ? plankTex() : b.kind === 'secret' ? sandTex() : null, side: THREE.DoubleSide });
    const gp = b.gap, idxAt = (s) => Math.round(((s - b.sa) / (b.sb - b.sa)) * (b.n - 1));
    const parts = gp ? [[0, idxAt(gp.s0) + 1], [idxAt(gp.s1), b.n]] : [[0, b.n]];
    for (const [from, to] of parts) {
      const m = strip(b.samples, -b.hw, b.hw, deck, { y: 0.04, from, to, vScale: b.kind === 'ship' ? 0.12 : 0.1, tile: b.kind === 'ship' ? 2 : 1 }); if (m) group.add(m);
      const ov = branchOverlap(track, b);            // where the branch still lies on the main road its walls exist only while the player is on that branch
      for (let a = from; a < to;) {
        const o = ov[a]; let z = a; while (z < to && ov[z] === o) z++;
        const host = o ? (mouth[b.index] ||= new THREE.Group()) : group;
        for (const sd of [-1, 1]) { const e = strip(b.samples, sd * b.hw - 0.2, sd * b.hw + 0.2, edge, { y: 0.9, from: a, to: z }); if (e) host.add(e);
          const w = wall(b.samples, sd * (b.hw + 0.1), 0.9, glassWall, { from: a, to: z }); if (w) host.add(w); }
        a = z;
      }
    }
  }

  const pads = buildPadMesh(track); if (pads) group.add(pads);

  // start / finish line: a chequered strip and a gate
  const sm = track.sample(0), holder = new THREE.Group(); holder.position.set(sm.px, sm.py, sm.pz); holder.rotation.set(Math.asin(sm.ty), -sm.heading, 0, 'YXZ');
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(sm.halfWidth * 2, 3), new THREE.MeshBasicMaterial({ map: checker() })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.06;
  floor.material.map.repeat.set(4, 1); holder.add(floor);
  const banner = new THREE.Mesh(new THREE.BoxGeometry(A * 2, 1.2, 0.4), new THREE.MeshBasicMaterial({ color: 0xffe36b })); banner.position.y = 8.5; holder.add(banner);
  group.add(holder);

  for (const k in mouth) { mouth[k].visible = false; group.add(mouth[k]); }
  group.userData.mouth = mouth;
  group.userData.applySurfaces = () => {};
  return group;
}

/** The sea: a sand floor under everything, drifting plankton (a few points), teal fog (set by the theme). */
export function buildAquaEnvironment(track, scene) {
  const group = new THREE.Group();
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of track.samples) { minX = Math.min(minX, p.px); maxX = Math.max(maxX, p.px); minZ = Math.min(minZ, p.pz); maxZ = Math.max(maxZ, p.pz); }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ color: 0x6f9aa0, map: (() => { const m = sandTex(); m.repeat.set(500, 500); return m; })() }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(cx, -0.5, cz); group.add(floor);
  const decor = buildAquaDecor(track); group.add(decor.group);
  const life = buildSeaLife(track, scene);
  const glowLevels = decor.caveLights.map(() => 0), whaleFx = { bounce: 0, spout: 0, spoutMesh: null };
  let lastT = null; const dt = (t) => { const d = lastT == null ? 1 / 60 : Math.min(0.1, Math.max(0.001, t - lastT)); lastT = t; return d; };
  if (decor.whale) { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 6, 5), new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.8 }), 16); m.frustumCulled = false; m.count = 0; decor.whale.parent.add(m); whaleFx.spoutMesh = m; }
  scene.add(group);
  return {
    whale: decor.whale, glow: decor.glow,
    group, terrain: null, sunDir: [-20, 60, -30],
    update(camera, t, cars = null) {
      let pts = null;
      if (cars) { pts = cars.map((c) => track.toWorld(c.s, c.d, c.h, {}, c.route || 0)); }
      const d = dt(t); life.update(camera, t, d, pts);
      if (decor.caveLights.length) {                                    // the cave lights up around the cars that drive through it
        const inCave = cars ? pts.filter((_, i) => (cars[i].route || 0) === decor.caveRoute) : [];
        stepGlow(glowLevels, decor.caveLights, inCave, d); decor.setGlow(glowLevels);
      }
      if (decor.whale) animateWhale(decor.whale, whaleFx, t, d);
    },
    /** The walls of a branch's mouth (where it still lies on the main road) are drawn only while the player is on that branch: no way out, no walls in the way of the road. */
    setPlayerRoute(route) {
      const r = route || 0; if (r === this._route) return; this._route = r;
      for (const [k, m] of Object.entries(decor.mouth)) m.visible = +k === r;
      const road = this.roadGroup; if (road) for (const [k, m] of Object.entries(road.userData.mouth || {})) m.visible = +k === r;
    },
    whaleBounce() { whaleFx.bounce = 1; whaleFx.spout = 1; }, life, setDetail(f) { life.group.visible = f > 0.3; }, applySurfaces() {}, stats: life.stats,
  };
}

/** The whale: a slow tail swing all the time; when a car lands on it, it dips, springs up, whips its tail and blows a fountain. */
function animateWhale(whale, fx, t, d) {
  const tail = whale.userData.tail, base = whale.userData.base;
  fx.bounce = Math.max(0, fx.bounce - d / 1.1);
  const k = fx.bounce, dip = k > 0.7 ? -(1 - k) / 0.3 * 0.9 : Math.sin(k / 0.7 * Math.PI) * 1.1;             // down first, then up and back
  whale.position.y = base.y + dip; whale.rotation.z = Math.sin(t * 0.9) * 0.03 + k * 0.08;
  if (tail) tail.rotation.x = Math.sin(t * 1.7) * 0.18 + Math.sin(k * 14) * k * 0.5;
  const m = fx.spoutMesh; if (!m) return;
  if (fx.spout > 0) { fx.spout = Math.max(0, fx.spout - d / 1.3); m.count = 16;
    const M = new THREE.Matrix4(), age = 1 - fx.spout;
    for (let i = 0; i < 16; i++) { const a = i * 2.4, v = 7 + (i % 4), h = v * age - 9 * age * age * 0.6 - (i % 3) * 0.2, r = 0.6 * age * (1 + (i % 3));
      M.makeTranslation(whale.position.x + Math.cos(a) * r, whale.position.y + 3.4 + Math.max(0, h), whale.position.z + Math.sin(a) * r).scale(new THREE.Vector3(1 - age * 0.5, 1 - age * 0.5, 1 - age * 0.5)); m.setMatrixAt(i, M); }
    m.instanceMatrix.needsUpdate = true;
  } else m.count = 0;
}
