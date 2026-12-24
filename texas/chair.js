/* Rolln Texas — Zach and his chair: driving, jumping, tuning parts, how he sits */
import * as THREE from 'three';
import { loadHero } from '../game/hero.js';
import { kitGeo, kitMat, solidMat, U } from './mat.js';
import { clamp, lerp, wrap, push, ground } from './plan.js';
import { arm, loadArm, tickArm, armColor } from './arm.js';

/* what money buys. price per step; rank = needed level */
export const TUNE = {
  engine: { n: 'Motor', d: 'Top speed', lv: [0, 900, 2600, 6500, 14000], rank: [0, 2, 4, 7, 10] },
  accel: { n: 'Battery pack', d: 'Acceleration', lv: [0, 700, 2100, 5200, 11000], rank: [0, 1, 3, 6, 9] },
  grip: { n: 'Tyres', d: 'Grip and steering', lv: [0, 600, 1800, 4600, 9000], rank: [0, 1, 3, 5, 8] },
  nitro: { n: 'Rockets', d: 'Bolts two rocket engines on the chair, then makes them stronger', lv: [0, 800, 2400, 5800, 12500], rank: [0, 2, 4, 6, 9] },
  armor: { n: 'Armour', d: 'Takes more hits', lv: [0, 700, 2000, 5000, 10000], rank: [0, 2, 4, 6, 8] },
  arm: { n: 'Robot arm', d: 'Faster grabs and throws', lv: [0, 600, 1700, 4200, 8800], rank: [0, 2, 3, 5, 8] },
  pulse: { n: 'Pulse', d: 'Stronger pulse, faster recharge', lv: [0, 1000, 2800, 6400, 13000], rank: [0, 3, 5, 7, 10] },
};
export const LOOKS = {
  paint: { n: 'Frame', o: [['Factory', 0x9aa0b8, 0], ['Rodeo red', 0xc81e2a, 300], ['Midnight', 0x14161e, 300], ['Bluebonnet', 0x2a4ae0, 300], ['Agave', 0x18a07a, 450], ['Gunmetal', 0x5c6a7a, 0], ['Sunset', 0xff6a1a, 600], ['Pearl', 0xf4f0e8, 800], ['Chrome', 0xffffff, 4000, 1], ['Solid gold', 0xffb52a, 25000, 1]] },
  neon: { n: 'Neon', o: [['Cyan', 0x1ef2ff, 0], ['Pink', 0xff2bd6, 250], ['Amber', 0xffa41a, 250], ['Lime', 0x6aff3a, 250], ['Purple', 0x9a4aff, 250], ['Red', 0xff2a2a, 400], ['White', 0xffffff, 400], ['Rainbow', -1, 6000]] },
  wheels: { n: 'Wheels', o: [['Street five', 'wheel', 0], ['Ten-spoke', 'wheel2', 900], ['Gold twist', 'wheel3', 2200], ['Neon tri', 'wheel4', 4800]] },
  horns: { n: 'Longhorns', o: [['None', null, 0], ['Longhorns', 'tune_horns', 1200]] },
  wing: { n: 'Rear wing', o: [['None', null, 0], ['Race wing', 'tune_wing', 1500]] },
  blower: { n: 'Blower', o: [['None', null, 0], ['Chrome V8 blower', 'tune_blower', 3200]] },
  bar: { n: 'Bull bar', o: [['None', null, 0], ['Bull bar with lights', 'tune_bar', 1100]] },
  fender: { n: 'Fenders', o: [['None', null, 0], ['Painted fenders', 'tune_fender', 700]] },
  horn: { n: 'Horn', o: [['Beep', 0, 0], ['Truck', 1, 300], ['Yeehaw', 2, 900], ['Mariachi', 3, 1500]] },
};
const SC = 1.3 / 1.75;
const pods = []; export const me = { x: -240, y: 0, z: 100, h: Math.PI / 2, vx: 0, vz: 0, vy: 0, v: 0, air: false, airT: 0, boost: 1, boosting: false, hp: 100, steer: 0, pulse: 1, spin: 0, drift: 0, flip: 0, tune: {}, look: {}, stats: {}, wob: 0 };
export function stats() { const t = me.tune, L = (k) => t[k] || 0; Object.assign(me.stats, { top: 19 + L('engine') * 3.4, acc: 10 + L('accel') * 3, grip: 4.6 + L('grip') * 1.1, yaw: 2.2 + L('grip') * .12, rockets: L('nitro') > 0, nitro: L('nitro') ? 1.3 + L('nitro') * .055 : 1.16, tank: 1.9 + L('nitro') * .85, arm: 1 + L('arm') * .22, hp: 100 + L('armor') * 40, pulse: 1 + L('pulse') * .3, cool: 7 - L('pulse') * 1.1 }); me.hp = Math.min(me.hp, me.stats.hp); arm.speed = me.stats.arm; for (const o of pods) { o.visible = me.stats.rockets; if (o.userData.pod) o.scale.setScalar(.92 + L('nitro') * .07); } }
stats();

