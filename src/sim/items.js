// Items: random draw by race position, using an item, hit effects. Pure logic.
import { CONFIG } from '../config.js';

// V7: nine over-the-top weapons. (mine / barrel are no longer drawn from boxes; their handling stays for old tests and rooms.)
export const ITEMS = ['lightning', 'ice', 'missile', 'gun', 'shield', 'oil', 'rocket', 'bowling', 'ink'];

// weights by place: [1st, 2nd, 3rd, 4th]. Everybody can get everything; the stragglers get the strongest ones a bit more often.
export const WEIGHTS = {
  lightning: [6, 10, 14, 18], ice: [10, 12, 12, 12], missile: [6, 12, 14, 16], gun: [10, 12, 12, 12], shield: [18, 12, 10, 8],
  oil: [20, 14, 10, 6], rocket: [2, 6, 10, 16], bowling: [14, 12, 10, 8], ink: [14, 10, 8, 4],
};

/** Entity ids are unique across phones online ("<carId>.<n>"), plain counters offline. */
export function newEntityId(world, car) { const n = ++world.entityId; return world.online ? `${car.id}.${n}` : n; }

export function drawItem(rank, rng) {
  const r = Math.min(4, Math.max(1, rank)) - 1;
  let total = 0;
  for (const k of ITEMS) total += WEIGHTS[k][r];
  let x = rng() * total;
  for (const k of ITEMS) { x -= WEIGHTS[k][r]; if (x < 0) return k; }
  return 'oil';
}

/**
 * Try to hit a car. Returns true (applied), 'shield' (absorbed / reflected by a shield) or false (ignored).
 * Cars that are already hit, invulnerable, falling, respawning or finished are ignored.
 * opts: { ownerId } who fired (a shield sends the hit back to them), { reflected } this hit already bounced once, { vy } launch speed.
 */
export function applyHit(car, kind, world, opts = {}) {
  if (car.owner === 'remote') return false;      // online: the phone that owns the car decides if it was hit
  if (car.state !== 'driving' || car.invulnT > 0 || car.hit.kind) return false;
  if (car.shieldT > 0) {
    world.events.push({ type: 'shield', carId: car.id });
    const shooter = !opts.reflected && opts.ownerId != null && opts.ownerId !== car.id ? world.cars.find((c) => c.id === opts.ownerId) : null;
    if (shooter) {
      world.events.push({ type: 'reflect', carId: car.id, to: shooter.id, kind });
      if (shooter.owner === 'remote') { if (world.online) world.netOut?.push({ k: 'hit', c: car.id, tc: shooter.id, kind }); }      // the phone that owns the shooter applies it
      else applyHit(shooter, kind, world, { reflected: true, vy: opts.vy });
    }
    return 'shield';
  }
  car.hit.kind = kind;
  car.hit.t = CONFIG.car.HIT_TIME[kind];
  if (kind === 'launch') car.vy = opts.vy ?? CONFIG.items.LAUNCH_VY;
  if (kind === 'zap') { car.vy = CONFIG.items.ZAP_VY; car.shrinkT = CONFIG.items.ZAP_SHRINK_TIME; }
  world.stats.hits++;
  world.events.push({ type: 'hit', carId: car.id, kind });
  return true;
}

/** Ink on a car's screen (and a slightly worse driver, if it is a bot). A shield sends it back to the shooter. */
export function applyInk(car, world, ownerId, reflected = false) {
  if (car.owner === 'remote' || car.state === 'finished' || car.state === 'eliminated') return false;
  if (car.shieldT > 0) {
    world.events.push({ type: 'shield', carId: car.id });
    const shooter = !reflected && ownerId != null && ownerId !== car.id ? world.cars.find((c) => c.id === ownerId) : null;
    if (shooter) {
      world.events.push({ type: 'reflect', carId: car.id, to: shooter.id, kind: 'ink' });
      if (shooter.owner === 'remote') { if (world.online) world.netOut?.push({ k: 'hit', c: car.id, tc: shooter.id, kind: 'ink' }); }
      else applyInk(shooter, world, null, true);
    }
    return false;
  }
  car.inkT = CONFIG.items.INK_TIME; world.events.push({ type: 'ink', carId: car.id, by: ownerId ?? null });
  return true;
}

