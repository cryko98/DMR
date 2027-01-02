/* Mind over Mars — chapter five, "Silence": Earth orbit, no weight. Zach's robot leaves the ship and wakes an abandoned station.
   Part 0 learn to fly, 1 the field of wrecks, 2 the mirrors, 3 inside the station, 4 its heart, 5 the Halo.
   This file: rules, weapons, screen, the order of things. Flying: ch5-fly.js, things and creatures: ch5-kit.js, mirrors: ch5-sun.js,
   boss: ch5-halo.js, films: ch5-film.js. */
import * as THREE from 'three';
import { scene, gfx, U, touch, kit, mat, noMirror } from './gfx.js';
import { shots } from './fx.js';
import { audio } from './audio.js';
import * as W from './world5.js';
import { makeFlight } from './ch5-fly.js';
import { makeKit, burrGeo } from './ch5-kit.js';
import { makeSun } from './ch5-sun.js';
import { makeHalo } from './ch5-halo.js';
import { makeFilms } from './ch5-film.js';
const { sin, cos, max, min, abs, hypot, atan2, PI, exp } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, damp = THREE.MathUtils.damp, R = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.random() * a.length | 0];
const v1 = V(), v2 = V(), v3 = V(), $ = (s) => document.querySelector(s), B = document.body.classList, H = W.H, HI = W.HI;
export const info = { n: 5, name: 'five', title: 'Silence' };

