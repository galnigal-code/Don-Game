// Pure helpers of the aquarium's living sea (V8-C): lights that glow while a car is near, and schools of fish that scatter from cars.
// No three.js here: positions are plain {x, z} in world metres.

/** Move glow levels (0..1) toward their targets: a light within `radius` of a car lights up fast (linear falloff), then fades slowly. */
export function stepGlow(levels, lights, cars, dt, { radius = 11, rise = 5, fall = 0.45 } = {}) {
  for (let i = 0; i < lights.length; i++) {
    let target = 0;
    for (const c of cars) { const d = Math.hypot(c.x - lights[i].x, c.z - lights[i].z); if (d < radius) target = Math.max(target, 1 - d / radius); }
    const t = Math.min(1, target * 1.6);
    levels[i] = t > levels[i] ? Math.min(t, levels[i] + rise * dt) : Math.max(t, levels[i] - fall * dt);
  }
  return levels;
}

/**
 * One school: `st` = {ox, oz, oy, spread}; (cx, cz) = where the school would be. A car within `radius` pushes it away (and up) and spreads
 * the fish; when the cars are gone the school regroups. Returns the distance to the nearest car.
 */
export function stepSchool(st, cx, cz, cars, dt, { radius = 22, push = 14 } = {}) {
  let near = Infinity, nx = 0, nz = 0;
  for (const c of cars) { const d = Math.hypot(c.x - (cx + st.ox), c.z - (cz + st.oz)); if (d < near) { near = d; nx = c.x - (cx + st.ox); nz = c.z - (cz + st.oz); } }
  if (near < radius) {
    const k = (radius - near) / radius, l = near + 1;
    st.ox -= (nx / l) * push * k * dt; st.oz -= (nz / l) * push * k * dt; st.oy += 4 * k * dt; st.spread += (2.6 - st.spread) * Math.min(1, dt * 5);
  } else {
    st.spread += (1 - st.spread) * Math.min(1, dt * 0.8);
    const f = Math.max(0, 1 - dt * 0.25); st.ox *= f; st.oz *= f; st.oy *= f;
  }
  return near;
}
