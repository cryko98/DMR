/* Mind over Mars — chapter six, "One Small Move": the Moon.
   Part 0 first steps and leaps, 1 the rover, 2 shadow and light, 3 the hall and the heavy arm, 4 the Tide (boss and ending).
   This file: the order of things, screen, rules. Moving and fighting: ch6-leap.js, rover: ch6-rover.js, mirrors: ch6-sun.js,
   boss: ch6-tide.js, films: ch6-film.js, land and light: ch6-moon.js, buildings: world6.js. */
import * as THREE from 'three';
import { scene, gfx, kit, mat, noMirror } from './gfx.js';
import { shots } from './fx.js';
import { audio } from './audio.js';
import * as W from './world6.js';
import * as L from './ch6-moon.js';
import * as K from './ch6-kit.js';
import { makeLeap, armMesh, side } from './ch6-leap.js';
import { makeRover } from './ch6-rover.js';
import { makeSun } from './ch6-sun.js';
import { makeTide } from './ch6-tide.js';
import { makeFilms } from './ch6-film.js';
const { sin, cos, max, min, abs, hypot, atan2, PI } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), R = (a, b) => a + Math.random() * (b - a);
const v1 = V(), v2 = V(), $ = (s) => document.querySelector(s), B = document.body.classList, hgt = L.hgt, at3 = (x, z, h = 0) => V(x, hgt(x, z) + h, z);
export const info = { n: 6, name: 'six', title: 'One Small Move' };