export function makeStory(A) {
  const m0 = A.mouse; if (touch) A.mouse = (n) => n === 'dash' ? 'JET DASH' : m0(n); /* the name on the button */
  const { G, me, M, fx, sfx, at, say, hush, goal, tip, untip, after, cfg, COL, mouse, camera, light } = A;
  const F = makeFlight(A), D = { part: 0, si: 0, step: null, t: 0, mark: null, mode: 'fly', ask: null, saved: false, dayTo: null, mem: new Set(A.store.get('mems5', [])), kills: 0, tp: null, combo: 0, strike: 0 };
  const Q = { mode: null, free: true, picking: false, targets: [], mems: D.mem, test: { F: {} }, has: () => false, wall: () => 0, way: () => null, link: () => false, start() {}, fresh() { D.mem.clear(); A.store.set('mems5', []); C.hint = {}; D.phase = 0; }, mk() {} };
  const C = { A, F, D, Q, W, foes: Q.targets, hint: {}, hk: () => [.6, 1, 1.45][cfg.hard], add: (q) => { Q.targets.push(q); }, del: (q) => { const i = Q.targets.indexOf(q); if (i >= 0) Q.targets.splice(i, 1); } };
  /* lines of light that are used again and again */
  const free = []; C.ray = () => { const r = free.pop() || new W.Ray(0); r.used = 1; return r; }; C.rayBack = (r) => { if (!r || !r.used) return; r.used = 0; r.off(); free.push(r); };
  const X = C.X = makeKit(C);

  /* ---------- damage ---------- */
  C.hurt = (d, from, soft) => {
    if (me.inv > 0 || A.film || me.dead || G.mode !== 'play') return false; me.hp -= d * [.5, .9, 1.3][cfg.hard]; me.regen = 4; me.inv = soft ? .5 : .9; gfx.hurt = soft ? .6 : 1; G.shake = max(G.shake, soft ? .35 : .7); sfx('hurt', { vol: soft ? .6 : 1 }); F.hurt = .35; if (from) { v1.copy(F.p).sub(from).normalize(); F.v.addScaledVector(v1, soft ? 3 : 6); } fx.sparks(F.p.x, F.p.y, F.p.z, 12, COL.CY, 6);
    if (me.hp <= 0) { if (cfg.hard === 0 && !D.saved) { D.saved = true; me.hp = 50; me.inv = 3; say('Not done.', 1.6); gfx.white = .25; fx.ring(F.p.x, F.p.y, F.p.z, 8, COL.CY, .6, A.cam); return true; } die(); } return true;
  };
  function die() { me.hp = 0; me.dead = true; G.slowT = 1.1; sfx('fail'); hush(); untip(); A.music('off'); drop(); F.dash = null; say('No. Not like this. Again.'); after(2.8, () => { sfx('boot', { vol: .6 }); D.again = D.back; A.toZone(D.part, true); }); }
  C.shard = (a, b, v = 14, bolt) => { const p = a.clone(), d = v1.copy(b).sub(a).normalize(); p.addScaledVector(d, 1.2); A.shoot({ p, v: d.clone().multiplyScalar(v), c: bolt ? COL.RD : [3.2, .8, .3], r: bolt ? .12 : .2, len: bolt ? 8 : 3.2, foe: true, dmg: bolt ? 7 : 9, life: 5 }); at('enemyShot', a, { vol: .7 }); fx.glow(p.x, p.y, p.z, 1, COL.RD, .15); };
  function shotTick() { for (const s of shots) if (s.foe && !s.gone && !me.dead && s.p.distanceTo(F.p) < .95) { s.gone = true; fx.hit(s.p, COL.RD, .8); C.hurt(s.dmg, s.p, true); } }

  /* ---------- who is meant ---------- */
  const live = (t) => t && !t.dead && !t.gone;
  Q.seek = () => { if (A.film || me.dead || G.mode !== 'play') return null; if (C.sun.on) return C.sun.seek(); const L = Q.targets.filter((t) => live(t) && !t.off && (!me.held || !t.light)); let t = A.seek(L, .2 + .5 * cfg.aim); if (!t && cfg.aim > .3) { let bd = 1e9; for (const q of L) { const d = q.p.distanceTo(F.p) - (q.st === 'wind' || q.st === 'lunge' ? 6 : 0) + (me.held && q.kind !== 'knot' && q.kind !== 'key' ? 30 : 0); if (d < bd && A.onScreen(q.center(v1), v2)) { bd = d; t = q; } } } return t; };
  const reach = () => { const L = X.junk.filter((q) => q.state === 'free' && q.p.distanceTo(F.p) < 34); let t = A.seek(L, .35 + .5 * cfg.aim); if (!t) { let bd = 1e9; for (const q of L) { const d = q.p.distanceTo(F.p); if (d < bd && A.onScreen(q.center(v1), v2)) { bd = d; t = q; } } } return t; };
  C.reach = reach;

  /* ---------- weapons ---------- */
  const turnTo = (p, s = .45) => { F.face = atan2(p.x - F.p.x, p.z - F.p.z); F.faceT = s; };
  const near = () => { const t = me.lock; if (live(t) && t.p.distanceTo(F.p) < 6.2 + (t.r || 0) && !t.stand) return t; let b = null, bd = 5.2; for (const q of Q.targets) if (live(q) && !q.off && !q.stand) { const d = q.p.distanceTo(F.p) - (q.r || 0); if (d < bd) { bd = d; b = q; } } return b; };
  function slash(t) { D.combo = D.combo % 3 + 1; turnTo(t.p, .5); me.bot.play(D.combo === 3 ? 'fin2' : 'punch' + D.combo, true); D.cut = { t, s: .17, n: D.combo }; D.strike = D.combo === 3 ? .55 : .36; me.hot = 4; v1.copy(t.p).sub(F.p); const d = v1.length() - (t.r || .5) - 1.1; if (d > .2) F.kick.copy(v1.normalize()).multiplyScalar(min(26, d * 5.5)); sfx('swing', { pitch: .85 + D.combo * .1 }); me.inv = max(me.inv, .28); }
  function fire() { const b = me.bot, t = me.lock; F.aimT = .42; D.strike = .15; me.hot = 4; if (live(t)) t.center(v1); else v1.copy(camera.position).addScaledVector(F.cursorDir(v2), 60); turnTo(v1, .4); D.sh = { s: .06, t: live(t) ? t : null, p: v1.clone() }; }
  function weaponTick(dt) {
    D.strike -= dt; if (D.sh && (D.sh.s -= dt) <= 0) { const q = D.sh; D.sh = null; const h = me.bot.at3('handL', V(), -.16, 0); if (live(q.t)) q.t.center(v1); else v1.copy(q.p); v2.copy(v1).sub(h).normalize(); A.shoot({ p: h, v: v2.clone().multiplyScalar(48), c: COL.CY, r: .08, len: 8, dmg: 9, to: q.t, life: 1.8 }); fx.glow(h.x, h.y, h.z, .6, COL.CY, .1); light(0x40e8ff, h.x, h.y, h.z, 12, 9); sfx('shot', { vol: .62 }); F.v.addScaledVector(v2, -.5); }
    if (D.cut && (D.cut.s -= dt) <= 0) { const { t, n } = D.cut; D.cut = null; if (live(t) && t.p.distanceTo(F.p) < 4.4 + (t.r || 0)) { t.center(v1); v3.copy(v1).sub(F.p).normalize(); v2.copy(v1).addScaledVector(v3, -(t.r || .5) * .7); fx.hit(v2, COL.CY, n === 3 ? 1.6 : 1.1, v3); sfx('slash', { pitch: n === 3 ? .8 : 1 }); sfx('punchHeavy', { vol: n === 3 ? .6 : .3 }); G.stop = n === 3 ? .08 : .045; G.shake = max(G.shake, n === 3 ? .6 : .3); t.hurt(n === 3 ? 30 : 18, v3.clone(), n === 3); } }
    if (D.burst > 0 && D.strike <= 0 && !D.cut) { const n = near(); if (n) { slash(n); D.burst = D.combo === 1 ? 1 : 0; } else { fire(); D.burst--; } }
  }
  function grab() { const t = reach(); if (!t) { tip('Nothing to grab here', 1.5); sfx('click', { vol: .4 }); return; } if (t.onGrab && t.onGrab() === false) return; me.held = t; me.ht = 0; t.state = 'held'; t.s = 1; sfx('grab'); fx.glow(t.p.x, t.p.y, t.p.z, 2.4, COL.CY, .3); fx.ring(t.p.x, t.p.y, t.p.z, 3, COL.CY, .35, A.cam); D.grabs = (D.grabs || 0) + 1; if (!C.hint.toss && t.kind === 'junk') { C.hint.toss = 1; tip(mouse('attack') + ': throw it', 5); } }
  function toss() { const q = me.held; if (!q) return; if (me.ht < .25) { D.tossNext = true; return; } D.tossNext = false; if (q.kind === 'mirror') return; me.held = null; const t = D.tossTo?.() || me.lock; q.state = 'fly'; q.t = 0; q.to = live(t) ? t : null; if (q.to) q.to.center(v1); else v1.copy(camera.position).addScaledVector(F.cursorDir(v2), 60); v3.copy(v1).sub(q.p).normalize(); q.v.copy(v3).multiplyScalar(36); q.w.set(R(-5, 5), R(-5, 5), 0); turnTo(v1, .5); me.bot.play('toss', true); D.throws = (D.throws || 0) + 1; sfx('throw'); fx.ring(q.p.x, q.p.y, q.p.z, 2, COL.CY, .3, v1); G.shake = max(G.shake, .3); }
  function drop() { const q = me.held; if (!q) return; me.held = null; q.state = 'free'; q.home?.copy(q.p); }
  C.drop = drop;
  C.impact = (q, t) => { const p = q.p.clone(), cell = q.k === 'cell'; if (t && t.take) { q.free(); t.take(q); return; } q.free(); X.burst(p, 1.2, COL.OR, 12); X.bits(p, 12, [0xb98a3a, 0x3a3e46, 0x9aa2ae, 0x1c2a55], 7, .35); at('explode', p); G.shake = max(G.shake, .6); G.stop = .05; if (t) t.hurt(95, v1.copy(q.v).normalize().clone(), true); for (const f of Q.targets.slice()) if (f !== t && live(f) && !f.off && f.kind !== 'key' && f.p.distanceTo(p) < 4.6) f.hurt(60, v1.copy(f.p).sub(p).normalize().clone(), true); if (cell) D.lost = (D.lost || 0) + 1; };
  function heldTick(dt) {
    const q = me.held; A.loop('beam', q ? .55 : 0); if (!q) return; if (q.gone) { me.held = null; return; } me.ht += dt; if (q.kind === 'mirror') return q.hold(dt); F.right(v1).multiplyScalar(1.9).add(F.p); F.fwd(v2); v1.addScaledVector(v2, 1.9); v1.y += 1.5 + sin(G.t * 2) * .1; if (F.rg?.in) { const r = W.radius(v1.z) - 1.4, y = v1.y - HI, d = hypot(v1.x, y); if (d > r) { v1.x *= r / d; v1.y = HI + y * r / d; } } const k = clamp(4 + me.ht * 16, 4, 13); q.p.lerp(v1, 1 - exp(-dt * k)); q.o.rotation.y += dt * .9; q.o.rotation.x += dt * .3; q.pose();
    if ((D.bm = (D.bm || 0) - dt) < 0) { D.bm = .05; me.bot.at3('handL', v2, -.15, 0); v3.set(q.p.x + R(-.5, .5), q.p.y + R(-.4, .4), q.p.z + R(-.5, .5)); fx.beam(v2, v3, [.4, 2.4, 3.2], .018, .09); fx.glow(q.p.x, q.p.y, q.p.z, 2.2, [.05, .45, .6], .14, .5); } if (D.tossNext && me.ht >= .25) toss();
  }

  /* ---------- three clicks ---------- */
  Q.input = (k) => {
    if (A.film || me.dead || G.mode !== 'play') return; M.armed = true; if (D.ask === k) D.ask = null; if (C.sun.on && k !== 'dash') return C.sun.click(k);
    if (k === 'attack') { if (me.held && me.held.kind !== 'mirror') return toss(); const n = near(); if (n && D.strike <= .05) { D.burst = 0; slash(n); return; } D.burst = max(D.burst || 0, 3); return; }
    if (k === 'force') { if (me.held) { if (me.held.kind === 'mirror') return me.held.let(); return toss(); } return grab(); }
    if (k === 'dash') { if (me.dashCd > 0 || F.dash || C.sun.on) return; const L = me.lock; F.cursorDir(v1); F.fwd(v2); const to = F.rg?.to; if (L && L.kind === 'eye2' && !L.off) { L.center(v1).sub(F.p); F.go(v1, 30, .6); } else { /* mostly to the side the cursor shows, forward when it rests in the middle */ const sx = F.cx, sy = F.cy, s = hypot(sx, sy); F.right(v3).multiplyScalar(sx * 1.6); v3.y = sy * 1.6; if (to) { if (s < .12) v3.copy(F.right(v2)).multiplyScalar(D.ds = -(D.ds || 1)); } else v3.addScaledVector(v2, max(.35, 1.1 - s)); F.go(v3, to ? 22 : 27); } me.dashMax = [1.5, 1.9, 2.3][cfg.hard]; me.dashCd = me.dashMax; D.dashes = (D.dashes || 0) + 1; }
  };
  let lastL = null; Q.label = () => A.film ? lastL : lastL = C.sun.on ? { attack: C.sun.sel ? 'Set light' : 'Take mirror', dash: '', force: C.sun.sel ? 'Set light' : 'Take mirror' } : { attack: me.held && me.held.kind !== 'mirror' ? 'Throw' : near() ? 'Strike!' : 'Shoot', dash: 'Jet dash', force: me.held ? me.held.kind === 'mirror' ? 'Let go' : 'Throw' : 'Mind grab' };

  /* ---------- mark on the screen ---------- */
  const mk = $('#mark'), mt = mk.querySelector('b'), ms = mk.querySelector('span'); Q.mk = () => { mk.style.opacity = 0; };
  Q.hud = (w, h, on) => { const m = on ? D.mark : null; if (!m) { mk.style.opacity = 0; return; } const p = typeof m.p === 'function' ? m.p() : m.p; if (!p) { mk.style.opacity = 0; return; } v1.copy(p); v1.y += m.up ?? 0; const vis = A.onScreen(v1, v2); let x = clamp(v2.x, -.86, .86), y = clamp(v2.y, -.6, .72); if (v2.z > 1) { x = -x; x = x < 0 ? -.86 : .86; y = clamp(-y, -.5, .5); } mk.style.transform = `translate(${(x * .5 + .5) * w}px,${min((-y * .5 + .5) * h, h - 128)}px)`; mk.style.opacity = 1; mk.classList.toggle('off', !vis); if (!vis) mk.style.setProperty('--a', atan2(-y, x) + 'rad'); if (mt.textContent !== m.t) mt.textContent = m.t; const s = m.s || ''; if (ms.textContent !== s) ms.textContent = s; };

  /* ---------- lights to fly through ---------- */
  const ringM = new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 2.4, 3.2), fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), hoop = new THREE.Group(); hoop.add(new THREE.Mesh(new THREE.TorusGeometry(3.1, .07, 8, 64), ringM), new THREE.Mesh(new THREE.TorusGeometry(2.6, .025, 6, 64), ringM)); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, m = new THREE.Mesh(new THREE.OctahedronGeometry(.2, 0), ringM); m.position.set(sin(a) * 3.1, cos(a) * 3.1, 0); hoop.add(m); } hoop.visible = false; scene.add(hoop); noMirror.push(hoop); C.hoop = hoop;
  C.gate = (x, y, z, t = 'Fly here') => { hoop.visible = true; hoop.position.set(x, y, z); hoop.scale.setScalar(.01); D.gateT = 0; F.way = { p: hoop.position, stop: 0 }; D.mark = { p: hoop.position, t, s: '' }; };
  const gateTick = (dt) => { if (!hoop.visible) return; D.gateT += dt; hoop.scale.setScalar(min(1, D.gateT * 2) * (1 + sin(G.t * 3) * .03)); hoop.rotation.z += dt * .5; v1.copy(F.p).sub(hoop.position); hoop.rotation.y = atan2(v1.x, v1.z); }; /* true when he flew through */
  C.passed = (r = 3.6) => { if (!hoop.visible || F.p.distanceTo(hoop.position) > r) return false; const p = hoop.position; fx.ring(p.x, p.y, p.z, 5, COL.CY, .6, A.cam); fx.glow(p.x, p.y, p.z, 2, COL.CY, .3); sfx('node', { vol: .7, pitch: 1 + (D.gn = (D.gn || 0) + 1) % 5 * .12 }); hoop.visible = false; F.way = null; D.mark = null; return true; };

  /* ---------- a memory ---------- */
  const orb = new THREE.Group(), om = (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), fog: false }); orb.add(new THREE.Mesh(new THREE.OctahedronGeometry(.3, 0), om([1.3, 3, 4])), new THREE.Mesh(new THREE.TorusGeometry(.62, .022, 6, 44), om([.5, 1.8, 2.8]))); orb.visible = false; scene.add(orb); C.orb = orb;

  C.sun = makeSun(C); C.halo = makeHalo(C); const films = C.films = makeFilms(C);

  /* ---------- the order of things ---------- */
  const until = (f) => ({ tick: f }), did = (f) => ({ on: f, tick: () => true }), film = (f) => ({ film: true, on() { D.fd = false; F.rg = F.way = null; /* the borders of the last part must not catch him after the cut */ hush(); untip(); drop(); D.mark = null; f(() => { D.fd = true; F.film = null; A.regain(); }); }, tick: () => D.fd });
  const box0 = { c: [0, H + 1], r: 24, z0: -16, z1: 86, cruise: 7.4, turn: true }, box1 = { c: [0, H + 1], r: 15, z0: 80, z1: 118, to: V(0, H + 3, 128), dist: 33, lat: 9, look: 22 }, tube = (z0, z1) => ({ in: true, c: [0, HI], z0, z1, cruise: 6.4, lat: 4.6, head: 0, cam: [4.1, .75], look: 10, ly: .5, fov: 64 });
  const foeFace = () => { let b = null, bd = 1e9; for (const q of Q.targets) if (live(q) && !q.light) { const d = q.p.distanceTo(F.p); if (d < bd) { bd = d; b = q; } } return b ? D.ff = (D.ff || V()).lerp(b.p, .05) : null; };
  const hub = { in: true, c: [0, HI], z0: 36, z1: 60.5, cruise: 0, lat: 7.5, cam: [5, 1.1], look: 12, fov: 62, to: () => foeFace() };
  const count = (t) => () => { const n = Q.targets.length + (D.more || 0), s = `${t}: ${n} left`; if (s !== D.ct) { D.ct = s; goal(s); } };
  const wave = (f, t) => ({ save: true, on() { D.ct = ''; D.wt = 0; hush(); f(); A.music('fight'); G.fight = true; }, tick(dt) { count(t)(); D.wt += dt; if (Q.targets.length || D.more) return false; G.fight = false; return D.wt > 1; } });
  const wait = (s) => ({ tick: () => D.t > s });
  const FLOW = [
    [ /* 0: learn to fly */
      film((d) => films.open(d)),
      { on() { F.rg = box0; A.music('space'); goal('Fly to the light'); C.gate(0, H + 1.5, 16); tip('Move the cursor. He glides where you point.', 7); say('Just think where.'); }, tick: () => C.passed() },
      { on() { C.gate(9, H + 6, 29); say('It stops when I stop.'); }, tick: () => C.passed() },
      { on() { C.gate(-10, H - 4, 42); }, tick: () => C.passed() },
      { save: true, on() { X.driftOn({ w: 26, y: H, h: 11, z0: 48, z1: 74 }, 15); C.gate(8, H - 3, 54); say('Black shards. I go around those.'); tip('Drifting crystal hurts. Glide around it.', 6); }, tick: () => C.passed() },
      { on() { C.gate(-6, H + 8, 64); D.ask = 'dash'; goal('Jet dash to the light'); tip(mouse('dash') + ': jet dash', 9); say('Now with a push.'); }, tick() { F.way.stop = D.ask && D.t < 40 ? 16 : 0; return C.passed(4.6); } },
      { on() { goal('Jet dash to the light'); C.gate(6, H + 1, 78);  }, tick: () => C.passed(4.6) },
      did(() => { X.driftOff(); say('I could do this all day.'); }), wait(1.2),
    ],
    [ /* 1: the field */
      film((d) => films.field(d)),
      { on() { F.rg = box1; A.music('space'); setKnots(0); junkFill(7); goal('Grab a wreck'); D.ask = 'force'; D.mark = { p: () => reach()?.p, t: 'Grab', up: 1.4 }; tip(mouse('force') + ': grab a wreck with your mind', 9); }, tick: () => !!me.held || D.throws > 0 },
      { on() { goal('Throw it at the crystal'); D.mark = { p: () => D.kn[0].dead ? null : D.kn[0].p, t: 'Throw', up: 2.6 }; D.th0 = D.throws || 0; }, tick: () => D.kn[0].dead },
      { on() { D.mark = null; say('Return to sender.'); setKnots(1); X.driftOn({ w: 34, y: H + 2, h: 13, z0: 92, z1: 112 }, 16); goal('Break the crystal'); tip('They shoot back now. ' + mouse('dash') + ' gets you out of the way.', 6); }, tick: () => { const n = D.kn.filter((q) => !q.dead).length; goal(`Break the crystal: ${n} left`); return !n; } },
      wave(() => { say('And here come the flies.'); new X.Eye(-10, H + 6, 124); new X.Eye(11, H + 1, 126); D.more = cfg.hard ? 2 : 1; after(4, () => { new X.Burr(-6, H - 4, 120); D.more--; }); if (cfg.hard) after(6.5, () => { new X.Burr(8, H + 7, 120); D.more--; }); }, 'Clear the field'),
      { save: true, on() { A.music('space'); setKnots(2); goal('Break the crystal'); say('It grows back. So I throw more.'); }, tick: () => { const n = D.kn.filter((q) => !q.dead).length; goal(`Break the crystal: ${n} left`); return !n; } },
      wave(() => { say('Round two.'); ring2(cfg.hard ? 3 : 2); D.more = 2; after(3, () => { new X.Eye(-10, H + 6, 124); D.more--; }); after(5, () => { new X.Eye(10, H + 3, 126); D.more--; }); }, 'Clear the field'),
      { save: true, on() { A.music('space'); X.driftOff(); goal('Bring power to the mirrors'); cells(); say('Those mirrors need power.'); tip(mouse('force') + ': grab a power cell', 7); D.fed = 0; }, tick() { cellTick(); return D.fed >= 2; } },
      { on() { D.mark = null; if (Q.targets.length) goal('Clear the field'); }, tick: () => !Q.targets.length },
      wait(.8),
    ],
    [ /* 2: the mirrors */
      film((d) => films.mirrors(d)),
      { on() { A.music('space'); C.sun.start(0); }, tick: () => C.sun.done(0) }, { save: true, on() { C.sun.start(1); }, tick: () => C.sun.done(1) }, { save: true, on() { C.sun.start(2); }, tick: () => C.sun.done(2) },
      did(() => C.sun.end()),
    ],
    [ /* 3: inside */
      film((d) => films.enter(d)),
      { on() { F.rg = tube(-5, 29.5); A.music('space'); goal('Find the heart of the station'); D.mark = { p: V(0, HI, 32), t: 'Inside' }; F.way = { p: V(0, HI, 34), stop: 0 }; say('Somebody left in a hurry.'); after(4.5, () => say('Books. Cups. Still waiting.')); }, tick: () => F.p.z > 27.5 },
      { on() { F.rg = { ...tube(-5, 48) }; F.way = { p: V(0, HI, 41), stop: 0 }; }, tick: () => F.p.z > 38.5 },
      wave(() => { F.rg = hub; F.way = D.mark = null; say('They want to hit me. Normal day.'); ring(3, (x, y, z) => new X.Burr(x, y, z), 52); tip('A red line shows where it will fly. Leave the line.', 6); }, 'Clear the hall'),
      wave(() => { say('More. Out of the walls.'); ring(cfg.hard ? 3 : 2, (x, y, z) => new X.Burr(x, y, z), 56); D.more = 2; after(2.5, () => { new X.Eye(-7, HI + 4, 58); D.more--; }); after(4.5, () => { new X.Eye(7, HI + 3, 58); D.more--; }); }, 'Clear the hall'),
      wave(() => { say('That one ate the others.'); new X.Burr(0, HI + 2, 58, { big: true }); D.more = cfg.hard ? 2 : 1; after(4, () => { new X.Burr(-7, HI - 3, 58); D.more--; }); if (cfg.hard) after(7, () => { new X.Burr(7, HI - 3, 58); D.more--; }); }, 'Clear the hall'),
      { on() { A.music('space'); W.setIce('in1', .35); D.iris = [0, 1]; sfx('door'); F.rg = { ...tube(38, 91.5) }; F.way = { p: V(0, HI, 70), stop: 0 }; goal('Through the door'); D.mark = { p: V(0, HI, 65), t: 'Open' }; }, tick: () => F.p.z > 67 },
      { on() { orb.visible = true; orb.position.set(0, HI + .3, 80); F.way = { p: orb.position, stop: 0 }; D.mark = { p: orb.position, t: 'A memory', up: .9 }; goal('Something of mine is here'); say('I know that light.'); }, tick: () => F.p.distanceTo(orb.position) < 1.9 || F.p.z > 82 },
      film((d) => { orb.visible = false; D.mem.add(0); A.store.set('mems5', [...D.mem]); films.memory(d); }),
      wave(() => { F.rg = { ...tube(68, 84), cruise: 0, to: V(0, HI, 200), lat: 4.6 }; say('Company.'); new X.Burr(-1.5, HI + 1, 91); new X.Burr(1.5, HI - 1, 92); if (cfg.hard) new X.Eye(0, HI + 2, 91); }, 'Clear the way'),
      { on() { F.rg = { ...tube(66, 99) }; D.iris = [1, 1]; sfx('door'); F.way = { p: V(0, HI, 99), stop: 0 }; D.mark = { p: V(0, HI, 94), t: 'The heart' }; goal('To the heart of the station'); }, tick: () => F.p.z > 96.3 },
    ],
    [ /* 4: the heart */
      film((d) => films.heart(d)),
      { on() { A.music('fight'); G.fight = true; F.rg = { in: true, c: [0, HI], z0: 97, z1: 104, to: V(0, HI, 112), dist: 12.5, lat: 8, cam: [5, 1], look: 12, fov: 62 }; clamps(); D.core = 4; D.cd = 5; goal('Tear off a clamp'); tip(mouse('force') + ': tear off a clamp', 7); D.mark = { p: () => me.held ? V(0, HI, 110) : X.junk.find((q) => q.k === 'clamp' && q.state === 'free')?.p, t: '', up: 1.2 }; }, tick: heartTick },
      { on() { G.fight = false; for (const q of Q.targets.slice()) q.hurt(999, V(0, 0, 1), true); D.mark = null; }, tick: () => D.t > .6 },
      film((d) => films.awake(d)),
    ],
    [ /* 5: the Halo */
      film((d) => films.halo(d)),
      { on() { C.halo.fight(D.phase || 0); }, tick: () => C.halo.over },
      film((d) => films.last(d)), did(() => theEnd()), until(() => false),
    ],
  ];
  const ring = (n, f, z) => { for (let i = 0; i < n; i++) { const a = i / n * 6.28 + .6; f(sin(a) * 8, HI + cos(a) * 7, z + R(-2, 2)); } };
  const ring2 = (n) => { for (let i = 0; i < n; i++) new X.Burr((i - (n - 1) / 2) * 8, H + 2 + (i % 2) * 7, 122); };
  function setKnots(i) { if (!i) { D.kn = [new X.Knot(0, H + 3, 128, { r: 2.6, hp: 1 })]; X.web?.(1); } else { const hp = cfg.hard > 1 ? 2 : 1; D.kn = i === 2 ? [[-15, 2, 3], [-5, 11, 4.5], [7, 11, 6], [15, 3, 7.5]].map(([x, y, cd]) => new X.Knot(x, H + y, 129, { r: 2.2, hp: 1, cd })) : [new X.Knot(-12, H + 8, 129, { r: 2.5, hp, cd: 2.5 }), new X.Knot(13, H - 1, 130, { r: 2.5, hp, cd: 3.8 }), new X.Knot(1, H + 12, 131, { r: 2.3, hp, cd: 5 })]; } }
  /* there is always something to throw */
  const spotJ = (i) => { const a = i * 2.4; return [clamp(sin(a) * 12, -13, 13), H + 1 + cos(a * 1.3) * 7, 106 + (i * 3.7) % 9]; };
  function junkFill(n) { D.jn = D.jn || 0; while (X.junk.filter((q) => q.k !== 'cell' && q.k !== 'clamp').length < n) { const [x, y, z] = spotJ(D.jn); new X.Junk(W.JUNK[D.jn++ % 4], x, y, z); } }
  function cells() { for (const q of X.junk.slice()) if (q.k !== 'cell') q.free(); D.rel = relay; relay.g.visible = true; cellNew(0); cellNew(1); D.mark = { p: () => me.held ? relay.p : X.junk.find((q) => q.k === 'cell' && q.state === 'free')?.p, t: '', up: 1.5 }; C.add(relay); relay.gone = false; }
  const cellNew = (i) => new X.Junk('cell', i ? 9 : -10, H + (i ? -2 : 7), 108);
  function cellTick() { const held = me.held; if (D.mark) D.mark.t = held ? 'Throw it in' : 'Power cell'; relay.light = !held; goal(`Bring power to the mirrors: ${2 - D.fed} left`); const n = X.junk.filter((q) => q.k === 'cell' && q.state !== 'gone').length; if (n + D.fed < 2) cellNew(D.fed + n & 1); }
  /* the box that feeds the mirrors */
  const relay = { kind: 'relay', p: V(0, H + 3, 127), r: 1.6, light: true, stand: true, g: new THREE.Group(), center(o) { return o.copy(this.p); }, hurt() {}, free() { this.gone = true; C.del(this); }, take() { D.fed++; sfx('upgrade'); fx.ring(this.p.x, this.p.y, this.p.z, 6, COL.CY, .7, A.cam); fx.glow(this.p.x, this.p.y, this.p.z, 3, COL.CY, .4); light(0x50e0ff, this.p.x, this.p.y, this.p.z - 2, 60, 26); this.lamps[D.fed - 1].visible = true; say(D.fed === 1 ? 'One.' : 'Two. Good morning.', 1.8); if (D.fed >= 2) this.free(); else { ring2(cfg.hard > 1 ? 3 : 2); after(2, () => say('They do not want the lights on.')); } }, lamps: [] };
  { const b = W.builder(); b.box('hull', 0, 0, 0, 3, 3, 3, [1, 1, 1]); b.box('dark', 0, 0, 0, 3.3, .5, 3.3, [.4, .42, .46]); b.box('gold', 0, 2, 0, 1.6, 1, 1.6, [1, 1, 1]); for (const s of [-1, 1]) { b.tube('dark', s * .8, 0, -1.5, .72, .5, [.5, .5, .55], { ax: 'z', n: 20, cap: 1 }); b.ring('haz', s * .8, 0, -1.78, .74, .07, [.9, .66, .16], { n: 24 }); b.bar('steel', V(s * 1.5, 0, 0), V(s * 3, 0, 0), .12, [.6, .6, .65], 8); b.box('pv', s * 5, 0, 0, 4, 2.4, .08, [1, 1, 1], { uv: 0 }); } b.end(relay.g); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .1, 20).rotateX(PI / 2), W.glowM(0x6fe4ff, 3)); m.position.set(s * .8, 0, -1.8); m.visible = false; relay.g.add(m); relay.lamps.push(m); } relay.g.position.copy(relay.p); relay.g.visible = false; scene.add(relay.g); }
  function clamps() { for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + PI / 4, q = new X.Junk('clamp', sin(a) * 5, HI + cos(a) * 4.7, 110.6); q.o.rotation.set(0, PI, a); q.w.set(0, 0, 0); q.s = 1; } }
  const shell = { kind: 'knot', p: V(0, HI, 112), r: 3, stand: true, center(o) { return o.copy(this.p); }, hurt(d, dir, heavy) { if (d < 80) { if (!C.hint.shell) { C.hint.shell = 1; tip('Shots do nothing. Throw a clamp at it.', 4, true); } return; } D.core--; W.setIce('core', D.core / 4 * .8 + (D.core ? .2 : 0)); W.ice.core.heat = .5; X.burst(this.p, 2, COL.CY, 30); sfx('explodeBig'); at('shatter', this.p); G.shake = 1; gfx.flash = .3; D.cd = min(D.cd, 2); say(['', 'One more. Hold on in there.', 'I hear you. Keep knocking.', 'Crack it open.'][D.core] || 'Open.', 2.4); if (D.core <= 0) { this.gone = true; C.del(this); } } };
  function heartTick(dt) { const held = me.held; shell.off = !held || held.k !== 'clamp'; if (D.mark) D.mark.t = held ? 'Throw' : 'Clamp'; goal(held ? 'Throw it at the crystal' : `Free the heart: ${D.core} left`); if (D.core > 0 && Q.targets.length < 1 || D.si !== 1) { /* first picture */ } if (!Q.targets.includes(shell) && D.core > 0) { shell.gone = false; C.add(shell); } if ((D.cd -= dt) < 0) { D.cd = [9, 7, 5][cfg.hard]; const n = Q.targets.filter((q) => q !== shell).length; if (n < [2, 3, 3][cfg.hard]) { const a = R(0, 6.28); if (D.core < 3 && Math.random() < .35) new X.Eye(sin(a) * 9, HI + cos(a) * 7, 108); else new X.Burr(sin(a) * 9, HI + cos(a) * 8, 108); } } const left = X.junk.filter((q) => q.k === 'clamp').length; if (left < D.core) { const q = new X.Junk('clamp', R(-4, 4), HI + 4.5, 110); q.home.copy(q.p); } return D.core <= 0; }
  /* death goes back to the last quiet moment, not to the start of the part and not to the film */
  C.stepTo = (i) => { const L = FLOW[D.part]; if (L[i - 1]?.film || L[i]?.save) D.back = { part: D.part, si: i, p: F.p.clone(), h: F.h, rg: F.rg, iris: W.innDoor.map((q, k) => D.iris && D.iris[0] === k ? D.iris[1] : q.k > .5 ? 1 : 0), in1: W.ice.in1.to }; D.si = i; D.t = 0; D.step = FLOW[D.part][i] || null; D.step?.on?.(); };
  function flow(dt) { if (!D.step || me.dead) return; D.t += dt; const s = D.step; if (A.film && !D.fd) return; if (!s.tick || s.tick(dt)) { if (D.step !== s) return; if (FLOW[D.part][D.si + 1]) C.stepTo(D.si + 1); else part(D.part + 1); } }
  /* the next part starts without a break; it is also the place to come back to */
  function part(i) { if (i === 5) D.phase = 0; D.part = i; A.saveZone(i); D.saved = false; me.hp = max(me.hp, 70); setup(i, false); C.stepTo(0); }
  const DAY = [.13, .22, .40, .46, .48, .58];
  /* what the world looks like at the start of a part */
  function setup(i, hard) { G.zone = i; W.day.to = DAY[i]; if (hard) { W.day.k = DAY[i]; } W.day.speed = .006; if (hard) { for (const n of ['A', 'B', 'dock', 'rest']) W.setIce(n, i > 2 && n !== 'rest' || i > 4 ? 0 : 1, true); W.setIce('in0', 1, true); W.setIce('in1', i > 3 ? .35 : 1, true); W.setIce('core', i > 4 ? 0 : 1, true); W.openDock(i > 2 ? 1 : 0); W.iris(0, i > 3 ? 1 : 0); W.iris(1, 0); D.iris = null; W.wake(i > 4 ? 1 : 0); W.openShip(0); W.fire(0); W.ship.visible = true; relay.lamps.forEach((m) => { m.visible = false; }); } if (i !== 1) relay.g.visible = false; W.place(i === 3 || i === 4 ? 1 : 0); C.sun.show(i === 2 || i === 1 ? 1 : i > 2 ? 2 : 0); C.halo.show(i === 5); if (i === 3) { const L = []; for (let k = 0; k < 42; k++) { const z = R(2, 90), r = W.radius(z) * .72, a = R(0, 6.28), q = R(.3, 1) * r; L.push([k % 5, sin(a) * q, HI + cos(a) * q, z]); } X.looseSet(L); } else X.looseSet([]); if (i && !(hard && i === 0)) X.dotOn(); }
  C.setup = setup; C.DAY = DAY;
  function theEnd() { G.fight = false; G.mode = 'end'; G.zv = false; B.remove('play'); A.saveZone(-1); A.done(); A.music('title'); hush(); untip(); Q.mode = 'end'; quiet(); const e = $('#card'); e.innerHTML = `<h2>CHAPTER FIVE<br>COMPLETE</h2><p class="mm">Creatures broken: ${G.kills}</p><p>Next: the Moon. My first word is up there, and somebody answered.</p><div><button data-e="next">Next chapter</button><button data-e="title">Main menu</button><button data-e="again">Play again</button></div>`; e.className = 'on end'; }
  const quiet = () => { for (const k of ['breath', 'jets', 'beam', 'hum', 'hover', 'rumble']) A.loop(k, 0); };

  /* ---------- what the engine asks for ---------- */
  Q.view = (cs, cl) => { if (D.look) { cs.copy(D.look[0]); cl.copy(D.look[1]); return D.look[2] || 50; } return F.view(cs, cl); };
  Q.reset = () => { F.dress(); G.zv = false; A.key(false); W.place(0); D.step = null; D.mark = null; D.ask = null; D.look = null; D.burst = 0; D.cut = D.sh = null; D.more = 0; D.throws = 0; D.tossTo = null; D.strike = 0; F.film = null; F.way = null; F.rg = null; F.force = null; F.solids.length = 0; me.held = null; D.tossNext = false; hoop.visible = orb.visible = false; relay.gone = true; for (const q of Q.targets.slice()) q.free?.(); Q.targets.length = 0; for (const s of shots) s.gone = true; X.clear(); C.sun.clear(); C.halo.clear(); films.clear(); C.nextLunge = 0; Q.test.F.cut = false; me.bot.root.visible = true; me.bot.root.rotation.set(0, 0, 0); me.bot.u.uTint.value.w = 0; camera.up.set(0, 1, 0); gfx.key = null; shell.gone = true; $('#boss').classList.remove('on'); $('#boss small').textContent = 'THE HALO'; audio.muffle(0); quiet(); };
  Q.tick = (dt) => {
    W.dayTick(dt); if (G.mode === 'title') { F.t += dt * .2; X.tick(dt); return; } if (Q.mode !== 'fly') { X.tick(dt); return; }
    audio.muffle(films.mute ? 1 : A.film && films.air || G.zv ? 0 : W.day.inside === 1 ? .22 : .5); A.loop('breath', G.zv || me.dead || films.mute ? 0 : W.day.inside ? .45 : .7); A.loop('hum', films.mute ? 0 : W.day.inside === 1 ? .3 : .12);
    F.mark(); F.tick(dt); if (!A.film) { weaponTick(dt); shotTick(); } heldTick(dt); gateTick(dt); if (orb.visible) { orb.children[0].rotation.y += dt * 1.6; orb.children[1].rotation.x += dt; orb.children[1].rotation.y += dt * .8; }
    for (const q of Q.targets.slice()) q.tick?.(dt); X.tick(dt); C.sun.tick(dt); C.halo.tick(dt); if (D.iris) { const [i, k] = D.iris, d = W.innDoor[i], n = d.k + Math.sign(k - d.k) * min(abs(k - d.k), dt * .9); W.iris(i, n); } if (D.part === 1 && D.si >= 1 && D.si <= 6 && !A.film) junkFill(7); flow(dt); films.tick?.(dt); me.hot = Q.targets.some((q) => live(q) && !q.light) || false ? max(me.hot || 0, .2) : me.hot || 0;
  };
  Q.test.step = () => [D.part, D.si]; Q.test.C = C; Q.test.FLOW = FLOW; Q.test.mark = () => $('#obj span').textContent; Object.defineProperty(Q.test, 'cp', { get: () => D.part });
  const warmH = [];
  return { Q, D, C, waves: [[], [], [], [], [], []], startZone() {}, freed() {}, holds: () => true, bounds: () => [-1e6, 1e6], rise: () => me.p.y, bossTick() {}, hitBoss() {}, tick() {}, spot: () => D.part, again: () => false, garage() {},
    begin() { A.startPlay(); Q.fresh(); A.toZone(0, true); }, reset() { Q.reset(); },
    spawn: (i) => { i = clamp(i, 0, 5); return { x: 0, y: H, z: 0, h: 0, live: 1e5, goal: '', music: 'space', then() { Q.mode = 'fly'; G.step = 'quest'; G.fight = false; D.part = i; D.saved = false; setup(i, true); F.put(...[[0, H, -20], [0, H + 1, 90], [0, H + 3, 140], [0, HI, -3], [0, HI, 98], [0, H, 154]][i], 0); if (X.dot) X.dot.p.copy(F.p).add(v1.set(1.7, 1, 0)); const b = D.again; D.again = null; if (b && b.part === i) { F.put(b.p.x, b.p.y, b.p.z, b.h); F.rg = b.rg; b.iris.forEach((k, n) => W.iris(n, k)); W.setIce('in1', b.in1, true); if (i < 1) W.openShip(1); if (X.dot) X.dot.p.copy(F.p).add(v1.set(1.7, 1, 0)); D.part = i; C.stepTo(b.si); } else C.stepTo(0); } }; },
    test: Q.test,
    warm: () => { F.dress(); const g = new THREE.Mesh(kit.garage, mat({ glow: 2.4 })), b = new THREE.Mesh(burrGeo(.34, 22, .5, 1.05), W.crystalM), r = new W.Ray(0), r2 = new W.Ray(1); for (const q of [r, r2]) { q.set(V(0, H, 30), V(0, H, 40), .1, .001); q.m.visible = true; } C.gateWarm = 1; warmH.push(r.m, r2.m, g, b); return [g, b, r.m, r2.m, ...C.halo.warm()]; },
    title: { x: 3.2, y: H + 5, z: 150, yaw: -2.5, live: 1e5, on() { for (const q of warmH.splice(0)) q.removeFromParent(); Q.reset(); setup(0, true); W.day.k = W.day.to = .17; W.place(0); W.ship.visible = true; C.sun.show(1); Q.mode = null; F.put(-3.7, H + 5.7, 150, PI - .55); gfx.key = { yaw: 42, pitch: 24, k: 1.1, c: [1, .9, .76], fill: .35, rim: 1.3 }; F.film = { pose: 'float' }; camera.up.set(0, 1, 0); }, cam(t, c, l) { const a = t * .7; c.set(-1.6 + sin(a) * .7, H + 6.0 + sin(a * .6) * .25, 145.2); l.set(-3.4 + sin(a) * .3, H + 5.3, 170); return 52; } } };
}
