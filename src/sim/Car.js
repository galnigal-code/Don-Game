// Arcade car physics in track space. Pure logic, no three.js.
import { CONFIG } from '../config.js';

const C = CONFIG.car;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const S = {}; // scratch track sample

export function createCar({ id = 0, name = 'Player', color = 0xd0201c, isPlayer = false, s = 0, d = 0 } = {}) {
  return {
    id, name, color, isPlayer,
    s, d, h: 0, vy: 0, yaw: 0, speed: 0, steer: 0,
    input: { steer: 0, turbo: false, item: false },
    prevTurboInput: false, turbosLeft: C.TURBO_MAX, turboRecharge: 0, turboT: 0, boostT: 0, rank: 0, vd: 0, bumpCd: {},
    padT: 0, rocketT: 0, shrinkT: 0, inkT: 0, oilTrailT: 0, oilDropT: 0, item: null, rouletteT: 0, prevItemInput: false, gunShotsLeft: 0, gunCooldown: 0, shieldT: 0,
    hit: { kind: null, t: 0 }, gunSlow: 0,
    state: 'driving', // driving | falling | respawning | finished | eliminated (flattened by the roller)
    fallT: 0, respawnT: 0, invulnT: 0, lastCheckpointS: 0, stuckT: 0, wallCooldown: 0,
    route: 0, routeLap: 0,          // 0 = the main road, 1.. = a branch (alley, elevated track, secret door)
    respawns: 0, justRespawned: false, eliminatedAt: null, offroad: false, t: 0,
    finishTime: null, place: null,
  };
}

/** Driving over a boost pad (same route, inside its footprint): a burst of speed for CONFIG.pads.TIME seconds. */
function touchPads(car, track) {
  for (const p of track.pads) {
    if (p.route !== car.route || Math.abs(car.s - p.s) > p.hlS || Math.abs(car.d - p.d) > p.hw) continue;
    if (car.padT <= 0) car.padEvent = { route: car.route, s: car.s, d: car.d };      // the game turns it into a sound / effect (once per pad)
    car.padT = CONFIG.pads.TIME;
    return;
  }
}

export function activateTurbo(car) {
  if (car.state !== 'driving' || car.turbosLeft <= 0 || car.turboT > 0) return false;
  car.turbosLeft--;
  car.turboT = C.TURBO_TIME;
  return true;
}

function respawn(car) {
  car.s = car.lastCheckpointS; car.d = 0; car.yaw = 0; car.h = 0; car.vy = 0; car.route = 0;
  car.speed = C.CRUISE_SPEED * 0.5; car.steer = 0; car.vd = 0; car.bumpCd = {};
  car.hit.kind = null; car.hit.t = 0; car.gunShotsLeft = 0; car.rocketT = 0; car.shrinkT = 0; car.inkT = 0; car.oilTrailT = 0;
  car.state = 'driving'; car.invulnT = C.INVULN_AFTER_RESPAWN;
  car.stuckT = 0; car.wallCooldown = 0; car.respawns++; car.justRespawned = true;
}

function startFall(car) {
  car.state = 'falling'; car.fallT = CONFIG.track.FALL_TIME; car.vy = Math.min(car.vy, 0);
}

