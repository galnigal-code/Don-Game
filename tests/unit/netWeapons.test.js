// V7-C: the new weapons travel between phones. Two worlds (one per phone) exchange the messages the game would send through the room.
import { describe, it, expect } from 'vitest';
import { createTrack } from '../../src/sim/TrackModel.js';
import { createWorld } from '../../src/sim/World.js';
import { useItem, applyHit } from '../../src/sim/items.js';
import { parseClientMessage, PROTOCOL_VERSION } from '../../src/net/protocol.js';
import { packCar, unpackCar, FX } from '../../src/net/carState.js';
import { PLAYER_COLORS } from '../../src/net/room/RoomCore.js';

const track = createTrack('city'), DT = 1 / 60;
const roster = () => Array.from({ length: 4 }, (_, i) => ({ carId: i, kind: i < 2 ? 'human' : 'bot', name: 'N' + i, color: PLAYER_COLORS[i], slot: i }));
function phones() {
  const A = createWorld({ track, seed: 3, roster: roster(), myCarId: 0, hostsBots: false }), B = createWorld({ track, seed: 3, roster: roster(), myCarId: 1, hostsBots: false });
  A.go(true); B.go(true);
  for (const w of [A, B]) { w.entities.length = 0; w.cars.forEach((c, i) => { c.s = 200 + i * 30; c.d = 0; c.speed = 30; c.state = 'driving'; c.invulnT = 0; }); }
  return { A, B };
}
// what the room does: validate, then hand to the other phone
const wire = (from, to, { drain = true } = {}) => {
  const out = []; for (const o of from.netOut) { const raw = JSON.stringify({ t: 'item', ...o, rt: from.time }); const m = parseClientMessage(raw); expect(m, raw).toBeTruthy(); out.push(m); }
  if (drain) from.netOut.length = 0;
  for (const m of out) { if (m.k === 'gun') to.remoteGun(m.c); else if (['trail', 'lightning', 'ice', 'ink', 'hit'].includes(m.k)) to.remoteWeapon(m); else if (m.k !== 'ehit') to.spawnRemoteItem(m, to.time); }
  return out;
};
const give = (car, item, rank = 2) => { car.item = item; car.rank = rank; car.rouletteT = 0; };

describe('protocol', () => {
  it('is version 6 and accepts the new item messages, but not nonsense', () => {
    expect(PROTOCOL_VERSION).toBe(6);
    for (const m of [{ k: 'lightning', c: 0, tg: 1 }, { k: 'ice', c: 0 }, { k: 'ink', c: 0 }, { k: 'trail', c: 0 }, { k: 'hit', c: 1, tc: 0, kind: 'zap' }, { k: 'bowling', id: '0.4', c: 0, s: 1, d: 0, vd: 2, tg: -1 }]) expect(parseClientMessage(JSON.stringify({ t: 'item', ...m })), m.k).toBeTruthy();
    for (const m of [{ k: 'lightning', c: 0 }, { k: 'hit', c: 1, tc: 0, kind: 'nonsense' }, { k: 'laser', c: 0 }, { k: 'bowling', id: '0.4', c: 0, s: 1, d: 0, tg: -1 }]) expect(parseClientMessage(JSON.stringify({ t: 'item', ...m })), m.k).toBeNull();
  });
});

describe('weapons between two phones', () => {
  it('lightning: the shooter phone and the victim phone both see the bolt, and only the victim phone zaps the car', () => {
    const { A, B } = phones(); give(A.cars[0], 'lightning'); useItem(A.cars[0], A);
    expect(A.cars[1].hit.kind).toBeNull();                        // car 1 belongs to the other phone: A does not touch it
    wire(A, B);
    expect(B.cars[1].hit.kind).toBe('zap'); expect(B.cars[1].shrinkT).toBeGreaterThan(0);
    expect(B.events.some((e) => e.type === 'lightning' && e.to === 1)).toBe(true); expect(A.events.some((e) => e.type === 'lightning' && e.to === 1)).toBe(true);
  });
  it('ice bomb: only the cars of the receiving phone that are within 25 m freeze', () => {
    const { A, B } = phones(); B.cars[1].s = 215; B.cars[2].s = 400; B.cars[3].s = 230;
    give(A.cars[0], 'ice'); useItem(A.cars[0], A); A.cars[0].s = 200; B.cars[0].s = 200; wire(A, B);
    expect(B.cars[1].hit.kind).toBe('freeze'); expect(B.cars[0].hit.kind).toBeNull(); expect(B.events.some((e) => e.type === 'ice')).toBe(true);
  });
  it('ink: the car ahead gets covered on its own phone', () => {
    const { A, B } = phones(); give(A.cars[0], 'ink'); useItem(A.cars[0], A); wire(A, B);
    expect(B.cars[1].inkT).toBeGreaterThan(0); expect(B.events.some((e) => e.type === 'ink' && e.carId === 1)).toBe(true);
  });
  it('oil trail: one message, and every phone drops the oil behind that car', () => {
    const { A, B } = phones(); give(A.cars[0], 'oil'); useItem(A.cars[0], A);
    const sent = wire(A, B); expect(sent.length).toBe(1); expect(sent[0].k).toBe('trail');
    for (let i = 0; i < 70; i++) { A.step(DT); B.step(DT); }
    expect(A.entities.filter((e) => e.type === 'oil').length).toBeGreaterThan(4); expect(B.entities.filter((e) => e.type === 'oil').length).toBeGreaterThan(4);
  });
  it('bowling ball and giant missile are created on the other phone, with their id, speed and size', () => {
    const { A, B } = phones(); give(A.cars[0], 'bowling'); useItem(A.cars[0], A); give(A.cars[0], 'missile'); useItem(A.cars[0], A); wire(A, B);
    const ball = B.entities.find((e) => e.type === 'bowling'), mis = B.entities.find((e) => e.type === 'missile');
    expect(ball && typeof ball.vd === 'number').toBe(true); expect(mis && mis.big).toBe(true);
  });
  it('a shield on the receiving phone sends the weapon back, and the shooter phone applies it once (no ping-pong)', () => {
    const { A, B } = phones(); B.cars[1].shieldT = 8;
    give(A.cars[0], 'lightning'); useItem(A.cars[0], A); wire(A, B);
    expect(B.cars[1].hit.kind).toBeNull();
    const back = wire(B, A); expect(back.some((m) => m.k === 'hit' && m.tc === 0 && m.kind === 'zap')).toBe(true);
    expect(A.cars[0].hit.kind).toBe('zap');
    expect(A.netOut.length).toBe(0);                              // the bounce did not bounce again
  });
  it('a rocket and a shrunk car are shown on the other phone through the car state', () => {
    const { A, B } = phones(); A.cars[0].rocketT = 3; A.cars[0].shrinkT = 2;
    const u = unpackCar(packCar(A.cars[0], 5)); expect(u.fx & FX.rocket).toBeTruthy(); expect(u.fx & FX.shrink).toBeTruthy();
    const plain = unpackCar(packCar(A.cars[1], 5)); expect(plain.fx & (FX.rocket | FX.shrink)).toBe(0);
    void B; void applyHit;
  });
  it('the other phone\'s rocket throws our car into the air when it touches it', () => {
    const { B } = phones(); B.cars[0].rocketT = 2; B.cars[0].s = 300; B.cars[1].s = 301; B.cars[1].d = 0.2; B.cars[0].d = 0;
    B.step(DT); expect(B.cars[1].hit.kind).toBe('launch');
  });
});
