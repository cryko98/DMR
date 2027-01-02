/* Mind over Mars — chapter seven: the films. The landing, the wall of the storm, the canyon, the citadel, the fifth armour,
   the giant, the stopped time, the duel, and the end with the morning and the names. */
import * as THREE from 'three';
import { scene, gfx, light } from './gfx.js';
import * as W from './world7.js';
import { R as RM, atRoom, roomReset, drawScreen } from './world7-room.js';
import { frameOn, orbit } from './cine.js';
import { bolt, farFlash } from './ch7-storm.js';
const { sin, cos, abs, min, max, hypot, atan2, PI, exp } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, R = (a, b) => a + Math.random() * (b - a), ease = (k) => k * k * (3 - 2 * k), sm = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));
const v1 = V(), v2 = V(), v3 = V(), T0 = W.TOP, h = (x, z, y = 0) => V(x, W.dune(x, z) + y, z), top = (x, y, z) => V(T0.x + x, T0.y + y, T0.z + z), DUST = [.52, .33, .20];

export function makeFilms(C) {
  const { A, J, B } = C, { G, me, fx, sfx, say, hush, card, after, play, shatter } = A, S = (...a) => A.shot(...a), bot = () => me.bot, F = {};
  const pin = (p) => C.pin(p), place = (p, a) => { pin(p.clone()); me.p.copy(p); me.h = me.yaw = a; me.v.set(0, 0, 0); me.bot.root.visible = true; me.bot.root.position.copy(p); me.bot.root.rotation.y = a; };
  /* he walks by himself: from a to b in s seconds, feet on the ground */
  const stroll = (a, b, s, y = null) => { const q = V(), d = atan2(b.x - a.x, b.z - a.z), v = hypot(b.x - a.x, b.z - a.z) / s; let pr = 0; return (t, dt) => { const k = clamp(t / s, 0, 1); q.lerpVectors(a, b, k); q.y = y ?? W.groundAt(q); pin(q); me.h = me.yaw = d; me.walk = k < 1 ? v * exp(9 * max(.001, dt)) : 0; if (W.here === 'dunes' && k < 1 && (pr += v * dt) > .78) { pr = 0; F.s = -(F.s || 1); W.print(q.x + cos(d) * F.s * .13, q.z - sin(d) * F.s * .13, d, q.y); } }; };
  const head = (o = {}) => frameOn(V(me.p.x, me.p.y + 1.62, me.p.z), { size: .72, fov: 34, ...o }), stop = () => { bot().stop(); bot().base = null; me.walk = 0; }, key = (yaw, c = [1, .86, .68], k = .9) => ({ yaw, pitch: 24, k, c, fill: .38, fc: [.9, .6, .45], rim: 1.3 });
  const dunes = (a) => { W.go('dunes'); W.air(a); }, cit = (a) => { W.go('cit'); W.air(a); atRoom(false); G.zv = false; A.key(false); W.mode.air = null; }, home = () => { W.go('home'); W.air('room'); atRoom(true); G.zv = true; C.chair(); if (A.zach) A.zach.visible = true; A.key(false); me.bot.root.visible = false; W.mode.air = me.p; pin(V(0, 300, .9)); me.p.set(0, 300, .9); };

  /* ---------- the ship that brought him ---------- */
  const ship = new THREE.Group(), flame = new THREE.Group(); { const K = W.builder(), w = [.86, .84, .80], d = [.10, .10, .11], o = [.72, .34, .16]; K.tube('paint', 0, 3.1, 0, 2.15, 2.6, w, { r2: 1.55, n: 28 }); K.tube('paint', 0, 4.75, 0, 1.55, .75, d, { r2: .95, n: 28 }); K.ball('steel', 0, 5.1, 0, .95, w, { t1: PI / 2, n: 24 }); K.tube('steel', 0, 1.6, 0, 2.2, .42, d, { n: 28 }); K.tube('steel', 0, 1.15, 0, .55, .7, d, { r2: .9, n: 20 }); K.tube('paint', 0, 2.1, 0, 2.17, .22, o, { n: 28 }); for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + .785, s = sin(a), c = cos(a); K.box('steel', s * 2.35, 1.2, c * 2.35, .22, 2.3, .22, w, { rx: -c * .42, rz: s * .42 }); K.tube('steel', s * 2.85, .1, c * 2.85, .46, .14, d, { n: 16 }); K.box('steel', s * 1.9, 2.2, c * 1.9, .14, .14, 1.2, d, { ry: a }); } K.box('paint', 0, 2.9, 1.78, 1.35, 2.3, .5, d, { rx: -.23 }); K.glow(0, 4.05, 1.72, 1.0, .05, .06, 0xffb070); K.glow(-.62, 2.9, 2.02, .04, 1.9, .05, 0xffb070); K.glow(.62, 2.9, 2.02, .04, 1.9, .05, 0xffb070); K.box('steel', 0, .88, 3.3, 1.3, .07, 3.0, d, { rx: .58 }); K.end(ship);
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3, 1.6), transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); const c = new THREE.Mesh(new THREE.ConeGeometry(.75, 7, 18, 1, true).rotateX(PI).translate(0, -3.4, 0), m), e = new THREE.Mesh(new THREE.ConeGeometry(.4, 4, 14, 1, true).rotateX(PI).translate(0, -1.9, 0), m); flame.add(c, e); flame.position.y = 1; ship.add(flame); flame.visible = false; }
  const SP = V(-6.2, W.dune(-6.2, -10) - .12, -10); ship.position.copy(SP); ship.rotation.y = .32; W.place.dunes.add(ship); W.blocks.push({ x: SP.x, z: SP.z, r: 3.1, y: SP.y, h: SP.y + 5.5 });

  /* ---------- 1: the landing ---------- */
  F.opening = (done) => {
    G.mode = 'play'; document.body.classList.add('play'); A.goal(''); dunes('golden'); W.wall.o.visible = false; W.far.visible = true; stop(); me.bot.root.visible = false; A.music('title'); const hide = () => { pin(V(0, W.dune(0, -30), -30)); me.p.set(0, W.dune(0, -30), -30); bot().root.visible = false; }, landed = () => { ship.position.copy(SP); flame.visible = false; }; hide();
    const SD = [sin(.32), cos(.32)], door = V(SP.x + SD[0] * 1.9, 0, SP.z + SD[1] * 1.9), a0 = V(SP.x + SD[0] * 5.6, 0, SP.z + SD[1] * 5.6), a1 = V(0, 0, 0); let s1 = null;
    const fall = (y) => { ship.position.set(SP.x, SP.y + y, SP.z); flame.visible = y > .02; flame.scale.set(1, .7 + Math.random() * .5, 1); };
    play([S(7, V(-20, 58, -118), V(-13, 40, -84), V(-16, 52, 120), V(-14, 34, 120), 44, () => { hide(); card('MIND OVER MARS', 'Mars. Morning.', 4.6); say('You told me nothing leaves.', 3); }, (t) => { const k = clamp(t / 7, 0, 1); ship.position.set(lerp(70, SP.x + 4, k), lerp(150, 46, k), lerp(250, 12, k)); flame.visible = true; flame.scale.setScalar(1.6); for (let i = 0; i < 2; i++) fx.trail(v1.copy(ship.position).add(v2.set(R(-1, 1), 4 + R(0, 3), R(-1, 1))), [2.2, 1.2, .6], 2.6, 1.3); }, { dip: 1.6, dof: 0 }),
      S(5.2, h(5.5, -1.5, .5), h(4.6, -2.2, .7), () => v3.copy(ship.position).setY(ship.position.y + 1.2), () => v3.copy(ship.position).setY(ship.position.y + 2.2), 52, () => { sfx('ignite', { vol: .7 }); }, (t) => { const k = clamp(t / 4, 0, 1), y = 34 * (1 - k) ** 2; fall(y); A.loop('rumble', t < 4 ? .6 : 0); G.shake = max(G.shake, .25 + .5 * k * (t < 4.1 ? 1 : 0)); if (y < 16 && t < 4.3) for (let i = 0; i < 3; i++) { const a = R(0, 6.28), r = R(1.5, 4); fx.puff(SP.x + sin(a) * r, SP.y + .4, SP.z + cos(a) * r, 1, 1.9, DUST, .6, 9); } if (t > 4 && !F.l1) { F.l1 = 1; sfx('slam'); sfx('steam'); G.shake = 1; } if (t < 4) light(0xffb070, SP.x, SP.y + y * .4 + 1, SP.z, 120, 30); }, { dof: 0 }),
      S(5, h(-.6, 1.4, 1.15), h(-1.0, .9, 1.35), V(SP.x + .6, SP.y + 2.2, SP.z + 2), h(-4.2, -4.2, 1.2), 38, () => { landed(); F.l1 = 0; A.loop('rumble', 0); sfx('door'); s1 = stroll(door, a0, 2.6); }, (t, dt) => { const k = clamp((t - .9) / 2.6, 0, 1); s1(max(0, t - .9), dt); { const u = clamp(k * 1.5, 0, 1); me.p.y = lerp(SP.y + 1.55, W.dune(me.p.x, me.p.z), u); pin(me.p.clone()); } bot().root.visible = t > .25; if (t < .95) me.walk = 0; if (Math.random() < .5) fx.puff(SP.x + R(-3, 3), SP.y + .3, SP.z + R(0, 4), 1, 1.5, DUST, .3, 1.5); }, { must: landed, key: key(40) }),
      S(2.9, () => v1.copy(me.p).add(v2.set(1.25, .22, 1.55)), () => v1.copy(me.p).add(v2.set(1.0, .2, 1.5)), () => v3.copy(me.p).setY(me.p.y + .16), null, 32, () => { s1 = stroll(a0, V(-1.6, 0, -1.6), 2.9); }, (t, dt) => { s1(t, dt); }, { dof: 1, hand: .5 }),
      (() => { const q = h(0, 0); me.p.copy(q); const [a, l] = head({ yaw: 24, pitch: -5 }), [b, k] = head({ yaw: 13, pitch: -2, size: .62 }); return S(4.4, a, b, l, k, 34, () => { stop(); place(q, 0); bot().play('look'); hush(); say('I came a long way without getting up.', 4); }, null, { key: key(-44), must: () => place(q, 0) }); })(),
      S(6.6, () => h(1.5, -4.6, 1.7), () => h(1.1, -3.6, 1.5), V(-3, 7, 40), V(-5.5, 13, 60), 44, () => { stop(); place(h(0, 0), 0); say('You should have stayed down.', 2.8, 'still'); say('People keep telling me that.'); }, null, { dof: 0 })],
    () => { landed(); stop(); flame.visible = false; W.wall.o.visible = true; W.wall.o.position.z = 900; place(h(0, 0), 0); C.fit(); done(); });
  };

  /* ---------- the storm reaches him ---------- */
  F.wall = (done) => {
    const z = 149; A.music('off'); W.air('brew'); W.wall.o.visible = true; stop(); place(h(0, z), 0); const wz = (a, b, s) => (t) => { W.wall.o.position.z = lerp(a, b, clamp(t / s, 0, 1)); G.shake = max(G.shake, .2); if (Math.random() < .07) { W.wallFlash(R(.35, .65), R(.15, .5), 1.4); sfx('stomp', { vol: .4, pitch: .45 }); } };
    play([S(5.6, h(2.6, z - 7.5, .55), h(2.0, z - 6.2, .75), V(0, 20, 210), V(0, 32, 210), 62, () => { say('That is not weather.'); }, wz(262, 224, 5.6), { dof: 0 }),
      (() => { const [c, n] = head({ yaw: 28, pitch: -4 }), [d, m] = head({ yaw: 18, pitch: -3, size: .66 }); return S(4, c, d, n, m, 36, () => { say('Nothing arrives here.', 2.6, 'still'); say('I noticed. I brought a helmet.'); }, (t) => { wz(224, 205, 4)(t); fx.puff(me.p.x + R(-3, 3), me.p.y + R(0, 2), me.p.z + R(1, 4), 1, .9, DUST, .25, 6); }, { key: key(-40) }); })(),
      S(4.4, h(-44, 92, 9), h(-32, 104, 6), V(4, 26, 180), V(2, 12, 165), 56, () => { sfx('whoosh', { pitch: .5 }); }, (t) => { wz(205, 146, 4.2)(t); }, { dof: 0, out: .5 })],
    () => { W.wall.o.visible = false; W.far.visible = false; W.air('storm'); stop(); place(h(0, 168), 0); W.lim.z1 = 330; C.fit(); done(); });
  };

  /* ---------- the edge, and down ---------- */
  F.canyon = (done) => {
    const e = V(W.cx(1008), 0, 1008), set = () => { W.go('canyon'); W.air('canyon'); W.lim.z0 = 900; W.lim.z1 = 3200; W.lim.x0 = -60; W.lim.x1 = 60; e.y = W.floorY(e.x, e.z); place(e, 0); stop(); }, y0 = W.cy(1100); A.music('road');
    play([S(4.6, V(e.x + 10, W.cy(1008) + 15, 984), V(e.x + 4, W.cy(1008) + 10, 992), V(W.cx(1070), y0 + 4, 1070), V(W.cx(1100), y0, 1110), 58, () => { set(); C.fit(); say('There you are. Ground.'); }, () => { if (Math.random() < .03) farFlash(A, 1); }, { dof: 0, dip: .6 }),
      S(3.8, () => v1.copy(e).add(v2.set(1.5, .7, 2.9)), () => v1.copy(e).add(v2.set(.9, .9, 2.5)), () => v3.copy(e).setY(e.y + 1.35), null, 42, () => { set(); bot().play('look', true); say('Downhill. My favourite.'); }, (t) => { if (t > 2.4) { J.thrust(.9); if (!F.c1) { F.c1 = 1; sfx('jet'); bot().play('jet', true); } const q = clamp((t - 2.4) / 1.4, 0, 1); pin(v1.copy(e).setY(e.y + .5 * q).clone()); fx.puff(e.x, e.y + .1, e.z, 2, .9, DUST, .5, 5); } }, { key: key(36) })],
    () => { F.c1 = 0; J.thrust(0); set(); pin(null); done(); });
  };

  /* ---------- the black citadel ---------- */
  F.citadel = (done) => {
    const g = W.P.gate, p = V(0, g.y, 2995); A.music('space'); const set = () => { cit('murk'); place(p, 0); stop(); J.thrust(0); };
    play([S(6, V(46, 8, 2952), V(36, 30, 2964), V(-4, 30, 3070), V(-2, 52, 3090), 58, () => { set(); C.fit(); say('So this is where you live.'); }, (t) => { if (Math.random() < .03) farFlash(A, 1.4); if (abs(t - 2.2) < .03) { bolt(A, -60, 3120, 90, .7); } }, { dof: 0, dip: .8 }),
      S(5, () => v1.copy(p).add(v2.set(1.9, .5, -4.4)), () => v1.copy(p).add(v2.set(1.4, .6, -3.6)), V(-3, 20, 3040), V(0, 46, 3070), 62, () => { set(); say('I do not live.', 2.4, 'still'); say('That explains the decoration.'); }, () => { if (Math.random() < .03) farFlash(A, 1.2); }, { dof: 0 }),
      (() => { me.p.copy(p); const [a, l] = head({ yaw: -26, pitch: -6 }), [b, k] = head({ yaw: -15, pitch: -3, size: .64 }); return S(3.6, a, b, l, k, 34, () => { set(); say('Everything I learned. One time each.'); }, null, { key: key(42, [1, .55, .38]) }); })()],
    () => { set(); W.lim.x0 = -40; W.lim.x1 = 40; J.home = J.pad = g; pin(null); C.fit(); done(); });
  };

  /* ---------- Mark V ---------- */
  const PARTS = [['shins', ['shinL', 'shinR']], ['arms', ['foreL', 'foreR']], ['back', ['chest']], ['shoulders', ['armL', 'armR']], ['breast', ['chest']]];
  F.mark5 = (done) => {
    const p = top(0, 0, -4), X5 = C.X5, X4 = C.X4; let got = 0; const set = () => { cit('dusk'); place(p, 0); }, bare = () => { for (const k of ['mkchest', 'mkforeL', 'mkforeR']) bot().show(k, 0); for (const k of ['shoulders', 'back', 'shins']) X4.show(k, false); J.gear.pack.visible = J.gear.lL.visible = J.gear.lR.visible = false; };
    const swirl = (t, k, r0 = 7) => { for (let i = 0; i < 5; i++) { const a = R(0, 6.28) + t * 2, q = Math.random(), r = lerp(r0, .5, q); v1.set(p.x + sin(a + q * 3) * r, p.y + .1 + q * q * 2.4, p.z + cos(a + q * 3) * r); fx.trail(v1, q > .6 ? [3.2, 1.7, .6] : [1.2, .42, .16], (.10 + q * .1) * k, .5); } if (Math.random() < .3) fx.puff(p.x + R(-5, 5), p.y + .1, p.z + R(-5, 5), 1, .8, [.45, .22, .12], .3, 2); };
    const put = (n) => { while (got < n) { const [k, L] = PARTS[got++]; X5.show(k, true); sfx('upgrade', { pitch: .8 + got * .08 }); sfx('clang', { vol: .5, pitch: 1.3 }); G.shake = .45; gfx.flash = .12; for (const b of L) { bot().at3(b, v1, .05, .1); fx.sparks(v1.x, v1.y, v1.z, 16, [3.4, 1.8, .7], 5); light(0xffb060, v1.x, v1.y, v1.z + .6, 18, 7); } } };
    play([S(5.4, top(-6.5, 3.2, -13), top(-4.6, 2.0, -11), top(0, 3, 4), top(0, 7, 20), 56, () => { set(); stop(); A.music('off'); C.fit(); say('That voice. All this time I thought it was calling me.', 4.4); }, null, { dof: 0, dip: .4 }),
      S(4.6, top(2.2, .7, -.6), top(1.5, 1.2, -.9), () => v3.copy(p).setY(p.y + 1.15), null, 42, () => { set(); bot().play('look', true); say('It was answering.', 2.6); A.music('title'); }, (t) => { swirl(t, 1, 8); if (t > 1.6 && !F.m1) { F.m1 = 1; bare(); sfx('bladeOff'); sfx('shatter', { vol: .5 }); for (const k of ['chest', 'foreL', 'foreR', 'shinL', 'shinR']) { bot().at3(k, v1, .05, 0); for (let i = 0; i < 4; i++) A.chunk(v1.clone(), v2.set(R(-3, 3), R(1, 5), R(-3, 3)).clone(), R(.05, .16), R(.03, .08), R(.06, .2), i % 2 ? 0xbfc4cc : 0x2a2d34); } } }, { key: key(-38), must: bare }),
      S(3.6, () => v1.copy(p).add(v2.set(1.15, .35, 1.7)), () => v1.copy(p).add(v2.set(-.75, 1.0, 1.75)), () => v3.copy(p).setY(p.y + .55), () => v3.copy(p).setY(p.y + 1.05), 36, () => { set(); bare(); say('Every suit I had was made of somebody else\'s metal.', 3.6); bot().play('force', true); }, (t) => { swirl(t, 1.3, 4); put(t > 2.3 ? 2 : t > .9 ? 1 : 0); }, { key: key(40), must: () => put(2) }),
      S(3.8, () => v1.copy(p).add(v2.set(-1.6, 1.5, -1.9)), () => v1.copy(p).add(v2.set(1.5, 1.7, 1.9)), () => v3.copy(p).setY(p.y + 1.35), null, 38, () => { set(); bot().play('proud', true); }, (t) => { swirl(t, 1.4, 4); put(t > 2.9 ? 5 : t > 1.7 ? 4 : t > .6 ? 3 : 2); }, { path: orbit(() => v3.copy(p).clone(), { r: 2.7, r1: 2.3, h: 1.5, h1: 1.3, a: 205, a1: 380, look: 1.3 }), key: key(-30), must: () => put(5) }),
      (() => { me.p.copy(p); const [a, l] = head({ yaw: 20, pitch: -7, size: .85 }), [b, k] = head({ yaw: 10, pitch: -4, size: .75 }); return S(3.8, a, b, l, k, 34, () => { set(); put(5); hush(); say('This one is mine.', 2.6); }, null, { key: key(-42, [1, .78, .5], 1.1) }); })(),
      S(5.4, top(1.2, .5, -.9), top(2.5, .9, 2.0), top(0, 1.5, -4), top(0, 2.0, -4), 50, () => { set(); put(5); bot().play('proud', true); card('MARK V', 'Mars metal. Light. One small move.', 4.2); sfx('whoosh'); A.music('win'); }, (t) => { X5.want = t > .5 && t < 4.7 ? 1 : 0; if (t > .5 && !F.m2) { F.m2 = 1; gfx.flash = .35; G.shake = .9; fx.ring(p.x, p.y + .2, p.z, 14, [3.4, 2, .8], .8); light(0xffc070, p.x, p.y + 2, p.z + 1, 90, 30); } }, { key: key(36, [1, .8, .55]), dof: 0 })],
    () => { F.m1 = F.m2 = 0; bare(); put(5); X5.want = 0; stop(); set(); J.home = J.pad = W.P.top; pin(null); C.fit(); done(); });
  };

  /* ---------- into the light ---------- */
  F.toRoom = (done) => {
    const a = top(0, 0, 0), b = top(0, 0, 9), w = stroll(a, b, 5, T0.y), set = () => { cit('dusk'); C.suit(5); place(a, 0); stop(); }; A.music('signal');
    play([S(5, top(1.2, 1.5, -5), top(.9, 1.6, .5), top(0, 2.6, 12), top(0, 5, 24), 50, () => { set(); say('You still do not know where you are.', 3.2, 'still'); }, (t, dt) => { w(t, dt); W.beam.k = 1 + t * .25; }, { dof: 0 }),
      (() => { me.p.copy(b); const [c, l] = head({ yaw: 22, pitch: -3 }), [d, k] = head({ yaw: 8, pitch: 0, size: .56 }); return S(4.4, c, d, l, k, 34, () => { stop(); place(b, 0); say('Then show me.'); sfx('whoosh', { pitch: .5 }); }, (t) => { gfx.white = max(gfx.white, sm(2.6, 4.2, t)); }, { key: { yaw: 0, pitch: 10, k: 1.3, c: [1, .45, .28], fill: .3, fc: [1, .5, .4], rim: 1.5 } }); })()],
    () => { W.beam.k = 1; stop(); pin(null); gfx.white = .9; done(); });
  };

  /* ---------- the giant ---------- */
  F.meet = (done) => {
    const N = B.N, p = top(0, 0, -7), set = (r) => { cit('fury'); place(p, 0); N.show(true); N.rise = r; N.lean = 0; N.pos.set(0, T0.y + 12, 3141); for (const H of N.hands) { H.to.set(H.sd * 25, T0.y + 8, 3121); } N.look.copy(p).y += 1.4; }; A.music('off');
    play([S(3.2, top(1.0, .5, -11.2), top(.9, .5, -10.6), top(-.2, 2.0, 0), top(-.2, 2.6, 2), 52, () => { set(0); stop(); C.fit(); for (const H of N.hands) H.p.set(H.sd * 25, T0.y - 40, 3121); N.eye = 0; hush(); say('Every morning.', 2.2, 'still'); }, () => { G.shake = max(G.shake, .25); }, { dip: 1.2, dof: 0 }),
      S(6.4, top(1.2, .35, -10.4), top(1.0, .45, -9.8), top(0, 5, 20), top(0, 17, 30), 74, () => { set(0); sfx('roar', { pitch: .5 }); say('Then I will take the mornings.', 3, 'still'); }, (t) => { N.rise = sm(0, 5.2, t); N.eye = sm(4.4, 5.2, t) * 1.3; for (const H of N.hands) H.to.y = lerp(T0.y - 20, T0.y + 4, sm(1.5, 4.5, t)); G.shake = max(G.shake, .5 * (1 - sm(4.8, 6, t))); if (Math.random() < .4) shatter(v1.set(R(-14, 14), T0.y + R(-2, 6), T0.z + R(18, 24)), 1, 1.8); if (t > 4.5 && !F.g1) { F.g1 = 1; sfx('crystal'); } }, { dof: 0, ease: 'inout' }),
      S(4.6, top(-15, 12, -34), top(-9, 15, -25), () => N.head.getWorldPosition(v3).add(v2.set(0, -3, 0)), null, 32, () => { set(1); N.eye = 1.3; card('THE STILLNESS', 'It never had to move to win.', 4); A.music('boss'); }, null, { dof: 0, key: key(-40, [1, .6, .45]) }),
      S(4.4, top(40, 10, -26), top(36, 7, -22), top(2, 11, 16), top(0, 13, 18), 56, () => { set(1); for (const H of N.hands) H.to.y = T0.y + 6; say('You looked bigger on the phone.'); }, null, { dof: 0 })],
    () => { F.g1 = 0; set(1); N.eye = 1; stop(); J.home = J.pad = W.P.top; pin(null); C.fit(); done(); });
  };

  /* ---------- it stops the time ---------- */
  F.freeze = (done) => {
    const N = B.N, p = top(0, 0, -1), set = () => { cit('fury'); N.show(true); N.rise = 1; place(p, 0); }; A.music('off'); const end = () => { W.air('frozen'); W.frost.k = 1; };
    play([S(3.8, top(5, .8, -6), top(4, 1.1, -5), top(0, 5, 4), top(0, 9, 12), 64, () => { set(); N.eye = 2; stop(); bot().play('block', true); say('Enough.', 1.8, 'still'); for (const H of N.hands) { H.heart.visible = false; H.sp = 2; H.to.set(H.sd * 7, T0.y + 17, 3112); } }, (t) => { if (t > 1.9) for (const H of N.hands) { H.sp = 7; H.to.y = T0.y + 6; } if (Math.random() < .5) { v1.set(R(-8, 8), T0.y + R(2, 12), T0.z + R(2, 12)); shatter(v1, 1, 1.4); } G.shake = max(G.shake, .5); }, { dof: 0 }),
      S(5.2, top(-3.6, 1.6, 2.6), top(3.0, 1.2, 2.8), () => v3.copy(p).setY(p.y + 1.15), null, 42, () => { set(); N.eye = 1; end(); bot().play('block', true); gfx.white = .5; sfx('crystal'); hush(); after(1.2, () => say('Stop.', 2, 'still')); after(3.4, () => say('Now you remember.', 2.4, 'still')); }, () => { bot().at = .22; }, { path: orbit(() => v3.copy(p).clone(), { r: 3.9, r1: 3.5, h: 1.5, h1: 1.2, a: -50, a1: 24, look: 1.1 }), look: { sat: .6, contrast: 1.08 } })],
    () => { end(); hush(); N.eye = 1; stop(); pin(null); done(); });
  };

  /* ---------- the giant breaks; what is left of it takes old shapes ---------- */
  F.copies = (done) => {
    const N = B.N, p = top(0, 0, -6); let fell = 0; const off = () => N.show(false);
    play([S(4.4, top(-6, 1.2, -13), top(-5, 1.5, -12), top(0, 15, 22), top(0, 8, 22), 62, () => { cit('fury'); place(p, 0); stop(); N.show(true); N.rise = 1; N.eye = 2.4; sfx('roar'); say('I remember. That is why I keep moving.'); }, (t) => { N.rise = 1 - .9 * sm(1.1, 4.2, t); N.lean = .35 * sm(.4, 3, t); N.eye = 2.4 * (1 - sm(1, 2.6, t)); G.shake = max(G.shake, .9 * sm(.5, 1.5, t)); for (const H of N.hands) H.to.y = T0.y - 30 * sm(.8, 3, t); if ((fell += 1) % 3 === 0) { v1.set(R(-14, 14), T0.y + R(4, 30) * N.rise, 3134); shatter(v1, 2, 3); if (Math.random() < .4) fx.boom(v1, 2.6); } if (abs(t - 1.2) < .03) { sfx('explodeBig'); sfx('shatter'); } }, { dof: 0, must: off }),
      S(3.6, top(2.4, .8, -1.5), top(1.8, 1.0, -2.2), () => v3.copy(p).setY(p.y + 1.45), null, 40, () => { off(); cit('fury'); place(p, 0); bot().play('proud', true); say('Then lose to them again.', 3, 'still'); }, null, { key: key(-40, [1, .6, .42]) })],
    () => { off(); N.lean = 0; N.rise = 1; N.eye = 1; stop(); J.home = J.pad = W.P.top; pin(null); done(); });
  };

  /* ---------- silence, and my own shape ---------- */
  F.duel = (done) => {
    const a = top(0, 0, -5), e0 = top(0, 0, 12), e1 = top(0, 0, 4); let tw = null; const set = () => { cit('silence'); W.frost.k = 1; place(a, 0); stop(); }, twin = (q, v) => { tw = B.twin(); tw.root.visible = true; tw.root.position.copy(q); tw.root.rotation.y = PI; tw.u.uFlash.value = 0; B.D.v7 = v; }; A.music('off');
    play([S(5.4, top(-14, 9, -18), top(-10, 6, -15), top(0, 9, 14), top(0, 12, 26), 54, () => { set(); C.fit(); hush(); say('No more masks.', 2.4, 'still'); }, null, { dof: 0, dip: 1 }),
      S(5, top(1.6, .9, 7.5), top(1.2, 1.2, 1), () => v3.copy(tw ? tw.root.position : e0).setY(T0.y + 1.3), null, 40, () => { set(); twin(e0, 1); say('This is the last shape I have.', 3, 'still'); }, (t) => { const k = clamp(t / 4.6, 0, 1); twin(v1.lerpVectors(e0, e1, k).clone(), k < 1 ? 1.7 : 0); }, { key: key(40, [.7, .84, 1]), dof: .4 }),
      S(4.4, top(8.4, 1.3, -.5), top(7.4, 1.2, -.5), top(0, 1.15, -.5), top(0, 1.15, -.5), 46, () => { set(); twin(e1, 0); say('Mine suits you. Give it back.'); }, null, { key: key(-36, [.75, .86, 1]), dof: 0 })],
    () => { B.D.v7 = 0; stop(); pin(null); done(); });

  };

  /* ---------- the end ---------- */
  const CR = document.createElement('div'); CR.id = 'cred7'; CR.style.cssText = 'position:fixed;inset:0;display:grid;place-content:center;justify-items:center;text-align:center;pointer-events:none;opacity:0;transition:opacity .9s;z-index:4;color:#fff3e4;text-shadow:0 2px 22px rgba(30,8,0,.85),0 0 4px rgba(30,8,0,.7);padding:12vh 8vw;background:radial-gradient(ellipse at center,rgba(28,10,3,.42),rgba(28,10,3,0) 62%)'; document.body.append(CR);
  const cred = (t) => { if (t) { CR.innerHTML = t; CR.style.opacity = 1; } else CR.style.opacity = 0; }, big = (t) => `<div style="font-weight:900;font-size:clamp(34px,8vw,112px);line-height:.95;letter-spacing:-.02em">${t}</div>`, sub = (t) => `<div style="font-size:clamp(16px,2vw,27px);line-height:1.45;max-width:30em;margin-top:.7em">${t}</div>`, cap = (t) => `<div style="font-size:clamp(13px,1.3vw,17px);letter-spacing:.22em;opacity:.8;margin-bottom:.5em">${t}</div>`, li = (t) => `<div style="font-size:clamp(15px,1.7vw,23px);line-height:1.5;max-width:36em">${t}</div>`;
  const LU = W.crystalM.userData.u.uLight, gold = (k) => { LU.value = k; W.beam.u.c.value.set(lerp(2.4, 2.6, k), lerp(.3, 1.7, k), lerp(.1, .8, k)); }, grow = (f, b = f) => { W.towers.front.userData.grow(f); W.towers.back.userData.grow(b); };
  const morning = (z = 30) => { dunes('dawn'); atRoom(false); G.zv = false; W.mode.air = null; W.wall.o.visible = W.far.visible = false; W.earthK.value = 1; C.X5.want = 0; stop(); place(h(0, z), -.22); me.bot.root.visible = true; };
  const trackTo = (z, n = 34) => { W.noPrints(); for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1; W.print(s * .13, z - i * .78, 0, W.dune(0, z - i * .78)); } };
  F.ending = (done) => {
    G.fight = false; const a = top(0, 0, -1.9), e = top(0, 0, 1.9); let tw = null; A.music('off'); const face = (k) => { home(); C.smile(k); }, twin = () => { tw = B.twin(); tw.root.visible = true; tw.root.position.copy(e); tw.root.rotation.y = PI; B.core.visible = true; B.core.scale.setScalar(1.3); }, off = () => { B.twinOff(); B.iceOff(); }, sil = () => { cit('silence'); place(a, 0); W.frost.k = 1; };
    play([
      (() => { me.p.copy(a); const [c, l] = head({ yaw: 24, pitch: -3 }), [d, k] = head({ yaw: 13, pitch: -1, size: .62 }); return S(4.2, c, d, l, k, 34, () => { sil(); stop(); twin(); hush(); B.iceMake(); B.iceOff(); W.frost.k = 1; for (const k of ['chest', 'foreL', 'foreR', 'head']) { bot().at3(k, v1, 0, .1); shatter(v1, 5, .7); } sfx('shatter'); after(.9, () => say('I never needed to.', 3)); }, null, { key: key(-40, [1, .9, .76], 1.05) }); })(),
      S(6.2, top(2.9, 1.5, -.4), top(2.3, 1.45, -.9), () => v3.copy(e).setY(T0.y + 1.15), null, 44, () => { sil(); twin(); tw.base = null; tw.play('down', true); A.music('title'); say('What am I, then?', 2.4, 'still'); say('Part of the day. You can stay.'); }, (t) => { gold(sm(.5, 6, t) * .6); const q = sm(.2, 5, t); tw.u.uTint.value.set(lerp(1, 1.3, q), lerp(.12, .95, q), lerp(.05, .6, q), 1); tw.u.uGlow.value = 5 + q * 5; B.core.scale.setScalar(1.3 + q * .9); if (Math.random() < .7) { v1.set(e.x + R(-.4, .4), T0.y + R(.2, 1.8), e.z + R(-.4, .4)); fx.trail(v1, [3, 1.8, .8], .1, 1); } }, { key: key(36, [1, .82, .6]) }),
      (() => { me.p.copy(a); const [c, l] = head({ yaw: 15, pitch: 0, size: .6 }), [d, k] = head({ yaw: 9, pitch: 1, size: .54 }); return S(4.2, c, d, l, k, 32, () => { off(); sil(); W.air('dawn', 7); gold(.6); hush(); say('But you do not get to drive.', 3.4); }, null, { key: key(-34, [1, .84, .62], 1.15) }); })(),
      S(8, top(-17, 7, -24), top(-24, 17, -32), top(0, 10, 16), top(0, 16, 24), 56, () => { off(); cit('silence'); W.air('dawn', 5.5); W.frost.k = 0; place(top(0, 0, -5), 0); C.fit(); sfx('whoosh', { pitch: .5 }); A.music('win'); }, (t) => { gold(.6 + .4 * sm(0, 3, t)); const k = 1 - sm(3.4, 7.6, t); grow(k); W.beam.k = 1 + 1.2 * sm(1, 3.4, t) * k - sm(5, 7.5, t); for (let i = 0; i < 3; i++) { const q = R(0, 6.28), r = R(17, 60); fx.trail(v1.set(sin(q) * r, T0.y + R(-4, 50) * (.3 + k), T0.z + abs(cos(q)) * r), [3.2, 2, .9], R(.3, 1.1), 1.8); } if (t > 3.5 && !F.e1) { F.e1 = 1; sfx('shatter', { vol: .6 }); sfx('crystal'); } }, { dof: 0, ease: 'inout' }),
      /* the sun, and a small blue star */
      S(6.6, h(1.5, 24.6, 1.35), h(1.2, 25.6, 1.5), () => h(-1.4, 60, 6), () => h(-4.5, 60, 9.5), 40, () => { off(); grow(1); morning(30); C.fit(); trackTo(30, 40); say('That small blue one.', 2.6); say('That is where I am sitting.', 3); }, null, { dof: 0, xf: 1.2 }),
      S(5.4, h(1.25, 29.8, .30), h(1.0, 32.4, .45), h(0, 33.6, .25), h(-.5, 40, 1.05), 44, () => { morning(34); trackTo(34, 60); const w = stroll(h(0, 34), h(-1.4, 41), 5.4); F.w = w; }, (t, dt) => F.w(t, dt), { dof: .8 }),
      (() => { me.p.copy(h(0, 30)); const [c, l] = head({ yaw: 6, pitch: -5 }), [d, k] = head({ yaw: -4, pitch: -3, size: .62 }); return S(4, c, d, l, k, 34, () => { morning(30); say('Time to go home. It is not far.'); }, null, { key: key(-38, [1, .84, .66]), out: .9 }); })(),
      /* home */
      S(6, V(1.95, 301.95, 2.1), V(1.55, 301.75, 1.75), V(-.5, 301.15, -.9), V(-.4, 301.2, -.9), 54, () => { home(); roomReset(1); RM.text = ''; C.fit(); A.music('garage'); after(1.6, () => sfx('door', { vol: .25 })); }, (t) => { RM.dot[0] = .5 + .05 * sin(t); drawScreen(t); }, { dip: 1.4, dof: .2 }),
      S(6.4, V(.34, 301.62, -.42), V(.22, 301.48, -.66), V(.05, 301.29, -1.33), V(.05, 301.29, -1.33), 40, () => { home(); roomReset(1); }, (t) => { const q = "What's next?", n = clamp(Math.floor((t - 2.6) * 6), 0, q.length); if (t < 2.4) { RM.dot[0] = lerp(.2, .5, sm(.2, 2, t)); RM.dot[1] = lerp(.75, .5, sm(.2, 2, t)); } RM.typed = q.slice(0, n); RM.blink = t > 2.4 ? 1 : 0; if (n !== F.tn) { F.tn = n; if (n) sfx('click', { vol: .35, pitch: 1.3 }); } drawScreen(t); }, { dof: .4 }),
      S(6.4, V(.46, 301.70, -1.16), V(.32, 301.70, -1.06), V(.03, 301.69, -.04), V(.02, 301.70, -.04), 30, () => { face(0); roomReset(1); RM.typed = "What's next?"; RM.face = .5; }, (t) => { C.smile(sm(.9, 3.4, t)); drawScreen(t); }, { dof: .7, out: 1.1, must: () => { C.smile(0); } }),
      /* the names, over the places */
      S(6.2, V(-70, 46, 10), V(-50, 40, 24), V(0, 12, 190), V(0, 14, 190), 46, () => { C.smile(0); morning(30); C.fit(); A.music('title'); cred(big('MIND<br>OVER MARS')); }, (t) => { if (t > 5.2) cred(); }, { dip: 1.4, dof: 0, bars: 0 }),
      S(7, h(3.4, 47, 1.1), h(4.6, 46, 1.6), () => h(-.4, 41, 1.15), () => h(-.6, 41, 1.2), 46, () => { morning(41); trackTo(41, 50); cred(cap('INSPIRED BY') + '<div style="font-weight:800;font-size:clamp(28px,5vw,68px);line-height:1.05">Zach McManus</div>' + sub('a real Neuralink participant who lives with ALS')); }, (t) => { if (t > 6) cred(); }, { dof: 0, xf: 1, bars: 0, key: key(-50) }),
      S(6.8, V(W.cx(1180) + 2, W.cy(1180) + 16, 1172), V(W.cx(1240), W.cy(1240) + 12, 1232), V(W.cx(1290), W.cy(1290) + 8, 1290), V(W.cx(1350), W.cy(1350) + 7, 1350), 58, () => { W.go('canyon'); W.air('golden'); me.bot.root.visible = false; pin(V(W.cx(1120), W.cy(1120), 1120)); C.fit(); cred(cap('ROBOTS AND MOTION') + li('Robots built on open models from MuJoCo Menagerie (Apache 2.0, BSD 3-Clause), changed for this story') + li('Motion capture: mocap.cs.cmu.edu, funded by NSF EIA-0196217') + li('Animations and base characters: Quaternius, CC0')); }, (t) => { if (t > 5.8) cred(); }, { xf: 1, dof: 0, bars: 0, ease: 'linear' }),
      S(6.4, V(54, 40, 2940), V(40, 54, 2950), V(-6, 40, 3080), V(-6, 52, 3080), 56, () => { cit('dawn'); me.bot.root.visible = true; gold(1); grow(.55, .7); W.beam.k = .6; pin(top(0, 0, 0)); C.fit(); cred(cap('PLACES AND SOUND') + li('Textures, skies and the wheelchair: Poly Haven, CC0') + li('Sound recordings: OpenGameArt, CC0') + li('Mars, music and everything else: made for this game')); }, (t) => { if (t > 5.4) cred(); }, { xf: 1, dof: 0, bars: 0 }),
      S(6.4, h(7, 62, 9), h(4, 60, 12), () => h(-8, 120, 20), () => h(-12, 120, 34), 44, () => { gold(0); grow(1); W.beam.k = 1; morning(41); C.fit(); W.earthK.value = 1.4; cred(li('Not affiliated with any company shown or named.') + li('A story, not real events.') + sub('For everyone who moves the world<br>with one small move.')); }, (t) => { if (t > 5.1) cred(); }, { xf: 1, dof: 0, bars: 0 })],
    () => { F.e1 = 0; cred(); C.smile(0); gold(0); grow(1); W.beam.k = 1; W.frost.k = 0; off(); stop(); done(); });
  };
  /* the picture behind the last menu */
  F.last = () => { morning(41); trackTo(41, 60); C.fit(); A.cam.copy(h(2.7, 35.8, 1.25)); A.camL.copy(h(1.4, 60, 6.2)); gfx.key = key(-40, [1, .84, .66]); A.camera.fov = 46; A.music('title'); };
  F.reset = () => { cred(); C.smile(0); ship.position.copy(SP); flame.visible = false; F.c1 = F.e1 = F.g1 = F.m1 = F.m2 = F.l1 = 0; };
  F.tick = (dt) => { if (A.film && B.D.e && !C.Q.mode) { const e = B.D.e; e.tick(dt, { v: B.D.v7 || 0 }); B.D.bl.want = 0; B.D.bl.tick(dt, G.t); } };
  return F;
}
