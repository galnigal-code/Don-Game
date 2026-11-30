import * as THREE from 'three';

// V7-B: every weapon is SEEN. Three moments each (launch, flight, impact), the victim's screen, a comic title, a sound and a vibration.
// Everything is built once and pooled (no allocations while racing). Screen effects are plain HTML/CSS over the game.

const TITLE = { zap: ['⚡ זאפ!', '#9fe0ff'], freeze: ['🧊 קפוא!', '#bdf3ff'], boom: ['💥 בום!', '#ffb02e'], strike: ['🎳 סטרייק!', '#ffffff'], slip: ['💦 החלקה!', '#9a8cff'], ink: ['🦑 דיו!', '#d58cff'], reflect: ['🛡️ חזר אליך!', '#ffd23f'], rocket: ['☄️ טיל!', '#ff8a3a'] };
const additive = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });

export function createWeaponFx(game) {
  const { scene, effects, particles, uiRoot } = game;
  const rnd = Math.random;
  const tmp = {}, tmp2 = {};

  /* ------------------------------ screen layer (HTML) ------------------------------ */
  const layer = document.createElement('div'); layer.id = 'fx-layer';
  layer.innerHTML = `<div id="fx-flash"></div><div id="fx-frost"></div><div id="fx-speed"></div><div id="fx-ink"></div>
    <div id="fx-title"></div><div id="fx-note"></div><div id="fx-warn" hidden></div>`;
  uiRoot.prepend(layer);
  const $ = (id) => layer.querySelector('#' + id);
  const flashEl = $('fx-flash'), frostEl = $('fx-frost'), speedEl = $('fx-speed'), inkEl = $('fx-ink'), titleEl = $('fx-title'), noteEl = $('fx-note'), warnEl = $('fx-warn');
  const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  const flash = (color = '#fff', ms = 300) => { flashEl.style.background = color; flashEl.style.animationDuration = ms + 'ms'; restart(flashEl, 'go'); };
  let titleT = 0;
  const title = (key, text = null) => { const [t, c] = TITLE[key] || [text, '#fff']; titleEl.textContent = text || t; titleEl.style.color = c; restart(titleEl, 'go'); titleT = 0.95; };
  const note = (text) => { noteEl.textContent = text; restart(noteEl, 'go'); };
  const vib = (pat) => { try { navigator.vibrate?.(pat); } catch { /* not supported */ } };
  const splatInk = () => {
    inkEl.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const b = document.createElement('i'), sz = 22 + rnd() * 26;
      b.style.cssText = `left:${6 + rnd() * 80}%;top:${4 + rnd() * 58}%;width:${sz}vmin;height:${sz * (0.8 + rnd() * 0.5)}vmin;animation-delay:${(i * 60) | 0}ms`;
      inkEl.appendChild(b);
    }
    restart(inkEl, 'go');
  };

  /* ------------------------------ pooled 3D things ------------------------------ */
  // lightning bolts: two crossed zig-zag ribbons from the sky to the car, plus a dark cloud
  const SEG = 14, boltMat = additive(0xd8ecff), cloudMat = new THREE.MeshBasicMaterial({ color: 0x23262e, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const boltIdx = []; for (let k = 0; k < 2; k++) for (let i = 0; i < SEG; i++) { const a = k * (SEG + 1) * 2 + i * 2; boltIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const bolts = Array.from({ length: 3 }, () => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(2 * (SEG + 1) * 2 * 3), 3)); g.setIndex(boltIdx);
    const m = new THREE.Mesh(g, boltMat); m.frustumCulled = false; m.visible = false; scene.add(m);
    const cloud = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), cloudMat.clone()); cloud.scale.set(9, 1.6, 9); cloud.visible = false; scene.add(cloud);
    return { m, cloud, t: 0, life: 0 };
  });
  let nextBolt = 0;
  const strikeBolt = (x, y, z) => {
    const b = bolts[nextBolt]; nextBolt = (nextBolt + 1) % bolts.length;
    const pos = b.m.geometry.attributes.position.array; let px = x + (rnd() - 0.5) * 5, pz = z + (rnd() - 0.5) * 5;
    for (let i = 0; i <= SEG; i++) {
      const k = i / SEG, yy = y + 62 * (1 - k), w = 0.55 + 0.5 * (1 - k);
      if (i === SEG) { px = x; pz = z; } else if (i > 0) { px = x + (px - x) * 0.55 + (rnd() - 0.5) * 7 * (1 - k * 0.6); pz = z + (pz - z) * 0.55 + (rnd() - 0.5) * 7 * (1 - k * 0.6); }
      pos.set([px - w, yy, pz, px + w, yy, pz], i * 6); pos.set([px, yy, pz - w, px, yy, pz + w], (SEG + 1) * 6 + i * 6);
    }
    b.m.geometry.attributes.position.needsUpdate = true; b.m.visible = true; b.t = 0; b.life = 0.45;
    b.cloud.position.set(x, y + 58, z); b.cloud.visible = true;
  };
  // flat rings on the road (ice shock wave, blast waves, lightning ground flash)
  const rings = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48), additive(0xffffff)); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return { m, t: 0, life: 0, r: 1, hold: 0, op: 0.9 }; });
  let nextRing = 0;
  const ring = (x, y, z, color, radius, life, hold = 0, op = 0.9) => { const r = rings[nextRing]; nextRing = (nextRing + 1) % rings.length; r.m.material.color.setHex(color); r.m.position.set(x, y + 0.15, z); r.t = 0; r.life = life; r.r = radius; r.hold = hold; r.op = op; r.m.visible = true; };
  // the frost patch the ice bomb leaves on the road (a filled disc that fades over a few seconds)
  const discs = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40), additive(0xbdeeff)); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return { m, t: 0, life: 0 }; });
  let nextDisc = 0;
  const disc = (x, y, z, radius, life) => { const d = discs[nextDisc]; nextDisc = (nextDisc + 1) % discs.length; d.m.position.set(x, y + 0.12, z); d.m.scale.setScalar(radius); d.t = 0; d.life = life; d.m.visible = true; };
  // beams (a shield sending a weapon back) and ink blobs flying through the air
  const beams = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 1), additive(0xffd23f)); m.visible = false; scene.add(m); return { m, t: 0, life: 0 }; });
  let nextBeam = 0;
  const beam = (a, b) => { const o = beams[nextBeam]; nextBeam = (nextBeam + 1) % beams.length; o.m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + 1, (a.z + b.z) / 2); o.m.scale.set(1, 1, Math.max(1, Math.hypot(a.x - b.x, a.z - b.z))); o.m.lookAt(b.x, b.y + 1, b.z); o.t = 0; o.life = 0.45; o.m.visible = true; };
  const blobMat = new THREE.MeshBasicMaterial({ color: 0x180a22, fog: false });
  const blobs = Array.from({ length: 24 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), blobMat); m.visible = false; scene.add(m); return { m, t: 0, life: 0, a: new THREE.Vector3(), b: new THREE.Vector3() }; });
  let nextBlob = 0;
  const blob = (a, b, delay) => { const o = blobs[nextBlob]; nextBlob = (nextBlob + 1) % blobs.length; o.a.set(a.x, a.y + 2, a.z); o.b.set(b.x, b.y + 1.5, b.z); o.t = -delay; o.life = 0.65; o.m.scale.setScalar(0.7 + rnd() * 0.9); };

  /* ------------------------------ per-car persistent effects ------------------------------ */
  const iceMat = new THREE.MeshPhysicalMaterial({ color: 0xaee8ff, transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.1, transmission: 0, emissive: 0x2a8fbf, emissiveIntensity: 0.5, depthWrite: false });
  const inkSpot = new THREE.MeshBasicMaterial({ color: 0x180a22, transparent: true, opacity: 0.92 });
  const fxOf = (v) => {
    if (v.fx) return v.fx;
    const f = (v.fx = {});
    f.ice = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.1, 5.2), iceMat); f.ice.position.y = 1.0; f.ice.visible = false; v.root.add(f.ice);
    f.barrel = new THREE.Group(); const cyl = new THREE.CylinderGeometry(0.07, 0.07, 1.5, 6), bm = new THREE.MeshStandardMaterial({ color: 0x35373d, metalness: 0.8, roughness: 0.35 });
    for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(cyl, bm); const a = i / 6 * Math.PI * 2; c.position.set(Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22); c.rotation.x = Math.PI / 2; f.barrel.add(c); }
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 0.35, 10), bm); mount.position.y = -0.2; f.barrel.add(mount);
    f.barrel.position.set(0, 1.9, 0.2); f.barrel.scale.setScalar(1.9); f.barrel.visible = false; v.root.add(f.barrel);
    f.flame = new THREE.Mesh(new THREE.ConeGeometry(0.75, 4.2, 10), additive(0x59b8ff)); f.flame.rotation.x = Math.PI / 2; f.flame.position.set(0, 0.8, 4.4); f.flame.visible = false; v.root.add(f.flame);
    f.inkDot = new THREE.Mesh(new THREE.CircleGeometry(0.75, 14), inkSpot); f.inkDot.rotation.x = -Math.PI / 2; f.inkDot.position.set(0.1, 1.46, 0.3); f.inkDot.visible = false; v.root.add(f.inkDot);
    return f;
  };
  const fwd = (heading) => [Math.sin(heading), -Math.cos(heading)];

  const world = () => game.world;
  const posOf = (car, out) => { const cw = game.carWorld[world().cars.indexOf(car)]; if (cw) { out.x = cw.x; out.y = cw.y; out.z = cw.z; out.h = cw.heading; } return out; };
  const byId = (id) => world().cars.find((c) => c.id === id);
  const near = (car, p, d = 30) => car && p && car.route === p.route && Math.abs(car.s - p.s) < d;

  const burst = (x, y, z, n, { colors = [0xffffff], speed = 8, up = 3, size = 0.5, life = 0.7, grow = 0.6, gravity = -9, alpha = 1 } = {}) => {
    for (let q = 0; q < n; q++) particles.emit(x, y, z, (rnd() - 0.5) * speed * 2, up + rnd() * speed, (rnd() - 0.5) * speed * 2, { size: size * (0.6 + rnd() * 0.8), life: life * (0.6 + rnd() * 0.6), color: colors[q % colors.length], alpha, grow, drag: 1.2, up: gravity });
  };

  /* ------------------------------ events from the simulation ------------------------------ */
  function handle(e, p) {
    const T = game.track, sound = game.sound, rig = game.rig, w = world();
    const car = e.carId != null ? byId(e.carId) : null;
    switch (e.type) {
      case 'use': {
        if (!car) break;
        const c = posOf(car, tmp), mine = car === p;
        if (e.item === 'rocket') { ring(c.x, c.y, c.z, 0xff8a3a, 9, 0.5); burst(c.x, c.y + 1, c.z, 24, { colors: [0xffb347, 0xffffff, 0x59b8ff], speed: 9, size: 0.9 }); if (mine) { flash('#ffd9a0', 350); title('rocket'); vib([30, 40, 30, 40, 60]); rig.shake(0.15); } }
        else if (e.item === 'missile') { burst(c.x, c.y + 0.6, c.z, 14, { colors: [0x8a8a8a, 0xffa040], speed: 5, size: 1.1, life: 1 }); if (mine) { rig.shake(0.12); vib(25); } }
        else if (e.item === 'shield') { ring(c.x, c.y, c.z, 0x5fd6ff, 6, 0.5); if (mine) vib(20); }
        else if (e.item === 'bowling') burst(c.x, c.y + 0.5, c.z, 10, { colors: [0xc9a36b, 0xffffff], speed: 5 });
        else if (e.item === 'ice') { ring(c.x, c.y, c.z, 0x9fe8ff, 25, 0.55); ring(c.x, c.y, c.z, 0xffffff, 25, 0.8, 0, 0.5); disc(c.x, c.y, c.z, 24, 3.5); burst(c.x, c.y + 1, c.z, 40, { colors: [0xffffff, 0xaee8ff], speed: 12, up: 4, size: 0.6, life: 1.1 }); if (mine) { flash('#bdf3ff', 280); vib([20, 30, 60]); } }
        break;
      }
      case 'lightning': {
        const t = byId(e.to); if (!t) break;
        const c = posOf(t, tmp);
        strikeBolt(c.x, c.y, c.z); ring(c.x, c.y, c.z, 0xcfe8ff, 9, 0.35);
        burst(c.x, c.y + 1, c.z, 26, { colors: [0xffffff, 0x9fe0ff, 0xfff6a0], speed: 9, up: 2, size: 0.45, life: 0.55 });
        if (t === p) { flash('#ffffff', 320); title('zap'); rig.shake(0.35); vib([70, 30, 70, 30, 120]); sound.impact?.('zap'); }
        else { if (near(t, p, 80)) sound.impact?.('zap', 0.5); if (car === p) { note(`⚡ פגעת ב${t.name || 'רכב'}!`); vib(30); } else note(`⚡ על ${t.name || 'רכב'}`); }
        break;
      }
      case 'ink': {
        const victim = car, shooter = e.by != null ? byId(e.by) : null;
        if (shooter && victim) { const a = posOf(shooter, tmp), b = posOf(victim, tmp2); for (let i = 0; i < 4; i++) blob(a, b, i * 0.07); }
        if (victim === p) { splatInk(); title('ink'); vib([40, 40, 40]); sound.impact?.('ink'); }
        break;
      }
      case 'inkdone': if (car === p) note(e.n ? `🦑 פגעת ב-${e.n}!` : '🦑 אין מי שלפניך'); break;
      case 'reflect': {
        const a = byId(e.carId), b = byId(e.to); if (!a || !b) break;
        beam(posOf(a, tmp), posOf(b, tmp2)); const c = posOf(a, tmp); burst(c.x, c.y + 1, c.z, 14, { colors: [0xffd23f, 0xffffff], speed: 7, size: 0.5 });
        if (b === p) { title('reflect'); flash('#ffe9a0', 250); vib([40, 40, 40]); } else if (a === p) { title('reflect', '🛡️ החזרת!'); vib(30); }
        sound.shieldBlock?.();
        break;
      }
      case 'explosion': {
        if (!e.big) break;
        T.toWorld(e.s, e.d, 0.5, tmp, e.route || 0);
        ring(tmp.x, tmp.y, tmp.z, 0xff9a2e, 14, 0.5); ring(tmp.x, tmp.y, tmp.z, 0xffe9a0, 8, 0.3);
        effects.spawn(tmp.x, tmp.y + 1, tmp.z, 0xffcf5a, 11, 0.55);
        burst(tmp.x, tmp.y + 1, tmp.z, 34, { colors: [0xff8a1f, 0x2a2a2a, 0xffe27a, 0x8a8a8a], speed: 13, up: 4, size: 1.1, life: 1.1, grow: 1.5 });
        if (Math.abs(e.s - p.s) < 22 && (e.route || 0) === (p.route || 0)) { rig.shake(0.55); flash('#ffb74a', 260); vib([60, 40, 100]); }
        sound.impact?.('boom', Math.abs(e.s - p.s) < 60 ? 1 : 0.4);
        break;
      }
      case 'hit': {
        const c = byId(e.carId); if (c !== p) break;
        if (e.kind === 'freeze') { frostEl.classList.add('on'); title('freeze'); vib([30, 30, 100]); sound.impact?.('freeze'); }
        else if (e.kind === 'launch') title('boom');
        else if (e.kind === 'slip') { title('slip'); vib(40); }
        break;
      }
      case 'strike': {
        T.toWorld(e.s, e.d, 0.6, tmp, e.route || 0);
        burst(tmp.x, tmp.y + 0.6, tmp.z, 22, { colors: [0xffffff, 0xf2f2f2, 0xd0201c], speed: 9, up: 3, size: 0.4, life: 0.8 });
        const v = byId(e.carId); if (v === p) { title('strike'); rig.shake(0.3); vib([60, 30, 90]); } sound.impact?.('strike', near(v, p, 80) ? 1 : 0.4);
        break;
      }
      case 'bounce': {
        T.toWorld(e.s, e.d, 0.6, tmp, e.route || 0);
        burst(tmp.x, tmp.y + 0.5, tmp.z, 8, { colors: [0xffd45a, 0xffffff, 0xc9a36b], speed: 6, size: 0.3, life: 0.4 });
        if (Math.abs(e.s - p.s) < 25 && (e.route || 0) === (p.route || 0)) rig.shake(0.1);
        break;
      }
      default: break;
    }
    void w;
  }

  /* ------------------------------ every frame ------------------------------ */
  let prevFrozen = false, warnShown = false, speedOn = false;
  function update(dt, p, camera) {
    const T = game.track, w = world();
    if (titleT > 0) titleT -= dt;
    // bolts, rings, beams, blobs
    for (const b of bolts) {
      if (!b.m.visible) continue;
      b.t += dt; const k = b.t / b.life;
      if (k >= 1) { b.m.visible = false; b.cloud.visible = false; continue; }
      b.m.material.opacity = (Math.floor(b.t * 38) % 3 === 2) ? 0.35 : 1;
      b.cloud.material.opacity = 0.85 * Math.min(1, k * 6) * (1 - k * 0.7);
    }
    for (const r of rings) {
      if (!r.m.visible) continue;
      r.t += dt; const k = r.life > 0 ? r.t / r.life : 1;
      if (k >= 1 && r.t > r.life + r.hold) { r.m.visible = false; continue; }
      const kk = Math.min(1, k); r.m.scale.setScalar(Math.max(0.2, r.r * Math.sqrt(kk)));
      r.m.material.opacity = k < 1 ? r.op * (1 - kk * 0.75) : r.op * Math.max(0, 1 - (r.t - r.life) / Math.max(0.01, r.hold));
    }
    for (const d of discs) { if (!d.m.visible) continue; d.t += dt; if (d.t >= d.life) { d.m.visible = false; continue; } d.m.material.opacity = 0.42 * Math.min(1, d.t * 5) * (1 - d.t / d.life); }
    for (const o of beams) { if (!o.m.visible) continue; o.t += dt; if (o.t >= o.life) { o.m.visible = false; continue; } o.m.material.opacity = 1 - o.t / o.life; }
    for (const o of blobs) {
      if (o.t === 0 && !o.m.visible) continue;
      o.t += dt; if (o.t < 0) { o.m.visible = false; continue; }
      const k = o.t / o.life; if (k >= 1) { o.m.visible = false; o.t = 0; burst(o.b.x, o.b.y, o.b.z, 5, { colors: [0x180a22, 0x3a1450], speed: 3, up: 1, size: 0.55, life: 0.7, gravity: -4 }); continue; }
      o.m.visible = true; o.m.position.lerpVectors(o.a, o.b, k); o.m.position.y += Math.sin(k * Math.PI) * 3.5;
    }
    // cars
    let frozen = false;
    w.cars.forEach((car, i) => {
      const v = game.views[i]; if (!v) return; const f = fxOf(v); const cw = game.carWorld[i]; if (!cw) return;
      const [fx, fz] = fwd(cw.heading), t = performance.now() / 1000;
      const isFrozen = car.hit.kind === 'freeze';
      if (f.wasFrozen && !isFrozen) { burst(cw.x, cw.y + 1, cw.z, 36, { colors: [0xffffff, 0xaee8ff, 0x6fd0f0], speed: 9, up: 4, size: 0.6, life: 0.9 }); if (near(car, p, 60)) game.sound.impact?.('shatter', car === p ? 1 : 0.5); }
      f.wasFrozen = isFrozen; f.ice.visible = isFrozen; if (isFrozen) { f.ice.material.opacity = 0.5 + Math.sin(t * 8) * 0.05; if (car === p) frozen = true; }
      f.barrel.visible = car.gunShotsLeft > 0;
      if (f.barrel.visible) {
        f.barrel.rotation.y += dt * 25;
        particles.emit(cw.x + fx * 2.6, cw.y + 1.9, cw.z + fz * 2.6, fx * 8, 0.4, fz * 8, { size: 1.1, life: 0.1, color: 0xffe27a, alpha: 1, grow: 0.3, drag: 3 });
        if (rnd() < 0.5) particles.emit(cw.x, cw.y + 1.7, cw.z, -fz * (3 + rnd() * 3), 3 + rnd() * 2, fx * (3 + rnd() * 3), { size: 0.18, life: 0.5, color: 0xffc83a, alpha: 1, grow: 0, drag: 0.5, up: -14 });
      }
      f.flame.visible = car.rocketT > 0;
      if (f.flame.visible) { f.flame.scale.set(1, 0.85 + rnd() * 0.5, 1); particles.emit(cw.x - fx * 2.4, cw.y + 0.9, cw.z - fz * 2.4, -fx * 6, 0.3, -fz * 6, { size: 1.0, life: 0.5, color: rnd() < 0.5 ? 0xffb347 : 0x59b8ff, alpha: 0.8, grow: 1.6, drag: 1.5 }); }
      f.inkDot.visible = car.inkT > 0;
      if (car.shrinkT > 0 && car.hit.kind !== 'freeze' && rnd() < 0.7) particles.emit(cw.x + (rnd() - 0.5) * 1.5, cw.y + 0.6 + rnd(), cw.z + (rnd() - 0.5) * 1.5, (rnd() - 0.5) * 5, 2 + rnd() * 3, (rnd() - 0.5) * 5, { size: 0.28, life: 0.3, color: rnd() < 0.5 ? 0xffffff : 0x7fd6ff, alpha: 1, grow: 0, drag: 2, up: -8 });
      if (car.oilTrailT > 0) particles.emit(cw.x - fx * 2.3, cw.y + 0.5, cw.z - fz * 2.3, -fx * 4 + (rnd() - 0.5) * 3, 1 + rnd() * 2, -fz * 4 + (rnd() - 0.5) * 3, { size: 0.5, life: 0.5, color: 0x0b0b10, alpha: 0.95, grow: 0.4, drag: 1.5, up: -9 });
      if (car.hit.kind === 'zap' || car.hit.kind === 'launch') { /* the existing spin / flip animation already shows these */ }
    });
    // smoke behind every missile and cannon ball
    for (const e of w.entities) {
      if (!e.alive || (e.type !== 'missile' && e.type !== 'cannon')) continue;
      T.toWorld(e.s, e.d, 0.9, tmp, e.route || 0);
      const big = e.big || e.type === 'cannon';
      particles.emit(tmp.x, tmp.y, tmp.z, (rnd() - 0.5) * 1.5, 0.6 + rnd(), (rnd() - 0.5) * 1.5, { size: big ? 1.6 : 0.9, life: 1.0, color: e.type === 'cannon' ? 0xffa040 : 0xb0b0b0, alpha: 0.55, grow: 1.8, drag: 1.0, up: 1.2 });
    }
    // screen: frost while the player is frozen, speed lines while the player is a rocket
    if (frozen !== prevFrozen) { prevFrozen = frozen; frostEl.classList.toggle('on', frozen); }
    const sp = p.rocketT > 0; if (sp !== speedOn) { speedOn = sp; speedEl.classList.toggle('on', sp); }
    // a missile (or a cannon ball) is coming: a red warning with the side it comes from
    let warn = null;
    for (const e of w.entities) if (e.alive && (e.type === 'missile' || e.type === 'cannon') && e.ownerId !== p.id && (e.route || 0) === (p.route || 0) && e.s < p.s && p.s - e.s < 100 && (e.targetId === p.id || Math.abs(e.d - p.d) < 4)) { warn = e; break; }
    if (warn) { const side = warn.d < p.d - 0.5 ? '⬅️' : warn.d > p.d + 0.5 ? '➡️' : ''; const txt = `🚀 טיל מאחוריך! ${side}`; if (warnEl.textContent !== txt) warnEl.textContent = txt; if (!warnShown) { warnShown = true; warnEl.hidden = false; } }
    else if (warnShown) { warnShown = false; warnEl.hidden = true; }
    void camera;
  }

  /** A new race (or a test scene): no overlay from the last one is left on the screen. */
  function reset() {
    for (const el of [flashEl, titleEl, noteEl, inkEl]) el.classList.remove('go');
    frostEl.classList.remove('on'); speedEl.classList.remove('on'); warnEl.hidden = true;
    prevFrozen = false; warnShown = false; speedOn = false; titleT = 0;
    for (const b of bolts) { b.m.visible = false; b.cloud.visible = false; }
    for (const r of rings) r.m.visible = false;
    for (const d of discs) d.m.visible = false;
    for (const o of beams) o.m.visible = false;
    for (const o of blobs) { o.m.visible = false; o.t = 0; }
  }

  return { handle, update, reset, flash, title, layer, strikeBolt };
}
