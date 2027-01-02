/* Mind over Mars — chapter seven: the jets (the ones of chapter four, on the ground of Mars). One click of the ability flies to the place under the cursor; a second click in the
   air gives one more push. The landing place is always shown, and the next platform pulls the aim towards it. */
import * as THREE from 'three';
import { scene, gfx, U, noMirror, light } from './gfx.js';
import * as W from './world7.js';
const { sin, cos, abs, min, max, hypot, atan2, PI } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => atan2(sin(a), cos(a)), R = (a, b) => a + Math.random() * (b - a);
const v1 = V(), v2 = V(), v3 = V(), v4 = V(), o1 = { x: 0, y: 0, z: 0 };
export const ONE = 15.5, TWO = 24.5, UP1 = 6.6, UP2 = 10.5;
const GREY = [.5, .52, .56], DARK = [.12, .125, .14], ORA = [.95, .45, .1];

/* the pack and the two leg jets, made of plain parts */
function parts() {
  const pack = W.builder(0), leg = W.builder(0); for (const s of [-1, 1]) { pack.tube('steel', s * .15, .02, 0, .088, .42, GREY, { n: 16 }); pack.ball('steel', s * .15, .23, 0, .088, GREY, { n: 16, m: 6, t1: PI / 2 }); pack.tube('steel', s * .15, -.25, 0, .07, .13, DARK, { n: 16, r2: .05 }); pack.tube('steel', s * .15, .1, 0, .093, .03, ORA, { n: 16 }); pack.box('steel', s * .285, .1, .0, .16, .2, .04, GREY, { rz: s * -.5 }); pack.glow(s * .15, -.12, -.088, .03, .12, .01, 0x6fe4ff); } pack.box('steel', 0, .04, .05, .2, .4, .1, DARK); pack.box('paint', 0, .12, -.02, .1, .18, .1, ORA); pack.glow(0, .12, -.075, .05, .05, .012, 0x6fe4ff);
  leg.tube('steel', 0, 0, 0, .05, .22, GREY, { n: 12 }); leg.tube('steel', 0, -.14, 0, .055, .08, DARK, { n: 12, r2: .036 }); leg.ball('steel', 0, .11, 0, .05, GREY, { n: 12, m: 5, t1: PI / 2 }); leg.box('steel', 0, .02, .05, .05, .14, .06, DARK); leg.glow(0, .05, -.05, .016, .07, .008, 0x6fe4ff);
  const A = new THREE.Group(), B = new THREE.Group(); pack.end(A); leg.end(B); return [A, B, B.clone()];
}
const flameM = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0 }, uT: U.t }, vertexShader: 'varying vec3 n,e;varying float h;void main(){h=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,e;varying float h;uniform float k,uT;void main(){float f=pow(abs(dot(normalize(n),normalize(e))),1.4);float d=.75+.25*sin(h*34.+uT*60.);gl_FragColor=vec4(mix(vec3(.2,1.1,2.4),vec3(3.,4.,5.),h*h*h)*f*h*d*k,1.);}' });

