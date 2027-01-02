/* Mind over Mars — chapter two, "Night Road": two bodies, one mind. Zach drives a car with a thought while his robot rides on its roof.
   Part 0 learn to drive, part 1 the hounds, part 2 the frozen convoy, part 3 the Hauler, then the factory at the end of the trail.
   This file: the rules of the road, steering, weapons, screen, parts 0 and 1. Convoy, boss and the end: ch2-late.js. Films: ch2-film.js */
import * as THREE from 'three';
import { scene, gfx, U, lamps, touch, kit, hemi, moon, mat } from './gfx.js';
import { wind, shots } from './fx.js';
import { road, roadTick, setRoad, bendX, uGap, uBend, room, strike, bend, mood } from './world2.js';
import { Car, Wreck, wrecks, Ice, ices, Hound, hounds, Wall, bits, bitsTick, initBits, clearBits, coreMesh, shineK, plant, soleOf } from './ch2-kit.js';
import { makeFilms } from './ch2-film.js';
import { makeLate } from './ch2-late.js';
const { sin, cos, max, min, abs, hypot, atan2, exp, PI } = Math, clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, damp = THREE.MathUtils.damp, R = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.random() * a.length | 0];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), v1 = V(), v2 = V(), v3 = V(), $ = (s) => document.querySelector(s), B = document.body.classList;
export const info = { n: 2, name: 'two', title: 'Night Road' };
export const LANE = [5.55, 1.85, -1.85, -5.55];

