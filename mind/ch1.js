/* Mind over Mars — chapter one, "Signal": the implant switches on, the garage, the street, the Warden.
   Only the story and the boss live here; the robot, the fights, the camera and the menus are the engine in main.js. */
import * as THREE from 'three';
import { scene, gfx, U, light, sky, lamps, touch } from './gfx.js';
import { door, props, Prop, ZONES } from './world.js';
import { makeSignal } from './signal.js';
import { makeQuest } from './quest.js';
import { audio } from './audio.js';
import { frameOn, crane } from './cine.js';
import { ship } from './town.js';
const { sin, cos, max, min, abs, hypot, atan2, PI } = Math, clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, damp = THREE.MathUtils.damp, R = (a, b) => a + Math.random() * (b - a), wrap = (a) => atan2(sin(a), cos(a)), pick = (a) => a[Math.random() * a.length | 0], ease = (k) => k * k * (3 - 2 * k);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), v1 = V(), v2 = V(), v3 = V(), v4 = V(), $ = (s) => document.querySelector(s), B = document.body.classList;

export const info = { n: 1, name: 'one', title: 'Signal' };
export function makeStory(A) {
const { G, me, M, fx, sfx, at, say, hush, goal, tip, untip, card, after, play, shot, cfg, store, camera, cam, COL, mouse, chunk, shatter, shoot, wave, alive, Bot, keyL, hurtMe, hardK, drop, clearWave, startPlay } = A;
/* ---------- scene 1: the implant switches on ---------- */
function signal() { G.mode = 'signal'; B.add('signal', 'play'); audio.music('signal'); A.sig = makeSignal({ tier: gfx.tier, onSay: say, onSfx: (n) => sfx(n, n === 'node' ? { pitch: 2 ** ([0, 3, 5, 7, 10, 12][G.nn = ((G.nn ?? -1) + 1) % 6] / 12) } : {}), onDone: () => { G.sigDone = garage; } }); A.sig.resize(innerWidth / innerHeight); }
/* ---------- scene 2: the garage ---------- */
function garage() {
  A.sig?.dispose?.(); A.sig = null; G.sigDone = false; A.clearFoes(); A.calm(); G.zone = -1; G.cp = -1; G.mode = 'play'; /* the robot hangs in its rack: the garage is open to it from the first picture on */ G.step = 'door'; B.remove('signal'); B.add('play'); hush(); audio.music('garage'); gfx.white = 1; const b = me.bot; me.p.set(0, .12, -8.25); me.h = me.yaw = 0; me.v.set(0, 0, 0); b.base = 'hang'; b.stop(); b.u.uGlow.value = .0; b.air = 0; me.hp = 100; goal(''); for (const l of lamps) if (l.core) l.i = 1.2; Q.reset(0);
  const wake = () => { b.base = null; b.play('proud'); b.u.uGlow.value = 4; for (const l of lamps) if (l.core) l.i = 7; };
  play([
    /* from behind, into his screens; then his face */
    shot(4.3, V(2.0, 2.25, -5.7), V(2.3, 1.72, -6.5), V(2.48, .98, -9), V(2.49, 1.46, -9), 43, () => { keyL.pin = true; say('My name is Zach. ALS took my hands.'); }, null, { hand: .6 }),
    shot(4.4, V(3.58, 1.5, -9.12), V(3.42, 1.54, -9.2), V(2.36, 1.58, -8.2), V(2.38, 1.6, -8.22), 41, () => { say('So they gave my mind a way out.'); }, null, { hand: .8 }),
    /* two bodies in one picture: the robot sharp, the man soft behind it */
    shot(6.6, V(-2.0, .55, -4.7), V(-1.45, 1.35, -5.5), V(.55, .95, -8.3), V(.42, 1.22, -8.3), 38, () => { keyL.pin = false; say('First I moved a cursor.'); say('Tonight I move something bigger.'); }, null, { focus: V(0, 1.3, -8.2), ease: 'inout' }),
    shot(4.6, ...(() => { const [a, la] = frameOn(V(0, 1.7, -8.2), { size: .86, fill: .92, yaw: 36, pitch: -3, fov: 32, third: -.45 }), [b, lb] = frameOn(V(0, 1.72, -8.2), { size: .74, fill: .94, yaw: 15, pitch: -2, fov: 32, third: -.3 }); return [a, b, la, lb]; })(), 32, () => sfx('boot'), (t, dt) => { const k = clamp(t / 2.4, 0, 1); b.u.uGlow.value = k < 1 ? 5 * k * (Math.random() > .35 * (1 - k) ? 1 : .2) : 4; for (const l of lamps) if (l.core) l.i = 1 + 7 * k; if (t > 2.5 && b.base === 'hang') { b.base = null; b.play('look'); for (let i = 0; i < 3; i++) fx.puff(R(-.8, .8), 1.5, -8.5, 3, .25, [.3, .34, .38], .35, 1); sfx('clang', { vol: .4 }); } }),
    shot(4, V(-1.75, 1.0, -5.55), V(-1.3, 1.25, -6.0), V(.42, 1.28, -8.2), V(.38, 1.34, -8.2), 42, () => { b.base = null; b.play('look'); say('It moves when I think it.'); }, null, { focus: V(0, 1.4, -8.2) }),
    { hand: 1.8, ease: 'out', look: { contrast: 1.15 }, ...shot(4.4, V(1.3, .62, -5.1), V(.7, .8, -5.85), V(-.12, 1.1, -8.25), V(-.1, 1.33, -8.2), 40, () => { b.stop(); b.base = 'guard'; sfx('bladeOn'); sfx('warn'); sfx('stomp', { vol: .5 }); G.shake = .5; light(0xff2a18, -.8, 1.5, -4.6, 12, 21); after(.7, () => light(0xff2a18, -.8, 1.5, -4.6, 16, 21)); after(1.5, () => light(0xff2a18, -.8, 1.5, -4.6, 20, 21)); say('Something is wrong outside.'); audio.loop('hum', .5); }), blade: 1 },
  ], () => { wake(); b.stop(); b.base = null; startPlay(); goal('Get out of the garage'); tip(touch ? 'Slide your finger to look around' : 'Move the cursor to look around. You walk by yourself.', 7); G.step = 'door'; audio.music('street'); });
}

function breakDoor() {
  if (!door.visible) return; door.visible = false; G.step = 'street'; sfx('door'); G.shake = 1; G.stop = .07; fx.boom(v1.set(0, 1.4, -.2), .8, COL.CY); fx.puff(0, 1, 0, 14, 1.2, [.2, .2, .23], .6, 3); for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) chunk(v1.set(-2.35 + j * 1.57, .3 + i * .6, -.2), v2.set((j - 1.5) * 1.7 + R(-1, 1), R(1, 5), R(6, 14)), 1.5, .56, .07, 0x9a9ba0);
  after(6.2, () => card('THE STILLNESS', 'San Antonio, 2:14 AM', 3.6)); say('The whole street. Frozen solid.'); say('It stops everything it touches. Engines. Lights. People.'); say('Stay.', 2.2, 'still'); say('It never met somebody who already lives without moving.'); goal('Walk down the street'); untip();
  after(1.1, () => { if (G.step !== 'street' || A.film || G.fight || me.dead) return; me.v.set(0, 0, 0); me.p.z = clamp(me.p.z, 3.2, 3.6); me.p.x = clamp(me.p.x, -.6, .6); me.yaw = me.h = 0; const X = me.p.x, Z = me.p.z; play([{ hand: 1.4, ease: 'out', ...shot(3.6, V(X + 1.5, .55, Z + 4.1), V(X + .95, .8, Z + 3.1), V(X - .35, 1.18, Z), V(X - .3, 1.3, Z), 40, () => { me.yaw = me.h = 0; }), focus: V(X, 1.5, Z), blade: 1 }, { path: crane(V(X - .62, 1.72, Z - 1.75), V(X - .3, 5.0, Z - .6), V(X + 1.2, 2.2, Z + 40), V(X + 11, 20, Z + 80), .2), ease: 'inout', dof: .0, ...shot(5.4, V(), V(), V(), V(), 50, () => { sfx('stomp', { vol: .6, pitch: .6 }); G.shake = .5; }), blade: 1 }], () => { A.snap(); }); });
}


