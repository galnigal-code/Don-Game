import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildCarTemplate } from '../../src/render/carGlb.js';

// a fake glTF scene shaped like the Quaternius car: nose at +z, paint/windows/lamps, two front wheels and one mesh for both rear wheels
function fakeCar() {
  const s = new THREE.Group(), mat = (name, c) => Object.assign(new THREE.MeshStandardMaterial({ color: c }), { name });
  const add = (geo, m, x, y, z, name = '') => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.name = name; s.add(o); return o; };
  add(new THREE.BoxGeometry(1.8, 0.8, 4), mat('White', 0xffffff), 0, 0.7, 0);
  add(new THREE.BoxGeometry(1.4, 0.4, 1.6), mat('Windows', 0x222222), 0, 1.3, 0);
  add(new THREE.BoxGeometry(0.4, 0.1, 0.05), mat('Headlights', 0xd1955a), 0.5, 0.7, 2.0);      // nose = +z
  const wheel = () => new THREE.CylinderGeometry(0.35, 0.35, 0.3, 12).rotateZ(Math.PI / 2);
  add(wheel(), mat('Black', 0x111111), -0.85, 0.35, 1.4, 'FrontLeftWheel');
  add(wheel(), mat('Black', 0x111111), 0.85, 0.35, 1.4, 'FrontRightWheel');
  const rear = new THREE.BufferGeometry().copy(wheel()); const r2 = wheel(); rear.translate(-0.85, 0, 0); r2.translate(0.85, 0, 0);
  const both = new THREE.Mesh(await_merge([rear, r2]), mat('Black', 0x111111)); both.position.set(0, 0.35, -1.4); both.name = 'BackWheels'; s.add(both);
  return s;
}
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
function await_merge(l) { return mergeGeometries(l.map((g) => g.toNonIndexed())); }

describe('glTF car template', () => {
  const t = buildCarTemplate(fakeCar(), { length: 4.4, yaw: Math.PI, paint: ['White'], lamps: { Headlights: 0xfff2c0 } });
  it('is scaled to the game car length and sits on the ground', () => {
    t.paint.computeBoundingBox(); const all = new THREE.Box3().copy(t.paint.boundingBox);
    for (const w of t.wheels) { w.geo.computeBoundingBox(); all.union(w.geo.boundingBox.clone().translate(w.center)); }
    expect(all.max.z - all.min.z).toBeCloseTo(4.4, 1);
    expect(all.min.y).toBeCloseTo(0, 2);
  });
  it('turns the nose to -z (the lamps at the nose end up in front)', () => {
    t.lamps.computeBoundingBox(); expect(t.lamps.boundingBox.max.z).toBeLessThan(-1.5);
  });
  it('gives four wheels: two steering front wheels (z < 0), the rear pair split left/right', () => {
    expect(t.wheels.length).toBe(4);
    expect(t.wheels.filter((w) => w.front).length).toBe(2);
    expect(t.wheels.slice(0, 2).every((w) => w.front && w.center.z < 0)).toBe(true);
    expect(t.wheels[2].center.x).toBeLessThan(0); expect(t.wheels[3].center.x).toBeGreaterThan(0);
    for (const w of t.wheels) { w.geo.computeBoundingBox(); const c = w.geo.boundingBox.getCenter(new THREE.Vector3()); expect(c.length()).toBeLessThan(0.05); }   // each wheel spins about its own hub
  });
  it('bakes non-paint colours into vertex colours (few draw calls) and leaves paint uncoloured (re-coloured per car)', () => {
    expect(t.parts.attributes.color).toBeTruthy();
    expect(t.paint.attributes.color).toBeUndefined();
  });
});