export function makeStory(A) {
  const { G, me, M, fx, sfx, at, say, hush, goal, tip, untip, after, cfg, COL, mouse, camera, light } = A;
  const D = { part: 0, si: 0, step: null, t: 0, mark: null, ask: null, back: null, again: null, way: null, pads: null, masts: 0, arm: 0, mem: new Set(A.store.get('mems6', [])) };
  const Q = { mode: null, free: true, picking: false, targets: [], mems: D.mem, test: { F: {} }, has: (k) => k === 'leap', wall: () => 0, way: () => D.way && G.mode === 'play' ? D.way : null, link: () => false, start() {}, fresh() { D.mem.clear(); A.store.set('mems6', []); D.tRing = D.tWall = D.tPull = 0; D.back = null; }, mk() {}, spare: false };
  const C = { A, D, Q, W, L, K, hk: () => [.6, 1, 1.45][cfg.hard] };
  /* the old loader in the hall: two of its arms are like the one he will wear */
  { const g = new THREE.Group(), b = K.builder(), O = [.95, .42, .1], S = [.6, .62, .66], N = [.25, .26, .29], y = hgt(10, 508); for (const s of [-1, 1]) { b.box('dark', s * 1.25, .5, 0, .8, .95, 3.0, N); b.box('steel', s * 1.25, .5, 0, .9, .5, 2.5, S); b.tube('steel', s * 1.25, .5, 1.1, .46, .84, S, { rz: PI / 2, n: 18 }); b.tube('steel', s * 1.25, .5, -1.1, .46, .84, S, { rz: PI / 2, n: 18 }); } b.box('hull', 0, 1.35, .1, 2.2, .8, 2.1, O); b.box('hull', 0, 2.6, .35, 1.9, 1.8, 1.4, O); b.box('dark', 0, 2.75, -.42, 1.3, 1.1, .2, N); b.box('haz', 0, 1.85, -.45, 1.8, .2, .16, [.9, .66, .16]); b.tube('dark', 0, 3.75, .3, .34, .5, N, { n: 18, cap: 1 }); b.box('dark', 0, 4.15, .2, .8, .42, .5, N); b.glow(-.2, 4.17, -.07, .2, .12, .04, 0x6fe4ff); b.glow(.2, 4.17, -.07, .2, .12, .04, 0x6fe4ff); for (const s of [-1, 1]) { b.ball('steel', s * 1.25, 3.15, .2, .42, S, { n: 20, m: 12 }); b.bar('hull', V(s * 1.3, 3.1, .2), V(s * 1.75, 2.1, -.25), .2, O, 12); b.ball('steel', s * 1.75, 2.1, -.25, .27, S, { n: 16, m: 10 }); } b.end(g); g.position.set(10, y, 508); W.out.add(g); W.walls_.push({ x: 10, z: 508, hx: 1.9, hz: 1.7, h: y + 4.5, ry: 0 });
    const a1 = armMesh(), a2 = armMesh(), fly = armMesh(); for (const [a, s] of [[a1, 1], [a2, -1]]) { a.scale.setScalar(2.1); a.position.set(s * 1.75, 2.0, -.3); a.rotation.x = .5; g.add(a); } a1.scale.setScalar(1.25); fly.visible = false; W.out.add(fly); C.loader = { g, hand: V(11.75, y + 1.9, 507.6), fly, armOn(k) { a1.visible = k; } }; for (const a of [a1, a2, fly]) a.userData.glow.color.setRGB(.5, 2, 2.6); }

  const F = C.leap = makeLeap(C), X = C.rover = makeRover(C), S = C.sun = makeSun(C), T = C.tide = makeTide(C), films = C.films = makeFilms(C);

  /* ---------- damage while the engine's own rules sleep (rover) ---------- */
  C.hurt = (d, from) => { if (!Q.mode) return A.hurtMe(d, from); if (me.inv > 0 || A.film || me.dead || G.mode !== 'play') return; me.hp -= d * A.hardK(); me.regen = 4; me.inv = .6; gfx.hurt = 1; G.shake = max(G.shake, .7); sfx('hurt'); fx.sparks(me.p.x, me.p.y + 1.5, me.p.z, 14, COL.CY, 6); if (me.hp <= 0) { me.hp = 0; me.dead = true; G.slowT = 1; sfx('fail'); hush(); untip(); say('No. Not like this. Again.'); after(2.6, () => { sfx('boot', { vol: .6 }); A.toZone(story.spot(), true); }); } };

  /* ---------- clicks ---------- */
  const nearMast = () => { const m = W.masts[D.mi]; return m && hypot(m.p.x - X.p.x, m.p.z - X.p.z) < 17 ? m : null; };
  Q.input = (k) => { if (A.film || me.dead || G.mode !== 'play') return; M.armed = true; if (Q.mode === 'rover') { if (D.plug && nearMast()) { D.plugged = true; return; } if (k === 'attack') return X.fire(); if (k === 'dash') return X.hop(); if (D.plug) tip('Drive to the mast first', 1.6); else X.fire(); } };
  Q.label = () => Q.mode === 'rover' ? D.plug && nearMast() ? { attack: 'Plug it in', dash: 'Plug it in', force: 'Plug it in' } : { attack: 'Shoot', dash: 'Hop', force: 'Shoot' } : Q.mode === 'dish' ? { attack: '', dash: '', force: '' } : S.lamp ? { attack: 'Strike', dash: 'Leap', force: S.cd > 0 ? '...' : 'Flash' } : T.on && T.ph === 1 ? { attack: 'Shoot', dash: 'Leap', force: 'Raise mast' } : null;
  Q.view = (cs, cl) => Q.mode === 'dish' ? S.view(cs, cl) : X.view(cs, cl);
  Q.seek = () => { if (Q.mode !== 'rover' || A.film || me.dead) return null; let t = A.seek(Q.targets, .25 + .55 * cfg.aim); if (!t && cfg.aim > .3) { let bd = 46; for (const q of Q.targets) if (!q.dead && q.d < bd && A.onScreen(q.center(v1), v2)) { bd = q.d; t = q; } } return t; };

  /* ---------- mark on the screen ---------- */
  const mk = $('#mark'), mt = mk.querySelector('b'), ms = mk.querySelector('span'); Q.mk = () => { mk.style.opacity = 0; };
  const acts = ['attack', 'force'].map((k) => $(`#acts [data-a=${k}]`)); let bare = null; Q.hud = (w, h, on) => { const nb = Q.mode === 'dish'; if (nb !== bare) { bare = nb; for (const e of acts) e.classList.toggle('gone', nb); } const m = on ? D.mark : null, p = m && (typeof m.p === 'function' ? m.p() : m.p); if (!p) { mk.style.opacity = 0; return; } v1.copy(p); const vis = A.onScreen(v1, v2); let x = clamp(v2.x, -.86, .86), y = clamp(v2.y, -.6, .72); if (v2.z > 1) { x = -x; x = x < 0 ? -.86 : .86; y = clamp(-y, -.5, .5); } mk.style.transform = `translate(${(x * .5 + .5) * w}px,${min((-y * .5 + .5) * h, h - 128)}px)`; mk.style.opacity = 1; mk.classList.toggle('off', !vis); if (!vis) mk.style.setProperty('--a', atan2(-y, x) + 'rad'); if (mt.textContent !== m.t) mt.textContent = m.t; const d = hypot(p.x - me.p.x, p.z - me.p.z), s = m.far && d > 20 ? Math.round(d) + ' m' : ''; if (ms.textContent !== s) ms.textContent = s; };
  /* a ring of light on the ground: run or leap here */
  const padM = new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 2.4, 3.2), fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), pad = new THREE.Group(); { const c = new THREE.CylinderGeometry(1.7, 1.7, 1, 40, 1, true).translate(0, .5, 0), u = c.attributes.uv, a = new Float32Array(u.count * 3); for (let i = 0; i < u.count; i++) a.fill((1 - u.getY(i)) * .5, i * 3, i * 3 + 3); c.setAttribute('color', new THREE.BufferAttribute(a, 3)); const m2 = padM.clone(); m2.vertexColors = true; m2.color.setRGB(.3, 1.5, 2.1); pad.add(new THREE.Mesh(new THREE.TorusGeometry(1.7, .05, 8, 56).rotateX(PI / 2), padM), new THREE.Mesh(new THREE.TorusGeometry(1.25, .02, 6, 56).rotateX(PI / 2), padM), new THREE.Mesh(c, m2)); pad.visible = false; W.out.add(pad); noMirror.push(pad); }
  const padAt = (x, z, t, leap) => { D.ask = leap ? 'dash' : null; D.at = 0; pad.visible = true; pad.position.set(x, hgt(x, z) + .12, z); L.nrm(x, z, v1); pad.quaternion.setFromUnitVectors(V(0, 1, 0), v1); D.way = { p: pad.position, near: leap ? 6.5 : .3 }; D.pads = [pad.position.clone()]; D.mark = { p: pad.position.clone().add(V(0, 2.2, 0)), t }; }, padOff = () => { D.ask = null; D.at = 0; pad.visible = false; D.way = D.pads = D.mark = null; };
  const onPad = (r = 1.9) => { const p = pad.position; if (F.air || hypot(me.p.x - p.x, me.p.z - p.z) > r) return false; fx.ring(p.x, p.y + .1, p.z, 4, COL.CY, .6); sfx('node', { vol: .7, pitch: 1 + (D.pn = (D.pn || 0) + 1) % 5 * .12 }); padOff(); return true; };

  /* ---------- steps ---------- */
  const until = (f) => ({ tick: f }), did = (f) => ({ on: f, tick: () => true }), wait = (s) => ({ tick: () => D.t > s });
  const film = (f, o) => ({ film: true, ...o, on() { D.fd = false; hush(); untip(); A.drop(); padOff(); G.fight = false; me.queue = 0; f(() => { D.fd = true; A.regain(); A.snap(); }); }, tick: () => D.fd });
  const foes = () => A.alive().length, wave = (f, t, o = {}) => ({ save: true, ...o, on() { D.ct = ''; D.more = 0; D.wt = 0; padOff(); G.fight = true; A.music('fight'); f(); }, tick(dt) { const n = foes() + D.more, s = n ? `${t}: ${n} left` : 'All clear'; if (s !== D.ct) { D.ct = s; goal(s); } D.wt += dt; if (n) return false; if (!o.hold) G.fight = false; return D.wt > 1 && (D.cl = (D.cl || 0) + dt) > .9 ? (D.cl = 0, true) : false; } });
  /* enemies come out of the ground around a place. later: seconds until they come */
  const come = (L0, later = 0) => { const f = () => C.wave(L0.map(([k, x, z, o]) => { const p = V(x, 0, z); W.solid(p, .7); return [k, p.x, p.z, { y: hgt(p.x, p.z), ...o }]; })); if (!later) return f(); D.more += L0.length; after(later, () => { D.more -= L0.length; f(); }); };
  const H = (x, z, o) => ['husk', x, z, o], N = (x, z, o) => ['drone', x, z, o], lim = (a, b, c, d) => { W.mode.lim = [a, b, c, d]; }, big = (x, z) => H(x, z, { scale: 1.55, hp: [110, 110, 85][cfg.hard] }), hard = (n) => cfg.hard >= n, rock = (...Q0) => { for (const [x, z] of Q0) W.boulder(x, z, R(.85, 1)); };
  const rover = () => { Q.mode = 'rover'; X.ride(true); X.show(true); W.mode.lim = [-112, 112, 150, 372]; };
  /* drive to mast i; burrs come on the way */
  const toMast = (i, n, line) => [{ save: true, on() { rover(); const m = W.masts[i].p; D.mi = i; D.plug = true; D.plugged = false; D.bn = typeof n === 'function' ? n() : n; D.bt = i ? 5 : 9; X.stop = 11; D.way = m; D.mark = { p: V(m.x, m.y + 8, m.z), t: 'Mast ' + (i + 1), far: 1 }; goal(`Bring power to the masts: ${3 - i} left`); A.music(i ? 'fight' : 'space'); if (line) say(line); if (!i) tip('The cursor steers. ' + mouse('dash') + ': hop.', 7); }, tick(dt) { const near = nearMast(); if (near && !D.pt) { D.pt = 1; tip(mouse('force') + ': send the power cell over', 6, true); } if (!near) D.pt = 0; if (D.bn > 0 && !near && X.v > 4 && (D.bt -= dt) < 0) { D.bn--; D.bt = [9, 7, 5][cfg.hard]; const s = D.bn % 2 ? 1 : -1, a = X.h + s * R(.5, .9), x = clamp(X.p.x + sin(a) * 44, -108, 108), z = clamp(X.p.z + cos(a) * 44, 168, 345); X.burr(x, z); if (!D.tBurr) { D.tBurr = 1; say('Something is rolling after me.', 2); tip(mouse('attack') + ': shoot it', 5); } } if (D.plugged && near || near && X.v < .6 && D.t > 9 && (D.pw = (D.pw || 0) + dt) > 7) { D.plug = false; D.pw = 0; X.clear(); return true; } return false; } },
    film((d) => films.mast(i, d))];
  const dish = (i, line) => ({ save: true, on() { C.clearWay?.(); padOff(); S.aim(i); A.music('space'); if (line) say(line); }, tick: () => { if (S.justDone !== i) return false; S.justDone = -1; Q.mode = null; A.snap(); A.regain(); return true; } });
  /* walk to a mirror along the light */
  const toMirror = (i, t) => ({ on() { const m = W.mirrors[i]; A.music('space'); D.way = { p: V(m.p.x, m.p.y, m.p.z - 2.6), near: 2.2 }; D.mark = { p: V(m.p.x, m.p.y + 7.4, m.p.z), t }; goal('Go to the mirror'); }, tick: () => hypot(me.p.x - W.mirrors[i].p.x, me.p.z - W.mirrors[i].p.z) < 5.4 && !F.air });
  const walkTo = (x, z, t, g, r = 2) => ({ on() { D.way = { p: at3(x, z), near: .4 }; D.mark = { p: at3(x, z, 2.4), t }; if (g) goal(g); }, tick: () => hypot(me.p.x - x, me.p.z - z) < r && !F.air });
  const Z0 = L.rilleZ(0), crLim = (z) => lim(-32, 52, 358, z), C0 = L.CRATER;
  const FLOW = [
    [ /* 0: first steps */
      film((d) => films.open(d)),
      { save: true, on() { lim(-36, 26, -18, Z0 - 9); A.music('space'); goal('Run to the light'); padAt(-8, 4, 'Run'); tip('Move the cursor. He runs where you point.', 7); }, tick: () => onPad() },
      { on() { goal('Leap to the light'); D.ask = 'dash'; padAt(-3, 18, 'Leap', 1); tip(mouse('dash') + ': leap. Up here it takes you far.', 9); say('I weigh as much as a small dog.', 2.2); }, tick: () => onPad() },
      { on() { padAt(5, 33, 'Leap', 1); say('This I could get used to.', 1.9); }, tick: () => onPad() },
      wave(() => { lim(-26, 26, 16, Z0 - 9); come([H(-3, 44), H(4, 46), H(9, 42)]); rock([0, 30], [-8, 36]); if (hard(1)) come([H(0, 47)], 4); say('So somebody is home after all.', 2); tip(mouse('attack') + ': three strikes. The third one sends them flying.', 7); }, 'Clear the plain'),
      { save: true, on() { lim(-30, 30, -18, 112); goal('Leap over the canyon'); padAt(0, L.rilleZ(0) + 10.2, 'Leap', 1); D.ask = 'dash'; A.music('space'); say('That is a big hole.', 1.6); tip(mouse('dash') + ': leap over', 7); }, tick: () => onPad(2.6) || side(me.p.x, me.p.z) > 0 && !F.air && (padOff(), true) },
      wave(() => { lim(-20, 20, Z0 + 9, 112); come([H(-5, 92), H(5, 93, { shield: true })]); rock([-7, 84], [7, 83], [0, 88]); come([N(-6, 100), N(6, 101)], 3.5); if (hard(1)) come([H(0, 96)], 8); if (hard(2)) come([H(-8, 90)], 14); say('Long way down. Nice to know.', 2); tip(mouse('force') + ': lift a boulder. It weighs nothing.', 6); }, 'Clear the edge'),
      { ...walkTo(0, 124, 'Outpost', 'Go to the outpost', 4), save: true, on() { lim(-20, 20, Z0 + 9, 130); A.music('space'); walkTo(0, 124, 'Outpost', 'Go to the outpost').on(); } },
      film((d) => films.base(d)),
      wave(() => { lim(-20, 20, 118, 164); come([H(-6, 142), H(6, 144), H(0, 148)]); rock([-5, 133], [6, 131], [-3, 152], [8, 150]); D.more = 0; come([big(0, 152)], 5); come([N(-8, 150), N(8, 150)], 8); if (hard(1)) come([H(-8, 146), H(8, 146)], 9); if (hard(2)) come([big(4, 154)], 12); say('The tenants.', 1.5); }, 'Clear the outpost'),
      did(() => say('Quiet again. I like it better with the lights on.', 2.6)), wait(1.4),
    ],
    [ /* 1: the rover */
      film((d) => films.rover(d)),
      ...toMast(0, 2, 'Hold on, Dot.'), ...toMast(1, () => cfg.hard ? 5 : 4, 'Next one is behind those hills.'), ...toMast(2, () => cfg.hard ? 6 : 5),
      { save: true, on() { rover(); D.plug = false; D.mi = -1; X.stop = 9; const p = at3(6, 364); D.way = p; D.mark = { p: at3(6, 364, 5), t: 'Black crater', far: 1 }; goal('Drive to the black crater'); A.music('space'); say('All three point at the same place.', 2.2); }, tick: () => hypot(X.p.x - 6, X.p.z - 364) < 14 },
    ],
    [ /* 2: shadow and light */
      film((d) => films.crater(d)),
      wave(() => { Q.mode = null; crLim(372); come([H(6, 371), H(14, 371)]); if (hard(1)) come([H(10, 373)], 3); tip('Dot lights where you point. In the light they are weak.', 7); say('Stay in the light.', 1.6); }, 'Clear the edge'),
      toMirror(0, 'Mirror'), dish(0, 'An old sun mirror. Let us wake it.'),
      wave(() => { crLim(409); come([H(-8, 391), H(6, 393), H(0, 397)]); if (hard(1)) come([H(8, 398)], 5); say('Down into the dark, then.', 2); tip(mouse('force') + ': a flash. It stuns them.', 6, true); D.way = null; }, 'Break them in the light'),
      { ...toMirror(1, 'Mirror'), save: true }, dish(1, 'And one further.'),
      wave(() => { crLim(439); const x = 8, z = 419; come([H(x - 6, z), H(x + 5, z + 4), H(x + 8, z - 5)]); come([big(x + 4, z + 9)], 5); if (hard(1)) come([H(x - 5, z + 8), H(x + 12, z + 6)], 8); if (hard(2)) come([H(x, z + 10, { shield: true })], 17); say('They do not like company with a lamp.', 2.1); }, 'Break them in the light'),
      { ...toMirror(2, 'Mirror'), save: true }, dish(2, 'Last one. Aim for the gate.'),
      film((d) => films.gate(d)),
      { ...walkTo(10, 481, 'Gate', 'Follow the light to the gate', 4), save: true, on() { crLim(482); const p = at3(10, 481); D.way = { p, near: .4 }; D.mark = { p: at3(10, 481, 3), t: 'Gate' }; goal('Follow the light to the gate'); A.music('space'); } },
    ],
    [ /* 3: the hall */
      film((d) => films.hall(d)),
      wave(() => { lim(2.5, 17.5, 484.5, 503); come([H(6, 496), H(14, 497), H(10, 499, { shield: true })]); if (hard(1)) come([H(15, 490)], 8); if (hard(2)) come([H(5, 490)], 10); say('Shop is closed.', 1.5); }, 'Clear the hall'),
      wave(() => { lim(2.5, 17.5, 484.5, 503); come([big(10, 498), H(5, 493)]); come([H(15, 493)], 8); come([H(10, 488)], hard(2) ? 14 : 10); }, 'Clear the hall'),
      { ...walkTo(10, 502.6, 'Old loader', 'Look at the old loader', 2.6), save: true, on() { lim(2.5, 17.5, 484.5, 504); A.music('space'); D.way = { p: at3(10, 502.6), near: .4 }; D.mark = { p: at3(10, 506, 5), t: 'Old loader' }; goal('Look at the old loader'); } },
      film((d) => { D.mem.add(0); A.store.set('mems6', [...D.mem]); films.arm(d); }),
      wave(() => { D.arm = 1; F.setArm(1); lim(2.5, 17.5, 484.5, 504); come([H(5, 496), H(15, 496), H(7, 490), H(13, 490), H(10, 487)]); if (hard(1)) come([H(6, 493, { shield: true }), H(14, 493)], 6); D.wv0 = G.leaps || 0; say('Let me try that.', 1.5); tip(mouse('dash') + ': leap. You land with a shock wave.', 8, true); }, 'Try the heavy arm'),
      { save: true, on() { lim(2.5, 17.5, 484.5, 516); A.music('space'); goal('Leap at the doors. The arm opens them'); D.way = { p: at3(5.5, 512.5), near: 1 }; D.pads = [at3(10, 513)]; D.mark = { p: at3(10, 515.4, 3), t: 'Doors' }; D.smash = 0; D.ask = 'dash'; say('The way out is stuck.', 1.6); tip(mouse('dash') + ': leap at the doors', 7); }, tick(dt) { if (!D.smash) return false; D.pads = null; W.openHall(min(1, W.hallDoor.k + dt * .7)); return W.hallDoor.k >= 1; } },
      { save: true, on() { W.openHall(1); lim(-4, 24, 484.5, 566); D.way = { p: at3(10, 562), near: .4 }; D.mark = { p: at3(10, 562, 3), t: 'The signal' }; goal('Find out who answered'); say('The signal is right ahead.', 2); }, tick: () => me.p.z > 556 && !F.air },
    ],
    [ /* 4: the Tide */
      film((d) => films.tide(d)),
      { save: true, on() { T.fight(0); rock([5, 594]); say('Big. Good. Hard to miss.', 2); tip(mouse('force') + ': lift a boulder. ' + mouse('attack') + ': throw it.', 7); }, tick: () => T.plates <= 0 && !(T.hurtT > .2) },
      { save: true, on() { A.drop(); T.stopAtk(); T.fight(1); say('It wears the dark. Those are lamps.', 2.3); tip('Leap to a light mast. ' + mouse('force') + ': raise it.', 7); }, tick: () => T.done1() && !(T.hurtT > .2) },
      film((d) => films.heart(d)),
      { save: true, on() { T.fight(2); tip(mouse('dash') + ': leap at the heart', 7, true); }, tick: () => T.over },
      film((d) => films.last(d)), film((d) => films.ending(d)), did(() => theEnd()), until(() => false),
    ],
  ];
  C.onWave = (p) => { if (D.part === 3 && p.z > 507 && !D.smash && D.step?.tick && W.mode.lim?.[3] === 516) { D.smash = 1; at('explodeBig', p); sfx('clang', { pitch: .5 }); G.shake = 1.2; A.shatter(V(10, 3, 516), 14, 1.6); say('Knock knock.', 1.5); } }; C.onJump = (s) => { if (s > 1.9 && !(D.sj > G.t)) { D.sj = G.t + 14; say(['Still up here.', 'That was a long one.', 'Dot? Still with me?'][(D.jl = (D.jl || 0) + 1) % 3], 1.7); } };
  const START = [[W.SHIP.x + sin(W.HATCH) * 7.9 + 3, W.SHIP.z + cos(W.HATCH) * 7.9 + 4.5, .9], [0, 160, 0], [8.5, 364.5, .1], [10, 487, 0], [10, 574, 0]];

  /* death goes back to the last quiet moment */
  const snap = (i) => { D.back = { part: D.part, si: i, p: me.p.clone(), h: me.h, lim: W.mode.lim, arm: F.arm, masts: D.masts, sun: S.done.filter(Boolean).length, lamp: S.lamp ? 1 : 0, hall: W.hallDoor.k > .5 ? 1 : 0, rx: X.p.clone(), rh: X.h, mode: Q.mode }; };
  C.stepTo = (i) => { const LL = FLOW[D.part]; D.si = i; D.t = 0; D.step = LL[i] || null; const s = D.step; if (s?.save || LL[i - 1]?.film) snap(i); s?.on?.(); };
  function flow(dt) { if (!D.step || me.dead || G.mode !== 'play') return; if (A.film && !D.fd) return; D.t += dt; const s = D.step; /* somebody waits: say again how to leap */ if (D.ask === 'dash' && D.pads && !F.air && (D.at = (D.at || 0) + dt) > 11) { D.at = 0; tip(mouse('dash') + ': leap', 5); } if (!s.tick || s.tick(dt)) { if (D.step !== s) return; if (!s.film || !/./.test('')) { D.way = D.mark = null; } if (FLOW[D.part][D.si + 1]) C.stepTo(D.si + 1); else part(D.part + 1); } }
  function part(i) { D.part = i; A.saveZone(i); me.hp = max(me.hp, 70); setup(i, false); C.stepTo(0); }
  /* what the world looks like at the start of a part */
  function setup(i, all) {
    G.zone = i; Q.mode = null; W.mode.lim = null; D.ask = null; if (!all) { if (i !== 1) { X.ride(false); X.clear(); } if (i > 2) S.on(0); C.dotOn(); if (i === 4) { W.openHall(1); } return; }
    D.masts = i > 1 ? 3 : 0; W.masts.forEach((m, k) => { W.setMast(m, k < D.masts ? 1 : 0); K.setIce('mast' + k, k < D.masts ? 0 : 1, true); }); S.reset(i > 2 ? 3 : 0); S.on(0); W.openHall(i > 3 ? 1 : 0); W.hallLamps.forEach((l) => { l.i = i > 2 ? l.to : 0; }); F.setArm(i > 3 ? 1 : 0); C.loader.armOn(i < 4); T.clear(); X.ride(false); X.clear(); X.show(true); if (i < 2) X.put(0, 160, 0); else X.put(2, 360, .2); X.setCells(i < 2 ? 3 : 0); C.dotOn();
  }
  function restore(b) { D.masts = b.masts; W.masts.forEach((m, k) => { W.setMast(m, k < b.masts ? 1 : 0); K.setIce('mast' + k, k < b.masts ? 0 : 1, true); }); S.reset(b.sun); F.setArm(b.arm); C.loader.armOn(!b.arm); W.openHall(b.hall); if (b.part > 2) W.hallLamps.forEach((l) => { l.i = l.to; }); X.setCells(b.part < 2 ? 3 - b.masts : 0); X.put(b.rx.x, b.rx.z, b.rh); if (b.part > 1) S.on(b.lamp); if (b.part === 4) { const ph = b.si < 2 ? 0 : b.si < 3 ? 1 : 2; T.show(true, ph); T.up = T.upTo = 1; K.sea.k.value = 1; } me.p.set(b.p.x, hgt(b.p.x, b.p.z), b.p.z); me.h = me.yaw = b.h; W.mode.lim = b.lim; if (b.mode === 'rover') me.p.copy(X.p); F.snap(); }
  function theEnd() { G.fight = false; G.mode = 'end'; B.remove('play'); A.saveZone(-1); A.done(); A.music('title'); hush(); untip(); D.step = null; quiet(); const e = $('#card'); e.innerHTML = `<h2>CHAPTER SIX<br>COMPLETE</h2><p class="mm">Creatures broken: ${G.kills}</p><p>Next: Mars. Somebody there knows my name.</p><div><button data-e="next">Next chapter</button><button data-e="title">Main menu</button><button data-e="again">Play again</button></div>`; e.className = 'on end'; }
  const quiet = () => { for (const k of ['breath', 'jets', 'beam', 'hum', 'hover', 'rumble', 'engine', 'servo']) A.loop(k, 0); };

  /* ---------- what the engine asks for ---------- */
  Q.reset = () => { $('#card').className = ''; D.step = null; D.mark = D.way = D.pads = null; D.ask = null; D.more = 0; D.cl = 0; D.plug = false; D.smash = 0; D.gap = null; Q.mode = null; Q.spare = cfg.hard === 0; G.fight = false; padOff(); films.clear(); F.clear(); X.clear(); X.film = null; X.ride(false); S.reset(0); S.on(0); T.clear(); if (A.boss) A.boss = null; for (const q of W.props.slice()) q.remove(); Q.targets.length = 0; for (const s of shots) s.gone = true; L.noPrints(); camera.up.set(0, 1, 0); me.bot.u.uDis.value = 0; audio.muffle(0); quiet(); W.mode.lim = null; W.mode.air = null; };
  /* the giant is tall: the view looks up a little while it stands */ let lift = 0, liftN = 0; const camUp = (cs, cl, dt) => { const w = T.on && A.boss && !A.boss.dead ? 2 : 0; lift += (w - lift) * min(1, dt * 2.5); if (lift > .01) A.camL.y += liftN = lift; };
  Q.tick = (dt) => { A.camL.y -= liftN; liftN = 0;
    const p = W.mode.inn === 2 ? v1.set(0, 0, 0) : me.p; L.moonTick(dt, p, A.cam); W.near(A.cam); K.iceTick(dt); if (pad.visible) { padM.color.setRGB(.5, 2.4, 3.2).multiplyScalar(.8 + .3 * sin(G.t * 4)); pad.children[2].scale.y = 1.3 + .3 * sin(G.t * 2.2); pad.children[1].rotation.y += dt; }
    F.tick(dt); if (G.mode === 'title') return; audio.muffle(G.zv ? 0 : A.film && D.part === 0 && D.si === 0 ? .6 : .38); A.loop('breath', G.zv || me.dead || G.mode !== 'play' ? 0 : .55);
    X.tick(dt); S.tick(dt); T.tick(dt); flow(dt); for (const q of W.props) if (q.state === 'rest') { q.p.y = hgt(q.p.x, q.p.z); }
    if (Q.mode === 'rover') me.hot = 0;
  };
  Q.test.step = () => [D.part, D.si]; Q.test.C = C; Q.test.FLOW = FLOW; Q.test.always = true; Q.test.mark = () => $('#obj span').textContent; Object.defineProperty(Q.test, 'cp', { get: () => D.part });
  const warmH = [];
  const story = { Q, D, C, waves: [[], [], [], [], []], startZone() {}, freed() {}, holds: () => true, bounds: () => [-1e6, 1e6], camera: camUp, rise: (dt) => X.on ? me.p.y : F.rise(dt), dash: () => F.leap(), force: () => T.on ? T.force() : S.force(), bossTick() {}, hitBoss: (d, p, k) => T.hit(d, p, k), tick() {}, spot: () => { if (D.back && D.back.part === D.part) D.again = D.back; return D.part; }, again: () => false, garage() {},
    begin() { D.back = null; A.startPlay(); Q.fresh(); A.toZone(0, true); }, reset() { Q.reset(); },
    spawn: (i) => { i = clamp(i, 0, 4); const q = START[i]; return { x: q[0], y: hgt(q[0], q[1]), z: q[1], h: q[2], live: 1e5, goal: '', music: 'space', then() { G.step = 'quest'; D.part = i; setup(i, true); F.snap(); C.dotSnap(); const b = D.again; D.again = null; if (b && b.part === i) { restore(b); C.dotSnap(); C.stepTo(b.si); } else C.stepTo(0); A.snap(); } }; },
    test: Q.test,
    warm: () => { F.dress(); const g = new THREE.Mesh(kit.garage, mat({ glow: 2.4 })), q = W.boulder(0, 0), b = new THREE.Mesh(X.bg, K.crystalM); q.remove(); const r = new THREE.Mesh(kit.rock, q.m), a = armMesh(); warmH.push(g, r, b, a); T.sea.visible = true; for (const o of S.rays) o.visible = true; return [g, r, b, a]; },
    title: { x: 5.4, y: hgt(5.4, 10.6), z: 10.6, yaw: -2.5, live: 1e5, on() { for (const q of warmH.splice(0)) q.removeFromParent(); Q.reset(); setup(0, true); F.snap(); W.place(0); me.p.y = hgt(5.4, 10.6); gfx.key = { yaw: 42, pitch: 24, k: .9, c: [1, .95, .88], fill: .35, fc: [.5, .65, 1], rim: 1.2 }; if (C.dot) C.dot.film = (q) => { q.p.set(6.5, me.p.y + 1.95 + sin(q.t) * .1, 10.9); q.b.root.rotation.set(0, PI - .4, 0); }; }, cam(t, c, l) { const a = t * .7, y = hgt(5.4, 10.6); c.set(4.0 + sin(a) * .4, y + 1.3 + sin(a * .6) * .12, 6.2); l.set(9.3 + sin(a) * .2, y + 2.2, 14.7); return 50; } } };
  return story;
}
