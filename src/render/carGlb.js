import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The player/bot car from a CC0 glTF model (public/models, see docs/CREDITS.md). The model is loaded once and turned into a
 * small "template" of merged geometries: one paint mesh (re-coloured per car), one mesh of the other parts (material colours baked
 * into vertex colours), one unlit lamp mesh and one mesh per wheel. That is 3 + 4 draw calls per car, like the procedural car.
 * If the file is missing or fails to load, nothing happens: createCarModel keeps its procedural car.
 */
export const CAR_SPEC = {
  file: 'models/car-sport.glb',
  length: 4.4,                     // metres, nose to tail (the procedural car is 4.4 m)
  yaw: Math.PI,                    // the model's nose points to +z; the game's nose points to -z
  paint: ['White'],                // material names that take the car's colour
  lamps: { Headlights: 0xfff2c0, TailLights: 0xff2a1e },   // unlit, always bright
};

/** Pure: build the template from a loaded glTF scene (exported for tests). */
export function buildCarTemplate(scene, spec = CAR_SPEC) {
  scene.updateMatrixWorld(true);
  const rot = new THREE.Matrix4().makeRotationY(spec.yaw), items = [];
  scene.traverse((o) => {
    if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(o.matrixWorld); g.applyMatrix4(rot);
    let n = o, wheel = null; while (n) { if (/wheel/i.test(n.name)) { wheel = n.name; break; } n = n.parent; }
    items.push({ g, mat: o.material, wheel });
  });
  if (!items.length) throw new Error('car model has no meshes');
  const box = new THREE.Box3(); for (const it of items) { it.g.computeBoundingBox(); box.union(it.g.boundingBox); }
  const size = box.getSize(new THREE.Vector3()), k = spec.length / size.z;
  const norm = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2));
  const colour = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const paint = [], parts = [], lamps = [], wheelGeos = new Map();
  for (const it of items) {
    it.g.applyMatrix4(norm);
    const name = it.mat?.name || '';
    if (it.wheel) { if (!wheelGeos.has(it.wheel)) wheelGeos.set(it.wheel, []); wheelGeos.get(it.wheel).push(colour(it.g, it.mat.color)); }
    else if (spec.paint.includes(name)) paint.push(it.g);
    else if (spec.lamps[name] !== undefined) lamps.push(colour(it.g, new THREE.Color(spec.lamps[name])));
    else parts.push(colour(it.g, it.mat?.color || new THREE.Color(0x222222)));
  }
  // wheels: a mesh holding both rear wheels is split in two (left / right half), so each wheel can spin about its own hub
  const wheels = [];
  const splitX = (g, keep) => { const p = g.attributes.position, idx = []; for (let t = 0; t < p.count; t += 3) { const cx = (p.getX(t) + p.getX(t + 1) + p.getX(t + 2)) / 3; if (keep(cx)) idx.push(t, t + 1, t + 2); }
    const out = new THREE.BufferGeometry(); for (const [key, a] of Object.entries(g.attributes)) { const arr = new Float32Array(idx.length * a.itemSize); idx.forEach((v, i) => { for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = a.array[v * a.itemSize + c]; }); out.setAttribute(key, new THREE.BufferAttribute(arr, a.itemSize)); } return out; };
  for (const list of wheelGeos.values()) {
    const g = mergeGeometries(list); g.computeBoundingBox();
    const parts2 = g.boundingBox.min.x < -0.2 && g.boundingBox.max.x > 0.2 ? [splitX(g, (x) => x < 0), splitX(g, (x) => x >= 0)] : [g];
    for (const w of parts2) { w.computeBoundingBox(); const c = w.boundingBox.getCenter(new THREE.Vector3()); w.translate(-c.x, -c.y, -c.z); wheels.push({ geo: w, center: c, front: c.z < 0 }); }
  }
  wheels.sort((a, b) => (a.front === b.front ? a.center.x - b.center.x : a.front ? -1 : 1));      // front-left, front-right, rear-left, rear-right
  const m = (l) => (l.length ? mergeGeometries(l) : null);
  return { paint: m(paint), parts: m(parts), lamps: m(lamps), wheels, tailZ: spec.length / 2, size: size.multiplyScalar(k) };
}

let template = null, started = false;
const waiters = [];
/** The loaded template, or null while loading / when the model is not available. */
export const carTemplate = () => template;
/** Run fn(template) now if the model is loaded, or once it loads (never if it fails). */
export function onCarTemplate(fn) { if (template) fn(template); else waiters.push(fn); }
/** Start loading the car model (once). Resolves to the template, or null when it could not be loaded. */
export function loadCarTemplate(base = import.meta.env?.BASE_URL || '/') {
  if (started) return Promise.resolve(template);
  started = true;
  return new GLTFLoader().loadAsync(base + CAR_SPEC.file)
    .then((gltf) => { template = buildCarTemplate(gltf.scene); for (const fn of waiters.splice(0)) fn(template); window.__carModel = 'glb'; return template; })
    .catch((e) => { console.warn('car model not loaded, using the built-in car:', e?.message || e); waiters.length = 0; window.__carModel = 'procedural'; return null; });
}
