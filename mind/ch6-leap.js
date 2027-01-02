/* Mind over Mars — chapter six: how he moves where everything weighs a sixth. Long steps, leaps that float, blows that throw things
   high and far, prints that stay, Dot at his shoulder, and the heavy arm. */
import * as THREE from 'three';
import { scene, gfx } from './gfx.js';
import { wind } from './fx.js';
import * as W from './world6.js';
import * as L from './ch6-moon.js';
import * as K from './ch6-kit.js';
const { sin, cos, abs, min, max, hypot, atan2, PI, exp, sqrt } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, R = (a, b) => a + Math.random() * (b - a), wrap = (a) => atan2(sin(a), cos(a)), damp = THREE.MathUtils.damp;
const v1 = V(), v2 = V(), v3 = V(), hgt = L.hgt;

/* the edge of the canyon: -1 before it, 1 behind it, 0 over it */
export const side = (x, z, m = 1.3) => { const d = z - L.rilleZ(x); return d < -L.RILLE.w - m ? -1 : d > L.RILLE.w + m ? 1 : 0; };

/* ---------- the arm of the old loader, worn on the left forearm. y runs down the arm ---------- */
export function armMesh() {
  const g = new THREE.Group(), B = K.builder(), O = [.95, .42, .1], S = [.62, .64, .68], D = [.24, .25, .28]; B.tube('dark', 0, -.02, 0, .115, .12, D, { n: 20, cap: 1 }); B.tube('hull', 0, -.15, 0, .15, .2, O, { n: 20, cap: 1, r2: .125 }); B.tube('steel', 0, -.27, 0, .135, .06, S, { n: 20, cap: 1 }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5; B.bar('steel', V(sin(a) * .155, .02, cos(a) * .155), V(sin(a) * .165, -.3, cos(a) * .165), .022, S, 8); }
  B.box('hull', 0, -.4, .0, .29, .22, .27, O); B.box('dark', 0, -.4, .0, .31, .05, .29, D); B.box('haz', 0, -.315, 0, .25, .03, .24, [.9, .66, .16]); for (let i = 0; i < 4; i++) { B.box('steel', -.105 + i * .07, -.53, .075, .058, .11, .1, S); B.box('dark', -.105 + i * .07, -.575, .02, .056, .06, .15, D); } B.box('steel', -.155, -.45, .03, .055, .14, .1, S); B.end(g);
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(.4, 2.2, 3), fog: false }); const r = new THREE.Mesh(new THREE.TorusGeometry(.142, .014, 8, 32).rotateX(PI / 2), glow); r.position.y = -.24; g.add(r); const p = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .012, 20).rotateX(PI / 2), glow); p.position.set(0, -.4, .142); g.add(p); g.userData.glow = glow; g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); return g;
}

