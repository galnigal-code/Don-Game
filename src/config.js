// All tuning constants (see docs/TECH_SPEC.md section 13).
export const CONFIG = {
  sim: { STEP: 1 / 60 },
  car: {
    CRUISE_SPEED: 32, ACCEL: 14, DECEL: 22, TURBO_ACCEL: 30,
    TURBO_MULT: 1.6, TURBO_TIME: 2.5, TURBO_MAX: 2, TURBO_RECHARGE: 7,
    STEER_RATE: 4.0, MAX_YAW: 0.55, YAW_RETURN: 5.0, DRIFT_K: 0.55, STEER_SMOOTH: 12,
    SAND_MULT: 1, GRAVITY: 22,   // SAND_MULT 1 = V4: leaving the road never slows the car down (user decision)
    HIT_SPEED_MULT: { spin: 0.35, launch: 0.1, slip: 0.7, bump: 0.45, shove: 0.85, freeze: 0.03, zap: 0.4 },
    HIT_TIME: { spin: 1.5, launch: 1.5, slip: 1.5, bump: 1.0, shove: 0.7, freeze: 1.5, zap: 1.5 },
    HIT_DECEL: 55, RESPAWN_TIME: 1.5, INVULN_AFTER_RESPAWN: 1.5, STUCK_TIME: 3,
    RADIUS: 1.1, HALF_WIDTH: 0.95,   // body half-width: a car touching a wall has its SIDE at the wall, not its centre
  },
  track: { LENGTH_TARGET: 2900, HALF_WIDTH: 9, CANYON_HALF_WIDTH: 6, WALL_PUSH_COOLDOWN: 0.4, FALL_TIME: 0.8, SAND_EXTRA: 6, CHECKPOINT_EVERY: 80, SAMPLE_STEP: 1 },
  // boost pads (V5-C): a green square with white arrows; a faster burst than the turbo for a couple of seconds (never stacked with it)
  pads: { MULT: 1.8, TIME: 2, HALF_LEN: 4.5, HALF_W: 3, ACCEL: 45 },
  items: {
    BOX_RESPAWN: 3, ROULETTE_TIME: 0.8, SHIELD_TIME: 8,
    MISSILE_SPEED: 70, MISSILE_TURN: 12, BULLET_SPEED: 90, BULLET_RANGE: 120,
    GUN_SHOTS: 60, GUN_INTERVAL: 0.05, GUN_SLOW_PER_HIT: 0.04, GUN_SLOW_MAX: 0.5, GUN_SLOW_DECAY: 0.25,
    OWN_DROP_IMMUNITY: 1.5, DROP_BEHIND: 3, HIT_IMMUNITY: 2.0, LAUNCH_VY: 9,       // V7: 2 s of immunity after every hit: nobody is chain-locked
    // V7 weapons
    ZAP_SHRINK_TIME: 3, ZAP_SHRINK_SPEED: 0.6, ZAP_VY: 6, ICE_RADIUS: 25, BLAST_RADIUS: 6, BLAST_VY: 14, CANNON_SPEED: 80, CANNON_RANGE: 160, CANNON_VY: 12,
    ROCKET_TIME: 4, ROCKET_MULT: 1.7, ROCKET_ACCEL: 45, ROCKET_DRIFT: 0.3, OIL_TRAIL_TIME: 3, OIL_TRAIL_STEP: 0.2, OIL_LIFE: 15,
    BOWLING_SPEED: 45, BOWLING_SIDE: 6, BOWLING_LIFE: 8, BOWLING_HITS: 3, INK_TIME: 3, INK_RANGE: 400, INK_SLOW: 0.92,
    BOX_REACH_S: 2.0, BOX_REACH_D: 2.3, BOX_MAX_H: 1.5,
    // extra reach added to the car's ellipse when testing a hit
    REACH: { mine: 0.8, oil: 1.2, barrel: 0.7, rock: 0.9, missile: 1.6, bullet: 0.4, cannon: 1.6, bowling: 1.2 },
    LIFE: { mine: 25, oil: 15, barrel: 30 }, MISSILE_RANGE_NO_TARGET: 200, MISSILE_RANGE_MAX: 450,
  },
  // scattered item boxes (V2-A): groups of 1-2, random lateral position, new layout every race
  boxes: { FIRST_S: 150, LAST_MARGIN: 80, GAP_MIN: 80, GAP_MAX: 170, PAIR_CHANCE: 0.3, PAIR_SPREAD_S: 6, PAIR_MIN_D: 3.5, WALL_MARGIN: 2.5, CLIFF_MARGIN: 4, RAMP_CLEAR: 25, OBSTACLE_CLEAR: 4, ATTEMPTS: 8 },
  // the giant roller (V2-C): chases the pack from 25 % of the track, full road width, flattens (eliminates) what it catches
  // SHELVED (user cancelled the roller on 26.11.2026: it cannot be seen coming with a chase camera). Kept, tested and switched off;
  // set ENABLED: true or use ?roller=1 to bring it back.
  roller: { ENABLED: false, START_FRACTION: 0.25, SPAWN_BEHIND: 55, START_SPEED_FRAC: 0.6, SPEED_START: 1.12, SPEED_END: 1.18, ACCEL: 4, REACH: 1.0, RESPAWN_AHEAD: 30, DANGER_DIST: 60, VIBRATE_DIST: 25, FLATTEN_TIME: 0.25, MERCY_DIST: 35, MERCY_FACTOR: 0.92, TURBO_PANIC_DIST: 70, NO_SLOWDOWN_DIST: 100 },
  bots: { OVERTAKE_DIST: 18, OVERTAKE_SKILL: 0.9, NUDGE_RATE: 0.8, NUDGE_TIME: 0.6, RUBBER_RANGE: 250, RUBBER_SLOW_MAX: 0.2, RUBBER_BOOST_MAX: 0.08, DODGE_SUCCESS: 0.7 },
  tilt: { PLANAR_MIN: 3, DIRECTION_TEST_DEG: 12, DEAD_ZONE_DEG: 3, MAX_ANGLE_DEG: { low: 38, normal: 30, high: 22 }, SMOOTH_TAU: 0.06, INVERT: false },
  render: { MAX_PIXEL_RATIO: 1.5, FOG_NEAR: 120, FOG_FAR: 650, SHADOW_SIZE: 1024 },
  countdown: { SECONDS: 3, START_BOOST_WINDOW: 0.25, START_BOOST_TIME: 0.8, START_BOOST_MULT: 1.25, GO_TEXT_TIME: 0.8 },
  race: { FORCE_FINISH_AFTER: 60, COLLIDE_A: 2.1, COLLIDE_B: 1.0 },
  // car-to-car impacts (V2-B): impulse with mass, thrown sideways, a hard hit makes the lighter car slide ("shove")
  bump: { CONTACT_A: 4.2, CONTACT_B: 1.9, LAT_DAMP: 3, PAIR_COOLDOWN: 0.25, TURBO_MASS: 2, RESTITUTION: 0.3, MAX_VD: 9, MAX_DSPEED: 6, SHOVE_REL: 9, YAW_GAIN: 0.03, YAW_MAX: 0.25, EVENT_MIN: 3, WALL_BOUNCE: 0.3 },
};