export const rig = new THREE.Group(), tilt = new THREE.Group(); rig.add(tilt); let hero, kit, arms = null, parts = {}, wheels = [], chairM = [], rings = [], glowM = [], pg = null; export const head = { light: null };
const partMat = solidMat({ key: 'part', uniforms: {} }), paintC = new THREE.Color(), neonC = new THREE.Color();
export async function loadChair(k, scene) {
  kit = k; hero = await loadHero(); { const R = hero.userData.rig; for (const f of hero.userData.flames) { const p = f.parent; if (!pods.includes(p)) { p.userData.pod = 1; pods.push(p, R.children[R.children.indexOf(p) + 1]); } } await loadArm(R); } hero.scale.setScalar(SC); tilt.add(hero); scene.add(rig); const U2 = hero.userData;
  hero.traverse((o) => { if (!o.isMesh) return; const m = o.material; if (m.name && /wheelchair/i.test(m.name) || (o.material.color && o.material.color.getHex() === 0x9aa0b8)) chairM.push(m); if (m.blending === THREE.AdditiveBlending && m.map) glowM.push(m); });
  for (const p of pods) p?.traverse((o) => { if (!o.isMesh) return; const m = o.material, c = o.geometry.attributes.color; if (m.color && isPink(m.color.r, m.color.g, m.color.b)) { o.material = m.clone(); rings.push(o.material); } if (c) { const l = []; for (let i = 0; i < c.count; i++) if (isPink(c.getX(i), c.getY(i), c.getZ(i))) l.push(i); if (l.length) podLit.push([c, l]); } });
  for (const w of U2.wheels) { const g = w.parent; w.visible = false; for (const c of g.children) if (c.isMesh) rings.push(c.material); const h = new THREE.Group(); h.position.copy(g.position); g.parent.add(h); wheels.push(h); }
  for (const m of U2.muzzles) { let g = m; while (g.parent && !g.parent.isBone) g = g.parent; g.visible = false; } U2.setMode('relax'); const b = (n) => hero.getObjectByName(n); arms = { l: [b('upperarm_l'), b('lowerarm_l'), b('hand_l')], r: [b('upperarm_r'), b('lowerarm_r'), b('hand_r')] }; arms.all = arms.l.concat(arms.r); keep();
  head.light = new THREE.SpotLight(0xffe8c4, 0, 46, .62, .7, .32); head.light.position.set(0, 1.1, .6); head.light.target.position.set(0, .1, 12); rig.add(head.light, head.light.target); head.fill = new THREE.PointLight(0xffd8b0, 5, 7, 1.6); head.fill.position.set(1.1, 2.6, 2.2); rig.add(head.fill); applyLook(); return hero;
}
export function applyLook(l = me.look) {
  const P = LOOKS.paint.o[l.paint || 0], N = LOOKS.neon.o[l.neon || 0]; paintC.set(P[1]); for (const m of chairM) { m.color.copy(paintC); m.metalness = P[3] ? 1 : .55; m.roughness = P[3] ? .14 : .38; m.needsUpdate = true; } neonC.set(N[1] < 0 ? 0x1ef2ff : N[1]);
  const w = LOOKS.wheels.o[l.wheels || 0][1]; for (const h of wheels) { if (h.userData.k !== w) { h.clear(); const m = new THREE.Mesh(kitGeo(kit[w]), kitMat); m.scale.set(.1, .325, .325); m.castShadow = true; h.add(m); h.userData.k = w; } }
  for (const s of ['horns', 'wing', 'blower', 'bar', 'fender']) { const n = LOOKS[s].o[l[s] || 0][1]; if (parts[s]) { parts[s].removeFromParent(); parts[s] = null; } if (n) { const g = kitGeo(kit[n]), c = g.attributes.color, a = g.attributes.aP; const lit = []; for (let i = 0; i < c.count; i++) if (isPink(c.getX(i), c.getY(i), c.getZ(i))) lit.push(i); else if (a.getX(i) > .5) { c.setXYZ(i, paintC.r, paintC.g, paintC.b); a.setX(i, 0); if (P[3]) { a.setY(i, .14); a.setZ(i, 1); } } const m = new THREE.Mesh(g, kitMat); m.castShadow = true; hero.userData.rig.add(m); parts[s] = m; m.userData.lit = [c, lit]; } } setNeon(neonC.getHex());
}
/* every light on the chair follows the neon colour, whatever colour the model came with */
const isPink = (r, g, b) => r > .6 && g < .25 && b > .3, podLit = [];
function setNeon(c) { neonC.set(c); armColor(neonC); for (const m of rings) m.color.copy(neonC); for (const m of glowM) m.color.copy(neonC); for (const [c, l] of [...podLit, ...Object.values(parts).filter((p) => p?.userData.lit).map((p) => p.userData.lit)]) { for (const i of l) c.setXYZ(i, neonC.r, neonC.g, neonC.b); c.needsUpdate = true; } }
export const heroObj = () => hero;