/* ---------- the Warden ---------- */
function makeBoss() {
  const b = new Bot('boss', { scale: 4, glow: 4 }); b.base = 'claw'; A.boss = { bot: b, p: V(0, 0, 166), yaw: PI, hp: 900, max: 900, ph: 0, cd: 2.5, st: 0, need: 1, car: null, open: 0, r: 2.4, last: '', kind: 'boss', hurtT: 0, y: 60, floor: 900 };
  A.boss.center = (o) => { b.b.core.getWorldPosition(o); return o; }; b.root.position.copy(A.boss.p).setY(60); return A.boss;
}
function bossTick(dt) {
  const o = A.boss, b = o.bot; b.u.uFlash.value = max(0, b.u.uFlash.value - dt * 6); if (o.dead) { b.tick(dt); return; } const dx = me.p.x - o.p.x, dz = me.p.z - o.p.z, d = hypot(dx, dz), free = !A.film && !b.busy && o.open <= 0; let v = 0; o.d = d;
  if (o.open > 0) { o.open -= dt; b.u.uHeat.value = .12; if (Math.random() < dt * 8) { o.center(v1); fx.sparks(v1.x, v1.y, v1.z, 5, COL.OR, 6); } if (o.open <= 0) { untip(); o.st = 0; b.u.uHeat.value = 0; b.show('plate', 1); b.play('roar', true); at('roar', o.p); o.cd = 1.6; if (d < 12) { /* the closing armour throws me back to where cars fly */ me.v.set(dx / (d || 1) * 42, 0, dz / (d || 1) * 42); me.queue = 0; me.pend = ''; me.lunge = null; G.shake = 1; fx.ring(o.p.x, .15, o.p.z, 9, COL.RD, .5); fx.puff(o.p.x, .3, o.p.z, 12, 1.3, [.14, .12, .12], .6, 6); } if (o.ph < 2 && o.hp <= [600, 300][o.ph]) { o.ph++; o.need = 2; me.hp = min(100, me.hp + (hardK() < .8 ? 50 : hardK() < 1.2 ? 45 : 40)); sfx('heal'); if (o.ph === 1) say('It is getting angry.'); else if (Q.dot) Q.freeze(); else say('One more time. Then it is over.'); wave(o.ph === 1 ? [['drone', -8, 150], ['drone', 8, 150]] : [['drone', -8, 150], ['drone', 8, 150], ['husk', -6, 160], ['husk', 6, 160]]); } } }
  else if (!A.film) { o.yaw += wrap(atan2(dx, dz) - o.yaw) * min(1, dt * (b.busy ? .7 : 1.8)); if (free) { if (d > 15) v = 3.2; else if (d < 7.5) v = -2; o.cd -= dt * (1 + o.ph * .25) * (.75 + hardK() * .25);
    if (o.cd <= 0) { let a = d < 9 ? pick(['smash', 'sweep']) : pick(['throwCar', 'throwCar', 'smash']); if (o.last !== 'throwCar' && d >= 9) a = 'throwCar'; if (o.ring || !me.held && !props.some((q) => q.state === 'rest' && hypot(q.p.x - me.p.x, q.p.z - me.p.z) < 17)) a = 'throwCar'; /* there is always something to throw back */ o.last = a; b.play(a, true); o.cd = R(1.6, 2.6); at('warn', o.p); if (a === 'throwCar') { const c = new Prop(pick(['sedan', 'pickup', 'muscle']), 0, 0, { paint: pick([0x8d1420, 0x19345e, 0xb9bcc2]), ry: R(0, 6) }); c.state = 'boss'; o.car = c; c.o.visible = false; } } } }
  o.p.x += sin(o.yaw) * v * dt; o.p.z += cos(o.yaw) * v * dt; o.p.x = clamp(o.p.x, -12, 10); o.p.z = clamp(o.p.z, 139, 168); if (v && !A.film) for (const q of props) if (q.state === 'rest') { const x = q.p.x - o.p.x, z = q.p.z - o.p.z, l = hypot(x, z) || 1; if (l < 2.2 + q.r * .6) { q.state = 'flying'; q.by = ''; q.g = 14; q.t = 0; q.v.set(x / l * 6, 4.5, z / l * 6); q.w.set(R(-2, 2), R(-2, 2), R(-2, 2)); at('clang', q.p, { pitch: .7 }); } } o.y = A.film ? o.y : 0; b.root.position.set(o.p.x, o.y, o.p.z); b.root.rotation.y = o.yaw; b.lookY = 0; const hit = b.tick(dt, { v }); if (b.step) { b.step = 0; at('stomp', o.p, { vol: .7 }); G.shake = max(G.shake, .28); fx.puff(o.p.x, .2, o.p.z, 5, 1, [.1, .1, .12], .4, 2); }
  b.b.core.scale.setScalar(1 + sin(G.t * 9) * .08); b.show('plate', !(o.open > 0)); b.u.uGlow.value = o.open > 0 ? 9 : b.busy ? 7 : 4; if (o.car) { const q = o.car; if (b.at > .78 || hit) q.o.visible = true; b.at3('handR', v1, -.3, .2); q.p.copy(v1); q.o.rotation.x += dt * .4; }
  if (hit) {
    if (b.act === 'throwCar' && o.car) { const q = o.car; o.car = null; q.state = 'flying'; q.by = 'boss'; q.t = 0; v1.copy(me.p).setY(1).sub(q.p); const T = clamp(v1.length() / 15, .75, 1.35); q.v.set(v1.x / T, v1.y / T + .5 * 12 * T, v1.z / T); q.g = 12; q.w.set(R(-3, 3), R(-3, 3), R(-3, 3)); at('throw', o.p); G.catch = { q, t: 0 }; }
    if (b.act === 'smash') { b.at3('handR', v1).add(b.at3('handL', v2)).multiplyScalar(.5); v1.y = .2; G.shake = 1.2; at('slam', v1); fx.puff(v1.x, .3, v1.z, 16, 1.6, [.12, .12, .14], .6, 5); fx.sparks(v1.x, .3, v1.z, 40, COL.RD, 12); light(0xff4020, v1.x, 1.5, v1.z, 130, 30); o.ring = { x: v1.x, z: v1.z, r: 1, hit: false }; if (hypot(v1.x - me.p.x, v1.z - me.p.z) < 3.4) hurtMe(18, o.p); }
    if (b.act === 'sweep') { at('whoosh', o.p); G.shake = .7; if (d < 9.5) { hurtMe(16, o.p); me.v.set(dx / (d || 1) * 16, 0, dz / (d || 1) * 16); } for (const q of props.slice()) if (hypot(q.p.x - o.p.x, q.p.z - o.p.z) < 8 && q.state === 'rest') { q.state = 'flying'; q.by = ''; q.g = 14; q.t = 0; q.v.set(R(-6, 6), R(5, 9), R(-6, 6)); q.w.set(R(-4, 4), R(-4, 4), R(-4, 4)); } }
  }
  if (b.act === 'roar' && b.at > .5 && !o.rd) { o.rd = true; G.shake = 1; gfx.rush = .6; } if (b.act !== 'roar') o.rd = false;
  /* the shock wave runs along the ground; a leap clears it */
  if (o.ring) { const r = o.ring, w = r.r; r.r += dt * 15; if ((r.n = (r.n || 0) + dt) > .03) { r.n = 0; fx.ring(r.x, .12, r.z, r.r, COL.RD, .22); for (let i = 0; i < 7; i++) { const a = R(0, 6.28); fx.sparks(r.x + cos(a) * r.r, .15, r.z + sin(a) * r.r, 1, COL.RD, 4); } } const q = hypot(me.p.x - r.x, me.p.z - r.z); if (!r.hit && q > w - .3 && q < r.r + .3) { r.hit = true; if (!me.dash && me.inv <= 0) { hurtMe(15, r); me.v.set((me.p.x - r.x) / q * 9, 0, (me.p.z - r.z) / q * 9); } } if (r.r > 26) o.ring = null; }
}
function hitBoss(d, p, kind) {
  const o = A.boss; if (!o || o.dead || A.film || me.dead) return; o.bot.u.uFlash.value = o.open > 0 ? .16 : kind ? .3 : .04; if (o.open > 0) { o.hp = max([600, 300, 0][o.ph], o.hp - d * (kind === 'melee' ? 1.25 : 1)); fx.hit(o.center(v3), COL.RD, 1.3); if (o.hp <= 0) return finale(); if (o.hp <= [600, 300, 0][o.ph]) o.open = min(o.open, .5); }
  else if (kind === 'car' || kind === 'boom') { o.st += kind === 'car' ? 1 : .34; G.shake = 1; if (o.car) { o.car.remove(); o.car = null; } if (o.st >= o.need - .01) { o.open = 9; o.bot.play('tired', true); at('roar', o.p, { pitch: .7 }); at('clang', o.p); chunk(o.center(v3), v4.set(R(-4, 4), 6, R(-8, -3)), .75, .8, .14, 0x2a0d0c); tip(o.ph || o.told ? 'The core is open. Strike it!' : mouse('attack') + ': the core is open, strike it!', 5, true); o.told = true; G.slowT = .8; } else { o.bot.play('bossHurt', true); tip('It is shaking. One more!', 3); } }
  else { o.hp = max([600, 300, 0][o.ph] + 1, o.hp - d * .08); if (!o.hint) { o.hint = true; tip('Its armour holds. Throw something heavy at it.', 6); } }
}