export function stepCar(car, dt, track) {
  car.t += dt;
  if (car.state === 'eliminated') { car.speed = 0; car.vd = 0; return; }   // flattened: stays where it was

  if (car.state === 'respawning') {
    car.respawnT -= dt;
    if (car.respawnT <= 0) respawn(car);
    return;
  }
  if (car.state === 'falling') {
    car.s += car.speed * Math.cos(car.yaw) * dt;
    car.d += (car.speed * Math.sin(car.yaw) + car.vd) * dt;
    car.vd *= Math.exp(-1.5 * dt);
    car.speed *= 1 - 0.5 * dt;
    car.vy -= C.GRAVITY * dt; car.h += car.vy * dt;
    car.fallT -= dt;
    if (car.fallT <= 0) { car.state = 'respawning'; car.respawnT = C.RESPAWN_TIME; }
    return;
  }

  const finished = car.state === 'finished';
  const input = car.input;

  // timers
  car.turboT = Math.max(0, car.turboT - dt);
  // turbo recharge: one charge every TURBO_RECHARGE seconds, up to TURBO_MAX stored
  if (car.turbosLeft < C.TURBO_MAX) {
    car.turboRecharge += dt;
    if (car.turboRecharge >= C.TURBO_RECHARGE) { car.turbosLeft++; car.turboRecharge = 0; }
  } else car.turboRecharge = 0;
  car.boostT = Math.max(0, car.boostT - dt);
  car.padT = Math.max(0, car.padT - dt);
  for (const k in car.bumpCd) if ((car.bumpCd[k] -= dt) <= 0) delete car.bumpCd[k];
  car.rouletteT = Math.max(0, car.rouletteT - dt);
  car.shieldT = Math.max(0, car.shieldT - dt);
  car.rocketT = Math.max(0, car.rocketT - dt); car.shrinkT = Math.max(0, car.shrinkT - dt); car.inkT = Math.max(0, car.inkT - dt);
  if (car.rocketT > 0) car.invulnT = Math.max(car.invulnT, 0.2);
  car.invulnT = Math.max(0, car.invulnT - dt);
  car.wallCooldown = Math.max(0, car.wallCooldown - dt);
  car.gunSlow = Math.max(0, car.gunSlow - CONFIG.items.GUN_SLOW_DECAY * dt);
  if (car.hit.kind) {
    car.hit.t -= dt;
    if (car.hit.t <= 0) { car.hit.kind = null; car.invulnT = Math.max(car.invulnT, CONFIG.items.HIT_IMMUNITY); }
  }

  // turbo (rising edge of the input)
  const tp = !!input.turbo;
  if (tp && !car.prevTurboInput && !finished) activateTurbo(car);
  car.prevTurboInput = tp;

  const sm = track.sample(car.s, S, car.route);
  let hw = sm.halfWidth;
  const side0 = car.d < 0 ? -1 : 1;
  const edge0 = side0 < 0 ? sm.edgeLeft : sm.edgeRight;
  car.offroad = edge0 === 'sand' && Math.abs(car.d) > hw;
  const gh = track.groundHeight(car.s, car.route);
  const air = car.h > gh + 0.001 || car.vy > 0;

  // speed
  let target = finished ? 0 : C.CRUISE_SPEED;
  // a boost pad is stronger than the turbo; the two never stack (the faster one counts)
  const boostMult = Math.max(car.turboT > 0 ? C.TURBO_MULT : 1, car.padT > 0 ? CONFIG.pads.MULT : 1);
  target *= boostMult;
  if (car.boostT > 0) target *= CONFIG.countdown.START_BOOST_MULT;
  if (car.offroad) target *= C.SAND_MULT;
  if (car.hit.kind) target *= C.HIT_SPEED_MULT[car.hit.kind];
  target *= 1 - car.gunSlow;
  if (input.speedMult) target *= input.speedMult;
  if (car.rocketT > 0) target *= CONFIG.items.ROCKET_MULT;          // you are the missile
  if (car.shrinkT > 0) target *= CONFIG.items.ZAP_SHRINK_SPEED;      // shrunk by lightning
  if (car.inkT > 0 && !car.isPlayer) target *= CONFIG.items.INK_SLOW;
  const accel = car.rocketT > 0 ? CONFIG.items.ROCKET_ACCEL : car.padT > 0 ? CONFIG.pads.ACCEL : car.turboT > 0 ? C.TURBO_ACCEL : C.ACCEL;
  car.speed += clamp(target - car.speed, -(car.hit.kind ? C.HIT_DECEL : C.DECEL) * dt, accel * dt);

  // steering
  const raw = finished || car.rocketT > 0 ? clamp(-car.d * 0.2 - car.yaw * 2, -1, 1) : clamp(input.steer || 0, -1, 1);       // a rocket flies down the middle by itself
  car.steer += (raw - car.steer) * Math.min(1, dt * C.STEER_SMOOTH);
  let se = car.steer;
  if (car.hit.kind === 'slip') se = se * 0.3 + Math.sin(car.t * 9) * 0.6;
  if (car.hit.kind === 'spin' || car.hit.kind === 'freeze' || car.hit.kind === 'zap') se = 0;
  if (car.hit.kind === 'shove') se = se * 0.5 + Math.sin(car.t * 11) * 0.35;

  let ds, dd;
  if (!air) {
    const sf = clamp(car.speed / C.CRUISE_SPEED, 0.25, 1);
    car.yaw += se * C.STEER_RATE * sf * dt;
    car.yaw -= car.yaw * C.YAW_RETURN * dt;
    car.yaw = clamp(car.yaw, -C.MAX_YAW, C.MAX_YAW);
    ds = car.speed * Math.cos(car.yaw) * dt;
    // centrifugal push towards the outside of the bend (right turn => curvature > 0 => push left)
    dd = car.speed * Math.sin(car.yaw) * dt - sm.curvature * car.speed * car.speed * C.DRIFT_K * (car.rocketT > 0 ? CONFIG.items.ROCKET_DRIFT : 1) * dt;      // a rocket holds its line through the bends
  } else {
    ds = car.speed * Math.cos(car.yaw) * dt;
    dd = car.speed * Math.sin(car.yaw) * dt;
  }
  dd += car.vd * dt;                                   // thrown sideways by a collision
  car.vd *= Math.exp(-CONFIG.bump.LAT_DAMP * dt);
  if (Math.abs(car.vd) < 0.02) car.vd = 0;
  const prevS = car.s;
  car.s += ds * (car.route ? track.warp(car.route) : 1); car.d += dd;      // on a branch s runs at the branch's pace (shortcut: faster)
  if (track.branches.length && track.updateRoute(car, prevS)) { track.sample(car.s, S, car.route); hw = sm.halfWidth; }   // the route changed: the barriers below are the new road's
  if (car.s > track.maxS) { car.s = track.maxS; car.speed = 0; }
  if (track.pads.length && car.state === 'driving' && car.h < 0.9) touchPads(car, track);

  // vertical: follow the ground (ramps), launch at the end of a ramp, fly, land
  if (!air && !finished) {
    const r = car.route ? null : track.rampCrossed(prevS, car.s);
    if (r) { car.vy = r.launchVy; car.h = track.groundHeight(r.s); }
  }
  if (car.route && !finished && track.branches.length) {
    // the ship's bow: the deck ends, the car leaves it with a speed-matched jump over the whale (slow cars land on the whale, see below)
    const g = track.gapLaunch(prevS, car.s, car.route);
    if (g && car.h < 0.5) { const T = (g.s1 + 3 - g.s0) / Math.max(6, car.speed * track.warp(car.route)); car.vy = clamp(0.5 * C.GRAVITY * T, 6, 13); }
  }
  const gh2 = track.groundHeight(car.s, car.route);
  if (air || car.vy > 0) {
    car.vy -= C.GRAVITY * dt; car.h += car.vy * dt;
    if (car.h <= gh2 && car.vy <= 0) {
      const g = car.route ? track.gapAt(car.s, car.route) : null;
      if (g) {      // landed on the whale: it throws the car up and forward onto the landing ramp
        const sSpd = Math.max(6, car.speed * track.warp(car.route)), T = clamp((g.s1 + 4 - car.s) / sSpd, 0.5, 2.4);
        car.h = gh2; car.vy = (g.depth + 0.5 * C.GRAVITY * T * T) / T; car.whaleHit = true; car.whaleHits = (car.whaleHits || 0) + 1;
      } else { car.h = gh2; car.vy = 0; }
    }
  } else car.h = gh2;
  // road missing here and we are on the ground: fall into the trench
  if (!finished && car.vy === 0 && car.h <= gh2 + 0.001 && track.inGap(car.s)) { startFall(car); return; }

  // edges
  const side = car.d < 0 ? -1 : 1;
  const edge = side < 0 ? sm.edgeLeft : sm.edgeRight;
  const absd = Math.abs(car.d);
  {
    // walls and the cliff guard rails stop the car with its SIDE at the barrier; on sand the fence is further out
    const limit = edge === 'wall' || edge === 'cliff' ? hw - C.HALF_WIDTH : (side < 0 ? sm.sandLimL : sm.sandLimR) ?? hw + CONFIG.track.SAND_EXTRA;
    if (absd > limit) {
      car.d = side * limit;
      if (car.yaw * side > 0) car.yaw *= 0.15;                    // V6-F: the car slides along a wall instead of ricocheting off it
      if (car.vd * side > 0) car.vd = 0;
      if (car.wallCooldown <= 0) { if (edge === 'wall' || edge === 'cliff') car.speed *= 0.9; car.wallCooldown = CONFIG.track.WALL_PUSH_COOLDOWN; car.wallHit = true; }      // the outer fence of the shoulder never slows (user rule: nothing off the road slows the car)
    }
  }

  // checkpoints & stuck detection
  if (car.state === 'driving') {
    if (!air && Math.abs(car.d) <= hw && !track.inGap(car.s)) {
      car.lastCheckpointS = Math.max(car.lastCheckpointS, Math.floor(Math.max(0, car.s) / CONFIG.track.CHECKPOINT_EVERY) * CONFIG.track.CHECKPOINT_EVERY);
    }
    car.stuckT = car.speed < 3 ? car.stuckT + dt : 0;
    if (car.stuckT > C.STUCK_TIME) { car.state = 'respawning'; car.respawnT = C.RESPAWN_TIME; return; }
    if (car.s >= track.finishS) car.state = 'finished';
  }
}