/* hands on the armrests */
const ARM = { x: .59, y: 1.66, z: .24, flat: .3, pole: [.5, -.35, -1] }, qd = new THREE.Quaternion(), qb = new THREE.Quaternion(), qp = new THREE.Quaternion(), vS = new THREE.Vector3(), vE = new THREE.Vector3(), vW = new THREE.Vector3(), vT = new THREE.Vector3(), vN = new THREE.Vector3(), vP = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vO = new THREE.Vector3(), vL = new THREE.Vector3();
const applyW = (b) => { b.getWorldQuaternion(qb); b.parent.getWorldQuaternion(qp); b.quaternion.copy(qp.invert().multiply(qd).multiply(qb)); b.updateMatrixWorld(true); }, aim = (b, from, to, o) => { vA.copy(from).sub(o).normalize(); vB.copy(to).sub(o).normalize(); qd.setFromUnitVectors(vA, vB); applyW(b); };
function reach(arm, side, up = 0) { const [u, l, h] = arm; u.getWorldPosition(vS); l.getWorldPosition(vE); h.getWorldPosition(vW); hero.localToWorld(vT.set(side * (ARM.x - up * .28), ARM.y + up * 1.12, ARM.z + up * .3)); hero.localToWorld(vO.set(0, 0, 0)); hero.localToWorld(vP.set(side * ARM.pole[0], ARM.pole[1], ARM.pole[2])).sub(vO); const l1 = vE.distanceTo(vS), l2 = vW.distanceTo(vE), d = clamp(vT.distanceTo(vS), Math.abs(l1 - l2) + .001, l1 + l2 - .001); vN.copy(vT).sub(vS).normalize(); const al = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hi = Math.sqrt(Math.max(0, l1 * l1 - al * al)); vP.addScaledVector(vN, -vP.dot(vN)).normalize(); vL.copy(vS).addScaledVector(vN, al).addScaledVector(vP, hi); aim(u, vE, vL, vS); l.getWorldPosition(vE); h.getWorldPosition(vW); aim(l, vW, vT, vE); hero.localToWorld(vA.set(1, 0, 0)).sub(vO).normalize(); qd.setFromAxisAngle(vA, ARM.flat - up * 1.1); applyW(h); }
function keep() { for (const b of arms.all) (b.userData.keep ||= new THREE.Quaternion()).copy(b.quaternion); }
export const pose = { look: 0 };
export function animate(dt, t) {
  const H = hero.userData; H.headYaw = clamp(-me.steer * .5 + pose.look, -.9, .9); H.setMode('relax'); for (const b of arms.all) b.quaternion.copy(b.userData.keep); H.tick(dt); keep(); hero.updateMatrixWorld(true); if (H.mode === 'relax') { reach(arms.l, 1); reach(arms.r, -1); } const hb = H.head; if (H.mode === 'relax') hb.rotateY(clamp(me.steer * -.35 + pose.look, -.8, .8));
  for (const w of wheels) w.children[0] && (w.children[0].rotation.x += me.v * dt / (.325 * 1.3)); const fl = !me.stats.rockets ? 0 : me.boosting ? 2.4 : .25 + clamp(Math.abs(me.v) / 30, 0, 1) * .6; for (const f of H.flames) { f.scale.z += (fl * (.8 + Math.random() * .4) - f.scale.z) * .4; f.visible = f.scale.z > .06; } if (LOOKS.neon.o[me.look.neon || 0][1] < 0) { neonC.setHSL(t * .15 % 1, 1, .6); for (const m of rings) m.color.copy(neonC); for (const m of glowM) m.color.copy(neonC); } head.light.intensity = U.uNight.value * 6.5; arm.rig.updateWorldMatrix(true, false); tickArm(dt, t, Math.abs(me.v));
}