function startZone(i) {
  G.zone = i; G.fight = true; Q.spare = Q.has('wind') || cfg.hard === 0; /* Story: one free return in every fight */ G.wave = 0; G.waveT = 0; me.hp = max(me.hp, 70); A.saveZone(i);
  if (i === 0) { goal('Destroy the scouts'); audio.music('fight'); say('Eyes in the sky. Let me say hello.'); wave([['drone', -4, 36], ['drone', 3, 38]]); tip(mouse('attack') + ': strike. Aim with the cursor, it helps you.', 8); }
  if (i === 1) { goal('Defeat the husks'); audio.music('fight'); say('Those were delivery robots. Now they belong to it.'); wave([['husk', -3, 64], ['husk', 2.5, 67]]); tip(mouse('force') + ': grab a car with your mind, then ' + mouse('attack').toLowerCase() + ' to throw it', 9); }
  if (i === 2) { goal('Clear the road'); audio.music('fight'); wave([['husk', -4, 106], ['husk', 0, 109], ['husk', 4, 107], ['drone', 0, 111]]); tip(mouse('dash') + ': leap to the cursor and slam the ground', 8); }
  if (i === 3) bossIntro(); }

const WAVES = [[() => wave([['drone', -5, 38], ['drone', 0, 40], ['drone', 5, 38]])], [() => { say('Left. Right. It moves when I think it.'); wave([['husk', -4, 70], ['husk', 0, 74], ['husk', 4, 70]]); }, () => { say('That one brought a wall of its own.'); wave([['husk', 0, 77, { scale: 1.3, hp: 80, shield: true }], ['husk', -5, 74], ['drone', 4, 78]]); }], [() => { say('More of them. Good.'); wave([['husk', -5, 110], ['husk', 5, 110], ['drone', 0, 113, { weave: true }], ['drone', 5, 114]]); }, () => wave([['husk', -3, 110, { scale: 1.45, hp: 120, shield: true }], ['husk', 3.5, 112, { scale: 1.3, hp: 90 }], ['drone', -4, 114, { weave: true }], ['drone', 4, 114]])]];

