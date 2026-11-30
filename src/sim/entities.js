// Moving / lying item entities: mines, oil, barrels, missiles, bullets. Pure logic.
import { CONFIG } from '../config.js';
import { applyHit } from './items.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const SCRATCH = {};

/** The shock wave of a giant missile / cannon ball: everybody within BLAST_RADIUS of the explosion (except the one it hit and the shooter) is shoved. */
function blast(world, e, hitCar) {
  const R = CONFIG.items.BLAST_RADIUS;
  for (const c of world.cars) {
    if (c === hitCar || c.id === e.ownerId || c.state !== 'driving' || (c.route || 0) !== (e.route || 0)) continue;
    const ds = c.s - e.s, dd = c.d - e.d;
    if (ds * ds + dd * dd < R * R && applyHit(c, 'shove', world, { ownerId: e.ownerId })) { c.vd = clamp(c.vd + (dd >= 0 ? 1 : -1) * 6, -9, 9); c.speed *= 0.8; }
  }
}

export function stepEntities(world, dt) {
  const I = CONFIG.items, { cars, track } = world;
  for (const e of world.entities) {
    if (!e.alive) continue;
    e.age += dt;

    // movement & lifetime
    if (e.fixed) {
      // fixed obstacles never expire
    } else if (e.type === 'mine' || e.type === 'oil' || e.type === 'barrel') {
      if (e.age > I.LIFE[e.type]) e.alive = false;
    } else if (e.type === 'missile') {
      const target = e.targetId != null ? cars.find((c) => c.id === e.targetId && (c.route || 0) === (e.route || 0)) : null;
      if (target && target.state === 'driving') e.d += clamp(target.d - e.d, -I.MISSILE_TURN * dt, I.MISSILE_TURN * dt);
      e.s += I.MISSILE_SPEED * dt; e.travel += I.MISSILE_SPEED * dt;
      const tracking = target && target.state === 'driving';
      if ((!tracking && e.travel > I.MISSILE_RANGE_NO_TARGET) || e.travel > I.MISSILE_RANGE_MAX || e.s > track.maxS) {
        e.alive = false; world.events.push({ type: 'explosion', s: e.s, d: e.d, kind: 'missile', route: e.route || 0 });
      }
    } else if (e.type === 'bullet') {
      e.s += I.BULLET_SPEED * dt; e.travel += I.BULLET_SPEED * dt; e.d += (e.vd || 0) * dt;
      if (e.travel > I.BULLET_RANGE || e.s > track.maxS) e.alive = false;
    } else if (e.type === 'cannon') {
      e.s += I.CANNON_SPEED * dt; e.travel += I.CANNON_SPEED * dt; e.d += (e.vd || 0) * dt;
      if (e.travel > I.CANNON_RANGE || e.s > track.maxS) { e.alive = false; world.events.push({ type: 'explosion', s: e.s, d: e.d, kind: 'cannon', route: e.route || 0 }); }
    } else if (e.type === 'bowling') {              // a giant ball that rolls down the road and bounces off the walls
      e.s += I.BOWLING_SPEED * dt; e.travel += I.BOWLING_SPEED * dt; e.d += e.vd * dt;
      const hw = track.sample(e.s, SCRATCH, e.route || 0).halfWidth - 1.4;
      if (e.d > hw) { e.d = hw; e.vd = -Math.abs(e.vd) - 0.5; world.events.push({ type: 'bounce', s: e.s, d: e.d, route: e.route || 0 }); }
      else if (e.d < -hw) { e.d = -hw; e.vd = Math.abs(e.vd) + 0.5; world.events.push({ type: 'bounce', s: e.s, d: e.d, route: e.route || 0 }); }
      if (e.age > I.BOWLING_LIFE || e.s > track.maxS) e.alive = false;
    }
    if (!e.alive) continue;

    // hits
    const reach = I.REACH[e.type];
    const A = CONFIG.race.COLLIDE_A + reach, B = CONFIG.race.COLLIDE_B + reach;
    for (const car of cars) {
      if (car.id === e.ownerId && (e.type === 'missile' || e.type === 'bullet' || e.type === 'cannon' || e.age < I.OWN_DROP_IMMUNITY)) continue;
      if (car.state !== 'driving' || car.owner === 'remote' || (car.route || 0) !== (e.route || 0)) continue;    // online: each phone only hits ITS cars
      const ds = (e.s - car.s) / A, dd = (e.d - car.d) / B;
      if (ds * ds + dd * dd >= 1) continue;

      // oil and rocks stay and can catch many cars
      if (e.type === 'oil') { applyHit(car, 'slip', world, { ownerId: e.ownerId }); continue; }
      if (e.type === 'rock') { applyHit(car, 'bump', world); continue; }
      if (e.type === 'bullet') {
        if (car.invulnT > 0) continue;
        if (car.shieldT > 0) { world.events.push({ type: 'shield', carId: car.id }); world.events.push({ type: 'reflect', carId: car.id, to: e.ownerId, kind: 'bullet' }); const sh = cars.find((c) => c.id === e.ownerId); if (sh && sh.owner !== 'remote' && sh.shieldT <= 0 && sh.invulnT <= 0) sh.gunSlow = Math.min(I.GUN_SLOW_MAX, sh.gunSlow + I.GUN_SLOW_PER_HIT * 3); }
        else car.gunSlow = Math.min(I.GUN_SLOW_MAX, car.gunSlow + I.GUN_SLOW_PER_HIT);
        e.alive = false; break;
      }
      if (e.type === 'bowling') {
        if (applyHit(car, 'spin', world, { ownerId: e.ownerId })) { world.events.push({ type: 'strike', carId: car.id, s: e.s, d: e.d, route: e.route || 0 }); if (++e.hits >= I.BOWLING_HITS) e.alive = false; }
        continue;
      }
      const kind = e.type === 'mine' ? 'spin' : e.type === 'barrel' ? 'bump' : 'launch';
      const big = e.type === 'cannon' || (e.type === 'missile' && e.big);
      const res = applyHit(car, kind, world, { ownerId: e.ownerId, vy: big ? (e.type === 'cannon' ? I.CANNON_VY : I.BLAST_VY) : undefined });
      if (res) {
        e.alive = false;
        if (big && res === true) blast(world, e, car);
        if (world.online) world.netOut?.push({ k: 'ehit', e: e.id });
        world.events.push({ type: 'explosion', s: e.s, d: e.d, kind: e.type, big, route: e.route || 0 });
        break;
      }
    }
  }
  if (world.entities.length && world.entities.some((e) => !e.alive)) world.entities = world.entities.filter((e) => e.alive);
}