export function makeJets(A) {
  const { G, me, M, fx, sfx, tip, untip, say, after, cfg, camera, cam, light: lit, COL } = A;
  const Gy = (x, z) => W.groundAt(v4.set(x, me.p.y, z));
  const J = { on: false, air: null, last: V(), pad: null, next: null, aim: V(), q: null, far: false, ok: false, n: 0, cd: 0, lim: null, told: 0, wind: 0, gear: null, fell: 0 };
  /* ---------- what I wear ---------- */
  const [pack, lL, lR] = parts(), fm = flameM(), fg = new THREE.CylinderGeometry(.06, .012, 1, 12, 4, true); fg.translate(0, -.5, 0); const fl = []; const flame = (p, x, y, z, s) => { const m = new THREE.Mesh(fg, fm); m.position.set(x, y, z); m.userData.s = s; m.visible = false; m.renderOrder = 7; m.frustumCulled = false; p.add(m); fl.push(m); };
  flame(pack, -.15, -.3, 0, 1); flame(pack, .15, -.3, 0, 1); flame(lL, 0, -.18, 0, .6); flame(lR, 0, -.18, 0, .6); J.gear = { pack, lL, lR }; J.fl = fl; J.fm = fm;
  J.wear = (on) => { const b = me.bot.b; J.on = !!on; if (on) { b.chest.add(pack); pack.position.set(0, .2, -.235); pack.rotation.set(0, 0, 0); b.shinL.add(lL); lL.position.set(.0, -.2, -.115); lL.rotation.set(0, 0, 0); b.shinR.add(lR); lR.position.set(0, -.2, -.115); lR.rotation.set(0, 0, 0); pack.visible = lL.visible = lR.visible = true; for (const q of [pack, lL, lR]) q.scale.setScalar(1); } else for (const q of [pack, lL, lR]) q.removeFromParent(); J.stop(); };
  let th = 0; J.thrust = (k) => { th = k; };
  J.flames = (dt) => { const k = J.air && !J.air.fall ? J.air.p : th; fm.uniforms.k.value = THREE.MathUtils.damp(fm.uniforms.k.value, k, 14, dt); const v = fm.uniforms.k.value; for (const m of fl) { m.visible = v > .02; m.scale.set(1 + v * .4, (.25 + v * 1.1) * m.userData.s * (.9 + Math.random() * .2), 1 + v * .4); } A.loop('jets', A.film || G.mode === 'play' ? clamp(v * .8, 0, .8) : 0); };
  J.stop = () => { J.air = null; W.mode.air = null; J.fell = 0; J.cd = 0; };

  /* ---------- the mark where I will land ---------- */
  const ring = new THREE.Group(), rm = new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 2.6, 3.2), transparent: true, opacity: .9, depthWrite: false, fog: false }), r1 = new THREE.Mesh(new THREE.RingGeometry(.62, .74, 40).rotateX(-PI / 2), rm), r2 = new THREE.Mesh(new THREE.RingGeometry(.2, .28, 24).rotateX(-PI / 2), rm);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.5, .68, 3.2, 24, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: rm.color }, uT: U.t }, vertexShader: 'varying float h;void main(){h=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float h;uniform vec3 c;uniform float uT;void main(){gl_FragColor=vec4(c*pow(max(0.,1.-h),2.2)*(.13+.07*sin(h*22.-uT*7.)),1.);}' })); post.position.y = 1.6; ring.add(r1, r2, post); ring.visible = false; ring.renderOrder = 6; scene.add(ring); noMirror.push(ring); J.ring = ring;

  /* ---------- which place is meant ---------- */
  const ray = new THREE.Raycaster(), pl = new THREE.Plane(V(0, 1, 0), 0);
  const scr = (p) => { v4.copy(p); v4.y += .2; v4.project(camera); return v4.z < 1 ? hypot((v4.x - M.x) * innerWidth / innerHeight, v4.y - M.y) : 9; };
  function spot(q, out) { pl.constant = -q.y; if (!ray.ray.intersectPlane(pl, v1) || v1.distanceTo(cam) > 90) { /* the cursor is over the sky: the nearest edge */ v1.copy(ray.ray.direction).multiplyScalar(30).add(ray.ray.origin); } q.clampTo(v1, 1.0, o1); return out.set(o1.x, q.y, o1.z); }
  const reach = (p, two) => { const d = hypot(p.x - me.p.x, p.z - me.p.z), u = p.y - me.p.y; return two ? d < TWO && u < UP2 : d < ONE && u < UP1; };
  const near = (q, p) => { q.clampTo(me.p, .9, o1); const d = hypot(o1.x - me.p.x, o1.z - me.p.z); /* too far to the chosen point: the nearest point that can be reached in one push, when there is one */ if (!reach(p) && d < ONE - 1 && q.y - me.p.y < UP1) { const dx = p.x - o1.x, dz = p.z - o1.z; for (let k = .9; k >= 0; k -= .1) { v2.set(o1.x + dx * k, q.y, o1.z + dz * k); if (reach(v2)) return p.copy(v2); } } return p; };
  const best = V(), tmp = V();
  J.look = () => {
    J.q = null; J.ok = false; if (!J.on || G.mode !== 'play' || A.film || me.dead) return; ray.setFromCamera(v3.set(M.x, M.y, 0), camera); const cur = J.air ? J.air.q : J.pad; let bs = 9, bq = null; const L = me.lock;
    /* an enemy on my level: land on it */
    if (L && !J.air && L.kind === 'husk' && L.d < 12 && abs(L.p.y - me.p.y) < 1.6) { const q = W.padAt(L.p); if (q === J.pad) { J.ok = true; J.q = q; J.far = false; best.copy(L.p).setY(q ? q.y : Gy(L.p.x, L.p.z)); if (q) { q.clampTo(best, .8, o1); best.set(o1.x, q.y, o1.z); } J.aim.copy(best); return; } }
    for (const q of W.pads) { if (!q.on || q.tease) continue; spot(q, tmp); if (q !== cur) near(q, tmp); if (!reach(tmp, true) || tmp.y < me.p.y - 48) continue; let s = scr(tmp); if (q === cur) { q.mid(v2); s += .05; if (hypot(tmp.x - me.p.x, tmp.z - me.p.z) < 1.4) s += .25; } else if (q === J.next) s -= [.75, .45, .3][cfg.hard]; if (s < bs) { bs = s; bq = q; best.copy(tmp); } }
    /* plain ground */
    if (J.lim) { const g = J.lim; pl.constant = -me.p.y; if (ray.ray.intersectPlane(pl, v1)) { const dx = v1.x - me.p.x, dz = v1.z - me.p.z, d = hypot(dx, dz), k = min(1, 11 / (d || 1)); tmp.set(me.p.x + dx * k, 0, me.p.z + dz * k); } else tmp.set(me.p.x + sin(me.h) * 9, 0, me.p.z + cos(me.h) * 9); tmp.x = clamp(tmp.x, g[0], g[1]); tmp.z = clamp(tmp.z, g[2], g[3]); { const a = W.lim, s = { ...a }; Object.assign(a, { x0: g[0], x1: g[1], z0: g[2], z1: g[3] }); W.solid(tmp, .9); Object.assign(a, s); } tmp.y = Gy(tmp.x, tmp.z); if (tmp.y > -1 && reach(tmp, true)) { const s = scr(tmp) + (J.pad ? .12 : 0) - (J.next === 'ground' ? [.75, .45, .3][cfg.hard] : 0); if (s < bs) { bs = s; bq = null; best.copy(tmp); J.ground = true; } } }
    if (bs > (J.next ? 2.2 : 1.1)) return; J.q = bq; J.aim.copy(best); J.ok = true; J.far = !reach(best);
  };
  J.draw = (dt) => { const on = J.ok && !A.Q?.mode && !(J.air && (J.air.fall || J.air.n > 1)); ring.visible = on; post.visible = !G.fight; if (!on) return; const c = J.far ? [3.3, 1.5, .35] : [.5, 2.6, 3.2]; rm.color.setRGB(...c); ring.position.lerp(v1.copy(J.aim).setY(J.aim.y + .06), 1 - Math.exp(-dt * 22)); if (ring.position.distanceTo(J.aim) > 6) ring.position.copy(J.aim).setY(J.aim.y + .06); r1.scale.setScalar(1 + sin(G.t * 5) * .06); ring.rotation.y += dt; };

  /* ---------- the flight itself ---------- */
  function launch(to, q, far) {
    const a = me.p.clone(), d = hypot(to.x - a.x, to.z - a.z), dy = to.y - a.y, n = J.air ? J.air.n + 1 : 1, T = clamp(.62 + d * .036 + abs(dy) * .03, .62, far ? 1.75 : 1.35);
    /* round the rocket on its own circle, and around the edge of a deck that is right above */
    const rk = a.y > 8.5 && hypot(a.x - W.R0.x, a.z - W.R0.z) < 22 && hypot(to.x - W.R0.x, to.z - W.R0.z) < 22, A0 = atan2(a.x - W.R0.x, a.z - W.R0.z), A1 = atan2(to.x - W.R0.x, to.z - W.R0.z), r0 = hypot(a.x - W.R0.x, a.z - W.R0.z), r1 = hypot(to.x - W.R0.x, to.z - W.R0.z); let B = 0; if (rk && abs(wrap(A1 - A0)) > .35) B = 1.1; let over = false; if (q && dy > 2) { q.clampTo(a, -.6, o1); over = hypot(o1.x - a.x, o1.z - a.z) < .05; if (!over && q.kind === 'arc') { const w = wrap(A0 - q.mid0 - q.rot); over = abs(w) < q.hw + .12; } if (over && rk) B = (q.r1 || 12) + 1.5 - (r0 + r1) / 2; }
    J.air = { a, to: to.clone(), q, T: over ? T + .35 : T, t: 0, n, p: 1, far, hump: max(1.5, 1.5 + d * .1) + (over ? 2.6 : 0) + (dy < -3 ? 1 : 0), rk, A0, dA: wrap(A1 - A0), r0, r1, B, yaw: atan2(to.x - a.x, to.z - a.z), win: 0, e: 1 }; W.mode.air = me.p; if (q) J.to = q;
    /* up to a higher ledge: first up, then over its edge, never through it */
    if (q && q.r && dy > .6) { const A = J.air, R = q.r + 1.3; let ke = 0; for (; ke < 1; ke += .02) if (hypot(lerp(a.x, to.x, ke) - q.x, lerp(a.z, to.z, ke) - q.z) < R) break; if (ke > .02) for (let i = 0; i < 24; i++) { const k = ke ** (1 / A.e); if (lerp(a.y, to.y, k) + A.hump * 4 * k * (1 - k) >= q.y + .35) break; if (A.e < 3.4) A.e += .2; else A.hump += .35; } }
    me.v.set(0, 0, 0); me.queue = 0; me.pend = ''; me.lunge = null; me.inv = max(me.inv, .5); me.walk = 0; me.bot.play('jet', true); sfx('jet', { vol: n > 1 ? .9 : .75, pitch: n > 1 ? 1.25 : 1 }); gfx.rush = max(gfx.rush, .55); G.shake = max(G.shake, .25); fx.puff(a.x, a.y + .15, a.z, 7, .6, [.3, .34, .4], .4, 3); lit(0x60c8ff, a.x, a.y + .3, a.z, 26, 12); if (n === 1) fx.ring(a.x, a.y + .1, a.z, 2.6, COL.CY, .35);
  }
  const place = (q, k, o) => { const h = q.hump * 4 * k * (1 - k), s = k ** (q.e || 1); if (q.rk) { const e = q.A0 + q.dA * k, r = lerp(q.r0, q.r1, k) + q.B * max(0, sin(PI * k)) ** .62; o.set(W.R0.x + sin(e) * r, 0, W.R0.z + cos(e) * r); } else o.set(lerp(q.a.x, q.to.x, s), 0, lerp(q.a.z, q.to.z, s)); o.y = lerp(q.a.y, q.to.y, k) + h; return o; };
  /* the ability button. Returns true when the jets took it */
  J.click = () => {
    if (!J.on) return false; if (J.air) { const q = J.air; if (q.fall || q.n > 1) return true; if (q.far) { /* the push in the middle of a long flight; any moment of it will do */ push(); return true; } J.look(); if (J.ok && (J.q !== q.q || J.aim.distanceTo(q.to) > 3) && q.t / q.T < .85) launch(J.aim, J.q, false); return true; }
    if (J.cd > 0) return true; if (me.held) A.drop(); J.look(); if (!J.ok) { sfx('click', { vol: .4 }); return true; } if (J.aim.distanceTo(me.p) < .7) return true; launch(J.aim, J.q, J.far); J.n++; return true;
  };
  function push() { const q = J.air; if (q.n > 1) return; q.n = 2; q.far = false; q.pushed = true; G.slowT = 0; if (J.pushTip) { untip(); J.pushTip = false; } sfx('jet', { pitch: 1.3 }); gfx.rush = .8; fx.ring(me.p.x, me.p.y + .2, me.p.z, 2.8, COL.CY, .35, cam); lit(0x60c8ff, me.p.x, me.p.y, me.p.z, 40, 14); J.twice = (J.twice || 0) + 1; }
  function back() { /* missed: a moment later I stand on the last platform again */ J.stop(); J.fell++; const q = J.home, p = J.last; if (q && q.on) { q.clampTo(p, 1.2, o1); me.p.set(o1.x, q.y, o1.z); } else me.p.copy(p); me.v.set(0, 0, 0); me.bot.stop(); gfx.white = .55; gfx.cut(1); sfx('boot', { vol: .5 }); me.inv = 1.2; A.snap(); A.regain(); J.onFall?.(); }
  /* my height for the engine; while I fly also my place */
  J.rise = (dt) => {
    J.cd = max(0, J.cd - dt); const q = J.air; if (!q) { const p = W.padAt(me.p, 1.2); J.pad = p; if (p && abs(me.p.y - p.y) < 1.3) { J.home = p; J.last.copy(me.p); return p.y; } if (J.on && me.p.y > W.terrain(me.p.x, me.p.z) + 2.5) { /* the ground under me is gone */ J.air = { fall: true, t: 0, vy: 0, vx: 0, vz: 0, p: 0, n: 2, q: null }; W.mode.air = me.p; me.bot.play('jet', true); return me.p.y; } J.home = null; J.last.copy(me.p); return undefined; }
    if (me.bot.act !== 'jet' && !/shot/.test(me.bot.act || '')) me.bot.play('jet', true);
    if (q.fall) { q.t += dt; q.vy -= 17 * dt; me.p.x += q.vx * dt; me.p.z += q.vz * dt; const y = me.p.y + q.vy * dt; if (q.t > 1.25 || y < W.groundAt(me.p) + .3 || y < -1) { back(); return me.p.y; } return y; }
    q.t += dt; let k = q.t / q.T; /* a far place needs the second push: time stretches while it is asked for */
    if (q.far && k > .34) { if (!q.win) { q.win = 1; if (!J.told2 || cfg.hard < 2) { tip(A.mouse('dash') + ': push again!', 3, true); J.pushTip = true; } sfx('warn', { vol: .6, pitch: 1.3 }); } q.w2 = (q.w2 || 0) + dt; if (k < .62) G.slowT = max(G.slowT, .05); if (cfg.hard === 0 && k > .56) { push(); J.told2 = true; } else if (k > .66) { place(q, k, v1); place(q, k - .03, v2); J.air = { fall: true, t: 0, vy: 1, vx: (v1.x - v2.x) / (.03 * q.T) * .6, vz: (v1.z - v2.z) / (.03 * q.T) * .6, p: 0, n: 2, q: null }; untip(); J.pushTip = false; sfx('bladeOff'); say('Too far for one push.', 2); return me.p.y; } }
    if (k >= 1) { const t = q.q; if (t && !t.on) { J.air = { fall: true, t: 0, vy: -3, vx: 0, vz: 0, p: 0, n: 2, q: null }; return me.p.y; } J.air = null; W.mode.air = null; J.cd = .28; J.pad = t; me.p.set(q.to.x, t ? t.y : q.to.y, q.to.z); if (t) { t.clampTo(me.p, .8, o1); me.p.x = o1.x; me.p.z = o1.z; } J.home = t; J.last.copy(me.p); landed(q); return me.p.y; }
    q.p = k < .3 ? 1 : k < .72 ? .55 : .85; place(q, k, v1); place(q, min(1, k + .02), v2); me.p.x = v1.x; me.p.z = v1.z; const yw = atan2(v2.x - v1.x, v2.z - v1.z); me.yaw += wrap(yw - me.yaw) * min(1, dt * 9); if (Math.random() < .5) fx.puff(v1.x, v1.y - .1, v1.z, 1, .25, J.air.to.y > -9 && !W.padAt(me.p) ? [.5, .3, .18] : [.4, .32, .28], .2, .5); return v1.y;
  };
  function landed(q) { const p = me.p; me.bot.play('jetLand', true); me.bot.air = 0; sfx('slam', { vol: .55 }); sfx('step', { vol: .6 }); G.shake = max(G.shake, .45); fx.ring(p.x, p.y + .1, p.z, 3.2, COL.CY, .35); fx.puff(p.x, p.y + .15, p.z, 8, .7, [.3, .34, .4], .42, 4); fx.sparks(p.x, p.y + .1, p.z, 12, COL.CY, 6); for (const f of A.marks()) { const dx = f.p.x - p.x, dz = f.p.z - p.z, d = hypot(dx, dz); if (d < 3.9 && abs(f.p.y - p.y) < 2) f.hurt(34, V(dx / (d || 1), 0, dz / (d || 1)), true); } me.hot = 3; if (J.next && J.next === q.q) { /* the view turns on by itself to what comes next */ } J.onLand?.(q.q, q); }
  J.launch = launch; J.place = place;
  return J;
}