/* a wave of light runs down the freed street */
function freeStreet(i = G.zone) {
  G.fight = false; G.live = ZONES[i].gate + 3; audio.music('street'); sfx('crystal'); G.shake = .5; untip(); if (A.savedZone() < i + 1) A.saveZone(i + 1); if (i === 2) say('I can feel the big one. Around the corner.'); G.step = 'street'; goal(i === 2 ? 'Reach the filling station' : 'Walk down the street'); me.hp = min(100, me.hp + 40); sfx('heal');
}
function bossIntro() {
  G.fight = true; goal(''); audio.music('off'); const o = makeBoss(); o.p.set(0, 0, 158); o.yaw = PI; o.y = 70; const b = o.bot; b.base = null; me.v.set(0, 0, 0); let fell = false;
  me.p.set(0, 0, 138); me.h = me.yaw = 0;
  play([shot(2.6, V(-.95, 1.62, 135.5), V(-.8, 1.5, 135.9), V(.9, 2.6, 150), V(.3, 7.6, 158), 44, () => { sfx('warn'); say('Wait.'); }, null, { ease: 'inout', dof: .35, focus: 9, must: () => { me.p.set(0, 0, 138); } }),
    shot(2.2, V(6.8, .8, 142.5), V(6.3, .9, 143.4), V(-.6, 7.5, 158), V(-.6, 4.1, 158), 46, null, (t) => { o.y = max(0, 70 - t * t * 62); if (!fell && o.y <= 0) { fell = true; b.play('down', true); sfx('explodeBig'); sfx('stomp'); G.shake = 2.2; fx.boom(v1.set(0, .5, 158), 2.6); fx.puff(0, .5, 158, 30, 3, [.12, .11, .13], .7, 9); fx.ring(0, .15, 158, 20, COL.RD, .9); for (let i = 0; i < 16; i++) chunk(v1.set(R(-3, 3), .3, 158 + R(-3, 3)), v2.set(R(-9, 9), R(5, 12), R(-9, 9)), R(.3, .9), R(.2, .4), R(.3, .8), 0x33343a); } }),
    { hand: 1.6, ease: 'out', ...shot(4.4, V(-4.4, 1.5, 145.5), V(-3.2, 1.9, 147.6), V(3.4, 4.7, 158), V(3.0, 5.0, 158), 42, () => { o.y = 0; b.base = 'claw'; b.play('roar', true); after(.5, () => { sfx('roar'); G.shake = 1.6; gfx.rush = 1; }); card('THE WARDEN', 'It was a truck once. Then it stopped moving.', 3.4); }), must: () => { o.y = 0; b.base = 'claw'; } }],
  () => { o.y = 0; b.base = 'claw'; me.p.set(0, 0, 141); me.h = me.yaw = 0; A.snap(); $('#boss').classList.add('on'); audio.music('boss'); goal('Open its armour, then destroy the core'); say('I built this one from what you lost.', 4, 'still'); say('Okay. Big guy.'); o.cd = .6; o.last = 'smash'; });
}
function finale() {
  const o = A.boss, b = o.bot; o.dead = true; o.ring = null; clearWave(); me.queue = 0; me.pend = ''; me.dash = null; drop(); if (o.car) { o.car.remove(); o.car = null; } G.catch = null; o.p.set(0, 0, 154); o.yaw = PI; b.u.uHeat.value = 0; for (const q of props.slice()) if (abs(q.p.x) < 7.5 && q.p.z > 133 && q.p.z < 166) q.remove(); $('#boss').classList.remove('on'); goal(''); untip(); audio.music('off'); G.slowT = 1.2; b.base = 'tired'; b.play('tired', true); const y = o.yaw, f = V(sin(y), 0, cos(y)), side = V(f.z, 0, -f.x), c = () => o.center(V()), P = (a, u, s) => V(o.p.x, 0, o.p.z).addScaledVector(f, a).addScaledVector(side, s).setY(u); let won = false; const dotAt = (...q) => { Q.off = q; if (Q.dot?.on) { const s = sin(me.h), c2 = cos(me.h); Q.dot.p.set(me.p.x + c2 * q[0] + s * q[2], q[1], me.p.z - s * q[0] + c2 * q[2]); } }; /* where Dot is in each picture */
  me.p.copy(P(7.2, 0, 0)); me.yaw = me.h = atan2(-f.x, -f.z); const hero = me.bot, start = me.p.clone(), tmp = V();
  const free = () => { if (won) return; won = true; G.fight = false; /* it stands tall again, not in the fighting stance */ G.live = 420; hero.show('mkchest', 1); hero.show('mkforeL', 1); hero.show('mkforeR', 1); hero.air = 0; me.p.copy(start); hero.stop(); hero.base = null; hero.play('proud'); if (!b.dead) b.burst(V(-f.x, 0, -f.z), 9); Q.thaw(); audio.music('win'); };
  play([shot(2.8, P(10.6, 1.35, 1.5), P(9.9, 1.5, 1.25), P(1, 2.9, -.9), P(1, 3.2, -.8), 44, () => { dotAt(3, 2.6, -9); hush(); say('You picked the wrong street.'); hero.play('proud', true); }, null, { rack: [() => v4.set(start.x, 1.7, start.z), c, .7, .8] }),
    shot(1.5, P(5.6, .9, 7.8), P(5.0, 1.2, 6.9), P(4.2, 2.6, 0), P(3.4, 3.0, 0), 48, () => { hero.play('dash', true); sfx('dash'); }, (t) => { const k = clamp(t / .7, 0, 1); tmp.copy(start).lerp(P(3.1, 0, 0), k); me.p.x = tmp.x; me.p.z = tmp.z; hero.air = sin(k * PI * .5) * max(.5, c().y - 1.5); if (k >= 1 && hero.act === 'dash') { hero.play('punch1', true); } if (t > .86 && !o.rip) { o.rip = true; sfx('punchHeavy'); G.stop = .12; G.shake = 1.5; fx.boom(c(), 1.2, COL.CY); } if (t > 1.0 && Math.random() < .5) { const q = c(); fx.sparks(q.x, q.y, q.z, 8, COL.RD, 9); } }),
    shot(2.6, P(10.4, .85, -2.3), P(11.2, 1.0, -2.7), P(4, 2.3, .9), P(4.6, 2.0, .7), 44, () => { sfx('explodeBig'); sfx('shatter'); gfx.flash = 1.2; G.shake = 2.5; const q = c(); fx.boom(q, 3.2); fx.boom(q, 2, COL.CY); fx.ring(q.x, .2, q.z, 26, COL.CY, 1.2); shatter(q, 24, 2.2); free(); hero.base = null; for (let i = 1; i < 6; i++) after(i * .34, () => { v2.set(q.x + R(-2, 2), R(.8, 4), q.z + R(-1, 2.5)); fx.boom(v2, 1.9 - i * .15, i % 2 ? COL.OR : COL.RD); at('explode', v2, { vol: .6 }); }); }, () => {}, { ease: 'out', hand: 2, focus: () => v4.set(start.x, 1.5, start.z), look: { exposure: 1.3 } }),
    { ease: 'inout', dof: 0, ...shot(7.2, V(me.p.x - 1.1, 1.6, me.p.z - 3.6), V(me.p.x - 1.5, 3.5, me.p.z - 9), V(me.p.x + 1.2, 1.9, me.p.z + 10), V(me.p.x + 1.4, 5.2, me.p.z + 30), 50, () => { audio.music('win'); sfx('crystal'); Q.thaw(); dotAt(-2.6, 2.2, 2.4); hush(); say('There it is. Lights. Engines. Everything.'); say('Move.'); }, (t) => { sky.material.uniforms.uRift.value = max(0, 1 - t / 3); /* the black ship pulls back into the clouds */ if (ship) { const k = clamp((t - 1) / 6, 0, 1) ** 2; ship.position.set(34 + k * 60, 132 + k * 330, 330 + k * 200); } }), must: () => { sky.material.uniforms.uRift.value = 0; } },
    shot(7.2, P(2.7, .9, 1.9), P(4.9, 1.38, 1.05), P(7.2, 1.42, -.3), P(7.2, 1.46, .1), 38, () => { dotAt(1.15, 1.85, -.7); if (ship) ship.visible = false; sfx('upgrade'); hero.play('proud', true); hush(); say('You cannot leave me. I came with you.', 3, 'still'); say('I know. So watch.'); }, (t) => { if (t < 1.6) { hero.at3('chest', v1, .2, .2); if (Math.random() < .6) fx.sparks(v1.x, v1.y, v1.z, 3, COL.CY, 3); hero.u.uGlow.value = 4 + sin(t / 1.6 * PI) * 9; } else hero.u.uGlow.value = 5; }, { focus: () => v4.set(me.p.x, 1.6, me.p.z) }),
    /* Mars stands right above his head */
    shot(9.4, V(me.p.x - .95, 1.25, me.p.z - 2.7), V(me.p.x - .9, 1.35, me.p.z - 2.4), V(me.p.x + 3.4, 6.2, me.p.z + 16.1), V(me.p.x + 4.8, 7.5, me.p.z + 15.2), 46, () => { hero.u.uGlow.value = 5; me.yaw = me.h = 0; dotAt(-.3, 3.6, 5.2); hush(); say('There is a signal inside its core. A voice.'); say('It is mine. And it comes from Mars.'); hero.base = null; hero.play('proud'); }, null, { fov2: 36, xf: 1, hand: .6, rack: [() => v4.set(me.p.x, 1.6, me.p.z), 60, 4.6, 1.8] })],
  () => { free(); if (ship) ship.visible = false; sky.material.uniforms.uRift.value = 0; me.yaw = me.h = 0; cam.set(me.p.x - .9, 1.35, me.p.z - 2.4); A.camL.set(me.p.x + 4.8, 7.5, me.p.z + 15.2); camera.fov = 36; G.fight = false; hero.u.uGlow.value = 4; G.mode = 'end'; B.remove('play'); A.saveZone(-1); A.done(); const e = $('#card'); e.innerHTML = `<h2>CHAPTER ONE<br>COMPLETE</h2><p class="mm">Memories found: ${Q.mems.size} of 3</p><p>Next: a dark Texas highway, and something faster than light on its tail.</p><div><button data-e="next">Chapter two</button><button data-e="title">Main menu</button><button data-e="again">Play again</button></div>`; e.className = 'on end'; });
}