export function makeLeap(C) {
  const { A, D } = C, { G, me, M, fx, sfx, at, COL, light, camera, cam } = A, F = { hop: 0, y: 0, on: null, arm: 0, air: 0 }, arm = armMesh(); arm.visible = false; F.armO = arm;
  /* the dust of this place */
  wind.y = -99; fx.dust = () => {}; fx.puff = (x, y, z, n = 5, s = .6, c, a, v = 1.4) => { const g = hgt(x, z); if (y - g > 1.6) return; L.dust(x, g, z, n * 2, 1 + v * .8, { w: s * .7, s: .8 }); };
  const boom0 = fx.boom; fx.boom = (p, k = 1, c) => { boom0(p, k, c); const g = hgt(p.x, p.z); if (p.y - g < 3) L.dust(p.x, g, p.z, 34 * k, 5 * sqrt(k), { w: .6 * k, up: .9 }); };
  let bot = null, air0 = 0; /* the robot is made after the story */ F.dress = () => { if (bot) return; bot = me.bot; Object.defineProperty(bot, 'air', { get: () => air0 + F.hop, set: (v) => { air0 = v; }, configurable: true }); /* his boots end a little above the sole the engine counts with */ bot.ground = (x, z) => hgt(x, z) - .025; bot.sinks = true; L.sunMat(bot.mat); bot.b.foreL.add(arm); };

  /* ---------- where the cursor points on the ground ---------- */
  const ray = new THREE.Raycaster();
  C.aimGround = (o = V(), far = 70) => { ray.setFromCamera(v1.set(M.x, M.y, 0), camera); const q = ray.ray; let t = 1, last = 1; for (; t < far; t += .5 + t * .03) { o.copy(q.origin).addScaledVector(q.direction, t); if (o.y < hgt(o.x, o.z)) { let a = last, b = t; for (let i = 0; i < 7; i++) { const m = (a + b) / 2; o.copy(q.origin).addScaledVector(q.direction, m); o.y < hgt(o.x, o.z) ? b = m : a = m; } o.y = hgt(o.x, o.z); return o; } last = t; } o.copy(q.origin).addScaledVector(q.direction, far); o.y = hgt(o.x, o.z); return o; };

  /* ---------- the leap ---------- */
  const hitsWall = (a, b, h) => { for (let i = 2; i < 24; i++) { const k = i / 24, x = lerp(a.x, b.x, k), z = lerp(a.z, b.z, k), y = lerp(a.y, b.y, k) + 4 * h * k * (1 - k); for (const q of W.blocks) if (!q.off && abs(q.z - z) < q.r + 1 && hypot(q.x - x, q.z - z) < q.r + .5 && y < q.h - .4) return k; for (const q of W.walls_) if (!q.off) { const s = sin(q.ry || 0), c = cos(q.ry || 0), dx = x - q.x, dz = z - q.z; if (abs(dx * c - dz * s) < q.hx + .5 && abs(dx * s + dz * c) < q.hz + .5 && y < q.h - .2) return k; } if (y < hgt(x, z) - .1 && k > .1 && k < .9) return k; } return 0; };
  F.can = () => G.mode === 'play' && !A.film && !me.dead && !me.dash && !(me.dashCd > 0) && !F.air;
  F.leap = () => {
    if (!F.can()) return true; const a = me.p.clone(); let b = C.aimGround(V()), pad = null, foe = null, hit = null; const RNG = D.range || 17;
    /* help: a marked place to land on, or an enemy near the cursor */
    for (const p of D.pads || []) { const d = hypot(p.x - a.x, p.z - a.z), ang = abs(wrap(atan2(p.x - a.x, p.z - a.z) - atan2(b.x - a.x, b.z - a.z))); if (d > 2.5 && d < 25 && ang < .75 && (!pad || d < pad.d)) pad = { p, d }; }
    const t = me.lock; if (pad) b.copy(pad.p); else if (t && t.kind === 'boss') { if (C.boss?.air) { hit = t; C.boss.air(b); } } else if (t && t.kind !== 'drone' && hypot(t.p.x - a.x, t.p.z - a.z) < RNG + 2) { foe = t; b.copy(t.p); const d = hypot(b.x - a.x, b.z - a.z), k = max(1, d - 1.1 + (t.sh ? 2.4 : 0)) / (d || 1); b.x = a.x + (b.x - a.x) * k; b.z = a.z + (b.z - a.z) * k; }
    if (!hit) { let dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz); if (d < .5) { dx = sin(me.h); dz = cos(me.h); d = 1; } const l = clamp(d, foe ? 1 : 5, pad ? 26 : RNG); b.x = a.x + dx / d * l; b.z = a.z + dz / d * l; /* never into the canyon: over it, if he wants to cross */ const s0 = side(a.x, a.z) || -1; if (!side(b.x, b.z)) { const over = (b.z - a.z) * -s0 > 0; b.z = L.rilleZ(b.x) + (over ? -s0 : s0) * (L.RILLE.w + 2.4); } W.solid(b, .8); if (!side(b.x, b.z, .9)) b.z = L.rilleZ(b.x) + s0 * (L.RILLE.w + 2.4); b.y = hgt(b.x, b.z); }
    let len = hypot(b.x - a.x, b.z - a.z), h = hit ? .6 : 1.5 + len * .17 + max(0, b.y - a.y) * .5; if (!hit) { for (let i = 0; i < 5; i++) { const k = hitsWall(a, b, h); if (!k) break; if (i < 2 && h < 7) { h += 2; continue; } b.lerpVectors(a, b, max(.12, k - .12)); W.solid(b, .8); b.y = hgt(b.x, b.z); len = hypot(b.x - a.x, b.z - a.z); } }
    const T = hit ? .55 + len * .02 : .62 + sqrt(h) * .36 + len * .018; F.air = { t: 0, T, a, b, h, foe, hit, next: false }; /* the engine believes he dashes; this file says where he is */ me.dash = { t: -1e9, P: [me.p.clone(), me.p.clone()], a, b }; W.mode.air = me.p; me.yaw = atan2(b.x - a.x, b.z - a.z); me.queue = 0; me.inv = max(me.inv, .5); me.dashMax = 1.25; bot.play('jet', true); bot.base = null; sfx('jet', { vol: .8 }); sfx('dash', { vol: .6, pitch: .8 }); gfx.rush = .5; G.leaps = (G.leaps || 0) + 1; L.dust(a.x, a.y, a.z, 46, 4.2, { ring: 1, w: .5 }); L.dust(a.x, a.y, a.z, 20, 3.4, { dir: V(-sin(me.yaw) * .5, .5, -cos(me.yaw) * .5), w: .3 }); L.print(2, a.x, a.z, R(0, 6), 2.6, 2.6, .8); light(0x40e8ff, a.x, a.y + .6, a.z, 30, 12); return true;
  };
  function land() {
    const q = F.air; F.air = 0; W.mode.air = null; me.dash = null; me.dashCd = me.dashMax; const p = me.p, big = F.arm, r = big ? 11 : 4.8; p.y = hgt(p.x, p.z); bot.play(big ? 'down6' : 'slam', true); if (big) me.hot = 2; me.strike = big ? .42 : .3; G.shake = max(G.shake, big ? 1.1 : .7); G.stop = .05; sfx('slam', { vol: big ? 1 : .8, pitch: big ? .7 : 1 }); if (big) sfx('explodeBig', { vol: .6, pitch: .8 }); fx.ring(p.x, p.y + .2, p.z, big ? 11 : 4.6, COL.CY, big ? .7 : .45); light(0x40e8ff, p.x, p.y + .5, p.z, big ? 60 : 24, big ? 26 : 14); L.dust(p.x, p.y, p.z, big ? 120 : 60, big ? 7 : 4.6, { ring: 1, w: .8, s: big ? 1.3 : 1 }); L.print(big ? 3 : 2, p.x, p.z, R(0, 6), big ? 9 : 3, big ? 9 : 3, .9);
    if (big) { F.wave = { x: p.x, z: p.z, r: 1, hit: new Set() }; C.onWave?.(p, r); } else shock(p, r, 34, 5); C.onLand?.(p); if (q.next) { me.next = false; me.queue = 3; me.kind = ''; }
  }
  /* throws everything near: d damage, up how high */
  function shock(p, r, d, up, set) { for (const f of A.marks()) { const dx = f.p.x - p.x, dz = f.p.z - p.z, l = hypot(dx, dz); if (l > r || set?.has(f) || abs(f.p.y - p.y) > 3.4) continue; set?.add(f); f.hurt(d, v1.set(dx / (l || 1), 0, dz / (l || 1)).clone(), true, F.arm ? true : undefined); if (f.loft) f.loft.v.y = max(f.loft.v.y, up); } }
  F.shock = shock;
  function waveTick(dt) { const w = F.wave; if (!w) return; const r0 = w.r; w.r += dt * 19; v3.set(w.x, hgt(w.x, w.z), w.z); shock(v3, w.r, 46, 7, w.hit); for (let i = 0; i < 9; i++) { const a = R(0, 6.283), x = w.x + sin(a) * w.r, z = w.z + cos(a) * w.r, y = hgt(x, z); L.dust(x, y, z, 2, 3.4, { dir: V(sin(a) * .3, .9, cos(a) * .3), w: .5, s: 1.3 }); } if (w.r > 11) F.wave = null; }
  /* in place of the engine's own height of the robot */
  F.rise = (dt) => {
    const b = bot, p = me.p; if (A.film && F.hold != null) return F.hold; const q = F.air;
    if (q) {
      q.t += dt; const k = clamp(q.t / q.T, 0, 1); if (q.hit) C.boss.air(q.b); p.x = lerp(q.a.x, q.b.x, k); p.z = lerp(q.a.z, q.b.z, k); const y = lerp(q.a.y, q.b.y, k) + 4 * q.h * k * (1 - k); if (me.dash) { me.dash.P[0].copy(p); me.dash.P[1].copy(p); } if (me.next) { q.next = true; me.next = false; }
      if (k < .5 && Math.random() < .9) for (const s of [-1, 1]) { b.at3('chest', v1, .05, -.24); v1.x += cos(me.yaw) * s * .16; v1.z -= sin(me.yaw) * s * .16; fx.trail(v1, [.5, 2.6, 3.6], .2, .28); } F.y = y; if (k >= 1) { if (q.hit) { const t = q.hit; F.air = 0; me.dash = null; C.boss.struck(t); /* he falls back from there */ const bk = C.boss.back(V()); F.air = { t: 0, T: 1.05, a: p.clone().setY(y), b: bk, h: 1.6 }; me.dash = { t: -1e9, P: [p.clone(), p.clone()], a: p, b: bk }; b.play('jet', true); return y; } land(); return p.y; } return y;
    }
    const g = hgt(p.x, p.z), n = L.nrm(p.x, p.z, v1, .4), y = g - min(.16, sqrt(max(0, 1 - n.y * n.y)) * .24); /* long steps: the body floats between two steps, so the legs wait */
    const sp = abs(b.sp), run = clamp((sp - 2.6) / 2.6, 0, 1), fl = max(0, sin((b.ph - F.ph0) * PI * 4 )) ; F.hop = run * .2 * fl * fl; b.gait = lerp(1, 1 - .52 * fl, run); F.y = damp(F.y, y, abs(F.y - y) > 1.5 ? 1e3 : 26, dt); return F.y;
  };
  F.ph0 = .22; F.snap = () => { F.y = hgt(me.p.x, me.p.z); F.hop = 0; F.air = 0; F.wave = null; W.mode.air = null; F.hold = null; };

  /* ---------- prints and dust of steps ---------- */
  const feet = (b, yaw, hero) => { if (!b.fl) return; for (const l of 'LR') { const f = b.fl[l], q = f.pr ||= { was: false, t: 0 }; if (f.on && !q.was && G.t - q.t > .18) { q.t = G.t; const x = f.c.x - sin(yaw) * .06, z = f.c.z - cos(yaw) * .06; L.print(0, x, z, yaw, .2 * b.s, .4 * b.s, hero ? .95 : .7); if (b.sp > 1) L.dust(x, hgt(x, z), z, hero ? 9 : 4, .7 + b.sp * .22, { dir: V(-sin(yaw) * .35, .35, -cos(yaw) * .35), w: .08, s: .7 }); } q.was = f.on; } };

  /* ---------- enemies here ---------- */
  C.wave = (list) => { const n = A.foes.length; A.wave(list); for (const f of A.foes.slice(n)) tame(f); };
  function tame(f) {
    L.sunMat(f.bot.mat); f.bot.root.rotation.order = 'YXZ'; if (f.kind === 'husk') { f.bot.ground = hgt; f.bot.sinks = true; } f.in = 0; const h0 = f.hurt; f.hurt = function (d, dir, heavy, by) { if (this.hp <= 0) return; if (C.shade && !C.shade(this, d, dir)) return; const hp = this.hp; h0.call(this, d, dir, heavy, by); if (this.hp > 0 && this.hp < hp && this.kind === 'husk') { if (this.loft) { this.loft.v.y = max(this.loft.v.y, 1.2); this.loft.v.addScaledVector(dir, 1); } else if (heavy) toss(this, dir, by ? 6.2 : 5); } else if (this.hp <= 0) this.gy = hgt(this.p.x, this.p.z); };
    if (f.kind === 'husk') L.dust(f.p.x, hgt(f.p.x, f.p.z), f.p.z, 30, 3.4, { w: .4 }); else f.p.y = hgt(f.p.x, f.p.z) + 14;
  }
  const toss = (f, dir, up) => { f.loft = { v: V(dir.x * R(4.5, 6.5), up * R(.85, 1.15), dir.z * R(4.5, 6.5)), y: f.p.y, s: 0, w: R(2.2, 4) * (Math.random() < .5 ? -1 : 1), t: 0 }; f.kv.set(0, 0, 0); G.lofts = (G.lofts || 0) + 1; }; F.toss = toss;
  function foeTick(dt) {
    for (const f of A.foes) { if (f.dead) { for (const q of f.bot.bits || []) q.v.y += 11.4 * dt; continue; } if (f.gone || f.kind !== 'husk') continue; const l = f.loft; if (f !== me.held) feet(f.bot, f.yaw, false); if (!l) continue; if (f === me.held) { f.loft = null; f.bot.root.rotation.x = 0; continue; } f.stun = max(f.stun || 0, .3); l.t += dt; l.v.y -= 3.6 * dt; f.p.x += l.v.x * dt; f.p.z += l.v.z * dt; W.mode.air = f.p; const y0 = l.y + l.v.y * dt; f.p.y = y0; W.solid(f.p, .6); W.mode.air = F.air ? me.p : null; l.y = f.p.y = y0; l.s += l.w * dt; const g = hgt(f.p.x, f.p.z), r = f.bot.root; f.gy = f.p.y; r.rotation.x = l.s; const s = f.bot.s, up = 1.0 * s; r.position.set(f.p.x - sin(f.yaw) * sin(l.s) * up, f.p.y + up - cos(l.s) * up, f.p.z - cos(f.yaw) * sin(l.s) * up);
      if (f.p.y <= g && l.v.y < 0) { f.p.y = f.gy = g; f.loft = null; r.rotation.x = 0; r.position.copy(f.p); f.stun = .7; f.bot.play('stagger', true); L.dust(f.p.x, g, f.p.z, 34, 3.2, { w: .5 }); L.print(2, f.p.x, f.p.z, R(0, 6), 1.8, 1.8, .6); at('slam', f.p, { vol: .5, pitch: 1.2 }); if (!side(f.p.x, f.p.z, .5)) { f.hurt(999, V(0, 0, 1), true); continue; } f.hp -= 8; if (f.hp <= 0) { f.hp = 1; f.hurt(50, v1.set(l.v.x, 0, l.v.z).normalize().clone()); } } }
  }

  /* ---------- Dot ---------- */
  C.dot = null; C.dotOn = () => { if (C.dot) return; const b = new A.Bot('drone', { scale: .72 }); b.tick = () => false; b.u.uTint.value.set(.22, .85, 1, 1); L.sunMat(b.mat); C.dot = { b, p: me.p.clone().add(V(1.5, 1.9, 0)), v: V(), t: 0, film: null, lead: null }; }; C.dotOff = () => { if (C.dot) { C.dot.b.free(); C.dot = null; } }; C.dotSnap = () => { if (C.dot) { C.dot.p.copy(me.p).add(V(1.5, 1.9, 0)); C.dot.v.set(0, 0, 0); } };
  function dotTick(dt) { const q = C.dot; if (!q) return; q.t += dt; const b = q.b; if (q.film) q.film(q, dt); else { const s = q.side = M.x > .25 ? 1 : M.x < -.25 ? -1 : q.side || 1; if (q.lead) v1.copy(q.lead); else v1.set(me.p.x - cos(me.h) * 1.5 * s - sin(me.h) * .1, me.p.y + 2.05 + sin(q.t * 1.3) * .14, me.p.z + sin(me.h) * 1.5 * s - cos(me.h) * .1); v1.y = max(v1.y, hgt(v1.x, v1.z) + 1.3); v1.sub(q.p); if (v1.length() > 40) { q.p.add(v1); q.v.set(0, 0, 0); } q.v.lerp(v1.multiplyScalar(4.2), 1 - exp(-dt * 6)); q.p.addScaledVector(q.v, dt); if (me.lock) me.lock.center(v2).sub(q.p); else v2.set(sin(me.h), 0, cos(me.h)); const y = atan2(v2.x, v2.z); q.y = (q.y ?? y) + wrap(y - (q.y ?? y)) * min(1, dt * 5); b.root.rotation.set(0, q.y, 0, 'YXZ'); } b.root.position.copy(q.p); b.b.ring.rotation.z += dt * 2.2; b.u.uDis.value = A.film ? 0 : clamp((1.7 - q.p.distanceTo(cam)) / .6, 0, 1.1); }

  /* ---------- the heavy arm ---------- */
   F.setArm = (n) => { F.arm = n ? 1 : 0; arm.visible = !!n; arm.scale.setScalar(1); arm.position.set(0, 0, 0); arm.rotation.set(0, 0, 0); };
  F.tick = (dt) => { if (!A.film || F.walkFilm) feet(bot, me.yaw, true); waveTick(dt); foeTick(dt); dotTick(dt); if (F.arm) { const k = F.air ? 2.2 : me.dashCd > 0 ? .35 : 1; arm.userData.glow.color.setRGB(.4 * k, 2.2 * k, 3 * k); } };
  F.clear = () => { F.snap(); if (bot) bot.gait = 1; F.walkFilm = false; C.shade = null; };
  return F;
}