export function makeStory(A) {
  const { G, me, M, fx, sfx, at, say, hush, goal, tip, untip, after, cfg, COL, mouse, camera, light } = A;
  const car = new Car(), wall = new Wall(), bitsM = initBits(), HK = () => [.42, .85, 1.25][cfg.hard];
  const D = { part: 0, view: 'drive', armed: false, to: 0, held: null, boost: 0, v: 0, cruise: 32, gap: 95, flow: null, fi: 0, rows: [], path: [], orbs: [], t: 0, film: null, got: 0, strikeT: 0, burst: 0, mark: null, dying: 0, calm: 0, mems: new Set(A.store.get('mems2', [])), air: null, hint: {}, saveV: 0 };
  const Q = { mode: null, free: true, picking: false, targets: [], mems: D.mems, test: { F: {} }, has: () => false, wall: () => 0, way: () => null, link: () => false, start() {}, fresh() {}, mk() {} };
  const C = { A, D, Q, car, wall, HK, LANE };

  /* ---------- lights that travel with me ---------- */
  const keyL = { x: 2.2, y: 5.2, z: -3.5, c: 0xbfd4ff, i: 26, r: 13, always: true, pin: true, dry: true }, redL = { x: 0, y: 4, z: -14, c: 0xff2a14, i: 0, r: 34, always: true, pin: undefined };
  lamps.push(keyL, redL);

  /* ---------- a small style of its own: how close the wall is ---------- */
  const css = document.createElement('style'); css.textContent = `#acts button[data-a=go]{display:none}@media(min-width:1180px) and (min-height:521px){body.play:not(.cine):not(.signal) #say{left:calc(50vw - 61px)!important;max-width:min(720px,calc(100vw - 768px))!important}}@media(max-height:520px){body.play:not(.cine) #say{bottom:126px!important;max-width:62vw!important}#tip.hot{font-size:18px!important}}#c2w{position:absolute;left:max(28px,env(safe-area-inset-left));bottom:82px;width:min(250px,24vw);opacity:0;transition:opacity .4s}#c2w.on{opacity:1}#c2w div{height:9px;margin-top:6px;background:rgba(255,255,255,.13);transform:skewX(-24deg);overflow:hidden;position:relative}#c2w i{position:absolute;inset:0;background:linear-gradient(90deg,#ff4a34,#ffb27a);transform-origin:0 50%;box-shadow:0 0 14px #ff4a34}#c2w.low small{color:#ff8a78;opacity:1}@media (max-height:520px){#c2w{bottom:68px}}`; document.head.append(css);
  const gE = document.createElement('div'); gE.id = 'c2w'; gE.innerHTML = '<small>THE WALL</small><div><i></i></div>'; $('#hud').append(gE); const gI = gE.querySelector('i'), gS = gE.querySelector('small');

  /* ---------- the trail of the signal: blue sparks that always show a free way ---------- */
  const trailM = bend(new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 2.6, 3.4), fog: false })), TN = 70, trail = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.15, 0), trailM, TN); trail.frustumCulled = false; trail.count = 0; scene.add(trail); const O = new THREE.Object3D(), T = [];
  function trailTick(dt) {
    let n = 0; for (let i = T.length - 1; i >= 0; i--) { const q = T[i]; q.z -= road.v * dt; if (q.z < -12) { T.splice(i, 1); continue; } if (!A.film && D.view === 'drive' && abs(q.z) < 2.6 && abs(q.x - car.x) < 1.9 && car.y < 1.5) { T.splice(i, 1); D.got++; D.chain = (D.chain || 0) + 1; D.chainT = 1.2; me.hp = min(100, me.hp + 1.2); me.dashCd = max(0, me.dashCd - .18); sfx('node', { vol: .32, pitch: 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][D.chain % 8] / 12) }); fx.glow(q.x, .9, .6, .7, COL.CY, .16); fx.sparks(q.x, .9, .5, 4, COL.CY, 4); continue; } }
    for (const q of T) { if (q.z > 190 || n >= TN || A.film && q.z < 14 && q.z > -14) continue; O.position.set(q.x, .85 + sin(G.t * 3 + q.z * .1) * .08, q.z); O.rotation.set(0, G.t * 2 + q.z * .2, 0); O.scale.setScalar(1 + clamp(q.z / 90, 0, 1.2)); O.updateMatrix(); trail.setMatrixAt(n++, O.matrix); } trail.count = n; trail.instanceMatrix.needsUpdate = true; if ((D.chainT = (D.chainT || 0) - dt) < 0) D.chain = 0;
  }

  /* ---------- memories on the road ---------- */
  const orb = new THREE.Group(), om = (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), fog: false }); orb.add(new THREE.Mesh(new THREE.OctahedronGeometry(.34, 0), om([1.3, 3, 4])), new THREE.Mesh(new THREE.TorusGeometry(.75, .025, 6, 44), om([.5, 1.8, 2.8]))); orb.visible = false; scene.add(orb);
  function memory(i, s, x) { if (D.mems.has(i)) return; D.orb = { i, x, z: s - road.S }; }
  function orbTick(dt) { const o = D.orb; orb.visible = !!o && !G.zv; if (!o) return; o.z -= road.v * dt; orb.position.set(o.x + bendX(o.z), 1.5 + sin(G.t * 2) * .1, o.z); orb.children[0].rotation.y += dt * 1.6; orb.children[1].rotation.x += dt; orb.children[1].rotation.y += dt * .8; orb.scale.setScalar(1 + clamp(o.z / 90, 0, .8)); if (o.z < -10) { D.orb = null; return; } if (!A.film && abs(o.z) < 3 && abs(o.x - car.x) < 2.1) { D.orb = null; D.mems.add(o.i); A.store.set('mems2', [...D.mems]); sfx('heal'); films.memory(o.i); } }

  /* ---------- clearing ---------- */
  function clearRoad(far) { for (const w of wrecks.slice()) if (!far || w.p.z > far) w.remove(); for (const w of ices.slice()) if (!far || w.p.z > far) w.remove(); if (!far) { T.length = 0; D.rows.length = 0; } D.orb = null; }
  function clearAll() { clearRoad(); for (const h of hounds.slice()) h.free(); for (const q of Q.targets.slice()) q.drop?.(); for (const f of (D.fly || []).slice()) f.free(); D.fly = []; Q.targets.length = 0; D.sw = null; clearBits(); D.held = null; D.orb = null; D.air = null; D.mark = null; uGap.value.set(1e5, 1e5); if (D.bridge) { D.bridge.g.visible = false; D.bridge.on = false; } late.clear(); for (const s of shots) s.gone = true; $('#boss').classList.remove('on'); }

  /* ---------- rows: what stands on the road, laid out far ahead ----------
     a row: { s: distance, w: lanes with wrecks, i: lanes with crystal, h: [lane, height] hanging cars, gap: free lane } */
  const spaceK = () => [1.45, 1.1, .92][cfg.hard];
  function lay(list, s0 = road.S + 175) { let s = s0; let px = null; for (const r of list) { const q = { ...r, s }; D.rows.push(q); const gx = LANE[r.gap ?? 1]; if (px != null) { const d = s - q.d0; } const from = px ?? gx, a = s - (r.d ?? 52) * spaceK(); for (let z = a + 6; z < s + 4; z += 9) { const k = clamp((z - a) / (s - a - 8), 0, 1); D.path.push([z, lerp(from, gx, k * k * (3 - 2 * k))]); } px = gx; s += (r.d ?? 52) * spaceK(); } return s; }
  function rowTick() {
    for (const p of D.path.splice(0)) T.push({ x: p[1], z: p[0] - road.S });
    while (D.rows.length && D.rows[0].s - road.S < 210) { const r = D.rows.shift(), z = r.s - road.S; for (const l of r.w || []) new Wreck(LANE[l] + R(-.25, .25), z + R(-2, 2), { vz: r.vz || 0 }); for (const l of r.i || []) new Ice(LANE[l], z, { grow: true }); for (const [l, h] of r.h || []) new Wreck(LANE[l] + R(-.6, .6), z + R(-6, 6), { y: h }); r.on?.(z); }
  }
  /* a flowing set of rows with one free lane that wanders */
  function traffic(n, o = {}) { let g = o.from ?? 1; const L = []; for (let i = 0; i < n; i++) { const go = clamp(g + pick([-1, 1, 1, -1, 2, -2]), 0, 3); g = go === g ? clamp(g + (g > 1 ? -1 : 1), 0, 3) : go; const rest = [0, 1, 2, 3].filter((l) => l !== g); const k = min(rest.length, (o.k || 1) + (Math.random() < (o.more ?? .4) ? 1 : 0)), W = []; while (W.length < k) W.push(rest.splice(Math.random() * rest.length | 0, 1)[0]); const ice = Math.random() < (o.ice ?? .25); L.push({ w: ice ? W.slice(1) : W, i: ice ? W.slice(0, 1) : [], gap: g, d: o.d || 52, h: Math.random() < (o.hang ?? .35) ? [[rest[0] ?? g, R(4.6, 6.4)]] : [] }); } return L; }

  /* ---------- damage ---------- */
  function hurt(d, from, soft) {
    if (me.inv > 0 || A.film || me.dead || G.mode !== 'play') return; me.hp -= d * HK(); me.regen = 4; me.inv = soft ? .5 : 1.1; gfx.hurt = soft ? .6 : 1; G.shake = max(G.shake, soft ? .4 : .95); sfx('hurt', { vol: soft ? .6 : 1 }); if (D.view === 'drive') car.bump = .05; me.bot.play('hurt', true); if (me.hp <= 0) { if (cfg.hard === 0 && !D.saved) { D.saved = true; me.hp = 45; me.inv = 3; say('Not done.', 1.6); gfx.white = .3; fx.ring(car.x, .3, 0, 9, COL.CY, .6); return; } die(); }
  }
  function die() { me.hp = 0; me.dead = true; D.dying = .01; G.slowT = 1.1; sfx('fail'); hush(); untip(); A.music('off'); drop(); say('No. Not like this. Again.'); me.bot.play('hurt', true); after(3, () => { sfx('boot', { vol: .6 }); A.toZone(D.part, true); }); }
  const drop = () => { const w = D.held; if (!w) return; D.held = null; w.state = 'loose'; w.v.set(R(-2, 2), 1, road.v * .6); w.w.set(R(-2, 2), R(-2, 2), R(-2, 2)); };
  function crash(w) { const s = Math.sign(w.p.x - car.x) || 1, b = D.boost > 0; w.state = 'loose'; w.hitB = true; w.v.set(s * R(7, 11), R(5, 8), road.v + R(4, 9)); w.w.set(R(-4, 4), R(-5, 5), s * -R(3, 6)); v1.set((w.p.x + car.x) / 2, .8, 2); fx.sparks(v1.x, v1.y, v1.z, 34, COL.OR, 11); fx.puff(v1.x, v1.y, v1.z, 6, .8, [.1, .1, .12], .5, 3); bits(v1, 9, [0x22242a, w.u.uPaint.value.getHex()], 7, .5, 10); light(0xffa050, v1.x, 1.4, v1.z, 30, 14); at('clang', v1, { pitch: .6 }); sfx('explode', { vol: .5 }); G.stop = .05; car.vx -= s * 5; D.v *= b ? .9 : .7; road.v = D.v; D.gap -= b ? 4 : 13; hurt(b ? 6 : 17); }
  function smash(q, good) { q.remove(); v1.set(q.p.x + bendX(q.p.z), .9, q.p.z); bits(v1, q.big ? 34 : 16, [0x0a090c, 0x16121a, 0x3a0c0a], q.big ? 11 : 8, q.big ? .9 : .5, good ? 16 : 4); fx.sparks(v1.x, 1, v1.z, q.big ? 50 : 26, COL.RD, 11); fx.puff(v1.x, .8, v1.z, 5, 1, [.10, .05, .06], .5, 4); light(0xff4a2a, v1.x, 1.4, v1.z, 40, 18); at('shatter', v1); if (q.big) { at('explodeBig', v1); fx.boom(v1, 1.6); } G.shake = max(G.shake, .6); }
  function collide() {
    if (A.film || me.dead || D.view !== 'drive' || car.y > 1) return; const hw = [1.35, 1.55, 1.7][cfg.hard];
    for (const w of wrecks.slice()) if ((w.state === 'road' || w.state === 'loose' && !w.hitB) && abs(w.p.z) < 4.0 && w.p.y < 1.4 && abs(w.p.x - car.x) < hw) { if (me.inv > .7) { w.state = 'loose'; w.hitB = true; w.v.set(9 * (Math.sign(w.p.x - car.x) || 1), 5, 0); w.w.set(2, 3, 2); } else crash(w); }
    for (const q of ices.slice()) if (abs(q.p.z) < 2.9 && abs(q.p.x - car.x) < q.hw + .55) { const g = D.boost > 0; smash(q, g); if (g) { D.broke = (D.broke || 0) + 1; sfx('punchHeavy', { vol: .7 }); gfx.rush = 1; G.stop = .03; } else { D.gap -= 10; D.v *= .72; road.v = D.v; hurt(q.big ? 24 : 13); } }
  }

  /* ---------- steering ---------- */
  function steer(dt) {
    if (D.film) return D.film.x ?? 0; if (D.auto != null) return D.auto;
    if (!D.armed) { if (M.seen && hypot(M.px - D.mx, M.py - D.my) > 9 && !M.ui && (!touch || M.td)) D.armed = true; else return D.to; }
    if (!M.ui && (!touch || M.td)) D.to = clamp(-M.x * 7.6, -6.5, 6.5);
    /* help: when something stands in the chosen way, the car leans to the nearer free side */
    let to = D.to; const k = [1, .55, 0][cfg.hard] * clamp(cfg.aim + .2, 0, 1); if (k > 0) { let n = null; for (const w of [...wrecks, ...ices]) { if (w.state && w.state !== 'road' || w.p.z < 1 || w.p.z > 20 + road.v * 1.05) continue; if (D.boost > .2 && w.kind === 'ice') continue; const hw = (w.hw || 1) + 1.55; if (abs(w.p.x - to) < hw && (!n || w.p.z < n.p.z)) n = w; } if (n && !(n.full)) { const hw = (n.hw || 1) + 1.6, a = n.p.x - hw, b = n.p.x + hw, free = (x) => abs(x) <= 6.6 && ![...wrecks, ...ices].some((w) => w !== n && (!w.state || w.state === 'road') && abs(w.p.z - n.p.z) < 13 && abs(w.p.x - x) < (w.hw || 1) + 1.1); const L = [a, b].filter(free).sort((p, q) => abs(p - to) - abs(q - to)); if (L.length) to = lerp(to, L[0], k * clamp(1.5 - abs(L[0] - to) / 7, .3, 1)); } }
    if (D.wallX) to = D.wallX.s > 0 ? min(to, D.wallX.x) : max(to, -D.wallX.x); return to;
  }
  const regain = () => { D.armed = false; D.mx = M.px; D.my = M.py; D.to = clamp(car.x, -6.5, 6.5); };

  /* ---------- the robot's weapons ---------- */
  const aim = (o) => { v2.set(M.x, M.y, .5).unproject(camera).sub(camera.position).normalize(); if (v2.y < -.02) { const t = (camera.position.y - .8) / -v2.y; if (t < 120) return o.copy(camera.position).addScaledVector(v2, t); } return o.copy(camera.position).addScaledVector(v2, 70); };
  const live = (t) => t && !t.dead && !t.gone;
  Q.seek = () => { if (A.film || me.dead) return null; const z0 = me.p.z, L = [...hounds, ...Q.targets, ...ices.filter((q) => q.big)].filter((t) => live(t) && !t.off && t.p.z > z0 - 5 && t.p.z < z0 + (t.far || 75)); let t = A.seek(L, .22 + .5 * cfg.aim); if (!t && cfg.aim > .3) { let b = null, bd = 1e9; for (const q of L) { const d = q.p.distanceTo(me.p) - (q.st === 'wind' || q.st === 'leap' || q.st === 'cling' ? 40 : 0); if (d < bd && A.onScreen(q.center(v1), v2)) { bd = d; b = q; } } t = b; } return t; };
  C.seek = Q.seek;
  const near = () => { let b = null, bd = 1e9; for (const h of hounds) if (live(h) && (h.st === 'leap' || h.st === 'cling' || h.st === 'wind' && h.p.distanceTo(me.p) < 6 || h.st === 'roof' && h.p.distanceTo(me.p) < 4.2)) { const d = h.p.distanceTo(me.p); if (d < bd) { bd = d; b = h; } } return bd < 6.5 ? b : null; };
  function slash(h) { D.combo = ((D.combo || 0) % 3) + 1; me.yaw = atan2(h.p.x - me.p.x, h.p.z - me.p.z); me.bot.play(D.combo === 3 ? 'fin2' : 'punch' + D.combo, true); D.cut = { h, t: .17 }; D.strikeT = .32; me.hot = 4; sfx('swing', { pitch: .85 + D.combo * .1 }); }
  function fire() { const b = me.bot, t = me.lock; b.play('shotL', true); D.strikeT = .15; me.hot = 4; if (live(t)) t.center(v1); else aim(v1); me.yaw = clamp(atan2(v1.x - me.p.x, v1.z - me.p.z), -2.6, 2.6); D.sh = { t: .07, to: live(t) ? t : null, p: v1.clone() }; }
  function shotGo(q) { const b = me.bot, h = b.at3('handL', V(), -.16, 0); if (live(q.to)) q.to.center(v1); else v1.copy(q.p); v2.copy(v1).sub(h).normalize(); A.shoot({ p: h, v: v2.clone().multiplyScalar(62), c: COL.CY, r: .08, len: 8, dmg: 9, to: q.to, life: 1.3 }); fx.glow(h.x, h.y, h.z, .6, COL.CY, .1); light(0x40e8ff, h.x, h.y, h.z, 12, 9); sfx('shot', { vol: .62 }); }
  function weaponTick(dt) { D.strikeT -= dt; if (D.sh && (D.sh.t -= dt) <= 0) { const q = D.sh; D.sh = null; shotGo(q); } if (D.cut && (D.cut.t -= dt) <= 0) { const h = D.cut.h; D.cut = null; if (live(h) && h.p.distanceTo(me.p) < 7) { h.center(v1); v3.copy(v1).sub(me.p).setY(.2).normalize(); fx.hit(v1, COL.CY, 1.5, v3); sfx('slash'); sfx('punchHeavy', { vol: .5 }); G.stop = .06; G.shake = max(G.shake, .5); h.hurt(h.alpha || h.kind !== 'hound' ? 24 : 60, v3.clone(), true); } } if (D.burst > 0 && D.strikeT <= 0 && !D.cut) { const n = near(); if (n) { slash(n); D.burst = D.combo === 1 ? 1 : 0; } else { fire(); D.burst--; } } }
  /* the mind: lift a wreck, throw it */
  function reach() { const L = wrecks.filter((w) => (w.state === 'road' || w.state === 'hang' || w.state === 'loose' && w.by === 'boss') && w.p.z > me.p.z - 2 && w.p.z < me.p.z + 78 && !w.hitB); let t = A.seek(L, .5 + .5 * cfg.aim); if (!t) { let bd = 1e9; for (const w of L) if (w.p.z < bd && A.onScreen(w.center(v1), v2)) { bd = w.p.z; t = w; } } return t; }
  C.reach = reach;
  function grab() { const t = reach(); if (!t) { tip('No wreck in reach', 1.5); sfx('click', { vol: .4 }); return; } D.held = t; D.ht = 0; t.state = 'held'; t.by = ''; me.bot.play('force', true); sfx('grab'); t.center(v1); fx.glow(v1.x, v1.y, v1.z, 2.4, COL.CY, .3); fx.ring(v1.x, v1.y, v1.z, 3, COL.CY, .35, A.cam); D.grabs = (D.grabs || 0) + 1; if (!D.hint.toss) { D.hint.toss = 1; tip(mouse('attack') + ': throw it', 4); } }
  function toss() { const w = D.held; if (!w) return; if (D.ht < .25) { D.tossNext = true; return; } D.held = null; D.tossNext = false; const t = me.lock || D.tossTo?.(); w.state = 'fly'; w.t = 0; w.to = live(t) ? t : null; if (w.to) w.to.center(v1); else { aim(v1); v1.y = max(.8, v1.y); } w.center(v2); v3.copy(v1).sub(v2); const L = v3.length(); v3.normalize(); w.v.copy(v3).multiplyScalar(58); w.v.y += L * .04; w.w.set(R(-6, 6), R(-5, 5), R(-7, 7)); me.yaw = clamp(atan2(v3.x, v3.z), -2.6, 2.6); me.bot.play('toss', true); D.strikeT = .35; D.throws = (D.throws || 0) + 1; sfx('throw'); fx.ring(v2.x, v2.y, v2.z, 1.7, COL.CY, .26, v1); G.shake = max(G.shake, .35); }
  function heldTick(dt) {
    const w = D.held; A.loop('beam', w ? .6 : 0); if (!w) return; if (w.gone) { D.held = null; return; } D.ht += dt; const r = D.view === 'roof'; v1.set(me.p.x + (r ? 2.6 : 3.1), me.p.y + (r ? 2.3 : 2.1) + sin(G.t * 2) * .12, me.p.z + (r ? 2.5 : 2.8)); const k = clamp(4 + D.ht * 16, 4, 12); for (const a of ['x', 'y', 'z']) w.p[a] = damp(w.p[a], v1[a] - (a === 'y' ? .6 : 0), k, dt); w.o.rotation.y += dt * .8; w.o.rotation.x = damp(w.o.rotation.x, sin(G.t * 1.7) * .2, 5, dt); w.o.rotation.z = damp(w.o.rotation.z, cos(G.t * 1.3) * .16, 5, dt);
    w.center(v1); me.bot.at3('handL', v2, -.15, 0); if ((D.bm = (D.bm || 0) - dt) < 0) { D.bm = .05; v3.set(v1.x + R(-.6, .6), v1.y + R(-.3, .3), v1.z + R(-.9, .9)); fx.beam(v2, v3, [.4, 2.4, 3.2], .018, .09); fx.glow(v1.x, v1.y, v1.z, 2.6, [.05, .45, .6], .14, .5); } if (!me.bot.act) me.bot.play('force'); if (D.tossNext && D.ht >= .25) toss();
  }
  function flyTick(dt) {
    for (const w of wrecks.slice()) { w.tick(dt); if (w.gone || w.state !== 'fly') continue; w.t += dt; if (live(w.to)) { w.to.center(v1); w.center(v2); v1.sub(v2); const d = v1.length(); v1.multiplyScalar(64 / (d || 1)); w.v.lerp(v1, min(1, dt * 9)); } else w.v.y -= 9 * dt; w.p.addScaledVector(w.v, dt); w.o.rotation.x += w.w.x * dt; w.o.rotation.y += w.w.y * dt; w.o.rotation.z += w.w.z * dt; w.center(v1); fx.trail(v1, [.2, 1.6, 2.2], 1, .2); let hit = live(w.to) && w.to.center(v2).distanceTo(v1) < 2.3 + (w.to.r || 1) * .5; if (!hit) for (const t of [...hounds, ...Q.targets, ...ices]) if (live(t) && !t.off && t !== w.to && t.center(v2).distanceTo(v1) < 2.1) hit = true; if (w.p.y < .05 || w.t > 2.2) hit = true; if (hit) blast(w, v1.clone()); }
  }
  function blast(w, p) { const paint = w.u.uPaint.value.getHex(), to = w.to; w.remove(); p.y = max(.5, p.y); fx.boom(p, 1.6, COL.OR); bits(p, 16, [0x22242a, paint, 0x3a3c42], 9, .7, 6); at('explodeBig', p); G.shake = max(G.shake, .8); G.stop = .05; for (const t of [...hounds, ...Q.targets, ...ices.filter((q) => q.hp > 0)]) { if (!live(t) || t.off) continue; const d = t.center(v2).distanceTo(p); if (d < 6.5 || t === to) { const k = t === to ? 1 : 1.1 - d / 6.5 * .6; if (t.hurt) t.hurt(95 * k, v2.sub(p).setY(.3).normalize().clone(), true, true); else smash(t, true); } } }
  C.blast = blast;

  /* ---------- three clicks ---------- */
  Q.input = (k) => {
    if (A.film || me.dead || D.lockIn) return; if (D.view === 'roof' && late.input(k)) return; if (D.ask && D.ask.k === k) { const a = D.ask; D.ask = null; a.f?.(); }
    if (k === 'attack') { if (D.held) return toss(); const n = near(); if (n && D.strikeT <= .05) { D.burst = 0; slash(n); return; } D.burst = max(D.burst, 3); return; }
    if (k === 'force') { if (D.held) return toss(); return grab(); }
    if (k === 'dash') { if (me.dashCd > 0 || car.y > .1) return; boost(); }
  };
  function boost(t = 1.7) { D.boost = t; D.boosts = (D.boosts || 0) + 1; me.dashMax = [3, 4, 5][cfg.hard]; me.dashCd = me.dashMax + t; gfx.rush = 1; sfx('dash'); sfx('whoosh', { pitch: .7 }); G.shake = max(G.shake, .35); for (const s of [-1, 1]) { car.at(s * .44, .565, -2.4, v1); fx.sparks(v1.x, v1.y, v1.z, 12, COL.CY, 7, v2.set(0, .2, -1)); fx.glow(v1.x, v1.y, v1.z, 1.2, COL.CY, .25); } light(0x40e8ff, car.x, .8, -3.2, 40, 14); for (const h of hounds) if (h.st === 'cling') h.hurt(99, V(h.side, .4, -1), true); }
  C.boost = boost; C.smash = smash; C.hurt = hurt;
  let lastL = null; Q.label = () => A.film ? lastL : lastL = D.view === 'roof' ? late.label() : { attack: D.held ? 'Throw' : near() ? 'Strike!' : 'Shoot', dash: 'Boost', force: D.held ? 'Throw' : 'Mind grab' };

  /* ---------- hounds ---------- */
  Hound.prototype.hurt = function (d, dir, heavy, blow) {
    if (this.dead) return; if (this.shield && !blow) { d *= .12; this.center(v1); fx.sparks(v1.x, v1.y, v1.z, 6, COL.OR, 6); at('clang', this.p, { vol: .35, pitch: 1.4 }); if (!D.hint.alpha) { D.hint.alpha = 1; tip('Its armour holds. Throw a wreck at it: ' + mouse('force').toLowerCase(), 5, true); } } else if (this.shield) { this.shield = false; this.st = 'stun'; this.t = 0; this.m.userData.u.uHeat.value = .25; bits(this.center(v1), 20, [0x0a090c, 0x3a0c0a], 9, .5, 6); tip('Its armour is off. Shoot!', 3, true); d = 12; }
    this.hp -= d; this.u.uFlash.value = .11; if (this.hp > 0) { if (this.st === 'wind' && !this.alpha && (heavy || (this.wd = (this.wd || 0) + d) > [18, 34, 46][cfg.hard])) { this.st = 'run'; this.cd = R(1.4, 2.4); } if (this.st === 'cling') this.letGo(dir); at('shotHit', this.p, { vol: .5 }); return; } this.kill(dir, heavy);
  };
  Hound.prototype.letGo = function (dir) { this.st = 'air'; this.t = 0; this.v.set((dir?.x || this.side) * 7, 4, -7); };
  Hound.prototype.kill = function (dir, heavy) { this.dead = true; this.t = 0; this.v.set((dir?.x || 0) * 8 + this.side * 3, heavy ? 6 : 3.5, (dir?.z || 0) * 5 - 4); this.w3 = [R(-5, 5), R(-7, 7), R(-6, 6)]; G.kills++; D.kills = (D.kills || 0) + 1; this.center(v1); bits(v1, 9, [0x0a090c, 0x16121a, 0x3a0c0a], 7, .45, 0); fx.boom(v1, .8); at('shatter', this.p); at('explode', this.p, { vol: .7 }); G.shake = max(G.shake, .35); };
  Hound.prototype.think = function (dt) {
    this.t += dt; const hk = [.55, 1, 1.5][cfg.hard]; if (this.dead) { this.v.y -= 17 * dt; this.p.addScaledVector(this.v, dt); this.p.z -= road.v * dt * min(1, this.t * 2) * .8; if (this.p.y < 0) { this.p.y = 0; this.v.y = abs(this.v.y) * .4; if (this.v.y > 1) { wind.e = -road.v * .6; fx.sparks(this.p.x, .1, this.p.z, 5, COL.RD, 5); wind.e = 0; } } this.pit += this.w3[0] * dt; this.yaw += this.w3[1] * dt; this.rol += this.w3[2] * dt; this.gal = 0; this.u.uDis.value = clamp((this.t - .7) / .7, 0, 1); this.u.uGlow.value = max(0, 4.5 - this.t * 6); if (this.t > 1.5 || this.p.z < -40) return this.free(); return this.pose(dt); }
    const tx = D.view === 'roof' ? me.p.x : car.x, q = D.hg = D.hg || {};
    if (this.st === 'run') {
      const sx = clamp(tx + this.side * (this.alpha ? 4.4 : 3.9), -9.0, 9.2), wz = this.slot + sin(G.t * .7 + this.ph) * 1.2; this.v.x = damp(this.v.x, clamp((sx - this.p.x) * 2.2, -9, 9), 5, dt); this.v.z = damp(this.v.z, clamp((wz - this.p.z) * 1.6, -14, 17), 4, dt); this.p.addScaledVector(this.v, dt); this.p.y = damp(this.p.y, 0, 12, dt); this.yaw = damp(this.yaw, clamp(this.v.x * .07, -.6, .6), 8, dt); this.pit = this.rol = 0; this.gal = 1; this.u.uGlow.value = damp(this.u.uGlow.value, 4.5, 6, dt);
      /* they jump over what stands on the road */
      for (const w of wrecks) if (w.state === 'road' && abs(w.p.x - this.p.x) < 1.9 && w.p.z - this.p.z > 0 && w.p.z - this.p.z < 9) this.hop = .5; for (const w of ices) if (abs(w.p.x - this.p.x) < 2 && w.p.z - this.p.z > 0 && w.p.z - this.p.z < 9) this.hop = .5; if (this.hop > 0) { this.hop -= dt; this.p.y = sin(clamp(1 - this.hop / .5, 0, 1) * PI) * 1.9; this.pit = -.3 * cos((1 - this.hop / .5) * PI); }
      if (Math.random() < dt * 9) { wind.e = -road.v * .7; fx.dust(this.p.x, this.p.z, .3, .1); if (Math.random() < .4) fx.sparks(this.p.x, .05, this.p.z, 2, COL.RD, 3); wind.e = 0; } if (!D.quiet && (this.cd -= dt * hk) < 0 && abs(this.p.z - this.slot) < 4 && G.t > (D.nextLeap || 0)) { this.st = 'wind'; this.wd = 0; this.t = 0; D.nextLeap = G.t + [2.6, 1.5, .8][cfg.hard]; at('warn', this.p, { vol: .8 }); this.x0 = car.x; }
    } else if (this.st === 'wind') { const T = [1.25, .95, .7][cfg.hard]; this.p.x = damp(this.p.x, tx + this.side * 3.3, 4, dt); this.p.z = damp(this.p.z, 1.5, 2.5, dt); this.gal = .7; this.u.uGlow.value = 5 + 8 * clamp(this.t / T, 0, 1); this.yaw = damp(this.yaw, -this.side * .5, 7, dt); this.pit = .1; if (this.t > T) { this.st = 'leap'; this.t = 0; this.a = this.p.clone(); this.cx = car.x; at('roar', this.p, { vol: .5, pitch: 1.7 }); }
    } else if (this.st === 'leap') { const T = .72, k = this.t / T, to = v1.set(this.cx + clamp(car.x - this.cx, -1.5, 1.5) + this.side * .75, 1.5, .2); this.p.lerpVectors(this.a, to, clamp(k, 0, 1)); this.p.y = lerp(this.a.y, to.y, k) + sin(clamp(k, 0, 1) * PI) * 1.3; this.yaw = damp(this.yaw, -this.side * 1.1, 9, dt); this.pit = -.35 + k * .6; if (k >= 1) { if (abs(car.x - this.cx) > 2.3) { this.st = 'air'; this.t = 0; this.v.set(-this.side * 4, -1, -9); sfx('whoosh'); if (!D.hint.dodge) { D.hint.dodge = 1; say('Too slow.', 1.4); } } else { this.st = 'cling'; this.t = 0; this.bite = 0; hurt(this.alpha ? 14 : 9); at('clang', this.p); G.shake = .7; if (!D.hint.cling) { D.hint.cling = 1; tip(mouse('attack') + ': strike it off the car', 4, true); } } }
    } else if (this.st === 'cling') { this.p.set(car.x + this.side * 1.0, car.y + 1.0 + sin(this.t * 17) * .04, .3); this.yaw = -this.side * 1.25; this.pit = -.25; this.lookY = sin(this.t * 14) * .35; if ((this.bite += dt) > 1.15) { this.bite = 0; hurt(6, null, true); fx.sparks(this.p.x, 1.2, .3, 8, COL.OR, 6); at('clang', this.p, { vol: .5 }); } if (this.t > [3.5, 7, 9][cfg.hard]) this.letGo();
    } else if (this.st === 'air') { this.v.y -= 16 * dt; this.p.addScaledVector(this.v, dt); this.gal = .4; if (this.p.y <= 0) { this.p.y = 0; this.st = 'run'; this.cd = R(2, 3.6); this.lookY = 0; this.side = this.p.x > car.x ? 1 : -1; } } else if (this.st === 'stun') { this.gal = .8; this.p.x = damp(this.p.x, clamp(tx + this.side * 4.2, -9, 9), 2, dt); this.p.z = damp(this.p.z, 7, 2, dt); this.rol = sin(this.t * 9) * .1; if (this.t > 7) { this.st = 'run'; this.cd = 1; } } else if (this.st === 'roof') late.roofHound(this, dt);
    for (const h of hounds) if (h !== this && !h.dead && this.st === 'run' && h.st === 'run') { const dx = this.p.x - h.p.x, dz = this.p.z - h.p.z, d = hypot(dx, dz) || 1; if (d < 2.6) { this.p.x += dx / d * (2.6 - d) * dt * 4; this.p.z += dz / d * (2.6 - d) * dt * 6; } }
    this.pose(dt);
  };
  function pack(list, quiet) { list.forEach(([side, slot, o], i) => { const h = new Hound(side * R(6, 9), -24 - i * 5, { hp: [46, 74, 92][cfg.hard], ...o }); h.side = side; h.slot = slot; }); at('roar', { x: 0, z: -14 }, { vol: quiet ? .3 : .7, pitch: quiet ? 1.6 : 1.3 }); }
  /* a pack that keeps coming: n in all, k at the same time */
  function swarm(n, k, o = {}) { D.sw = { n, k, t: 0, i: 0, side: 1, o }; }
  function swarmTick(dt) { const q = D.sw; if (!q || (q.t -= dt) > 0) return; const al = hounds.filter((h) => !h.dead).length; if (q.n <= 0) { if (!al) D.sw = null; return; } if (al < q.k) { q.n--; q.t = q.i < q.k ? .5 : R(.7, 1.5); pack([[q.side, [4, 7, 2, 9, 5][q.i % 5], q.o]], q.i > 0); q.side = -q.side; q.i++; } }
  const left = () => (D.sw ? D.sw.n : 0) + (D.w2 === false ? cfg.hard ? 3 : 2 : 0) + hounds.filter((h) => !h.dead).length + (D.fly || []).length; let lastLeft = -1, lastText = ''; const count = (t) => { const n = left(); if (n !== lastLeft || t !== lastText) { lastLeft = n; lastText = t; goal(n ? `${t}: ${n}` : t); } };
  /* eyes in the air: they fly ahead of the car and shoot; the blade sends most of it back */
  class Flyer { constructor(x, z, y, o = {}) { this.b = new A.Bot('drone', { scale: o.s || 1.15 }); this.b.tick = () => false; this.p = V(x, 14, z + 30 + (D.view === 'roof' ? me.p.z : 0)); this.w = V(x, y, z); this.hp = this.max = o.hp || 30; this.r = .8; this.kind = 'drone'; this.cd = R(2, 3.5); this.ph = R(0, 6); this.yaw = PI; this.t = 0; Q.targets.push(this); (D.fly ||= []).push(this); }
    center(o) { return o.copy(this.p); } hurt(d, dir, heavy) { if (this.dead) return; this.hp -= d; this.b.u.uFlash.value = .3; if (this.hp <= 0) { this.dead = true; fx.boom(this.p, 1); bits(this.p, 10, [0x16181c, 0x3a0c0a], 7, .4, 0); at('explode', this.p); this.free(); G.kills++; D.kills = (D.kills || 0) + 1; } }
    tick(dt) { this.t += dt; const c = D.view === 'roof' ? me.p : car; this.p.x = damp(this.p.x, clamp(c.x * .6 + this.w.x + sin(G.t * .8 + this.ph) * 1.6, -9, 9), 1.8, dt); this.p.y = damp(this.p.y, this.w.y + (D.view === 'roof' ? 3.6 : 0) + sin(G.t * 1.7 + this.ph) * .5, 2, dt); this.p.z = damp(this.p.z, this.w.z + (D.view === 'roof' ? me.p.z : 0) + sin(G.t * .5 + this.ph) * 2, D.view === 'roof' ? 2.6 : 1.6, dt); this.yaw = atan2(me.p.x - this.p.x, me.p.z - this.p.z); this.b.root.position.copy(this.p); this.b.root.position.x += bendX(this.p.z); this.b.root.rotation.set(0, this.yaw, 0); this.b.u.uFlash.value = max(0, this.b.u.uFlash.value - dt * 6); this.b.tick(dt, {}); const c0 = this.cd; this.cd -= dt * [.5, 1, 1.5][cfg.hard]; if (this.cd < .6 && c0 >= .6) { this.b.u.uGlow.value = 12; at('warn', this.p, { vol: .4, pitch: 1.4 }); } this.b.u.uGlow.value = damp(this.b.u.uGlow.value, this.cd < .6 ? 14 : 4, 5, dt); if (this.cd <= 0 && this.t > 2 && !A.film && !me.dead && G.t > (D.nextEye || 0)) { const rf = D.view === 'roof'; D.nextEye = G.t + [3, 1.7, 1.2][cfg.hard] * (rf ? 1.5 : 1); this.cd = R(2.6, 4) * (rf ? 1.3 : 1); v1.copy(me.p).setY(me.p.y + 1.1).sub(this.p).normalize(); A.shoot({ p: this.p.clone().addScaledVector(v1, .6), v: v1.clone().multiplyScalar(rf ? 13 : 17), c: COL.RD, r: .13, foe: true, dmg: rf ? 6 : 8, len: 7, from: this }); at('enemyShot', this.p); } }
    drop() { this.free(); } free() { if (this.gone) return; this.gone = true; this.b.free(); let i = Q.targets.indexOf(this); if (i >= 0) Q.targets.splice(i, 1); i = D.fly.indexOf(this); if (i >= 0) D.fly.splice(i, 1); } }
  C.Flyer = Flyer; C.pack = pack;
  function shotsTick() { for (const s of shots) if (s.foe && !s.gone && s.p.distanceTo(v1.copy(me.p).setY(me.p.y + 1.1)) < .95) { s.gone = true; fx.hit(s.p, COL.RD, .8); hurt(s.dmg, null, true); } }

  /* ---------- Dot flies ahead in the free lane ---------- */
  const dot = Q.dot = new A.Bot('drone', { scale: .72 }); dot.tick = () => false; dot.u.uTint.value.set(.22, .85, 1, 1); dot.p = V(2, 3, 8); dot.cd = 2;
  function dotTick(dt) {
    const roof = D.view === 'roof'; dot.root.visible = !G.zv && !D.noDot; let x = car.x + 2.6, y = 2.6, z = 5; if (roof) { x = me.p.x - 1.6; y = me.p.y + 2.5; z = me.p.z + 2.5; } else if (D.dotTo) { x = D.dotTo.x; y = D.dotTo.y; z = D.dotTo.z; } else { let g = null; for (const q of T) if (q.z > 20 && q.z < 40 && (!g || q.z < g.z)) g = q; if (g) { x = g.x; y = 2.3; z = 19; } } dot.p.x = damp(dot.p.x, x, 3.2, dt); dot.p.y = damp(dot.p.y, y + sin(G.t * 2.2) * .15, 4, dt); dot.p.z = damp(dot.p.z, z, 2.6, dt); dot.root.position.set(dot.p.x + bendX(dot.p.z), dot.p.y, dot.p.z); dot.root.rotation.set(.2, clamp((x - dot.p.x) * .2, -.7, .7), clamp((dot.p.x - x) * .2, -.6, .6)); dot.tick(dt, {}); dot.u.uGlow.value = 4.5; if (Math.random() < .6 && dot.root.visible) { fx.trail(v1.copy(dot.root.position).setZ(dot.p.z - .3), [.1, .8, 1.1], .1, .22); }
    if ((dot.cd -= dt) < 0 && !A.film && !me.dead && dot.root.visible) { dot.cd = [1.1, 1.9, 3][cfg.hard]; const t = [...hounds, ...Q.targets].filter((q) => live(q) && !q.off && !q.shield && q.kind !== 'core' && q.kind !== 'heart' && q.p.distanceTo(dot.p) < 32)[0]; if (t) { t.center(v1); v2.copy(v1).sub(dot.p).normalize(); A.shoot({ p: dot.p.clone(), v: v2.clone().multiplyScalar(50), c: [.3, 2, 3], r: .05, len: 5, dmg: 6, to: t, life: 1 }); sfx('shot', { vol: .25, pitch: 1.6 }); } }
  }

  /* ---------- the view while driving ---------- */
  const look = V(); let camx = 0;
  Q.view = (cs, cl) => {
    if (D.view === 'roof') return late.view(cs, cl); const b = clamp(D.boost, 0, 1), sp = clamp(road.v / 32, 0, 1.6), d = D.dying > 0 ? 1 : 0; camx = damp(camx, car.x, 5.5, D.dt); const f = D.fightV = damp(D.fightV || 0, hounds.length || D.part === 3 ? 1 : 0, 1.5, D.dt);
    cs.set(camx * .80 + .25, 3.85 + f * .25 - b * .35 + car.y * .75, -8.3 - f * .6 - b * .5); cl.set(camx * .93 - .15 - M.x * .5 * (D.armed ? 1 : 0), 2.0 + car.y * .55 + M.y * .25, 14); if (D.camK) { D.camK(cs, cl); } camera.up.set(clamp(-car.vx * .0045 + uBend.value * 24, -.06, .06), 1, 0).normalize(); if (d) { cs.set(car.x + 4.5, 2.2, -6.5); cl.set(car.x, 1.4, 1); } return 60 + (D.camF || 0) + clamp(sp - .8, 0, .8) * 8 + b * 11;
  };

  /* ---------- the flow of a part: small steps, one after the other ---------- */
  const flow = C.flow = (list) => { D.flow = list; D.fi = -1; next(); };
  function next() { D.fi++; D.ft = 0; D.mark = null; const s = D.flow?.[D.fi]; if (!s) { D.flow = null; return; } s.on?.(); }
  /* something said or shown a little later, only if the same step is still going and no film runs */
  const soon = C.soon = (t, f) => { const k = D.fi, p = D.part; after(t, () => { if (D.fi === k && D.part === p && !A.film && !me.dead) f(); }); };
  C.next = next;
  const ahead = (m) => road.S + m, passed = (s) => road.S > s;
  /* waits for one certain click: time almost stands still, so nobody is late */
  function ask(k, text, f, o = {}) { D.ask = { k, f, t: 0, T: o.T ?? [60, 5, 3][cfg.hard], auto: o.auto }; tip(text, 60, true); }
  function askTick(real) { const a = D.ask; if (!a) return; a.t += real; if (a.slow !== false) G.slowT = max(G.slowT, .08); if (a.t > a.T && !a.done) { D.ask = null; untip(); a.auto?.(); } }

  /* ---------- part 0: one mind, two bodies ---------- */
  const PARTS = [() => {
    D.cruise = 24; D.gap = 120; let s0 = 0, got0 = 0;
    flow([
      { on() { goal('Follow the signal'); tip(touch ? 'Hold your finger on the screen to steer' : 'Move the cursor left and right to steer', 8); got0 = D.got; s0 = lay([{ gap: 1, d: 60 }, { gap: 2, d: 60 }, { gap: 1, d: 60 }, { gap: 0, d: 60 }, { gap: 2, d: 70 }, { gap: 3, d: 70 }], ahead(95)); soon(3.2, () => say('Blue lights. That is the signal.')); }, tick: () => { if (D.ft > 9 && !D.hint.speed) { D.hint.speed = 1; say('I think left, it goes left. Good car.'); } return passed(s0 - 90); } },
      { on() { D.cruise = 30; goal('Drive through the frozen traffic'); say('Everybody on this road just stopped.'); s0 = lay(traffic(7, { k: 1, more: .15, ice: 0, d: 62, from: 2 })); }, tick: () => passed(s0 - 70) },
      { on() { goal('Break through the crystal'); s0 = ahead(185); for (const x of LANE) { const q = new Ice(x, 185, { grow: true }); q.full = true; } }, tick() { const z = s0 - road.S; if (z < 62 && !D.hint.boost && D.boost <= 0) { D.hint.boost = 1; me.dashCd = 0; ask('dash', mouse('dash') + ': boost through it', () => { D.ask = null; untip(); }, { auto: () => boost() }); } if (D.ask && D.boost > 0) D.ask = null; if (z < 45 && D.boost > 0) D.boost = max(D.boost, .5); return z < -12; } },
      { on() { D.cruise = 32; if (me.hp > 0) say(pick(['Glass.', 'Knock knock.'])); s0 = lay([...traffic(4, { k: 1, more: .6, ice: .3 }), { w: [0, 1, 3], gap: 2 }, { i: [1, 2], gap: 3, on: (z) => memory(0, road.S + z + 30, LANE[3]) }, { w: [0], gap: 2 }]); }, tick: () => passed(s0 - 55) },
      { on() { goal('Open the road'); gate(); }, tick: gateTick },
      { on() { goal('Outrun the wall'); D.cruise = 35; films.look(() => { A.music('fight'); s0 = lay([...traffic(8, { k: 2, more: .2, ice: .4, d: 56 }), { i: [0, 1, 2], gap: 3 }, ...traffic(4, { k: 2, more: .2, ice: .3, d: 58 })]); }); }, tick: () => { if (D.ft > 3 && D.ft < 3.2 && !D.hint.w) { D.hint.w = 1; say('You drive well for a man who cannot move.', 4, 'still'); say('I had good teachers.'); } return s0 && passed(s0 - 60); } },
      { on() { bridge(); }, tick: bridgeTick },
      { on() { G.fight = true; films.toHounds(() => start(1)); }, tick: () => false },
    ]);
  }, () => {
    /* ---------- part 1: the hounds ---------- */
    D.cruise = 33; D.gap = 85; A.music('fight'); let s0 = 0; const dead = () => !D.sw && !hounds.some((h) => !h.dead) && !(D.fly || []).length; const rows = (n, o) => { s0 = lay(traffic(n, { k: 1, more: .3, ice: .2, d: 70, ...o })); }, keep = () => { if (!D.rows.length && !wrecks.some((w) => w.p.z > 60)) rows(3, { k: 1, more: .1 }); };
    flow([
      { on() { swarm([5, 7, 8][cfg.hard], 2); tip(mouse('attack') + ': shoot. Strike when they jump', 7); rows(2, { more: 0 }); soon(4, () => say('Good dog.')); }, tick(dt) { keep(); swarmTick(dt); count('Shake off the hounds'); return dead() && D.ft > 3; } },
      { on() { say('More.'); swarm([6, 10, 12][cfg.hard], 3); rows(3); soon(3, () => { if (!D.throws || D.throws < 2) tip(mouse('force') + ': lift a wreck and throw it', 6); }); }, tick(dt) { keep(); swarmTick(dt); count('Shake off the hounds'); return dead() && D.ft > 3; } },
      { on() { D.w2 = false; say('Eyes in front.'); new Flyer(-4, 20, 4.2); new Flyer(4, 24, 5); new Flyer(0, 27, 6); D.cruise = 34; rows(4); soon(2, () => memory(1, ahead(190), LANE[0])); }, tick() { keep(); if (!D.w2 && (D.fly || []).length <= 1 && D.ft > 3) { D.w2 = true; new Flyer(-5, 22, 5); new Flyer(5, 22, 4.2); if (cfg.hard) new Flyer(0, 26, 6.4); } count('Shoot down the watchers'); return dead() && D.ft > 3; } },
      { on() { swarm([5, 9, 11][cfg.hard], 2); new Flyer(-3, 24, 5.4); new Flyer(3, 21, 4.4); rows(3, { ice: .5 }); soon(2, () => say('You cannot hold two things in one mind.', 4, 'still')); soon(6.5, () => say('I hold a family, a car and a robot.')); }, tick(dt) { keep(); swarmTick(dt); count('Shake them off'); return dead() && D.ft > 3; } },
      { on() { D.cruise = 35; swarm([8, 12, 14][cfg.hard], [3, 4, 4][cfg.hard]); rows(6, { more: .5, ice: .4, d: 64 }); say('Here comes the rest.'); }, tick(dt) { keep(); swarmTick(dt); count('Hold the road'); return dead() && D.ft > 3; } },
      { on() { goal('Bring down the alpha'); A.music('boss'); sfx('roar'); G.shake = 1; pack([[-1, 7, { s: 1.75, hp: [110, 190, 240][cfg.hard], alpha: true, cd: 4 }]]); swarm([1, 3, 4][cfg.hard], 2); rows(3, { more: 0, ice: 0 }); say('That one is the size of a horse.'); D.tossTo = () => hounds.find((h) => h.alpha && !h.dead); }, tick(dt) { keep(); swarmTick(dt); if (D.ft > 4 && !D.hint.a2) { D.hint.a2 = 1; tip('Its armour holds. Throw a wreck at it', 5); } return dead() && D.ft > 3; } },
      { on() { D.tossTo = null; goal(''); A.music('road'); say('Stay down.'); clearRoad(60); G.slowT = .6; }, tick: () => D.ft > 2.6 },
      { on() { films.toConvoy(() => start(2)); }, tick: () => false },
    ]);
  }, () => late.convoy(), () => late.boss()];

  /* the knot: a root of crystal over the whole road. Only something heavy opens it */
  function gate() { clearRoad(70); const g = D.gate = { z: 210, hp: 1, tries: 0 }; g.big = [0, 1, 2].map((i) => { const q = new Ice(-5 + i * 5, 210, { k: 'bigspikes', s: 1.15, hw: 2.6, big: true, h: 2, hp: 1 }); q.full = true; q.r = 2.4; q.hurt = (d, dir, heavy, blow) => { if (!blow) { if (!D.hint.gate) { D.hint.gate = 1; } q.center(v1); fx.sparks(v1.x, v1.y, v1.z, 4, COL.OR, 5); return; } g.open = true; for (const b of g.big) if (!b.gone) smash(b, true); }; return q; }); g.w = new Wreck(LANE[2], 120, { paint: 0xb9bcc2, ry: PI }); D.tossTo = () => g.big.find((b) => !b.gone); say('That one is too big to ram.'); }
  function gateTick(dt) {
    const g = D.gate, b = g.big[1], z = b.gone ? -99 : b.p.z; D.slow = !g.open && z < 120 ? clamp((z - 30) / 90, .0, 1) : 1; if (g.open) { D.slow = 1; D.tossTo = null; if (D.ask) { D.ask = null; } untip(); return D.ft > 2 && !ices.some((q) => q.big); } g.w = wrecks.find((w) => w === g.w) || null; if (!g.w && !D.held && !wrecks.some((w) => w.state === 'fly' || w.state === 'road' && w.p.z > 6 && w.p.z < 80)) g.w = new Wreck(pick([LANE[1], LANE[2]]), min(z - 14, 64), { y: 7, k: 'sedan' }); 
    if (!D.held && !g.told && reach() && reach().p.z < 70) { g.told = true; tip(mouse('force') + ': lift the wreck with your mind', 30, true); } if (D.held && !g.told2) { g.told2 = true; tip(mouse('attack') + ': throw it at the crystal', 30, true); } if (!D.held) g.told2 = false; D.mark = D.held ? { o: b, t: 'THROW', s: '' } : reach() ? { o: reach(), t: mouse('force'), s: 'Mind grab' } : null; return false;
  }

  /* the bridge is out: one jump over the river */
  function bridge() { clearRoad(60); D.cruise = 36; road.curves = false; road.feat = false; const b = D.bridge ||= makeBridge(); b.on = true; b.s = road.S + 330; b.st = 0; b.g.visible = true; goal('Jump the broken bridge'); say('The bridge is out.'); soon(1.8, () => say('Then we fly.')); soon(.5, () => sfx('warn')); for (let z = 190; z < 330; z += 10) T.push({ x: LANE[1] * .3, z }); }
  const GAPL = 86; function makeBridge() {
    const g = new THREE.Group(); scene.add(g); const m = D.stone ||= bend(mat({ rim: 0x223040 })); const add = (k, x, y, z, ry = 0, s = 1) => { const o = new THREE.Mesh(kit[k], m); o.position.set(x, y, z); o.rotation.y = ry; typeof s === 'number' ? o.scale.setScalar(s) : o.scale.set(...s); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o); return o; }; add('ramp', 0, .0, -8, PI, [1.05, 1, 1]); add('ramp', 20.4, -.02, -7, PI, [1.05, .5, 1]); add('ramp', 0, -1.1, GAPL + 7.2, 0, [1.05, .35, 1]); add('ramp', 20.4, -1.1, GAPL + 7.2, 0, [1.05, .35, 1]); for (const z of [-3, 24, GAPL - 24, GAPL + 3]) { add('pier', 0, 0, z); add('pier', 20.4, 0, z); } for (const [x, y, z, r] of [[3, -9, 40, .5], [-6, -11, 52, 1.2], [22, -10, 36, 2]]) { const o = add('ramp', x, y, z, r, [.6, .8, .6]); o.rotation.z = .5; o.rotation.x = .3; }
    const river = new THREE.Mesh(new THREE.PlaneGeometry(520, GAPL + 8), new THREE.MeshStandardMaterial({ color: 0x0a1626, roughness: .16, metalness: .6, envMapIntensity: 2 })); river.rotation.x = -PI / 2; river.position.set(0, -13, GAPL / 2); bend(river.material); river.frustumCulled = false; g.add(river); for (const [z, ry] of [[GAPL, PI], [0, 0]]) { const c = new THREE.Mesh(new THREE.PlaneGeometry(520, 14), bend(new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: .95 }))); c.position.set(0, -7, z); c.rotation.y = ry; c.frustumCulled = false; g.add(c); } return { g };
  }
  function bridgeTick(dt) {
    const b = D.bridge, z = b.s - road.S; b.g.position.z = z; uGap.value.set(z, z + GAPL); D.mark = b.st < 1 && z > 20 ? { p: v3.set(0, 3.4, z), t: Math.round(z) + ' m', s: 'Jump' } : null; if (z < 120 && b.st < 2) D.auto = damp(D.auto ?? car.x, 0, 1.6, dt); D.quiet = true;
    if (b.st === 0 && z < 78) { b.st = 1; me.dashCd = 0; ask('dash', mouse('dash') + ': boost and jump', () => { boost(2.4); b.st = 1.5; D.ask = null; untip(); }, { auto: () => { boost(2.4); b.st = 1.5; } }); } if (b.st === 1 && D.boost > 0) { b.st = 1.5; D.ask = null; untip(); }
    /* the ramp lifts the car, then it flies */
    if (b.st < 2 && z < 16 && z > 0) { const k = 1 - z / 16; car.y = k * k * .6 * 2.95 + k * .4 * 2.95; car.pAir = -.17 * clamp(k * 3, 0, 1); car.tilt = 0; } if (b.st < 2 && z <= 0) { b.st = 2; D.air = { vy: 7.6 }; car.y = 2.95; G.slowT = 1.5; gfx.rush = 1; sfx('whoosh', { pitch: .5 }); sfx('dash'); D.camK = (cs, cl) => { cs.x += 4.6 * b.k; cs.y -= 1.1 * b.k; cs.z += 1.5 * b.k; cl.y += .5 * b.k; }; b.k = 0; for (let i = 0; i < 14; i++) fx.sparks(car.x + R(-.8, .8), car.y, -2, 3, COL.OR, 7); }
    if (b.st === 2) { D.boost = max(D.boost, .5); b.k = damp(b.k, 1, 3, dt); D.air.vy -= 6.9 * dt; car.y += D.air.vy * dt; car.pAir = damp(car.pAir, clamp(-D.air.vy * .03, -.2, .14), 4, dt); const land = z + GAPL < 1.5; if (car.y < .2 && !land) { car.y = .2; D.air.vy = max(D.air.vy, 0); } if (land && car.y <= .05 || z + GAPL < -40) { car.y = 0; car.pAir = 0; b.st = 3; b.t = 0; D.air = null; D.camK = null; car.bump = -.1; car.pv += 1.6; G.shake = 1.5; G.stop = .05; sfx('explode'); sfx('stomp'); at('clang', car.g.position, { pitch: .6 }); for (const s of [-1, 1]) { fx.sparks(s + car.x, .1, -1.4, 24, COL.OR, 9); fx.sparks(s + car.x, .1, 1.4, 14, COL.OR, 8); } fx.puff(car.x, .2, 0, 12, 1.1, [.14, .14, .16], .5, 5); D.gap = 130; } }
    if (b.st === 3) { b.t += dt; D.auto = b.t < .6 ? 0 : null; if (b.t > .9 && !b.said) { b.said = true; say('Do not tell my wife.'); regain(); } if (z + GAPL < -40) { b.g.visible = false; b.on = false; uGap.value.set(1e5, 1e5); } if (b.t > 3.4 && !b.g.visible) { b.said = false; D.quiet = false; D.auto = null; road.curves = true; road.feat = true; return true; } } return false;
  }

  /* ---------- starting a part: the same way from a film and from a checkpoint ---------- */
  function start(i, dry) {
    fixFeet(); A.untip(); clearAll(); road.low = false; D.w2 = true; D.part = i; D.view = 'drive'; D.film = null; D.ask = null; D.auto = null; D.camK = null; D.dying = 0; D.lockIn = false; D.slow = 1; D.quiet = false; D.tossTo = null; D.boost = 0; D.burst = 0; D.sh = D.cut = null; D.saved = false; D.chain = 0; D.noDot = false; D.dotTo = null; D.nextLeap = 0; D.gate = null; for (const k of ['boost', 'w', 'a2', 'alpha']) delete D.hint[k]; setRoad([0, 4200, 9000, 15000][i] + 40); road.curves = i !== 2; road.feat = true; road.lightning = 1; room(false); wall.on = true; wall.m.visible = true; mood(['blue', 'red', 'amber', 'storm'][i], true); $('#hud').style.visibility = '';
    Object.assign(car, { x: LANE[1], vx: 0, ax: 0, y: 0, yaw: 0, roll: 0, pitch: 0, rv: 0, pv: 0, pAir: 0, tilt: 0, z: 0, hide: false, light: 1 }); D.to = LANE[1]; camx = car.x; D.v = road.v = 26; G.zone = i; G.fight = true; G.cp = i; A.saveZone(i); me.dead = false; me.hp = max(me.hp, 80); me.inv = 1; me.h = me.yaw = 0; me.dashCd = 0; Q.mode = 'drive'; G.live = U.live.value = 54; gfx.boot = 1; gE.classList.add('on'); A.music('road'); if (!dry) PARTS[i](); D.v = road.v = D.cruise * .9; car.lastV = road.v; regain(); ride(0); A.snap();
  }
  C.start = start; C.regain = regain; C.clearAll = clearAll; C.clearRoad = clearRoad; C.lay = lay; C.traffic = traffic; C.memory = memory; C.trail = T; C.ask = ask; C.live = live; C.near = near; C.drop = drop; C.die = die;

  /* the robot stands on the roof plate and moves with the car */
  const fixFeet = () => { const b = me.bot; if (!b || b.c2) return; b.c2 = true; b.fh = b.sole = soleOf(b); /* the real sole, so he stands on roofs and on the ground without a gap */ const feet = b.feet; b.feet = function (dt) { if (D.view === 'drive' && !D.walk) { plant(this, dt, me.yaw, -car.pitch * .5, -car.roll * .5 - clamp(car.ax * .004, -.12, .12)); return; } this.pl = null; feet.call(this, dt); }; };
  const rq = new THREE.Quaternion(), ry = V(0, 1, 0); let rode = false;
  function ride() { const r = me.bot.root; if (D.view !== 'drive' || D.walk) { if (rode) { rode = false; r.rotation.set(0, me.yaw, 0); } return; } rode = true; me.p.copy(car.deck); r.position.copy(me.p); car.b.getWorldQuaternion(r.quaternion).multiply(rq.setFromAxisAngle(ry, me.yaw)); }
  C.ride = ride;

  /* ---------- each picture ---------- */
  Q.tick = (dt) => {
    D.dt = dt; if (G.zv) { A.loop('engine', 0); A.loop('wind', 0); return; } D.t += dt; const playing = G.mode === 'play' || G.mode === 'end', f = D.film = A.film ? D.film || {} : null; const real = G.slow > .05 ? dt / G.slow : dt; if (!A.film && D.was) { D.was = false; if (playing) regain(); camera.up.set(0, 1, 0); } if (A.film) D.was = true;
    /* speed */
    D.boost = max(0, D.boost - dt); let want = D.cruise * (D.slow ?? 1) + (D.boost > 0 ? 17 : 0); if (f) want = f.v ?? D.cruise; if (D.dying > 0) want = 0; if (G.mode === 'title') want = 27; if (G.mode === 'end') want = 0; D.v = damp(D.v, want, D.boost > 0 ? 3.4 : D.dying > 0 ? 1.1 : f?.vk ?? 1.1, dt); if (D.v < .03 && want === 0) D.v = 0; road.v = D.v;
    if (D.dying > 0) { D.dying += dt; car.tilt = 0; car.yaw = damp(car.yaw, 1.5, 2, dt); wall.want = 3; wall.d = damp(wall.d, 3, 1.2, dt); if (Math.random() < .5) fx.sparks(car.x + R(-1, 1), .2, R(-2, 2), 3, COL.OR, 6); car.light = damp(car.light, 0, 1.5, dt); me.bot.u.uGlow.value = damp(me.bot.u.uGlow.value, .2, 1.5, dt); } else { car.light = damp(car.light, f?.light ?? 1, 4, dt); }
    roadTick(dt); const to = D.dying > 0 ? car.x : G.mode === 'title' ? LANE[1] : steer(dt); if (!D.parked) car.tick(D.dying > 0 ? dt * .6 : dt, to, { vmax: D.boost > 0 ? 11 : 9.5, w: A.film ? 1.7 : D.auto != null ? 2.5 : 4.4 }); else car.pose();
    if (playing && !me.dead && !A.film) { if (D.flow) { D.ft += dt; const s = D.flow[D.fi]; if (s?.tick?.(dt)) next(); } askTick(real); rowTick(); }
    flyTick(dt); for (const q of ices.slice()) { if (!q.gone) q.tick(dt); } collide(); for (const h of hounds.slice()) if (A.film && !h.dead) h.pose(dt); else h.think(dt); for (const q of (D.fly || []).slice()) q.tick(dt); me.bot.root.updateMatrixWorld(true); if (!A.film) { weaponTick(dt); shotsTick(); } heldTick(dt); trailTick(dt); orbTick(dt); bitsTick(dt); ride(); late.tick(dt, real); dotTick(dt); car.trails(dt, clamp(D.boost, 0, 1));
    /* the wall: it gains when I am hit, and falls back while I drive well */
    if (!A.film && !me.dead && D.view === 'drive' && !D.quiet) { const rest = D.part === 3 ? 125 : [105, 84, 66][cfg.hard]; D.gap += clamp(rest - D.gap, -2.2, [5, 3, 2][cfg.hard]) * dt + (D.boost > 0 ? 9 * dt : 0); D.gap = clamp(D.gap, 0, 140); if (D.gap < 8 && D.part < 2) { hurt(14, null); D.gap += 20; gfx.hurt = 1; say(pick(['Cold. Move!', 'Too close.']), 1.4); } } if (!D.dying) wall.want = f?.wall ?? D.gap; wall.tick(dt); const close = wall.on ? clamp((60 - wall.d) / 48, 0, 1) : 0; redL.i = close * 75; redL.pin = close > .04 ? true : false; redL.z = -12; redL.x = car.x; 
    const show = wall.on && !A.film && D.part < 3 && G.mode === 'play'; gE.classList.toggle('on', show); if (show) { gI.style.transform = `scaleX(${clamp(D.gap / 110, 0, 1)})`; gS.textContent = `THE WALL  ${Math.round(D.gap)} m`; gE.classList.toggle('low', D.gap < 32); }
    keyL.x = me.p.x + (f?.kx ?? 2.4); keyL.y = me.p.y + 3.4; keyL.z = me.p.z + (f?.kz ?? -4.2); keyL.i = f?.ki ?? 22; if (A.keyL.pin) keyL.pin = false; else keyL.pin = true; hemi.intensity = .85 + (road.flash || 0) * 5; moon.intensity = (2.0 + (road.flash || 0) * 5) * (1 - .8 * (road.roof || 0));
    if (playing) { A.loop('engine', clamp(.16 + D.v / 75 + D.boost * .15, 0, .8) * (D.parked ? .2 : 1)); A.loop('wind', clamp(D.v / 60, 0, .6) * (D.parked ? 0 : 1)); } else { A.loop('engine', 0); A.loop('wind', 0); }
  };
  road.onBolt = (k) => { if (G.mode === 'play') after(R(.6, 1.6), () => sfx('stomp', { vol: .35 * k, pitch: .35 })); };

  /* ---------- marks on the screen ---------- */
  const mk = $('#mark'), mt = mk.querySelector('b'), ms = mk.querySelector('span'); Q.mk = () => { mk.style.opacity = 0; };
  Q.hud = (W, H, on) => { const m = on ? D.mark || late.mark?.() : null; if (!m) { mk.style.opacity = 0; return; } if (m.o) m.o.center(v1); else { v1.copy(typeof m.p === 'function' ? m.p(v1) : m.p); v1.x += bendX(v1.z); } v1.y += m.up ?? 1.1; const vis = A.onScreen(v1, v2); let x = clamp(v2.x, -.86, .86), y = clamp(v2.y, -.6, .72); if (v2.z > 1) { x = -x; y = -.6; } mk.style.transform = `translate(${(x * .5 + .5) * W}px,${min((-y * .5 + .5) * H, H - 128)}px)`; mk.style.opacity = 1; mk.classList.toggle('off', !vis); if (!vis) mk.style.setProperty('--a', atan2(-y, x) + 'rad'); if (mt.textContent !== m.t) mt.textContent = m.t; if (ms.textContent !== m.s) ms.textContent = m.s || ''; };

  /* ---------- what the engine asks for ---------- */
  Q.reset = () => { $('#hud').style.visibility = ''; G.zv = false; A.key(false); room(false); D.mems = Q.mems; D.film = null; D.walk = false; D.parked = false; Q.mode = null; Q.test.F.cut = false; clearAll(); D.dying = 0; D.view = 'drive'; D.flow = null; car.hide = false; car.light = 1; shineK.value = 1; me.bot.root.visible = true; me.bot.root.rotation.set(0, 0, 0); camera.up.set(0, 1, 0); wall.on = true; films.reset(); };
  Q.fresh = () => { D.hint = {}; D.mems.clear(); A.store.set('mems2', []); D.kills = D.throws = D.boosts = D.got = 0; };
  C.horn = (v = .6, p = 1) => sfx('horn', { vol: v, pitch: p }); const films = C.films = makeFilms(C), late = C.late = makeLate(C);
  return { Q, D, C, endLens: 40, waves: [[], [], [], []], startZone() {}, freed() {}, holds: () => true, bounds: () => [-1e6, 1e6], rise: () => me.p.y,
    begin() { A.startPlay(); films.opening(() => start(0)); }, reset() { setRoad(40); D.v = road.v = 27; D.gap = 110; D.part = 0; },
    spawn: (i) => ({ x: 0, y: 1.24, z: 0, h: 0, live: 54, goal: '', music: 'road', then: () => start(clamp(i, 0, 3)) }), spot: () => D.part,
    again: () => { if (A.film && !D.started) { return false; } return false; },
    warm: () => { const h = new Hound(0, 60); warmH.push(h); const w = new Wreck(0, 60); warmH.push(w); const q = new Ice(0, 60); warmH.push(q); return [h.root, w.o, q.o, ...late.warm(), ...films.warm()]; },
    bossTick: (dt) => late.bossTick(dt), hitBoss() {},
    title: { x: 0, y: 1.24, z: 0, yaw: 0, live: 54, on() { for (const q of warmH.splice(0)) q.free ? q.free() : q.remove(); D.parked = false; D.film = null; D.view = 'drive'; Q.mode = null; room(false); setRoad(40); mood('blue', true); D.v = road.v = 27; car.x = LANE[1]; wall.on = true; wall.d = wall.want = D.gap = 58; camera.up.set(0, 1, 0); gE.classList.remove('on'); }, cam(t, c, l) { const a = t * .9; c.set(car.x - 3.1 + sin(a) * .5, 1.05 + sin(a * .7) * .2, 6.8 + cos(a) * .4); l.set(car.x - 1.95, 1.75, 0); return 46; } } };
}
const warmH = [];