const shipBack = () => { if (ship) { ship.visible = true; ship.position.set(34, 132, 330); } };
const Q = makeQuest(A); A.freed = freeStreet;
return { Q, waves: WAVES, startZone, begin: signal, garage, breakDoor, bossTick, hitBoss, freed: freeStreet,
  /* drawn once while the page loads, so the last fight starts without a stop */
  warm() { const b = new Bot('boss', { scale: 4, glow: 4 }); return [b.root]; },
  /* before a run from the start: the street is frozen and the door is shut */
  reset() { shipBack(); door.visible = true; me.bot.show('mkchest', 0); me.bot.show('mkforeL', 0); me.bot.show('mkforeR', 0); sky.material.uniforms.uRift.value = 1; },
  /* restart while still in the garage: the garage again */
  again() { if (G.step !== 'door') return false; garage(); return true; },
  spawn: (i) => { door.visible = false; return { x: 0, z: i <= 0 ? 3 : ZONES[i - 1].gate + 2, h: 0, live: i <= 0 ? 14 : ZONES[i - 1].gate + 3, goal: i >= 3 ? 'Reach the filling station' : 'Walk down the street', music: 'street' }; },
  title: { x: 1.35, z: 30.2, yaw: 2.85, live: 14, on: shipBack, cam(t, c, l) { c.set(2.75 + sin(t) * .35, 1.35, 27.2 + cos(t) * .3); l.set(2.3, 2.25, 32); return 44; } } };
}