function nearestAhead(car, cars, anyRoute = false) {
  let best = null;
  for (const c of cars) {
    if (c === car || c.state === 'finished' || c.state === 'eliminated' || c.s <= car.s || (!anyRoute && (c.route || 0) !== (car.route || 0))) continue;
    if (!best || c.s < best.s) best = c;
  }
  return best;
}
function nearestBehind(car, cars) {
  let best = null;
  for (const c of cars) {
    if (c === car || c.state !== 'driving' || c.s >= car.s) continue;
    if (!best || c.s > best.s) best = c;
  }
  return best;
}

const ENTITY_KINDS = new Set(['mine', 'barrel', 'missile', 'bowling']);      // items that travel as an entity with an id

/** Use the held item (needs the roulette to be over). */
export function useItem(car, world) {
  if (!car.item || car.rouletteT > 0 || car.state !== 'driving') return false;
  const it = car.item, I = CONFIG.items;
  car.item = null;
  const base = { id: newEntityId(world, car), ownerId: car.id, age: 0, alive: true, travel: 0, route: car.route || 0 };
  const spawned = [];
  const spawn = (e) => { world.entities.push(e); spawned.push(e); };
  switch (it) {
    case 'mine': case 'barrel':
      spawn({ ...base, type: it, s: car.s - I.DROP_BEHIND, d: car.d });
      break;
    case 'oil':                                    // a long trail: the oil is dropped behind the car for a few seconds (see stepTrail)
      car.oilTrailT = I.OIL_TRAIL_TIME; car.oilDropT = 0; world.netOut?.push({ k: 'trail', c: car.id });       // every phone drops the oil behind that car
      break;
    case 'missile': {                              // a giant missile; the car in last place fires three, one at each car ahead
      const ahead = world.cars.filter((c) => c !== car && c.state === 'driving' && c.s > car.s && (c.route || 0) === (car.route || 0)).sort((a, b) => a.s - b.s);
      const last = world.cars.length >= 3 && car.rank === world.cars.length;
      const targets = last ? ahead.slice(0, 3) : ahead.slice(0, 1);
      if (!targets.length) targets.push(null);
      targets.forEach((t, i) => spawn({ ...(i ? { ...base, id: newEntityId(world, car) } : base), type: 'missile', big: true, s: car.s + 3 + i * 2, d: car.d + (i - (targets.length - 1) / 2) * 1.4, targetId: t ? t.id : null }));
      break;
    }
    case 'gun': car.gunShotsLeft = I.GUN_SHOTS; car.gunCooldown = 0; world.netOut?.push({ k: 'gun', c: car.id }); break;     // 3 s of minigun, then one cannon shot
    case 'shield': car.shieldT = I.SHIELD_TIME; break;
    case 'lightning': {                            // the nearest car AHEAD (the leader hits the one behind), from the sky: any route
      const t = nearestAhead(car, world.cars, true) || nearestBehind(car, world.cars);
      if (t) { world.events.push({ type: 'lightning', carId: car.id, to: t.id }); world.netOut?.push({ k: 'lightning', c: car.id, tg: t.id }); applyHit(t, 'zap', world, { ownerId: car.id }); }
      break;
    }
    case 'ice': {                                  // an ice bomb around the car: everybody within 25 m freezes
      world.events.push({ type: 'ice', carId: car.id, s: car.s, d: car.d, route: car.route || 0 }); world.netOut?.push({ k: 'ice', c: car.id });
      for (const c of world.cars) if (c !== car && c.state === 'driving' && (c.route || 0) === (car.route || 0) && Math.abs(c.s - car.s) < I.ICE_RADIUS && Math.abs(c.d - car.d) < I.ICE_RADIUS) applyHit(c, 'freeze', world, { ownerId: car.id });
      break;
    }
    case 'rocket': car.rocketT = I.ROCKET_TIME; car.invulnT = Math.max(car.invulnT, I.ROCKET_TIME); break;      // you are the missile
    case 'bowling': spawn({ ...base, type: 'bowling', s: car.s + 4, d: car.d, vd: (car.d > 0 ? -1 : 1) * I.BOWLING_SIDE * 0.5, hits: 0 }); break;
    case 'ink': {
      let n = 0;
      for (const c of world.cars) if (c !== car && c.s > car.s && c.s - car.s < I.INK_RANGE) { n++; applyInk(c, world, car.id); }
      world.events.push({ type: 'inkdone', carId: car.id, n }); world.netOut?.push({ k: 'ink', c: car.id });
      break;
    }
  }
  if (world.online && world.netOut && spawned.length) {
    for (const e of spawned) if (ENTITY_KINDS.has(e.type)) world.netOut.push({ k: e.type, id: e.id, c: car.id, s: e.s, d: e.d, tg: e.targetId ?? -1, r: e.route || 0, ...(e.type === 'bowling' ? { vd: e.vd } : {}) });
  }
  world.stats.uses++;
  world.events.push({ type: 'use', carId: car.id, item: it });
  return true;
}