/* one step of driving. in = {steer, thr, boost, hop} ; returns what happened */
export const ev = { hit: 0, nx: 0, nz: 0, land: 0, jump: 0, solid: null };
export function drive(dt, inp) {
  const S = me.stats, m = me; ev.hit = ev.land = ev.jump = 0; ev.solid = null; m.steer += (inp.steer - m.steer) * Math.min(1, dt * 9); const fx = Math.sin(m.h), fz = Math.cos(m.h); let f = m.vx * fx + m.vz * fz, s = m.vx * fz - m.vz * fx;
  if (m.spin > 0) { m.spin -= dt; m.h += dt * 9 * Math.sign(m.spinD || 1); } m.boosting = !!inp.boost && m.boost > .02 && !m.spin; m.boost = clamp(m.boost + (m.boosting ? -dt / S.tank : dt / 9), 0, 1); const off = m.rough ? .74 : 1, top = S.top * off * (m.boosting ? S.nitro : 1) * (inp.limit || 1);
  if (!m.air) { const a = inp.thr > 0 ? S.acc * (m.boosting ? (S.rockets ? 2.1 : 1.5) : 1) * inp.thr * clamp(1.08 - f / top, -.6, 1) : f > .5 ? inp.thr * 24 : inp.thr * 8 * clamp(1 + f / 7, 0, 1); f += a * dt; if (Math.abs(inp.thr) < .04) f -= f * Math.min(1, dt * 1.1); if (f > top) f += (top - f) * Math.min(1, dt * 1.4); const g = S.grip * (Math.abs(m.steer) > .82 && f > 15 ? .5 : 1) * (m.boosting ? .8 : 1); s -= s * Math.min(1, dt * g); m.drift = Math.abs(s); const yr = S.yaw * clamp(Math.abs(f) / 4.5, .3, 1) * lerp(1, .5, clamp((Math.abs(f) - 12) / 26, 0, 1)); m.h = wrap(m.h - m.steer * yr * dt * (f < -.3 ? -1 : 1)); if (inp.hop) { m.vy = 6.6; m.air = true; m.airT = 0; ev.jump = 1; } }
  else { m.vy -= 17 * dt; m.airT += dt; m.h = wrap(m.h - m.steer * .9 * dt); }
  const cx = Math.sin(m.h), cz = Math.cos(m.h); if (!m.air) { m.vx = cx * f + cz * s; m.vz = cz * f - cx * s; } else { m.vx += cx * inp.thr * 2 * dt; m.vz += cz * inp.thr * 2 * dt; }
  const y0 = ground(m.x, m.z), n = Math.max(1, Math.ceil(Math.hypot(m.vx, m.vz) * dt / .5)); for (let i = 0; i < n; i++) { m.x += m.vx * dt / n; m.z += m.vz * dt / n; const h = push(m, .72, m.y); if (h) { const vn = m.vx * h.nx + m.vz * h.nz; if (vn < 0) { ev.hit = Math.max(ev.hit, -vn); ev.nx = h.nx; ev.nz = h.nz; ev.solid = h.b; m.vx -= vn * 1.28 * h.nx; m.vz -= vn * 1.28 * h.nz; const k = 1 - clamp(-vn / 60, 0, .4); m.vx *= k; m.vz *= k; } } }
  const g1 = ground(m.x, m.z); if (m.air) { m.y += m.vy * dt; if (m.y <= g1) { m.y = g1; m.air = false; ev.land = Math.max(.01, -m.vy); ev.air = m.airT; m.vy = 0; } } else { const rise = (g1 - y0) / dt; if (g1 < m.y - .3) { m.air = true; m.airT = 0; m.vy = clamp(m.climb || 0, 0, 13); ev.jump = 2; } else { if (g1 - m.y > .5) { m.vx *= -.3; m.vz *= -.3; ev.hit = 8; } else m.y += (g1 - m.y) * Math.min(1, dt * 22); if (y0 > .3 || g1 > .3) { m.climb = lerp(m.climb || 0, Math.max(0, rise), .5); m.y = g1; } else m.climb = 0; } }
  m.v = m.vx * Math.sin(m.h) + m.vz * Math.cos(m.h);
}
const nf = new THREE.Vector3(); let pitch = 0, roll = 0, bob = 0;
export function place(dt) { rig.position.set(me.x, me.y, me.z); rig.rotation.y = me.h; const f = 1.1, a = ground(me.x + Math.sin(me.h) * f, me.z + Math.cos(me.h) * f), b = ground(me.x - Math.sin(me.h) * f, me.z - Math.cos(me.h) * f); const p = me.air ? clamp(-me.vy * .035, -.35, .4) : Math.abs(a - b) > 1.4 ? pitch : -Math.atan2(a - b, f * 2); pitch += (p - (me.boosting ? .09 : 0) - pitch) * Math.min(1, dt * 9); roll += (clamp(me.steer * Math.abs(me.v) * .0052, -.16, .16) - roll) * Math.min(1, dt * 8); bob += dt * Math.abs(me.v) * 2; tilt.rotation.set(pitch, 0, roll); tilt.position.y = me.air ? 0 : Math.sin(bob) * .006 * Math.min(1, Math.abs(me.v) / 10); }
