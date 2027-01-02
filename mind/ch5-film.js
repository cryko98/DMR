/* Mind over Mars — chapter five: the films. Every film leaves the world as its last lines say, also when it is skipped. */
import * as THREE from 'three';
import { gfx } from './gfx.js';
import * as W from './world5.js';
const { sin, cos, min, max, PI, exp } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, R = (a, b) => a + Math.random() * (b - a), $ = (s) => document.querySelector(s);
const H = W.H, HI = W.HI, v1 = V(), v2 = V();

const FAR_MOON = V(-.33, .34, .88).normalize(), NEAR_MOON = V(-.05, .12, .99).normalize();

export function makeFilms(C) {
  const { A, F, D, X } = C, { G, me, fx, sfx, at, say, hush, goal, COL } = A, L = { air: false, mute: false }, { orbit, follow, frameOn } = A.cine;
  const go = (n, zv) => { W.place(n); G.zv = !!zv; A.key(!!zv); if (X.dot) X.dot.b.root.visible = n !== 2; };
  /* a shot outside or in the station, and one in Zach's room */
  const S = (s, a, b, la, lb, fov, on, tick, x) => A.shot(s, a, b, la, lb, fov, () => { go(x?.in ? 1 : 0); on?.(); }, tick, { blur: 0, ...x });
  const Z = (s, a, b, la, lb, fov, on, text, tick, x) => A.shot(s, V(...a), V(...b), V(...la), V(...lb), fov, () => { go(2, true); W.screen.text = text; W.screen.draw(G.t); on?.(); }, (t, dt) => { W.screen.draw(G.t); tick?.(t, dt); }, x);
  const ROOM = [[3.5, 1.56, -9.25], [3.2, 1.64, -9.33], [2.43, 1.64, -8.2], [2.43, 1.68, -8.2], 38], NEAR = [[2.95, 1.62, -8.95], [2.9, 1.64, -8.9], [2.43, 1.7, -8.2], [2.43, 1.71, -8.2], 32];
  /* the robot is placed by the film: where, which way, which pose */
  const body = (x, y, z, h, pose = 'float', o = {}) => { F.p.set(x, y, z); F.v.set(0, 0, 0); F.kick.set(0, 0, 0); F.yaw = F.h = me.h = h; F.lean = o.lean || 0; F.bank = o.bank || 0; F.dash = null; F.hurt = F.aimT = 0; me.bot.lookX = o.lx || 0; me.bot.lookY = o.ly || 0; F.film = { pose, rate: o.rate || 4, thr: o.thr || 0, tick: null }; if (o.now) for (const k in F.w) F.w[k] = k === pose ? 1 : 0; F.place(); };
  const fly = (a, b, k) => { F.p.lerpVectors(a, b, k); F.place(); };
  const dotAt = (f) => { if (X.dot) X.dot.film = f; };
  const end = (d, f) => () => { f?.(); L.air = L.mute = false; G.zv = false; A.key(false); dotAt(null); F.film = null; me.bot.lookX = me.bot.lookY = 0; d(); };
  const KEY = (yaw = 45, k = 1.1, o = {}) => ({ yaw, pitch: 24, k, c: [1, .92, .8], fill: .4, rim: 1.2, ...o });
  

  /* ---------- 0: out of the ship ---------- */
  L.open = (d) => {
    const a = V(0, H - .9, -26), b = V(0, H + .3, -25.2), hatch = V(0, H + .2, -20.5), c = V(0, H + .6, -10);
    A.play([
      S(7.5, V(-108, H - 6, -142), V(-86, H - 2, -112), V(12, H - 27, -14), V(9, H - 25, -16), 52, () => { body(0, H - 1, -26, 0, 'float', { now: 1 }); W.openShip(0); W.fire(1); A.music('off'); sfx('ignite', { vol: .5 }); A.card('SILENCE', 'Earth orbit. 408 kilometres up', 4.6); }, (t) => { W.fire(1 - sm(3.6, 4.6, t)); if (t > 3.6 && t < 4.5) G.shake = .2; }, { dip: 1, bars: 11 }),
      S(5.2, V(2.5, H + .2, -21.3), V(2.1, H + .7, -21.7), V(-.2, H - .1, -25.6), V(-.2, H + .5, -25.2), 48, () => { L.air = true; body(a.x, a.y, a.z, .35, 'float'); say('Engines off.', 1.6); say('And now nothing weighs anything.'); const q = []; for (let i = 0; i < 13; i++) q.push([i % 5, R(-3, 3), H + R(-1.5, 2.4), R(-27.5, -22)]); X.looseSet(q); for (const e of X.loose) e.v.set(R(-.1, .1), R(.05, .3), R(-.1, .1)); }, (t) => fly(a, b, sm(.3, 5, t)), { key: KEY(-40, .9), dof: .5 }),
      Z(4.8, ...ROOM, () => { say('I have floated before.', 1.9); say('In my own body.'); }, '408 km', null, { dof: .6 }),
      S(6.4, V(1.5, H + 1.5, -28.1), V(1.0, H + 1.2, -27.4), V(-.6, H + .5, 0), V(-.4, H + .1, 0), 58, () => { L.air = true; body(-.3, H + .1, -23.6, 0, 'float'); sfx('door'); sfx('steam', { vol: .5 }); A.music('space'); }, (t) => { W.openShip(sm(.5, 4.2, t)); L.air = t < 1.6; F.p.y = H + .1 + sin(t * .8) * .08; F.place(); if (t > 2 && !L.q) { L.q = 1; say('No weight. No sound.', 2.1, 'still'); say('You should feel at home.', 2, 'still'); } }, { must: () => W.openShip(1) }),
      S(5.6, V(5.2, H + 2.2, -9.5), V(3.2, H + 1.4, -7.8), () => v1.copy(F.p).setY(F.p.y + .2).clone(), () => v1.copy(F.p).setY(F.p.y + .25).clone(), 44, () => { L.air = false; W.openShip(1); body(hatch.x, hatch.y, hatch.z, 0, 'out', { thr: .15 }); say('I do. That is your problem.'); }, (t) => { const k = sm(.1, 5.4, t); fly(hatch, c, k); F.film.pose = t < 1.6 ? 'out' : t < 4 ? 'glide' : 'float'; F.lean = .35 * sin(k * PI); F.film.thr = t > .4 && t < 3 ? .5 : .1; }, { key: KEY(38, 1.2) }),
      S(5, V(-3.2, H + 3, -17.2), V(-2.4, H + 2.5, -15.6), V(3, H + 1, 60), V(2, H + 1.5, 70), 60, () => { body(c.x, c.y, c.z, 0, 'float', { thr: .1 }); say('Out there is a station nobody answers from.'); }, (t) => { F.p.z = c.z + t * .5; F.place(); }, { ease: 'soft' }),
    ], end(d, () => { L.q = 0; W.fire(0); W.openShip(1); go(0); X.looseSet([]); F.put(0, H + .6, -7.5, 0); }));
  };

  /* ---------- 1: the field ---------- */
  L.field = (d) => {
    const a = V(0, H + 2, 84), b = V(0, H + 1, 92); X.dotOn();
    A.play([
      S(5.4, V(-15, H + 9, 72), V(-10, H + 6.5, 78), V(0, H + 1, 112), V(1, H + 1.5, 116), 54, () => { body(a.x, a.y, a.z, 0, 'glide', { lean: .4, thr: .3 }); dotAt((q) => { q.p.copy(F.p).add(v2.set(1.5, .9, -.3)); q.b.root.rotation.set(0, 0, 0); }); say('Dead satellites. Hundreds of them.'); }, (t) => { fly(a, b, sm(0, 5.2, t)); F.lean = .4 * (1 - sm(3.4, 5, t)); F.film.pose = t > 3.6 ? 'brake' : 'glide'; }, {}),
      S(4.2, V(1.5, H + 2.1, 95.4), V(1.2, H + 2, 95), V(0, H + 1.5, 92), V(-.2, H + 1.55, 92), 36, () => { body(b.x, b.y, b.z, .1, 'float', { ly: .2 }); sfx('node', { pitch: 1.7, vol: .6 }); say('Stay close, Dot. Nothing here falls. It just comes.'); dotAt((q, dt) => { q.p.set(.95, H + 1.75 + sin(q.t * 2) * .05, 92.3); q.b.root.rotation.set(0, .2 + sin(q.t * 1.2) * .5, 0); }); }, null, { key: KEY(40, 1.1), dof: .7 }),
    ], end(d, () => { go(0); F.put(0, H + 1, 92, 0); if (X.dot) X.dot.p.copy(F.p).add(v2.set(1.7, 1, 0)); }));
  };

  /* ---------- 2: the mirrors wake ---------- */
  L.mirrors = (d) => {
    const b = V(0, H + 3, 140); C.sun.show(1);
    A.play([
      S(6, V(20, H - 5, 140), V(13, H + 1, 133), V(4, H + 6, 200), V(0, H + 8, 205), 60, () => { body(b.x, b.y, b.z, 0, 'float'); dotAt(null); C.sun.show(1); sfx('door', { pitch: .6 }); say('Mirrors. They used to feed this place with sunlight.'); }, (t) => { const m = C.sun.mir; m.forEach((q, i) => { q.want.set(sin(t * .7 + i) * .5, .1 - .5 * (1 - sm(1, 4, t)), -1).normalize(); q.seam.material.color.setRGB(.11, .16 + sm(1 + i * .6, 2 + i * .6, t) * 2, .2 + sm(1 + i * .6, 2 + i * .6, t) * 3); }); }, {}),
      S(4.6, V(-20, H + 24, 196), V(-8, H + 19, 190), V(20, H + 16, 222), V(40, H + 15, 222), 50, () => { say('It hates light.', 1.8); say('I have a whole star of it.'); }, null, { ease: 'inout' }),
    ], end(d, () => { go(0); F.put(0, H + 3, 140, 0); if (X.dot) X.dot.p.copy(F.p).add(v2.set(1.7, 1, 0)); }));
  };

  /* ---------- 3: through the dock ---------- */
  L.enter = (d) => {
    const a = V(0, H + 1, 183), b = V(0, H, 203), c = V(0, HI, -7.3), e = V(0, HI, -3);
    A.play([
      S(5.2, V(8, H + 5, 170), V(5, H + 3, 183), V(0, H, 204), V(0, H, 206), 52, () => { body(a.x, a.y, a.z, 0, 'glide', { lean: .5, thr: .5 }); dotAt((q) => { q.p.copy(F.p).add(v2.set(1.4, .8, -.4)); q.b.root.rotation.set(.1, 0, 0); }); sfx('door', { pitch: .7 }); sfx('steam'); say('Open.', 1.4); }, (t) => { W.openDock(sm(.2, 2.6, t)); fly(a, b, sm(.6, 5.2, t)); }, { must: () => W.openDock(1) }),
      S(4.6, V(1.7, HI + .7, 3.2), V(1.2, HI + .6, .6), () => v1.copy(F.p).setY(F.p.y + .35).clone(), () => v1.copy(F.p).setY(F.p.y + .4).clone(), 46, () => { W.openDock(1); body(c.x, c.y, c.z, 0, 'out', { thr: .1 }); dotAt((q) => { q.p.copy(F.p).add(v2.set(-1.1, .7, -.2)); q.b.root.rotation.set(0, .2, 0); }); say('Hello? Anybody home?'); say('Only me.', 1.6, 'still'); }, (t) => { fly(c, e, sm(0, 4.4, t)); F.film.pose = t < 1.4 ? 'out' : 'float'; }, { in: 1, key: KEY(35, .8), dof: .5 }),
    ], end(d, () => { W.openDock(1); go(1); F.put(0, HI, -3, 0); if (X.dot) X.dot.p.copy(F.p).add(v2.set(1.2, .8, 0)); }));
  };

  /* ---------- a memory: Zach in his chair ---------- */
  L.memory = (d) => {
    const p = V(0, HI, 80);
    A.play([
      S(3, V(1.5, HI + .8, 83.2), V(1.1, HI + .6, 82.5), V(0, HI + .5, 80), V(0, HI + .55, 80), 38, () => { body(p.x, p.y, p.z, 0, 'reach', { thr: 0 }); A.music('off'); sfx('heal'); fx.ring(0, HI + .4, 80.6, 5, COL.CY, 1, A.cam); gfx.flash = .3; }, null, { in: 1, key: KEY(30, .9, { c: [.6, .9, 1] }), dof: .6, out: .5 }),
      Z(6, [4.1, 1.75, -9.6], [3.7, 1.7, -9.5], [2.43, 1.5, -8.2], [2.43, 1.58, -8.2], 42, () => { A.music('title'); say('People see a man who does not move.'); say('They think it must be quiet in here.'); }, 'HOME', null, { dip: .7, dof: .5 }),
      Z(5.6, ...NEAR, () => { say('My wife. My kids. A head full of plans.'); say('It was never quiet in here.'); }, 'HOME', null, { dof: .8, xf: .6 }),
      S(3.6, V(-1.3, HI + .7, 82.6), V(-1, HI + .65, 82.2), V(0, HI + .6, 80), V(0, HI + .62, 80), 34, () => { body(p.x, p.y, p.z, -.1, 'float'); A.music('space'); say('Still is not the same as alone.'); }, null, { in: 1, key: KEY(-38, 1), dof: .7, xf: .6 }),
    ], end(d, () => { go(1); A.music('space'); F.put(0, HI, 80, 0); if (X.dot) X.dot.p.copy(F.p).add(v2.set(1.2, .8, 0)); }));
  };

  /* ---------- 4: the heart of the station ---------- */
  L.heart = (d) => {
    const a = V(0, HI, 95), b = V(0, HI, 98.5);
    A.play([
      S(5, V(-2.3, HI + 1.5, 91.2), V(-2.8, HI + 1.9, 95.4), V(0, HI, 112), V(0, HI, 112), 58, () => { W.iris(1, 1); body(a.x, a.y, a.z, 0, 'float', { thr: .1 }); say('There you are.', 1.6); say('It still beats. Somebody locked it in.'); }, (t) => { fly(a, b, sm(0, 4.6, t)); W.inA.core.scale.setScalar(1 + .05 * sin(t * 5)); }, { in: 1 }),
      S(3.6, V(6, HI - 3.4, 104), V(4.6, HI - 2.4, 104.6), V(0, HI, 112), V(0, HI + .4, 112), 46, () => { say('Leave it. It is finally resting.', 2.8, 'still'); }, null, { in: 1 }),
    ], end(d, () => { go(1); W.iris(1, 0); D.iris = null; F.put(0, HI, 99, 0); if (X.dot) X.dot.p.copy(F.p).add(v2.set(1.5, 1, 0)); }));
  };
  L.awake = (d) => {
    const p = V(0, HI, 103);
    A.play([
      S(4.6, V(3.4, HI + 1.4, 98.8), V(2.4, HI + 1, 99.6), V(0, HI + .2, 110), V(0, HI + .3, 112), 50, () => { body(p.x, p.y, p.z, 0, 'brake'); dotAt((q) => { q.p.set(-1.9, HI + 1 + sin(q.t * 2) * .05, 103.4); q.b.root.rotation.set(0, .2, 0); }); W.setIce('core', 0); sfx('upgrade'); A.music('win'); say('Good morning.', 1.8); }, (t) => { W.inA.core.scale.setScalar(1 + sm(.2, 1.4, t) * .35 + sin(t * 9) * .03); if (t > .2 && t < 1.6) A.light(0x8fe2ff, 0, HI, 108, 36, 30); F.film.pose = t > 1.2 ? 'float' : 'brake'; if (Math.random() < .07) fx.ring(0, HI, 110.5, 3 + t * 3, COL.CY, .8, A.cam); }, { in: 1, must: () => W.setIce('core', 0, true) }),
      S(6.6, V(-26, H + 30, 158), V(-16, H + 25, 166), V(2, H + 3, 236), V(2, H + 5, 238), 56, () => { body(0, H, 190, PI, 'float'); W.setIce('in1', 0); W.setIce('rest', 0); for (const n of ['A', 'B', 'dock']) W.setIce(n, 0, true); sfx('lampOn'); W.day.to = C.DAY[5]; say('Lights are on. The wheel is turning.'); }, (t) => { W.wake(sm(.4, 2.6, t)); W.wheel.rotation.z += .004 * sm(1, 4, t); }, { must: () => W.wake(1), dip: .4 }),
    ], end(d, () => { W.wake(1); W.setIce('in1', 0, true); W.setIce('rest', 0, true); for (const n of ['A', 'B', 'dock', 'core']) W.setIce(n, 0, true); go(1); W.inA.core.scale.setScalar(1); X.looseSet([]); }));
  };

  /* ---------- 5: the Halo comes together ---------- */
  L.halo = (d) => {
    const h = C.halo, p = V(0, H, 154), segs = h.segs, from = segs.map((s, i) => V(sin(i * 2.4) * 60, 34 + (i % 4) * 16, -40 + (i * 29) % 80)); const gather = (k) => segs.forEach((s, i) => { const q = 1 - sm(i * .035, .55 + i * .035, k); s.g.position.copy(from[i]).multiplyScalar(q); s.g.rotation.set(q * 3, q * (i % 2 ? 4 : -4), q * 2); });
    A.play([
      S(4.4, V(2.2, H + 1.1, 157.6), V(1.7, H + .9, 157), V(-.1, H + .5, 154), V(-.1, H + .55, 154), 38, () => { h.film = 1; h.show(true); h.eg.visible = false; gather(0); body(p.x, p.y, p.z, 0, 'float', { ly: -.2 }); dotAt((q) => { q.p.set(1.1, H + .9 + sin(q.t * 2) * .05, 153.8); q.b.root.rotation.set(-.2, .1, 0); }); A.music('off'); say('That was the easy door.'); sfx('ignite', { vol: .5, pitch: .6 }); }, null, { key: KEY(40, 1.1), dof: .5 }),
      S(6.4, V(-22, H - 12, 142), V(-14, H - 8, 148), V(0, H, 197), V(0, H + 3, 197), 62, () => { sfx('roar', { pitch: .6 }); say('You woke it. So I close it.', 2.6, 'still'); A.music('boss'); }, (t) => { gather(t / 5.6); G.shake = max(G.shake, .25); if (t > 1 && Math.random() < .12) at('crystal', W.ST, { vol: .7 }); }, { must: () => gather(1), ease: 'soft' }),
      S(4.2, V(5, H + 3, 183), V(3, H + 2, 181), V(0, H, 197), V(0, H, 197), 50, () => { gather(1); h.eg.visible = true; h.openEye = true; h.eye.glow = 1.1; sfx('roar'); A.card('THE HALO', 'Everything that ever stopped', 3.2); }, null, {}),
      S(3, V(-2.6, H + 1.9, 147), V(-2.2, H + 1.8, 148), V(0, H + 1, 190), V(0, H + 1.5, 197), 58, () => { h.openEye = false; h.eye.glow = 1; say('Nice ring. The answer is no.'); }, null, {}),
    ], end(d, () => { gather(1); h.film = null; h.openEye = false; h.eye.glow = 1; h.show(true); go(0); F.put(0, H, 154, 0); if (X.dot) X.dot.p.copy(F.p).add(v2.set(1.7, 1, 0)); }));
  };

  /* ---------- the last blow: without a sound until the wave arrives ---------- */
  L.last = (d) => {
    const h = C.halo, segs = h.segs, E = V(0, H, 197), dir = segs.map((s, i) => V(R(-.3, .3), R(.7, 1.1), R(-.7, .5)).multiplyScalar(R(5, 9))), clean = () => { h.stop(); h.show(false); h.film = null; for (const r of h.rings) r.visible = true; $('#boss').classList.remove('on'); A.boss = null; G.fight = false; }, apart = (t) => { segs.forEach((s, i) => { const k = t * (1 + t * .25); s.g.position.copy(dir[i]).multiplyScalar(k); s.g.rotation.set(t * .5 * (i % 3 - 1), t * .4 * (i % 2 ? 1 : -1), t * .3); }); };
    const a = V(0, H, 180), b = V(0, H, 192.6), drift = V(6, H + 2, 176), home = V(0, H - .2, -24), moon = W.toMoon(); let lost = 0;
    const dark = (q, k) => { q.b.u.uTint.value.set(.22, .85, 1, k); q.b.u.uGlow.value = 4 * k; };
    A.play([
      S(2.6, V(-7, H + 2, 186), V(-5, H + 1.4, 187), () => v1.copy(F.p).clone(), () => v1.copy(F.p).lerp(E, .35).clone(), 52, () => { h.stop(); h.film = 1; h.show(true); h.openEye = true; h.eye.glow = .9; for (const r of h.rings) r.visible = false; for (const k of h.keys) k.g.visible = false; for (const q of C.foes.slice()) q.free?.(); C.foes.length = 0; $('#boss').classList.remove('on'); G.fight = false; A.music('off'); body(a.x, a.y, a.z, 0, 'dash', { lean: 1.1, thr: 1.4, now: 1 }); dotAt((q) => { q.p.copy(F.p).add(v2.set(1.3, .8, -1)); q.b.root.rotation.set(.3, 0, 0); }); say('You are still. I am quiet.', 2.2); }, (t) => { fly(a, b, sm(0, 2.4, t)); if (t > 1.9) F.film.pose = 'reach'; }, { ease: 'in' }),
      S(1.9, V(-2.4, H + .9, 190.6), V(-2.1, H + .8, 190.9), V(0, H + .5, 193.6), V(0, H + .5, 194), 40, () => { L.mute = true; hush(); body(0, H, 193.2, 0, 'reach', { lean: .5, now: 1 }); gfx.flash = .5; }, (t) => { G.shake = .25; h.eye.glow = .8 + t * .9; }, { key: KEY(40, 1.5, { c: [1, .6, .4] }), ease: 'linear' }),
      S(5.4, V(-52, H + 12, 128), V(-58, H + 14, 122), V(0, H, 197), V(0, H, 197), 50, () => { body(0, H, 190, PI, 'hurt'); h.eg.visible = false; dotAt((q) => { q.p.set(2, H + 1, 188 - q.t % 1); }); gfx.flash = 1; fx.ring(0, H, 197, 62, COL.OR, 2.6, A.cam); X.bits(E, 60, undefined, 24, 1.1); }, (t) => { apart(t * 1.3); F.p.z = 190 - t * 3; F.place(); if (t < 1.5) fx.glow(0, H, 197, 22 - t * 12, [1.6, 1.2, .9], .2); }, { ease: 'out', hand: 0 }),
      S(3.6, V(3, H + 3, 169), V(4, H + 3.4, 167), V(0, H + .5, 178), V(1, H + .8, 176), 52, () => { L.mute = false; sfx('explodeBig'); sfx('explodeBig', { pitch: .6 }); sfx('shatter'); G.shake = 1.4; gfx.white = .5; body(0, H, 178, PI, 'hurt', { lean: -.3 }); dotAt((q, dt) => { lost = min(1, lost + dt); q.p.lerpVectors(v2.set(1.4, H + 1, 177), drift, sm(0, 3.4, lost * 3.4)); q.b.root.rotation.set(q.t * 3, q.t * 2, q.t); dark(q, max(0, 1 - lost * 2.4)); }); say('Dot?', 1.2); }, (t) => { F.lean = -.3 - t * .1; F.p.z = 178 - t * 1.1; F.place(); G.shake = max(G.shake, 1.2 - t * .5); }, { hand: 2 }),
      S(6, V(3.2, H + 1.9, 172.4), V(2.8, H + 1.6, 172.8), V(.9, H + .9, 175.8), V(.7, H + .8, 175.8), 42, () => { body(0, H, 176, PI - .5, 'reach', { thr: .3 }); A.music('title'); say('No. You do not go quiet on me.'); dotAt((q, dt) => { const k = sm(.3, 2.2, q.f = (q.f || 0) + dt), on = sm(3, 3.6, q.f); q.p.lerpVectors(v2.set(2.2, H + 1.7, 174.3), v1.set(1.3, H + .5 + on * .2, 175.4), k); q.b.root.rotation.set((1 - k) * 2, PI + (1 - k) * 2, (1 - k)); dark(q, on); if (on > .1 && !q.beep) { q.beep = 1; sfx('node', { pitch: 1.7, vol: .6 }); fx.ring(q.p.x, q.p.y, q.p.z, 2, COL.CY, .6, A.cam); say('There you are.', 1.8); } }); }, (t) => { F.film.pose = t > 2 ? 'hold' : 'reach'; }, { key: KEY(35, 1.2), dof: .6 }),
      S(6, V(-40, H + 20, 120), V(-30, H + 16, 112), V(0, H + 2, 220), V(0, H + 4, 230), 52, () => { clean(); body(0, H, 168, PI, 'glide', { lean: .5, thr: .6 }); if (X.dot) dark(X.dot, 1); dotAt((q) => { q.p.copy(F.p).add(v2.set(1.3, .8, .2)); q.b.root.rotation.set(0, PI, 0); }); W.wake(1); say('One voice in all this dark. It changes nothing.', 3, 'still'); say('Listen. They have the lights on again.'); }, (t) => { F.p.z = 168 - t * 6; F.place(); W.wheel.rotation.z += .004; }, { must: clean }),
      S(5.6, V(-27, H - 34, -62), V(-23, H - 40, -58), V(0, H - 68, -24), V(0, H - 66, -24), 58, () => { clean(); W.openShip(1); sfx('ignite'); A.music('win'); body(home.x, home.y, home.z, 0, 'float', { now: 1 }); dotAt((q) => { q.p.set(1.2, H + .8, -23.4); q.b.root.rotation.set(0, 0, 0); }); say('Back in the ship. Engines.'); }, (t) => { W.fire(sm(.5, 2.4, t)); G.shake = max(G.shake, .3); }, {}),
      S(7.4, V(.9, H + 1.1, -28), V(.6, H + .9, -27.4), () => v1.set(.2, H + .4, 0).clone(), () => v1.set(-.6, H + .9, 0).clone(), 52, () => { body(-.9, H + .5, -23.2, 0, 'float', { lx: -.2, now: 1 }); dotAt((q) => { q.p.set(-2, H + 1.5 + sin(q.t) * .06, -22.6); q.b.root.rotation.set(0, 0, 0); }); moon.copy(NEAR_MOON); L.air = true; say('Next stop is bigger than it looks.'); }, (t) => { W.day.moonR = .05 + .2 * sm(0, 7, t); G.shake = max(G.shake, .08); if (t > 4.4 && !L.sig) { L.sig = 1; hush(); A.music('off'); sfx('heal'); } }, { ease: 'soft' }),
      Z(5.4, ...ROOM, () => { say('Wait. Do you hear that?', 2); say('That is not my signal.'); }, 'SIGNAL 2', (t) => { if (Math.floor(t * 1.5) !== L.tk) { L.tk = Math.floor(t * 1.5); sfx('tick'); } }, { dof: .6 }),
      Z(4, ...NEAR, () => { say('Somebody is up there. Answering.'); }, 'SIGNAL 2', null, { dof: .8, out: .8 }),
    ], end(d, () => { clean(); L.sig = 0; W.openShip(1); W.fire(.6); W.day.moonR = .25; moon.copy(NEAR_MOON); go(0); body(.5, H - .2, -23.6, 0, 'float', { now: 1 }); const f = F.film; A.after(0, () => { F.film = f; }); }));
  };
  L.clear = () => { W.toMoon().copy(FAR_MOON); L.air = L.mute = false; L.q = L.sig = 0; W.day.moonR = .03; W.inA.core?.scale.setScalar(1); };
  return L;
}
