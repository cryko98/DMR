/* Mind over Mars — chapter five: flying without weight. The robot glides towards the cursor and brakes by itself; the camera keeps the
   horizon level. His body is posed here, on top of the recorded movements: float, glide, brake, dash, strike. */
import * as THREE from 'three';
import { gfx, U, noMirror, scene } from './gfx.js';
import { audio } from './audio.js';
import * as W from './world5.js';
const { sin, cos, abs, min, max, hypot, atan2, PI, exp } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, damp = THREE.MathUtils.damp, wrap = (a) => atan2(sin(a), cos(a)), R = (a, b) => a + Math.random() * (b - a);
const v1 = V(), v2 = V(), v3 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler(), UP = V(0, 1, 0);

/* ---------- poses: [x, y, z] of each joint. A thigh forward is -x, a bent knee +x, an arm forward -x, out to the side z (left +, right -) ---------- */
const POSE = {
  float: { hips: [.06, 0, 0], chest: [.10, 0, 0], head: [-.06, 0, 0], armL: [-.42, 0, .48], foreL: [-.75, 0, 0], handL: [-.1, 0, 0], armR: [-.3, 0, -.52], foreR: [-.85, 0, 0], handR: [-.1, 0, 0], legL: [-.62, 0, .10], shinL: [1.02, 0, 0], footL: [.45, 0, 0], legR: [-.18, 0, -.10], shinR: [.72, 0, 0], footR: [.55, 0, 0] },
  glide: { hips: [.05, 0, 0], chest: [-.12, 0, 0], head: [-.45, 0, 0], armL: [.42, 0, .42], foreL: [-.3, 0, 0], handL: [0, 0, 0], armR: [.5, 0, -.38], foreR: [-.32, 0, 0], handR: [0, 0, 0], legL: [.06, 0, .07], shinL: [.28, 0, 0], footL: [.8, 0, 0], legR: [.2, 0, -.07], shinR: [.52, 0, 0], footR: [.85, 0, 0] },
  brake: { hips: [-.1, 0, 0], chest: [.28, 0, 0], head: [.05, 0, 0], armL: [-.75, 0, .85], foreL: [-.5, 0, 0], handL: [-.4, 0, 0], armR: [-.75, 0, -.85], foreR: [-.5, 0, 0], handR: [-.4, 0, 0], legL: [-1.0, 0, .14], shinL: [.75, 0, 0], footL: [-.15, 0, 0], legR: [-.7, 0, -.14], shinR: [.6, 0, 0], footR: [-.1, 0, 0] },
  dash: { hips: [.1, 0, 0], chest: [-.05, 0, 0], head: [-.75, 0, 0], armL: [.85, 0, .22], foreL: [-.1, 0, 0], handL: [.1, 0, 0], armR: [.85, 0, -.22], foreR: [-.1, 0, 0], handR: [.1, 0, 0], legL: [.16, 0, .03], shinL: [.08, 0, 0], footL: [1.0, 0, 0], legR: [.22, 0, -.03], shinR: [.14, 0, 0], footR: [1.0, 0, 0] },
  strike: { hips: [.1, 0, 0], head: [-.1, 0, 0], legL: [-.95, 0, .12], shinL: [1.35, 0, 0], footL: [.5, 0, 0], legR: [.42, 0, -.1], shinR: [.55, 0, 0], footR: [.8, 0, 0] },
  hold: { hips: [0, 0, 0], chest: [-.06, -.22, 0], head: [-.02, .15, 0], armL: [-1.62, 0, .22], foreL: [-.25, 0, 0], handL: [-.5, 0, 0], armR: [-.25, 0, -.62], foreR: [-.9, 0, 0], handR: [0, 0, 0], legL: [-.5, 0, .12], shinL: [.9, 0, 0], footL: [.5, 0, 0], legR: [-.05, 0, -.12], shinR: [.55, 0, 0], footR: [.6, 0, 0] },
  aim: { hips: [0, 0, 0], chest: [.02, -.3, 0], head: [0, .25, 0], armL: [-1.5, 0, -.2], foreL: [-.06, 0, 0], handL: [0, 0, 0], armR: [-.2, 0, -.5], foreR: [-1.1, 0, 0], handR: [0, 0, 0], legL: [-.5, 0, .1], shinL: [.95, 0, 0], footL: [.5, 0, 0], legR: [.1, 0, -.1], shinR: [.6, 0, 0], footR: [.7, 0, 0] },
  hurt: { hips: [-.2, 0, 0], chest: [-.4, .4, .15], head: [-.3, .3, 0], armL: [-.5, 0, 1.1], foreL: [-.6, 0, 0], handL: [0, 0, 0], armR: [-.6, 0, -1.1], foreR: [-.6, 0, 0], handR: [0, 0, 0], legL: [-.8, 0, .2], shinL: [.9, 0, 0], footL: [.3, 0, 0], legR: [-.4, 0, -.2], shinR: [1.1, 0, 0], footR: [.4, 0, 0] },
  reach: { hips: [.1, 0, 0], chest: [-.1, .25, 0], head: [-.35, 0, 0], armL: [.2, 0, .4], foreL: [-.5, 0, 0], handL: [0, 0, 0], armR: [-2.5, 0, -.1], foreR: [-.15, 0, 0], handR: [0, 0, 0], legL: [.1, 0, .06], shinL: [.4, 0, 0], footL: [.8, 0, 0], legR: [.25, 0, -.06], shinR: [.7, 0, 0], footR: [.8, 0, 0] },
  out: { hips: [.15, 0, 0], chest: [.2, 0, 0], head: [-.25, 0, 0], armL: [-.5, 0, .95], foreL: [-.35, 0, 0], handL: [0, 0, 0], armR: [-.5, 0, -.95], foreR: [-.35, 0, 0], handR: [0, 0, 0], legL: [-.9, 0, .12], shinL: [1.2, 0, 0], footL: [.4, 0, 0], legR: [.1, 0, -.08], shinR: [.4, 0, 0], footR: [.6, 0, 0] },
};
const LEG = new Set(['legL', 'shinL', 'footL', 'legR', 'shinR', 'footR', 'hips']), JN = ['hips', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'];

/* the pack and the two leg jets, as he put them on before the launch */
function gear() {
  const pack = W.builder(), leg = W.builder(), G = [.5, .52, .56], D = [.16, .17, .19], O = [.95, .45, .1]; for (const s of [-1, 1]) { pack.tube('steel', s * .15, .02, 0, .088, .42, G, { n: 16 }); pack.ball('steel', s * .15, .23, 0, .088, G, { n: 16, m: 6, t1: PI / 2 }); pack.tube('steel', s * .15, -.25, 0, .07, .13, D, { n: 16, r2: .05 }); pack.tube('steel', s * .15, .1, 0, .093, .03, O, { n: 16 }); pack.box('steel', s * .285, .1, 0, .16, .2, .04, G, { rz: s * -.5 }); pack.glow(s * .15, -.12, -.088, .03, .12, .01, 0x6fe4ff); } pack.box('steel', 0, .04, .05, .2, .4, .1, D); pack.box('gold', 0, .12, -.02, .1, .18, .1, [1, 1, 1]); pack.glow(0, .12, -.075, .05, .05, .012, 0x6fe4ff);
  leg.tube('steel', 0, 0, 0, .05, .22, G, { n: 12 }); leg.tube('steel', 0, -.14, 0, .055, .08, D, { n: 12, r2: .036 }); leg.ball('steel', 0, .11, 0, .05, G, { n: 12, m: 5, t1: PI / 2 }); leg.box('steel', 0, .02, .05, .05, .14, .06, D); leg.glow(0, .05, -.05, .016, .07, .008, 0x6fe4ff); const A = new THREE.Group(), B = new THREE.Group(); pack.end(A); leg.end(B); return [A, B, B.clone()];
}

export function makeFlight(A) {
  const { G, me, M, cfg, fx, sfx, COL } = A, HIP = .98;
  const F = { p: V(0, W.H, 0), v: V(), h: 0, lean: 0, bank: 0, pit: 0, yaw: 0, pose: 'float', w: {}, film: null, rg: null, way: null, dash: null, thr: 0, cx: 0, cy: 0, face: null, faceT: 0, tv: 0, t: 0, out: 0, kick: V(), speed: 0 }; for (const k in POSE) F.w[k] = k === 'float' ? 1 : 0;
  const bot = me.bot; /* set later: the robot is made after the story */

  /* ---------- the body ---------- */
  let gr = null; const fl = []; let fm = null;
  F.dress = () => {
    const b = me.bot; if (!b || b.fly) return; b.fly = true; for (const k of ['mkchest', 'mkforeL', 'mkforeR']) b.show(k, 1); gr = gear(); const [pack, lL, lR] = gr; b.b.chest.add(pack); pack.position.set(0, .2, -.235); b.b.shinL.add(lL); lL.position.set(0, -.2, -.115); b.b.shinR.add(lR); lR.position.set(0, -.2, -.115);
    fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0 }, uT: U.t }, vertexShader: 'varying vec3 n,e;varying float h;void main(){h=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,e;varying float h;uniform float k,uT;void main(){float f=pow(abs(dot(normalize(n),normalize(e))),1.4);float d=.75+.25*sin(h*34.+uT*60.);gl_FragColor=vec4(mix(vec3(.2,1.1,2.4),vec3(3.,4.,5.),h*h*h)*f*h*d*k,1.);}' });
    const fg = new THREE.CylinderGeometry(.06, .012, 1, 12, 4, true); fg.translate(0, -.5, 0); for (const [p, x, y, s] of [[pack, -.15, -.3, 1], [pack, .15, -.3, 1], [lL, 0, -.18, .6], [lR, 0, -.18, .6]]) { const m = new THREE.Mesh(fg, fm); m.position.set(x, y, 0); m.userData.s = s; m.visible = false; m.renderOrder = 7; m.frustumCulled = false; p.add(m); fl.push(m); }
    b.feet = () => {}; const was = b.tick.bind(b); b.tick = (dt, o) => { const r = was(dt, { ...o, v: 0 }); F.body(dt); return r; };
  };
  /* which pose, how much of it; the recorded arms of a sword stroke stay, the legs are always ours */
  F.body = (dt) => {
    const b = me.bot, act = b.act, sw = /^(punch|fin|rush|block|slam)/.test(act || ''), toss = act === 'toss'; F.t += dt; let want = F.film?.pose || F.force; if (!want) { const s = F.v.length(), br = F.speed > 5 && s < F.speed - .6 ? 1 : 0; want = me.dead ? 'hurt' : F.hurt > 0 ? 'hurt' : F.dash ? 'dash' : sw ? 'strike' : F.aimT > 0 ? 'aim' : me.held ? 'hold' : s > 4.2 ? 'glide' : F.brakeT > 0 ? 'brake' : 'float'; }
    F.aimT = max(0, (F.aimT || 0) - dt); F.hurt = max(0, (F.hurt || 0) - dt); const k = 1 - exp(-dt * (/dash|strike|hurt|aim/.test(want) ? 13 : F.film ? F.film.rate || 4 : 5)); let sum = 0; for (const n in F.w) { F.w[n] += ((n === want ? 1 : 0) - F.w[n]) * k; if (F.w[n] < .002) F.w[n] = 0; sum += F.w[n]; }
    const t = F.t, sway = { hips: [sin(t * .7) * .04, sin(t * .43) * .06, sin(t * .53) * .05], chest: [sin(t * .9 + 1) * .035, sin(t * .5 + 2) * .05, 0], armL: [sin(t * .8 + .5) * .09, 0, sin(t * .63) * .07], armR: [sin(t * .74 + 2.2) * .09, 0, sin(t * .58 + 1) * .07], foreL: [sin(t * .9) * .07, 0, 0], foreR: [sin(t * .83 + 2) * .07, 0, 0], legL: [sin(t * .66 + 1.3) * .08, 0, sin(t * .4) * .03], legR: [sin(t * .6 + 3.1) * .08, 0, sin(t * .44 + 2) * .03], shinL: [sin(t * .71 + 2) * .08, 0, 0], shinR: [sin(t * .68 + .4) * .08, 0, 0] }, still = clamp(1 - F.w.dash - F.w.strike, 0, 1);
    for (const n of JN) { let x = 0, y = 0, z = 0, w = 0; for (const a in F.w) { const q = F.w[a] && POSE[a][n]; if (q) { x += q[0] * F.w[a]; y += q[1] * F.w[a]; z += q[2] * F.w[a]; w += F.w[a]; } } const B = b.b[n]; if (!B) continue; if (w < .001) continue; x /= w; y /= w; z /= w; const s = sway[n]; if (s) { x += s[0] * still; y += s[1] * still; z += s[2] * still; } if (n === 'head') { x += clamp(b.lookX, -.5, .5) * .5; y += clamp(b.lookY, -1, 1) * .55; } const mine = LEG.has(n) ? 1 : sw || toss ? .12 : 1; q1.setFromEuler(e1.set(x, y, z, 'YXZ')); const K = (F.q ||= {})[n] ||= q1.clone(); K.slerp(q1, 1 - exp(-dt * 16)); (F.m ||= {})[n] = damp(F.m[n] ?? mine, mine, 14, dt); B.quaternion.slerp(K, F.m[n]); }
    b.b.hips.position.set(0, b.hipY, 0); if (b.root.parent && b.root.visible !== undefined) place();
    const v = fm.uniforms.k.value = damp(fm.uniforms.k.value, F.film ? F.film.thr || 0 : F.dash ? 1.5 : F.thr, 10, dt); for (const m of fl) { m.visible = v > .03; m.scale.set(1 + v * .4, (.2 + v * 1.0) * m.userData.s * R(.9, 1.1), 1 + v * .4); } A.loop('jets', G.mode === 'play' && !G.paused ? clamp(v * .7, 0, .7) : 0);
  };
  const place = () => { const r = me.bot.root, f = F.film; if (f?.free) return; q1.setFromEuler(e1.set(F.lean, F.yaw, F.bank, 'YXZ')); r.quaternion.copy(q1); r.position.copy(F.p).sub(v1.set(0, HIP, 0).applyQuaternion(q1)); me.p.set(F.p.x, F.p.y - HIP, F.p.z); me.yaw = F.yaw; r.updateMatrixWorld(true); };
  F.place = place;
  F.put = (x, y, z, h = 0) => { F.p.set(x, y, z); F.v.set(0, 0, 0); F.kick.set(0, 0, 0); F.h = F.yaw = me.h = h; F.lean = F.bank = F.pit = F.tv = F.cx = F.cy = F.thr = 0; F.dash = null; F.hurt = F.aimT = F.brakeT = 0; F.face = null; place(); A.snap(); };

  /* ---------- flying ----------
     F.rg, the region: { c: [x, y] middle of the way, r: free radius, z0, z1, cruise, turn: may I look around, to: V or function to face, dist: stay this far in front of it, lat, in: inside the station, cam: [back, up] } */
  const dz = (v, d) => abs(v) < d ? 0 : Math.sign(v) * ((abs(v) - d) / (1 - d));
  F.fwd = (o, h = F.h) => o.set(sin(h), 0, cos(h)); F.right = (o, h = F.h) => o.set(-cos(h), 0, sin(h));
  F.tick = (dt) => {
    F.brakeT = max(0, (F.brakeT || 0) - dt); if (F.film) { const f = F.film; f.tick?.(dt); place(); return; } const g = F.rg; if (!g || dt <= 0) return; const on = G.mode === 'play' && !A.film && !me.dead; let mx = on && M.armed && !M.ui ? M.x : 0, my = on && M.armed && !M.ui ? M.y : 0; if (g.still) mx = my = 0;
    F.cx = damp(F.cx, dz(mx, .07), 5, dt); F.cy = damp(F.cy, dz(my, .07), 5, dt);
    /* the view: it turns with the cursor, or it faces what matters */
    let turn = 0, pit = F.cy * .2; const to = g.to && (typeof g.to === 'function' ? g.to(v3) : g.to); if (to) { const a = atan2(to.x - F.p.x, to.z - F.p.z), d = hypot(to.x - F.p.x, to.z - F.p.z); turn = clamp(wrap(a - F.h) * 1.8, -1.1, 1.1); pit = clamp(atan2(to.y - F.p.y - 1, max(6, d)), -.5, .5) * .75 + F.cy * .05; }
    else { const ax = abs(mx); if (ax > .14) turn = -Math.sign(mx) * ((ax - .14) / .86) ** 1.4 * 1.35 * cfg.turn; const w = F.way; if (w && on && M.armed && ax < .26) { const a = atan2(w.p.x - F.p.x, w.p.z - F.p.z), d = hypot(w.p.x - F.p.x, w.p.z - F.p.z); if (d > 2) turn += clamp(wrap(a - F.h) * 1.1, -.8, .8) * (1 - ax / .26); pit += clamp(atan2(w.p.y - F.p.y, max(4, d)), -.4, .4) * .7; } if (g.head != null) turn += clamp(wrap(g.head - F.h) * (ax < .14 ? 1.4 : .5), -.8, .8); }
    F.tv = damp(F.tv, turn, 4.5, dt); F.h = wrap(F.h + F.tv * dt); me.h = F.h; F.pit = damp(F.pit, pit, 3, dt);
    const fw = F.fwd(v1), rt = F.right(v2), lat = g.lat ?? 8.5; let vf = on && M.armed ? g.cruise ?? 0 : 0, up = F.cy * lat * .85, sd = F.cx * lat;
    /* help: near the light he is drawn to it, and he slows down by himself before he gets there */
    const w = F.way; if (w && vf) { v3.copy(w.p).sub(F.p); const d = v3.length(), a = abs(wrap(atan2(v3.x, v3.z) - F.h)), k = clamp(1.25 - hypot(mx, my) * 1.5, 0, 1); vf *= clamp((d - (w.stop ?? 0)) / 9, w.stop ? 0 : .5, 1) * clamp(1.3 - a * .8, .15, 1); up += clamp(v3.y * .8, -6, 6) * k; sd += clamp(v3.dot(rt) * .7, -6, 6) * k * (a < 1.2 ? 1 : 0); }
    if (to && g.dist) { const d = hypot(to.x - F.p.x, to.z - F.p.z); vf = clamp((d - g.dist) * .8, -7, 9); }
    v3.set(0, up, 0).addScaledVector(fw, vf).addScaledVector(rt, sd); const s0 = F.v.length(), s1 = v3.length(); if (s0 > 5 && s1 < s0 - 3) F.brakeT = .5; F.v.lerp(v3, 1 - exp(-dt * (s1 > s0 ? 1.7 : 2.3)));
    if (F.dash) { const q = F.dash; q.t += dt; const k = clamp(1 - q.t / q.T, 0, 1); F.kick.copy(q.d).multiplyScalar(q.v * k ** .7); if (q.t >= q.T) { F.dash = null; F.v.addScaledVector(q.d, 5); F.brakeT = .5; } } else F.kick.multiplyScalar(exp(-dt * 3.2));
    F.p.addScaledVector(F.v, dt).addScaledVector(F.kick, dt); border(g, dt);
    /* the body follows: it leans into the flight, banks a little and looks where the cursor is */
    const vx = F.v.dot(fw) + F.kick.dot(fw), vs = F.v.dot(rt) + F.kick.dot(rt), vy = F.v.y + F.kick.y, sp = hypot(vx, vs, vy); F.speed = damp(F.speed, sp, 4, dt); let yaw = F.h, k = 3.5; if (F.faceT > 0) { F.faceT -= dt; yaw = F.face; k = 13; } else if (F.dash) { yaw = F.h - atan2(vs, max(2, abs(vx))) * (vx < -2 ? 0 : 1); k = 9; } else yaw = F.h - clamp(vs * .055, -.6, .6);
    F.yaw += wrap(yaw - F.yaw) * (1 - exp(-dt * k)); const glide = clamp((sp - 2) / 8, 0, 1); let lean = clamp(vx * .05, -.3, .8) - clamp(vy * .035, -.35, .35) * (.3 + glide); if (F.dash) lean = vx > 4 ? 1.15 - clamp(vy * .04, -.5, .5) : clamp(.35 - vy * .03, -.3, .7); if (F.brakeT > 0 && !F.dash) lean = min(lean, -.12); if (F.faceT > 0 && !F.dash) lean = .12; if (me.dead) lean = F.lean + dt * .3; F.lean = damp(F.lean, lean, F.dash ? 9 : 3, dt); F.bank = damp(F.bank, clamp(vs * .035, -.45, .45), 3.2, dt); F.thr = damp(F.thr, on ? clamp(v3.sub(F.v).length() * .11 + sp * .035, 0, .9) : 0, 6, dt);
    me.bot.lookY = wrap(F.h - F.yaw) * .6 - F.cx * .35; me.bot.lookX = clamp(-F.cy * .5 - F.pit * .5, -.5, .5); me.v.set(0, 0, 0); place();
  };
  /* soft edges: first a gentle push back, then a wall nobody feels */
  function border(g, dt) {
    F.out = 0; if (g.in) { const r = W.radius(F.p.z) - 1.15, x = F.p.x, y = F.p.y - W.HI, d = hypot(x, y); if (d > r) { const k = r / d; F.p.x = x * k; F.p.y = W.HI + y * k; const o = (F.v.x * x + F.v.y * y) / d; if (o > 0) { F.v.x -= x / d * o; F.v.y -= y / d * o; } } for (const q of W.innDoor) if (q.k < .8 && abs(F.p.z - q.z) < 1.5) F.p.z = q.z + (F.side(q.z) ? 1.5 : -1.5); }
    else if (g.r) { const x = F.p.x - g.c[0], y = F.p.y - g.c[1], d = hypot(x, y), e = d - g.r * .8; if (e > 0) { const k = clamp(e / (g.r * .2), 0, 1); F.out = k; const o = (F.v.x * x + F.v.y * y) / d, push = o > 0 ? o * k : 0, kk = (F.kick.x * x + F.kick.y * y) / d; F.v.x -= x / d * (push + k * 2.5 * dt); F.v.y -= y / d * (push + k * 2.5 * dt); if (kk > 0) { F.kick.x -= x / d * kk * k; F.kick.y -= y / d * kk * k; } if (d > g.r) { F.p.x -= x * (d - g.r) / d; F.p.y -= y * (d - g.r) / d; } } }
    for (const [lim, s] of [[g.z0, -1], [g.z1, 1]]) if (lim != null) { const e = (F.p.z - lim) * s + 5; if (e > 0) { const k = clamp(e / 5, 0, 1); if (F.v.z * s > 0) F.v.z *= 1 - k; if (F.kick.z * s > 0) F.kick.z *= 1 - k; F.out = max(F.out, k); if (e > 5) F.p.z = lim; } }
    /* at the edge the view comes round to the middle again */
    if (F.out > .25 && g.turn && !g.to) { const t = F.way ? F.way.p : v1.set(g.c[0], 0, ((g.z0 ?? F.p.z) + (g.z1 ?? F.p.z)) / 2), a = wrap(atan2(t.x - F.p.x, t.z - F.p.z) - F.h); F.h = wrap(F.h + clamp(a, -1, 1) * F.out * 1.1 * dt); }
    for (const s of F.solids) { v1.copy(F.p).sub(s.p); const d = v1.length(), r = s.r + .8; if (d < r && d > .01) { v1.multiplyScalar(1 / d); F.p.addScaledVector(v1, (r - d) * min(1, dt * 9)); const o = F.v.dot(v1); if (o < 0) F.v.addScaledVector(v1, -o); s.hit?.(v1, dt); } }
  }
  F.side = (z) => F.last >= z; F.solids = [];
  F.mark = () => { F.last = F.p.z; };
  /* a push of the jets: towards the cursor, or to an enemy that is close */
  F.go = (d, v = 24, T = .5) => { F.dash = { t: 0, T, v, d: d.clone().normalize() }; me.inv = max(me.inv, T + .1); gfx.rush = .55; sfx('dash', { vol: .8 }); sfx('jet', { vol: .5 }); for (const s of [-1, 1]) { me.bot.at3('chest', v3, -.1, -.3); v3.x += s * .15; fx.glow(v3.x, v3.y, v3.z, .9, COL.CY, .22); fx.puff(v3.x, v3.y, v3.z, 3, .35, [.16, .2, .26], .4, 1.5); } };
  F.cursorDir = (o) => o.set(M.x, M.y, .5).unproject(A.camera).sub(A.camera.position).normalize();

  /* ---------- the lens ---------- */
  F.view = (cs, cl) => {
    const g = F.rg || {}, [b, u] = g.cam || [5.6, 1.25], fw = F.fwd(v1), rt = F.right(v2), L = g.look ?? 16, sp = clamp(F.speed / 14, 0, 1); cs.copy(F.p).addScaledVector(fw, -b - sp * (g.in ? .3 : .9)).addScaledVector(rt, -F.cx * .7); if (g.side) { cs.addScaledVector(rt, g.side * 2.5); }  cs.y += u - F.pit * b * .55 - F.cy * .35; cl.copy(F.p).addScaledVector(fw, L).addScaledVector(rt, F.cx * 2.2 + (g.side || 0) * 2.5); cl.y += (g.ly ?? 1.2) + Math.tan(F.pit) * L + F.cy * 1.2;
    if (g.in) { for (let i = 0; i < 2; i++) { const r = W.radius(cs.z) - .55, x = cs.x, y = cs.y - W.HI, d = hypot(x, y); if (d > r) { cs.x = x * r / d; cs.y = W.HI + y * r / d; } } for (const q of W.innDoor) if (q.k < .8 && (F.p.z > q.z) !== (cs.z > q.z)) cs.z = q.z + (F.p.z > q.z ? .5 : -.5); let d = cs.distanceTo(F.p); if (d < 3) { cs.z -= (fw.z < 0 ? -1 : 1) * (3 - d); d = 3; } const k = clamp((5.2 - d) / 2.6, 0, .85); if (k > 0) cl.lerp(v3.copy(F.p).setY(F.p.y + .5), k); /* close to a wall the lens looks at him, not over him */ }
    { const a = v1.copy(F.p).sub(cs).normalize(), b = v2.copy(cl).sub(cs), L = b.length(), g = b.normalize().angleTo(a); if (g > .36) cl.copy(cs).addScaledVector(b.lerp(a, 1 - .36 / g).normalize(), L); } /* never let him slip out of the picture */
    return (g.fov || 58) + sp * 4;
  };
  return F;
}
