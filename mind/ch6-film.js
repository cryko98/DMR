/* Mind over Mars — chapter six: the films. Every film leaves the world as its last line says, also when it is skipped. */
import * as THREE from 'three';
import { gfx } from './gfx.js';
import * as W from './world6.js';
import * as L from './ch6-moon.js';
import * as K from './ch6-kit.js';
const { sin, cos, min, max, abs, PI, exp, atan2, hypot } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, R = (a, b) => a + Math.random() * (b - a);
const hgt = L.hgt, v1 = V(), v2 = V(), v3 = V();

export function makeFilms(C) {
  const { A, D } = C, { G, me, fx, sfx, at, say, COL, light } = A, { orbit, crane, follow } = A.cine, F = C.leap, X = C.rover, T = C.tide, L6 = { mute: 1 };
  const go = (n) => { W.place(n); G.zv = n === 2; A.key(n === 2); if (C.dot) C.dot.b.root.visible = n !== 2; };
  /* P: a place over the ground */
  const P = (x, h, z) => V(x, hgt(x, z) + h, z), S = (s, a, b, la, lb, fov, on, tick, x) => A.shot(s, a, b, la, lb, fov, () => { go(0); on?.(); }, tick, { ...x });
  const Z = (s, c, on, text, tick, x) => A.shot(s, V(...c[0]), V(...c[1]), V(...c[2]), V(...c[3]), c[4], () => { go(2); W.screen.text = text; W.screen.draw(G.t); on?.(); }, (t, dt) => { W.screen.draw(G.t); tick?.(t, dt); }, x);
  const ROOM = [[3.5, 1.56, -9.25], [3.2, 1.64, -9.33], [2.43, 1.64, -8.2], [2.43, 1.68, -8.2], 38], NEAR = [[2.95, 1.62, -8.95], [2.9, 1.64, -8.9], [2.43, 1.7, -8.2], [2.43, 1.71, -8.2], 32], SCR = [[3.02, 1.62, -7.95], [2.86, 1.52, -8.3], [2.5, 1.3, -9.26], [2.5, 1.29, -9.26], 36];
  const body = (x, z, h, pose = null, y) => { me.p.set(x, 0, z); me.p.y = F.hold = y ?? hgt(x, z); me.h = me.yaw = h; me.v.set(0, 0, 0); me.walk = 0; me.queue = 0; const b = me.bot; b.root.rotation.set(0, h, 0); b.fl = null; b.base = null; b.stop(); if (pose) b.play(pose, true); b.lookX = b.lookY = 0; };
  const end = (d, f) => () => { me.bot.groundK = 1; f?.(); go(0); const cd = document.querySelector('#card'); if (cd.className === 'on') cd.className = ''; F.hold = null; if (C.dot) C.dot.film = null; W.fire(0); X.film = null; gfx.key = null; me.bot.root.visible = true; if (me.bot.act && !X.on) me.bot.stop(); F.snap(); D.look = null; d(); };
  const KEY = (yaw = 45, k = 1, o = {}) => ({ yaw, pitch: 22, k, c: [1, .95, .88], fill: .35, fc: [.5, .65, 1], rim: 1.1, ...o }), dotBy = (x, y, z) => C.dot && (C.dot.film = (q) => { q.p.set(me.p.x + x, me.p.y + y + sin(q.t * 1.3) * .08, me.p.z + z); q.b.root.rotation.set(0, me.yaw, 0); });
  const SP = W.SHIP, LA = W.HATCH, LS = sin(LA), LC = cos(LA), /* q: a place seen from his first step, f ahead, r to his left, h over the ground */ q = (f, r, h) => P(FX + LS * f + LC * r, h, FZ + LC * f - LS * r), FX = SP.x + sin(LA) * 7.9, FZ = SP.z + cos(LA) * 7.9;

  /* ---------- 0: down to the Moon ---------- */
  L6.open = (d) => {
    const gy = hgt(SP.x, SP.z), ship = (h) => { W.ship.position.y = gy + h; }; let hit = 0, pr = 0, low = 0; const fy = hgt(FX, FZ);
    A.play([
      S(7.2, P(-50, 3, -46), P(-46, 3.4, -42), () => v1.set(SP.x + 6, W.ship.position.y + 17, SP.z), null, 46, () => { body(FX, FZ, LA); me.bot.root.visible = false; if (C.dot) C.dot.b.root.visible = false; ship(150); A.music('off'); sfx('ignite', { vol: .4 }); A.card('ONE SMALL MOVE', 'The Moon. 384,400 kilometres from home', 4.8); }, (t) => { const k = clamp(t / 7.2, 0, 1); ship(150 * (1 - k) ** 1.7 + 9); W.fire(.75 + .2 * sin(t * 31)); if (k > .5) { const j = sm(.5, 1, k); L.dust(SP.x + R(-3, 3), gy, SP.z + R(-3, 3), 8 * j + 2, 5 + 12 * j, { ring: 1, w: 3, s: 2 }); } }, { dip: 1.2, bars: 11, ease: 'linear' }),
      S(3.6, P(-38, .8, -27), P(-38.6, 1, -27.6), V(SP.x - 1, gy + 4.4, SP.z), V(SP.x - 1, gy + 3.6, SP.z), 54, () => { ship(7); }, (t, dt) => { const h = 7 * (1 - sm(0, 2.1, t)) ** 1.3; ship(h); const f = t < 2.05 ? .9 : 0; W.fire(f); if (f) for (let i = 0; i < 3; i++) L.dust(SP.x + R(-5, 5), gy, SP.z + R(-5, 5), 14, R(7, 15), { ring: 1, w: 4, s: 1.8 }); if (t > 2.05 && !hit) { hit = 1; G.shake = 1; sfx('slam', { pitch: .6, vol: .7 }); } if (t > 2.05) ship(-.12 * sin((t - 2.05) * 9) * exp(-(t - 2.05) * 3.5)); }, { hand: 2, must: () => { ship(0); W.fire(0); } }),
      Z(5, ROOM, () => { ship(0); W.fire(0); say('The longest way I ever went.', 2.2); say('And I did not leave the house.', 2.2); }, '384,400 km', null, { dof: .6 }),
      S(4.4, q(6.2, 3, 1.6), q(5.2, 2.4, 1.3), () => v1.copy(me.p).setY(me.p.y + 1.1), null, 40, () => { me.bot.root.visible = true; body(SP.x + sin(LA) * 5.4, SP.z + cos(LA) * 5.4, LA, 'jet', gy + 5.9); dotBy(1.2, 2.2, -.4); say('No air. No sound.', 1.9, 'still'); say('Nothing moves here.', 1.9, 'still'); }, (t) => { const k = sm(0, 1, clamp((t - .7) / 3.3, 0, 1)), q = clamp((t - .7) / 3.3, 0, 1); me.p.x = lerp(SP.x + sin(LA) * 5.4, FX, q); me.p.z = lerp(SP.z + cos(LA) * 5.4, FZ, q); F.hold = me.p.y = lerp(gy + 5.9, fy, q * q) + .5 * sin(q * PI) * (1 - q); if (t > 3.3 && me.bot.act === 'jet') me.bot.play('jetLand', true); }, { key: KEY(40), ease: 'inout' }),
      S(4.6, q(1.7, .8, .3), q(1.45, .65, .36), V(FX, fy + .14, FZ), V(FX, fy + .2, FZ), 36, () => { body(FX, FZ, LA, 'jet', fy + 1); pr = 0; low = 0; }, (t) => { const q = clamp(t / 1.5, 0, 1); /* so close the boots must really press into the dust */ me.bot.groundK = 0; if (q < 1) low = 0; else { me.bot.root.updateMatrixWorld(true); const e = min(...['footL', 'footR'].map((n) => { me.bot.at3(n, v2); return v2.y - hgt(v2.x, v2.z); })) - .082; low = clamp(low + e * .25, 0, .1); } F.hold = me.p.y = fy + 1 * (1 - q * q) - low; if (q >= 1 && !pr) { pr = 1; me.bot.stop(); G.shake = .3; sfx('step', { vol: .9 }); say('One small move.', 2.4); } /* the prints are where his soles are when he stands */ if (q >= 1 && t > 2 && pr < 2) { pr = 2; me.bot.root.updateMatrixWorld(true); for (const n of ['footL', 'footR']) { me.bot.at3(n, v2); const x = v2.x + LS * .05, z = v2.z + LC * .05; L.print(0, x, z, LA, .2, .4, 1); L.dust(x, hgt(x, z), z, 40, 1.5, { ring: 1, w: .15, s: .6 }); } } }, { dof: .8, hand: .6, ease: 'inout' }),
      S(5.6, P(FX - 1.7, 1.7, FZ - 3.6), P(FX - 3.4, 3.4, FZ - 6.4), P(FX + 5, 1.9, FZ + 16), P(FX + 13, 6, FZ + 40), 56, () => { me.bot.groundK = 1; if (pr < 2) for (const s of [-.17, .17]) L.print(0, FX + cos(LA) * s, FZ - sin(LA) * s, LA, .2, .4, 1); body(FX, FZ, .3, null); dotBy(1.1, 1.9, -.2); A.music('space'); say('No wind up here. That print will stay.', 2.6); say('My first word came back from behind those hills.', 2.7); }, null, { ease: 'soft' }),
    ], end(d, () => { ship(0); body(FX + 3, FZ + 4.5, .9); C.dotSnap(); }));
  };

  /* ---------- the outpost ---------- */
  L6.base = (d) => A.play([
    S(5.4, P(-8, 9, 108), P(-3, 5, 118), P(2, 5, 150), P(4, 4, 158), 54, () => { body(0, 128, 0); dotBy(1.2, 2, 0); say('Somebody built a town here. And went home.', 2.6); say('They left the lights on.', 1.9); }, null, { ease: 'soft' }),
  ], end(d, () => { body(0, 130, 0); C.dotSnap(); }));

  /* ---------- 1: the rover ---------- */
  L6.rover = (d) => {
    const x = 0, z = 160; A.play([
      S(4.6, P(-4.6, 1.3, 165.2), P(-3.8, 1.6, 165.6), P(-.4, 1.3, 160), P(0, 1.5, 160), 50, () => { X.show(true); X.ride(false); X.put(x, z, 0); X.setCells(3); body(-2.6, 158.6, .9, null); dotBy(-1, 2.1, 0); say('Three masts. All dark.', 1.9); say('Three cells. And a car.', 1.9); }, (t) => { if (t > 2.6 && !me.bot.act) me.bot.play('jet', true); const k = sm(2.7, 4.3, t); me.p.x = lerp(-2.6, 0, k); me.p.z = lerp(158.6, z - .1, k); F.hold = me.p.y = hgt(-2.6, 158.6) + k * .6 + sin(k * PI) * 1.3; me.yaw = lerp(.9, 0, k); }, { key: KEY(-38), dof: .1 }),
      S(4.2, P(-4.6, 1.3, 155), P(-5.4, 2.6, 153.5), P(0, 1.6, 161), P(1, 1.8, 166), 52, () => { X.ride(true); X.film = null; sfx('boot', { vol: .6 }); say('I have not had the wheel in a while.', 2.2); say('No hands. As usual.', 1.7); X.film = () => { me.p.copy(X.p); }; }, null, { ease: 'inout', dof: .1 }),
    ], end(d, () => { X.show(true); X.put(x, z, 0); X.setCells(3); X.ride(true); C.dotSnap(); }));
  };
  /* a power cell flies into the mast, the mast stands up, the crystal around it goes */
  L6.mast = (i, d) => {
    const m = W.masts[i], c = X.cellG[2 - i], a = atan2(X.p.x - m.p.x, X.p.z - m.p.z), s = sin(a), q = cos(a), a0 = V(); let on = 0; const LN = [['One.', 'The crystal does not like that.'], ['Two. Keep talking, moon.'], ['Three. Now I can hear where it comes from.']][i];
    A.play([
      S(3.2, P(m.p.x + s * 7 + q * 4.5, 2.2, m.p.z + q * 7 - s * 4.5), P(m.p.x + s * 5.6 + q * 4, 2.6, m.p.z + q * 5.6 - s * 4), () => c.getWorldPosition(v1), null, 42, () => { /* it may arrive in the middle of a jump */ X.put(X.p.x, X.p.z, X.h); X.film = () => { X.v = 0; me.p.copy(X.p); }; c.visible = true; c.getWorldPosition(a0); W.out.attach(c); sfx('grab'); X.aimT = 9; X.aimH = 0; X.aimY = -.4; }, (t) => { const k = sm(.3, 2.2, t); c.position.lerpVectors(a0, v2.copy(m.sock).setY(m.sock.y - .35), k); c.position.y += sin(k * PI) * 2.6; c.rotation.y = t * 2 * (1 - k); if (Math.random() < .6) fx.glow(c.position.x, c.position.y + .3, c.position.z, 1, [.05, .5, .65], .14, .5); if (k >= 1 && !on) { on = 1; sfx('upgrade'); fx.ring(m.sock.x, m.sock.y, m.sock.z, 4, COL.CY, .6); fx.sparks(m.sock.x, m.sock.y, m.sock.z, 20, COL.CY, 6); } }, { key: KEY(40), dof: .5 }),
      S(4.8, P(m.p.x + s * 13 + q * 9, 1.6, m.p.z + q * 13 - s * 9), P(m.p.x + s * 17 + q * 11, 4.5, m.p.z + q * 17 - s * 11), V(m.p.x, m.p.y + 4.5, m.p.z), V(m.p.x, m.p.y + 10, m.p.z), 56, () => { c.visible = false; K.setIce('mast' + i, 0); sfx('door', { pitch: .7 }); at('shatter', m.p, { vol: .8 }); LN.forEach((t) => say(t, 2)); }, (t) => { W.setMast(m, sm(.2, 3.6, t)); if (t > 2.3 && on < 2) { on = 2; sfx('node', { pitch: 1.2 }); gfx.flash = .2; light(0x60e0ff, m.p.x, m.p.y + 16, m.p.z, 60, 40); } if (t < 2.4) L.dust(m.p.x, m.p.y, m.p.z, 5, 3, { ring: 1, w: 2.4 }); }, { ease: 'inout' }),
    ], end(d, () => { X.setCells(2 - i); W.setMast(m, 1); K.setIce('mast' + i, 0); X.aimT = 0; D.masts = i + 1; }));
  };

  /* ---------- 2: the black crater ---------- */
  L6.crater = (d) => A.play([
    S(5, P(22, 6, 352), P(20, 8, 358), P(10, 0, 410), P(8, -1, 424), 56, () => { X.ride(false); X.put(2, 360, .2); X.setCells(0); body(8.5, 363, 0); dotBy(1.2, 2, .2); say('The sun never gets down there.', 2); say('So that is where it grows.', 2); }, null, { ease: 'soft' }),
    S(4.4, P(10.4, 1.5, 367.2), P(10.1, 1.6, 366.5), () => v1.copy(me.p).setY(me.p.y + 1.62), null, 36, () => { body(8.5, 363, .25); if (C.dot) C.dot.film = (q) => { q.p.set(9.5, me.p.y + 1.85 + sin(q.t * 2) * .05, 363.2); q.b.root.rotation.set(0, .3, 0); }; say('Dot. You still have that lamp?', 2); sfx('node', { pitch: 1.7 }); }, (t) => { if (t > 2.1) { C.sun.lamp = min(1, (t - 2.1) * 2.5); L.pools[0].set(me.p.x, me.p.z + .6, 5, C.sun.lamp); if (!L6.q) { L6.q = 1; sfx('lampOn'); } } }, { key: KEY(36, .8), dof: .6 }),
  ], end(d, () => { L6.q = 0; X.show(true); X.ride(false); X.put(2, 360, .2); X.setCells(0); body(8.5, 364.5, .1); C.sun.on(1); C.dotSnap(); }));
  /* the gate burns open */
  L6.gate = (d) => A.play([
    S(4.8, P(17, 3, 466), P(14, 4, 468), P(10, 5, 482), P(10, 5, 482), 52, () => { K.setIce('gate', 1, true); K.setIce('gate', 0); K.ice.gate.sp = .5; for (let i = 0; i < 5; i++) A.after(.3 + i * .5, () => { v1.set(10 + R(-6, 6), R(2, 7), 480); fx.boom(v1, 1.6); A.shatter(v1, 10, 2); at('explode', v1); G.shake = .6; }); say('Morning.', 1.5); }, null, { ease: 'inout' }),
  ], end(d, () => { K.setIce('gate', 0, true); K.ice.gate.sp = 1; W.gateW.off = true; const m = W.mirrors[2], a = atan2(10 - m.p.x, 480 - m.p.z); body(m.p.x + sin(a) * 2.6, m.p.z + cos(a) * 2.6, a); C.dotSnap(); }));

  /* ---------- 3: the hall ---------- */
  L6.hall = (d) => A.play([
    S(5, P(10, 2, 486.5), P(10, 2.6, 489), P(10, 4, 510), P(10, 3.4, 512), 58, () => { body(10, 484.5, 0); dotBy(1.2, 2, 0); C.sun.on(0); sfx('door', { pitch: .6 }); say('A workshop. My kind of place.', 2.2); }, (t) => { W.hallLamps.forEach((l, i) => { const k = t > .8 + i * .7; if (k && !l.i) { sfx('lampOn'); } l.i = k ? (Math.random() < .1 && t < 3.4 ? 6 : l.to) : 0; }); }, { ease: 'inout' }),
  ], end(d, () => { W.hallLamps.forEach((l) => { l.i = l.to; }); body(10, 487, 0); C.sun.on(0); C.dotSnap(); }));

  /* ---------- Mk IV: the arm of the loader ---------- */
  L6.arm = (d) => {
    const at0 = C.loader.hand, p = V(10, 0, 503.2), yy = hgt(10, 503.2), fl = C.loader.fly, tA = V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), pA = V(); let n = 0; const arm = () => { me.bot.root.updateMatrixWorld(true); me.bot.b.foreL.getWorldPosition(tA); me.bot.b.foreL.getWorldQuaternion(q1); };
    A.play([
      S(4.6, V(6.6, yy + 1.2, 500.4), V(7.3, yy + 1.5, 500), V(10, yy + 2.4, 505.5), V(10, yy + 2.9, 506), 50, () => { body(p.x, p.z, 0); dotBy(-1.1, 2, -.2); A.music('off'); say('Built to lift. Left alone in the dark.', 2.3); say('We should talk.', 1.5); }, null, { key: KEY(-35), ease: 'inout' }),
      S(3.4, V(12.6, yy + 2.6, 502.2), V(12, yy + 2.3, 501.9), () => v1.copy(fl.position), null, 38, () => { me.bot.play('force', true); C.loader.armOn(false); fl.visible = true; fl.position.copy(at0); fl.rotation.set(0, 0, 0); q0.copy(fl.quaternion); sfx('grab'); sfx('steam'); fx.sparks(at0.x, at0.y, at0.z, 30, COL.OR, 6); }, (t) => { fl.position.copy(at0).lerp(v2.set(10.9, yy + 2.1, 504.2), sm(.2, 3.2, t)); fl.rotation.y = t * 1.4; fl.rotation.z = sin(t) * .3; if (Math.random() < .5) fx.glow(fl.position.x, fl.position.y, fl.position.z, 1.2, [.05, .5, .65], .14, .5); }, { dof: .7 }),
      S(3.2, V(8.4, yy + 1.5, 505.1), V(8.9, yy + 1.45, 504.7), () => v1.copy(me.p).setY(yy + 1.35), null, 36, () => { body(p.x, p.z, 0, 'force'); pA.set(10.9, yy + 2.1, 504.2); n = 0; say('New hand. Big one.', 1.8); }, (t) => { arm(); const k = sm(.1, 1.25, t); fl.position.lerpVectors(pA, tA, k); fl.quaternion.slerpQuaternions(q0, q1, k); if (t > 1.25 && !n) { n = 1; fl.visible = false; F.setArm(1); sfx('clang', { pitch: .6 }); sfx('punchHeavy'); sfx('upgrade'); G.shake = .7; gfx.flash = .3; fx.sparks(tA.x, tA.y, tA.z, 40, COL.CY, 7); fx.ring(tA.x, tA.y, tA.z, 2.4, COL.CY, .5, A.cam); } }, { key: KEY(42, 1.1), dof: .6, hand: 1.6 }),
      Z(4.6, [[4.1, 1.75, -9.6], [3.7, 1.7, -9.5], [2.43, 1.5, -8.2], [2.43, 1.58, -8.2], 42], () => { sfx('heal'); A.music('title'); W.screen.dot = [120, 210, 0]; say('I remember the first one.', 2); say('A small white arrow on a screen.', 2.2); }, 'DAY ONE', null, { dip: .8, dof: .5 }),
      Z(5.2, SCR, () => { W.screen.dot = [120, 210, 0]; say('I thought: go there.', 1.9); }, '', (t) => { const k = sm(1.4, 3.6, t); W.screen.dot[0] = lerp(120, 384, k) + sin(t * 9) * 5 * (1 - k); W.screen.dot[1] = lerp(210, 104, k) + cos(t * 7) * 6 * (1 - k); if (k > .97 && !W.screen.dot[2]) { W.screen.dot[2] = 1; sfx('node', { pitch: 1.4 }); say('And it went there.', 1.7); } }, { dof: .3 }),
      Z(4, NEAR, () => { W.screen.dot[2] = 1; say('Everything since then is just bigger.', 2.6); }, '', null, { dof: .6 }),
      S(4.4, V(10.6, yy + .7, 506.6), V(10.3, yy + .9, 505.9), V(10, yy + 1.35, 503.2), V(10, yy + 1.5, 503.2), 44, () => { body(p.x, p.z, 0, 'proud'); F.setArm(1); A.card('MK IV', 'The heavy arm', 3); A.music('boss'); sfx('roar', { vol: .3, pitch: 1.6 }); }, null, { key: KEY(-40, 1.2), ease: 'out', bars: 11 }),
    ], end(d, () => { fl.visible = false; C.loader.armOn(false); F.setArm(1); W.screen.dot = null; body(p.x, p.z - .6, PI); C.dotSnap(); }));
  };

  /* ---------- 5: the Tide ---------- */
  L6.tide = (d) => {
    const x = 10, z = 574, y = hgt(x, z); A.play([
      S(4.6, P(3, 2.2, 566), P(5, 2.6, 568), P(12, 3, 600), P(11, 4, 610), 54, () => { T.show(true, 'rise'); K.sea.k.value = 0; T.seaTo = 0; body(x, z, 0); dotBy(1.2, 2, 0); A.music('off'); say('The masts all point here.', 2); say('So. Who called me?', 1.8); }, (t) => { if (t > 2.6) { T.seaTo = .5; G.shake = max(G.shake, .25); } }, { ease: 'inout' }),
      S(4, P(26, 2, 590), P(24, 3, 588), P(10, 5, 615), P(0, 6, 612), 58, () => { T.seaTo = 1.15; sfx('crystal'); sfx('stomp', { pitch: .6 }); at('shatter', me.p); say('Nobody called you.', 2, 'still'); }, (t) => { G.shake = max(G.shake, .4); for (let i = 0; i < 3; i++) { const a = R(0, 6.28), r = 34, X = 10 + sin(a) * r, Q = 585 + cos(a) * r; L.dust(X, hgt(X, Q), Q, 8, 5, { w: 2, s: 1.6 }); } }, { hand: 2 }),
      S(6, P(6.5, 1, 566), P(8, 1.3, 568), V(10, y + 5, 612), V(10, y + 15, 620), 62, () => { T.upTo = 1; T.seaTo = 1; sfx('roar'); A.music('boss'); say('You only heard yourself.', 2.3, 'still'); }, (t) => { G.shake = max(G.shake, .5 * (1 - t / 6)); L.dust(10 + R(-9, 9), hgt(10, 614), 614, 12, 9, { w: 4, s: 2.2 }); T.armTo = t > 3.4 ? [2.2, 2.2] : [0, 0]; }, { ease: 'soft', bars: 11 }),
      S(3.4, P(11.5, 1.5, 576.3), P(11.1, 1.6, 575.8), () => v1.copy(me.p).setY(y + 1.6), null, 34, () => { body(x, z, .1); T.armTo = [0, 0]; say('Then you heard me coming.', 2.2); }, null, { key: KEY(38, 1.1), dof: .6 }),
    ], end(d, () => { T.show(true, 0); T.up = T.upTo = 1; K.sea.k.value = T.seaTo = 1; body(x, z, 0); C.dotSnap(); }));
  };
  /* the heart leaves the chest */
  L6.heart = (d) => A.play([
    S(4.6, P(4, 2, 572), P(6, 2.6, 575), V(10, hgt(10, 600) + 12, 618), V(10, hgt(10, 594) + 9, 596), 56, () => { T.stopAtk(); body(10, 578, 0); dotBy(1.2, 2, 0); T.hurtT = 3; sfx('roar', { pitch: 1.2 }); say('There you are.', 1.7); say('Come up here, then.', 2, 'still'); }, (t) => { if (t > 1) { T.ph = 2; } G.shake = max(G.shake, .3); }, { ease: 'inout', hand: 1.6 }),
  ], end(d, () => { T.ph = 2; T.hurtT = 0; body(10, 578, 0); C.dotSnap(); }));
  /* the last blow */
  L6.last = (d) => {
    const h = T.heartFilm = T.heart.clone().set(10, hgt(10, 594) + 9, 594), a = V(10, hgt(10, 584), 584), y0 = a.y; let n = 0;
    A.play([
      S(3, V(7.2, y0 + .5, 583), V(7.4, y0 + .9, 582.4), () => v1.copy(me.p).setY(me.p.y + 1.2), null, 52, () => { G.fight = false; T.ph = 2; T.lm.forEach((m) => { m.k = m.to = 1; m.done = true; }); T.stopAtk(); document.querySelector('#boss').classList.remove('on'); T.hurtT = 9; body(a.x, a.z, 0, 'jet'); G.slowT = 0; A.music('off'); sfx('jet'); L.dust(a.x, a.y, a.z, 90, 5, { ring: 1, w: .8 }); say('You said nothing moves here.', 2.2); }, (t) => { const k = sm(.3, 3, t); me.p.z = lerp(584, 592.3, k); F.hold = me.p.y = lerp(y0, h.y - 1.6, k); if (Math.random() < .8) { me.bot.at3('chest', v1, 0, -.25); fx.trail(v1, [.5, 2.6, 3.6], .25, .3); } }, { key: KEY(40), hand: 1.5 }),
      S(2.6, V(15.6, h.y + .2, 590.2), V(14.6, h.y - .1, 590.5), V(10, h.y - .5, 592.9), V(10, h.y - .4, 593), 42, () => { dotBy(-3.5, 2.6, -2.5); body(10, 592.3, 0, 'punch3', h.y - 1.6); n = 0; }, (t, dt) => { G.slow = .35; me.p.z = 592.3 + min(t, 1) * .5; if (t > .95 && !n) { n = 1; gfx.flash = .8; G.shake = 1.4; sfx('punchHeavy'); sfx('explodeBig'); sfx('shatter'); fx.boom(h, 4); A.shatter(h, 40, 2.4); T.heartO.visible = false; T.hide = true; h.y = -60; fx.ring(10, me.p.y + 1.4, 594, 16, COL.CY, 1, A.cam); } }, { ease: 'linear', dof: .3 }),
      S(5.4, P(30, 7, 560), P(33, 10, 556), V(10, y0 + 11, 615), V(10, y0 + 4, 612), 56, () => { body(10, 584, 0, null); T.armTo = [.2, .2]; K.sea.hole.value.set(30, 561, 13, 1); /* no crystal in front of the lens */ sfx('roar', { pitch: .6 }); at('shatter', T.g.position, { vol: 1 }); }, (t) => { /* it comes down slowly, the sea after it */ T.upTo = 1 - sm(.5, 4.6, t); T.seaTo = 1 - sm(1.6, 5, t); for (let i = 0; i < 3; i++) { v1.set(10 + R(-9, 9), y0 + R(2, 22) * T.up, 622 + R(-3, 3)); if (Math.random() < .4) { fx.boom(v1, 2.2); A.shatter(v1, 6, 3); } L.dust(10 + R(-20, 20), y0, 612 + R(-6, 6), 8, 8, { w: 3, s: 2.2 }); } G.shake = max(G.shake, .6 * (1 - t / 5)); }, { ease: 'inout' }),
      S(4.6, P(12.4, 1.5, 586.6), P(11.8, 1.6, 586), () => v1.copy(me.p).setY(y0 + 1.6), null, 36, () => { T.show(false); body(10, 584, .1); say('I move.', 1.7); }, null, { key: KEY(38, 1), dof: .6, dip: .5 }),
    ], end(d, () => { T.heartFilm = null; T.hide = false; A.boss = null; T.clear(); body(10, 584, 0); C.dotSnap(); }));
  };

  /* ---------- 6: the red light ---------- */
  L6.ending = (d) => {
    T.clear(); const u = L.uSky, gy = hgt(SP.x, SP.z), ship = (h) => { W.ship.position.y = gy + h; }, MD = L.marsD; const see = (x, z, h = 1.7) => P(x, h, z), far = (c, k = 200) => c.clone().addScaledVector(MD, k); const c0 = see(8.6, 580.6), c1 = see(8.9, 581.4, 2.2);
    A.play([
      S(6, c0, c1, far(c0).setY(c0.y + 50), far(c1), 50, () => { body(10, 584, atan2(MD.x, MD.z)); me.bot.lookX = -.3; dotBy(.9, 2, .2); A.music('title'); u.uMG.value = 2.2; say('It was an echo. My word went past this place.', 2.7); say('And somebody further out picked it up.', 2.6); }, (t) => { u.uMG.value = 2 + 2.2 * (.5 + .5 * sin(t * 3)); u.uRed.value = sm(2, 5, t); }, { ease: 'soft' }),
      Z(5, NEAR, () => { W.screen.text = 'MARS'; say('That is a long way for a man in a chair.', 2.5); say('Good thing I do not use the chair to get there.', 2.5); }, 'MARS', null, { dof: .6 }),
      S(6.4, P(-45, 2.2, -42), P(-48, 3, -45), () => v1.set(SP.x, W.ship.position.y + 18, SP.z), null, 48, () => { ship(0); me.bot.root.visible = false; if (C.dot) C.dot.b.root.visible = false; sfx('ignite'); A.loop('rumble', .6); }, (t) => { W.fire(sm(.2, 1, t)); const k = max(0, t - 1.3); ship(k * k * 3.1); if (k < 2.6) for (let i = 0; i < 3; i++) L.dust(SP.x + R(-4, 4), gy, SP.z + R(-4, 4), 12, R(6, 15), { ring: 1, w: 4, s: 1.9 }); G.shake = max(G.shake, .5 * (1 - t / 6)); }, { bars: 11 }),
      S(7.5, V(0, 500, 0), V(0, 504, 20), V(0, 500, 0).addScaledVector(MD, 300), V(0, 504, 20).addScaledVector(MD, 300), 46, () => { me.bot.root.visible = false; if (C.dot) C.dot.b.root.visible = false; A.loop('rumble', 0); W.fire(0); ship(0); L.ground.visible = false; W.out.visible = false; u.uMR.value = .02; say('I am coming.', 1.8); A.after(3.4, () => say('I know.', 1.8, 'still')); }, (t) => { u.uMR.value = .02 + .27 * sm(0, 7.5, t) ** 1.4; u.uRed.value = sm(1, 6, t); }, { ease: 'linear', out: 1, look: { vig: 1, contrast: 1.05 } }),
    ], end(d, () => { u.uMR.value = .0016; u.uMG.value = .5; u.uRed.value = 0; ship(0); W.fire(0); me.bot.root.visible = true; A.loop('rumble', 0); body(10, 584, 0); }));
  };
  L6.clear = () => { go(0); F.hold = null; L.uSky.uMR.value = .0016; L.uSky.uMG.value = .5; L.uSky.uRed.value = 0; W.ship.position.copy(SP); W.fire(0); W.screen.dot = null; C.loader.fly.visible = false; me.bot.root.visible = true; L6.q = 0; };
  return L6;
}