/** The oil trail: a piece of oil every OIL_TRAIL_STEP seconds behind a car that used oil. */
export function stepTrail(car, world, dt) {
  if (!(car.oilTrailT > 0)) return;
  if (car.state !== 'driving') { car.oilTrailT = 0; return; }
  car.oilTrailT = Math.max(0, car.oilTrailT - dt); car.oilDropT -= dt;
  if (car.oilDropT > 0) return;
  car.oilDropT = CONFIG.items.OIL_TRAIL_STEP;
  const e = { id: newEntityId(world, car), type: 'oil', ownerId: car.id, age: 0, alive: true, travel: 0, route: car.route || 0, s: car.s - CONFIG.items.DROP_BEHIND, d: car.d };
  world.entities.push(e);
}

/** Guns: a 3 s burst of bullets in the direction the car is pointing, then a cannon shot. */
export function stepGun(car, world, dt) {
  if (car.gunShotsLeft <= 0) return;
  if (car.state === 'falling' || car.state === 'respawning' || car.state === 'eliminated') { car.gunShotsLeft = 0; return; }
  car.gunCooldown -= dt;
  const route = car.route || 0, vd = Math.tan(Math.max(-0.5, Math.min(0.5, car.yaw))) * CONFIG.items.BULLET_SPEED;
  while (car.gunCooldown <= 0 && car.gunShotsLeft > 0) {                    // 20 shots a second, even on a slow frame
    car.gunShotsLeft--; car.gunCooldown += CONFIG.items.GUN_INTERVAL;
    world.entities.push({ id: newEntityId(world, car), type: 'bullet', ownerId: car.id, age: 0, alive: true, travel: 0, route, s: car.s + 2, d: car.d, vd });
    if (car.gunShotsLeft === 0) world.entities.push({ id: newEntityId(world, car), type: 'cannon', ownerId: car.id, age: 0, alive: true, travel: 0, route, s: car.s + 3, d: car.d, vd: vd * 0.6 });
  }
}

/** Item boxes: collect when driving through; the box respawns after a few seconds. (Layout: boxLayout.js) */
export function stepBoxes(world, dt) {
  const I = CONFIG.items;
  // swept test: a car that moved far in one step (low frame rate, turbo, boost pad) must not skip over a box, so the window covers the distance since the last step
  const prev = new Map(); for (const car of world.cars) { prev.set(car, car.boxPrevS ?? car.s); car.boxPrevS = car.s; }
  for (const b of world.boxes) {
    if (b.t > 0) { b.t = Math.max(0, b.t - dt); continue; }
    for (const car of world.cars) {
      if (car.owner === 'remote' || (car.route || 0) !== (b.route || 0)) continue;           // online: the box vanishes when the room confirms that car took it; a box belongs to one route
      if (car.state !== 'driving' || car.h > I.BOX_MAX_H) continue;
      const p0 = prev.get(car), swept = Math.abs(car.s - p0) < 25 ? p0 : car.s;           // a jump of 25 m or more is a respawn, not driving
      if (b.s < Math.min(car.s, swept) - I.BOX_REACH_S || b.s > Math.max(car.s, swept) + I.BOX_REACH_S || Math.abs(b.d - car.d) >= I.BOX_REACH_D) continue;
      if (car.item || car.rouletteT > 0) continue;              // a car that already holds an item drives through: the box stays for the others
      b.t = I.BOX_RESPAWN;
      {
        car.item = drawItem(car.rank, world.rng);
        car.rouletteT = I.ROULETTE_TIME;
        world.stats.pickups++;
        world.events.push({ type: 'pickup', carId: car.id, boxId: b.id });
      }
      break;
    }
  }
}
