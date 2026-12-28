/* MIND VS HANDS: the people other players see. Two kinds:
   'hands' = the trickshotter on foot, 'link' = DeadManRolln in his wheelchair with the robot arm, or Billy in a chair of his own (makeAvatar('link', color, 'billy') after loadBilly()).
   Every avatar is one skinned mesh (one draw call) + the gun + particles that only exist while somebody dissolves.
   Poses are not played back, they are solved each frame: step cycles come from small tables sampled from a CC0 animation
   library, feet and hands are placed with two-bone IK, so feet never slide and hands never leave the gun.

   await loadAvatars();
   const a = makeAvatar('hands' | 'link', color); scene.add(a.root);
   a.set({p,h,pitch,v,ground,crouch,gun,scoped,trick,alive, slide?,sprint?,face?,hover?}, dt)   once per frame
   a.fire() a.reload() a.tagOut() a.respawn() a.muzzle(out) a.dispose()                                               */
import * as THREE from 'three';
import { GLTFLoader } from '../game/vendor/GLTFLoader.js';
import { clone as cloneSkinned } from '../game/vendor/SkeletonUtils.js';

const { sin, cos, PI, abs, min, max, hypot, atan2, exp, acos, floor } = Math, TAU = PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => atan2(sin(a), cos(a)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, damp = (a, b, k, dt) => a + (b - a) * (1 - exp(-k * dt));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
const url = (f) => new URL('./assets/' + f, import.meta.url).href;

/* ------------------------------------------------ loading ------------------------------------------------ */
const KIT = {}; let gunMaker = null, GAIT = null, busy = null;
const loader = () => {
  const L = new GLTFLoader(), T = new THREE.TextureLoader(), tex = async (f, srgb) => { const t = await T.loadAsync(url(f)); t.flipY = false; t.anisotropy = 4; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; };
  const one = async (k) => { const [g, col, nor] = await Promise.all([L.loadAsync(url(`char_${k}.glb`)), tex(`char_${k}_col.webp`, true), tex(`char_${k}_nor.webp`)]); KIT[k] = { scene: g.scene, col, nor }; if (g.asset.extras?.gait) GAIT = g.asset.extras.gait; }; return one;
};
export function loadAvatars() { return busy ||= (async () => {
  const one = loader();
  await Promise.all([one('hands'), one('link')]);
  try { const m = await import('./guns.js'); if (m.gunModel) { if (m.loadGuns) await m.loadGuns(); gunMaker = m.gunModel; } } catch (e) { gunMaker = null; console.warn('avatar: guns.js did not load, using stand-in guns:', e.message); }
})(); }
/** Billy's files come only when somebody is Billy. Resolves with true when they are here; after a failure it can be tried again */
let busyB = null; export const hasBilly = () => !!KIT.billy; export function loadBilly() { return busyB ||= loader()('billy').then(() => true).catch((e) => { console.warn('avatar: Billy did not load:', e.message); busyB = null; return false; }); }
/** other code may hand in its own weapon factory: (id) -> Object3D with children grip, support, muzzle */
export const setGunMaker = (f) => { gunMaker = f; };

/* ------------------------------------------------ material ------------------------------------------------
   colour map: rgb + roughness in alpha. normal map: xy + ambient occlusion in blue. vertices: metal, team colour, glow */
function skinMat(kit, color, box) {
  const u = { uTeam: { value: new THREE.Color(color) }, uDis: { value: 0 }, uGlow: { value: 2.2 }, uY: { value: new THREE.Vector2(box.min.y, box.max.y) }, uHit: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ map: kit.col, normalMap: kit.nor, roughness: 1, metalness: 1 }); m.customProgramCacheKey = () => 'duelAvatar'; m.userData.u = u;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMask; varying vec3 vMask; varying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = aMask; vBind = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vMask; varying vec3 vBind; uniform vec3 uTeam; uniform float uDis, uGlow, uHit; uniform vec2 uY; float avAO = 1., avEdge = 0.;
      float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `if (uDis > 0.) { float e = n3(vBind * 13.) * .55 + n3(vBind * 41.) * .25 + (1. - (vBind.y - uY.x) / (uY.y - uY.x)) * .2, c = uDis * 1.12 - .06; if (e < c) discard; avEdge = smoothstep(c + .10, c, e) + smoothstep(c + .035, c, e) * 2.; }
        vec4 avT = texture2D(map, vMapUv); float avL = dot(avT.rgb, vec3(.3, .6, .1)); diffuseColor.rgb *= mix(avT.rgb, uTeam * avL, vMask.y);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = avT.a;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMask.x;')
      .replace('#include <normal_fragment_maps>', 'vec3 avN = texture2D(normalMap, vNormalMapUv).xyz; avAO = .42 + .58 * avN.z; avN.xy = avN.xy * 2. - 1.; avN.z = sqrt(max(.05, 1. - dot(avN.xy, avN.xy))); normal = normalize(tbn * avN);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += mix(avT.rgb, uTeam, vMask.y) * vMask.z * uGlow + uTeam * avEdge * 3.2 + uTeam * uHit;')
      /* occlusion was baked with straight legs: it never goes fully black, or bent knees show stains */
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= avAO; reflectedLight.indirectSpecular *= avAO * avAO; reflectedLight.directDiffuse *= mix(1., avAO, .45); reflectedLight.directSpecular *= mix(1., avAO, .7);');
  }; return m;
}

/* ------------------------------------------------ skeleton solver ------------------------------------------------
   All maths happen in body space (feet at 0, looking along +Z, left = +X). mq/mp = orientation and place of every bone there. */
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), q1 = Q(), q2 = Q(), q3 = Q(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
/** orientation whose Y runs along d and whose Z leans towards pole */
function frameQ(out, d, pole) { t4.copy(d).normalize(); t5.crossVectors(t4, pole); if (t5.lengthSq() < 1e-8) t5.set(1, 0, 0).addScaledVector(t4, -t4.x); t5.normalize(); t3.crossVectors(t5, t4); return out.setFromRotationMatrix(m1.makeBasis(t5, t4, t3)); }
class Rig {
  constructor(root) {
    root.updateMatrixWorld(true); this.b = []; this.i = {}; let sk = null; root.traverse((o) => { if (o.isSkinnedMesh) sk = o; }); this.mesh = sk; const inv = m2.copy(root.matrixWorld).invert().clone(), all = [];
    root.traverse((o) => { if (o.isBone) all.push(o); }); for (const o of all) { const w = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), rp = V(), rq = Q(); w.decompose(rp, rq, t1); this.i[o.name] = this.b.length; this.b.push({ o, name: o.name, par: o.parent.isBone ? this.i[o.parent.name] : -1, rp, rq, lp: V(), lq: Q(), mp: rp.clone(), mq: rq.clone(), set: false }); }
    for (const b of this.b) { if (b.par < 0) { b.lp.copy(b.rp); b.lq.copy(b.rq); } else { const p = this.b[b.par]; q1.copy(p.rq).invert(); b.lp.copy(b.rp).sub(p.rp).applyQuaternion(q1); b.lq.copy(q1).multiply(b.rq); } }
    /* bones above the first one keep their own matrix; write() turns body space back into local space */
    this.top = this.b[0].o.parent; this.topI = Q(); this.topM = new THREE.Matrix4().multiplyMatrices(inv, this.top.matrixWorld).invert(); this.topI.setFromRotationMatrix(this.topM);
  }
  get(n) { return this.b[this.i[n]]; }
  /** follow the parent with the rest pose */
  fk(b) { const p = this.b[b.par]; if (p) { b.mp.copy(b.lp).applyQuaternion(p.mq).add(p.mp); b.mq.copy(p.mq).multiply(b.lq); } else { b.mp.copy(b.rp); b.mq.copy(b.rq); } return b; }
  /** place from the parent, orientation = turn (body space) applied to the rest orientation */
  turn(b, q) { const p = this.b[b.par]; if (p) b.mp.copy(b.lp).applyQuaternion(p.mq).add(p.mp); b.mq.copy(q).multiply(b.rq); return b; }
  /** two-bone chain a-b-(end) so that the end joint c lands on target; pole = where the middle joint points */
  reach(a, b, c, target, pole, restPole) {
    const l1 = a.len ||= a.rp.distanceTo(b.rp), l2 = b.len ||= b.rp.distanceTo(c.rp); t1.copy(target).sub(a.mp); let d = t1.length(); const D = clamp(d, abs(l1 - l2) + .002, (l1 + l2) * .9985); t1.multiplyScalar(1 / max(d, 1e-5));
    const al = (l1 * l1 - l2 * l2 + D * D) / (2 * D), hi = Math.sqrt(max(0, l1 * l1 - al * al)); t2.copy(pole).addScaledVector(t1, -pole.dot(t1)); if (t2.lengthSq() < 1e-7) t2.copy(restPole); t2.normalize();
    b.mp.copy(a.mp).addScaledVector(t1, al).addScaledVector(t2, hi); c.mp.copy(a.mp).addScaledVector(t1, D);
    const P = V.p ||= V(); P.copy(t2); for (const [s, e] of [[a, b], [b, c]]) { if (!s.fix) { s.fix = Q(); t1.copy(e.rp).sub(s.rp); frameQ(s.fix, t1, restPole); s.fix.invert().multiply(s.rq); } t1.copy(e.mp).sub(s.mp); frameQ(q1, t1, P); s.mq.copy(q1).multiply(s.fix); } return d <= (l1 + l2);
  }
  write() { for (const b of this.b) { if (b.par < 0) { b.o.position.copy(b.mp).applyMatrix4(this.topM); b.o.quaternion.copy(this.topI).multiply(b.mq); } else { const p = this.b[b.par]; b.o.quaternion.copy(p.mq).invert().multiply(b.mq); if (b.free ??= /^(pelvis|chassis|caster_|wheel_)/.test(b.name)) b.o.position.copy(b.mp).sub(p.mp).applyQuaternion(q1.copy(p.mq).invert()); } } }
}
const eul = (q, yaw, pitch, roll = 0, yaw2 = 0) => { q.setFromAxisAngle(Y, yaw); if (pitch) q.multiply(q3.setFromAxisAngle(X, -pitch)); if (roll) q.multiply(q3.setFromAxisAngle(Z, roll)); if (yaw2) q.multiply(q3.setFromAxisAngle(Y, yaw2)); return q; };

/* ------------------------------------------------ guns ------------------------------------------------ */
const GUN = { longhorn: { len: 1.2, stock: .33, sup: .33, bolt: 1, sight: .115 }, dmr: { len: 1, stock: .3, sup: .3, sight: .11 }, rattler: { len: .2, stock: 0, sup: .04, sight: .06 } };
function placeholder(id) {   // simple stand-in with the same axes as guns.js: x right, y up, -z muzzle, origin = top of the pistol grip
  const g = new THREE.Group(), k = GUN[id] || GUN.longhorn, m = new THREE.MeshStandardMaterial({ color: 0x24272c, roughness: .5, metalness: .4 }), b = (w, h, l, x, y, z, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); }, n = (name, x, y, z) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); g.add(o); };
  b(.033, .104, .05, 0, -.052, .015, -.3); if (id === 'rattler') { b(.028, .04, .2, 0, .025, -.08); n('support', 0, -.04, -.04); n('muzzle', 0, .03, -.18); } else { b(.04, .055, k.len * .42, 0, .03, -k.len * .16); b(.034, .09, k.stock, 0, -.005, k.stock / 2); b(.024, .024, k.len * .4, 0, .04, -k.len * .53); b(.045, .045, .3, 0, .115, -.1); n('support', 0, 0, -k.sup); n('muzzle', 0, .04, -k.len * .73); }
  n('grip', 0, 0, 0); n('eject', .02, .04, -.1); return g;
}
let warned = false;
function makeGun(id) { let g = null; try { g = gunMaker?.(id); } catch (e) { g = null; if (!warned) console.warn('avatar: gunModel failed, using a stand-in:', e.message); warned = true; } const own = !g; g ||= placeholder(id); const find = (n) => g.getObjectByName(n), at = (n, d) => { const o = find(n); if (!o) return d; g.updateMatrixWorld(true); return g.worldToLocal(o.getWorldPosition(V())); }; g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const box = new THREE.Box3().setFromObject(g), k = GUN[id] || GUN.longhorn; return { id, g, own, k, grip: at('grip', V()), sup: at('support', V(0, 0, -.3)), muz: at('muzzle', V(0, .04, -.8)), back: id === 'rattler' ? 0 : box.max.z }; }

/* ------------------------------------------------ dissolve particles ------------------------------------------------ */
const N_P = 420; let dotTex = null;
function sparks(color) {
  if (!dotTex) { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(.35, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); dotTex = new THREE.CanvasTexture(c); }
  const g = new THREE.BufferGeometry(), r = new Float32Array(N_P * 4); for (let i = 0; i < r.length; i++) r[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N_P * 3), 3)); g.setAttribute('r', new THREE.BufferAttribute(r, 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, c: { value: new THREE.Color(color) }, t: { value: dotTex }, s: { value: 1 } },
    vertexShader: `attribute vec4 r; uniform float k, s; varying float a; void main() { float st = r.x * .45, q = clamp((k - st) / .55, 0., 1.); vec3 p = position; float w = r.y * 6.28 + q * 5.; p += vec3(cos(w) * .16 * q + (r.y - .5) * .5 * q, q * (.35 + r.z * .9), sin(w) * .16 * q + (r.w - .5) * .5 * q); a = step(.001, q) * (1. - q) * (1. - q); vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = s * (.018 + .035 * r.w) * (1. - q * .5) / -v.z; }`,
    fragmentShader: 'uniform vec3 c; uniform sampler2D t; varying float a; void main() { gl_FragColor = vec4(mix(c, vec3(1.), .25) * 2.4, texture2D(t, gl_PointCoord).a * a); }' });
  const o = new THREE.Points(g, m); o.visible = false; o.frustumCulled = false; o.onBeforeRender = (R, S, C) => { m.uniforms.s.value = R.getDrawingBufferSize(o.userData.sz ||= new THREE.Vector2()).y * C.projectionMatrix.elements[5] * .5; }; return o;
}

/* ------------------------------------------------ shared part of both avatars ------------------------------------------------ */
const FLIPS = { backflip: [-TAU, 0, .85], frontflip: [TAU, 0, .85], barrel: [0, TAU, .8], behind: [0, 0, .7], '360': [0, 0, .62], '540': [0, 0, .78], '720': [0, 0, .92], '1080': [0, 0, 1.25] };
const bounds = {};
class Avatar {
  constructor(kind, color, skin = kind) {
    const kit = KIT[skin]; if (!kit) throw new Error('call loadAvatars() first'); this.kind = kind; this.skin = skin; this.color = new THREE.Color(color); this.root = new THREE.Group(); this.root.name = 'avatar-' + kind; this.fig = new THREE.Group(); this.root.add(this.fig);
    this.model = cloneSkinned(kit.scene); this.fig.add(this.model); this.rig = new Rig(this.fig); const m = this.rig.mesh, g = m.geometry; if (!g.attributes.aMask) { g.setAttribute('aMask', g.attributes.color); g.deleteAttribute('color'); }
    bounds[skin] ||= new THREE.Box3().setFromBufferAttribute(g.attributes.position); m.material = this.mat = skinMat(kit, color, bounds[skin]); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; this.mesh = m;
    this.guns = {}; this.gun = null; this.gp = V(); this.gq = Q(); this.sp = sparks(color); this.root.add(this.sp); this.dis = 0; this.disT = 0; this.alive = true; this.t = Math.random() * 9; this.kick = 0; this.kickV = 0; this.act = null; this.actT = 0; this.trickId = null; this.trickT = 0; this.flip = 0; this.roll = 0; this.landY = 0; this.landV = 0; this.wasGround = true; this.fallV = 0; this.first = true;
  }
  /** another team colour */
  paint(c) { this.color.set(c); this.mat.userData.u.uTeam.value.set(c); this.sp.material.uniforms.c.value.set(c); return this; }
  hold(id = 'longhorn') { if (this.gun?.id === id) return; const first = !this.gun; if (this.gun) this.gun.g.visible = false; this.gun = this.guns[id] ||= (() => { const g = makeGun(id); this.fig.add(g.g); return g; })(); this.gun.g.visible = true; if (!first) { this.act = 'swap'; this.actT = 0; } }
  /** world position of the muzzle (for tracers and flashes) */
  muzzle(out = V()) { this.root.updateMatrixWorld(true); return this.gun ? this.gun.g.localToWorld(out.copy(this.gun.muz)) : out.copy(this.root.position); }
  fire() { this.kickV += this.gun?.id === 'longhorn' ? 15 : this.gun?.id === 'dmr' ? 9 : 7; if (this.gun?.k.bolt && this.act !== 'reload') { this.act = 'bolt'; this.actT = -.22; } }
  reload(sec = 2.2) { this.act = 'reload'; this.actT = 0; this.actD = sec; }
  scatter() { /* put the particles on the skin as it stands right now */ const p = this.sp.geometry.attributes.position, m = this.mesh, n = m.geometry.attributes.position.count; this.root.updateMatrixWorld(true); m.skeleton.update(); m2.copy(this.root.matrixWorld).invert().multiply(m.matrixWorld); for (let i = 0; i < N_P; i++) { m.getVertexPosition(floor(Math.random() * n), t1).applyMatrix4(m2); p.setXYZ(i, t1.x, t1.y, t1.z); } p.needsUpdate = true; }
  tagOut() { if (this.disT > 0) return; this.alive = false; this.disT = 1; this.scatter(); this.sp.visible = true; }
  respawn() { this.alive = true; this.disT = -1; this.dis = 1; this.first = true; this.act = null; this.late = 2; }
  /** things both kinds share: timers, recoil, landing, trick flips, dissolve. returns false while invisible */
  common(s, dt) {
    if (s.alive === false && this.alive) this.tagOut(); else if (s.alive === true && !this.alive) this.respawn();
    this.t += dt; if (this.gun?.id !== (s.gun || 'longhorn')) this.hold(s.gun);
    this.kickV += (-this.kick * 420 - this.kickV * 26) * dt; this.kick = clamp(this.kick + this.kickV * dt, -.3, 1);
    const g = s.ground !== false; if (!g) this.fallV = s.v ? s.v[1] : 0; if (g && !this.wasGround) this.landV -= clamp(-this.fallV, 0, 14) * .16; this.wasGround = g; this.landV += (-this.landY * 190 - this.landV * 17) * dt; this.landY = clamp(this.landY + this.landV * dt, -.3, .06);
    let id = s.trick || null, kk = -1; if (id && typeof id === 'object') { kk = id.on === false ? -1 : id.k ?? -1; if (kk < 0 && id.on === false) id = null; else id = id.id; }
    if (id !== this.trickId) { this.trickId = id; this.trickT = 0; if (id && FLIPS[id]) { this.stunt = id; } } if (this.stunt) { const f = FLIPS[this.stunt]; this.trickT += dt / f[2]; const u = kk >= 0 ? kk : min(1, this.trickT), e = u * u * (3 - 2 * u); this.flip = f[0] * e; this.roll = f[1] * e * (s.trick?.dir || 1); this.stuntK = u; if (u >= 1 || (this.trickT >= 1 && kk < 0)) { this.stunt = null; this.flip = this.roll = 0; this.stuntK = 0; } }
    if (s.flip !== undefined) this.flip = s.flip; if (s.roll !== undefined) this.roll = s.roll;
    if (this.act) { this.actT += dt / (this.act === 'bolt' ? .78 : this.act === 'swap' ? .42 : this.actD || 2.2); if (this.actT >= 1) this.act = null; }
    if (this.disT) { this.dis = clamp(this.dis + this.disT * dt / (this.disT > 0 ? .75 : .6), 0, 1); const u = this.mat.userData.u; u.uDis.value = this.dis; const gone = this.dis > .985; this.mesh.visible = !gone; this.mesh.castShadow = this.dis < .4; if (this.gun) this.gun.g.visible = this.dis < .45; const P = this.sp.material.uniforms.k; if (this.disT > 0) P.value = min(1, (this.pk = (this.pk || 0) + dt / 1.15)); else { if (this.late && --this.late === 0) this.scatter(); P.value = this.late ? 0 : this.dis; this.sp.visible = !this.late; } if (this.disT > 0 && P.value >= 1) { this.sp.visible = false; } if (this.disT < 0 && this.dis <= 0) { this.disT = 0; this.sp.visible = false; this.pk = 0; } if (this.disT < 0) this.pk = 0; if (this.disT > 0 && this.dis >= 1 && P.value >= 1) { this.disT = 0; this.pk = 0; } }
  }
  /** aim direction as a gun orientation, with recoil and the small life in it */
  aimQ(out, yaw, pitch) { return eul(out, yaw, pitch).multiply(q3.setFromAxisAngle(Y, PI)); }
  putGun() { const G = this.gun, g = G.g; g.quaternion.copy(this.gq); g.position.copy(this.gp); }
  /** a point given in gun space -> body space */
  onGun(out, v) { return out.copy(v).applyQuaternion(this.gq).add(this.gp); }
  gunTeam() {}
  dispose() { this.root.removeFromParent(); this.mat.dispose(); this.mesh.skeleton.dispose(); this.sp.geometry.dispose(); this.sp.material.dispose(); for (const G of Object.values(this.guns)) { G.g.removeFromParent(); if (G.own) G.g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); else G.g.userData.dispose?.(); } this.flame?.geometry.dispose(); this.flame?.material.dispose(); this.guns = {}; }
}

/* ------------------------------------------------ on foot ------------------------------------------------ */
/* row of a step table: pelvis p3 q4 | left ankle p3 q4 knee3 | right ankle p3 q4 knee3 | chest q4 */
const rowOut = { a: new Float32Array(31), b: new Float32Array(31) };
function sample(out, tab, ph) { const F = tab.f, n = F.length; if (n === 1) { out.set(F[0]); return out; } const x = (ph - floor(ph)) * n, i = floor(x) % n, f = x - floor(x), A = F[i], B = F[(i + 1) % n]; for (let k = 0; k < 31; k++) out[k] = A[k] + (B[k] - A[k]) * f; return out; }
const mixRow = (a, b, t) => { for (let k = 0; k < 31; k++) a[k] += (b[k] - a[k]) * t; return a; };
const HAND = { /* which way fingers (f) and palm (p) of a hand point in the T pose; thumb side follows */ r: { f: V(-1), p: V(0, -1) }, l: { f: V(1), p: V(0, -1) } };
const handQ = (() => { const f = V(), p = V(), t = V(), a = new THREE.Matrix4(), rest = { r: Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(-1), V(0, -1), V(0, 0, 1))).invert(), l: Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(1), V(0, -1), V(0, 0, -1))).invert() }; /** turn that brings fingers onto ff and the palm onto pp */ return (out, side, ff, pp) => { f.copy(ff).normalize(); p.copy(pp).addScaledVector(f, -pp.dot(f)).normalize(); t.crossVectors(f, p); return out.setFromRotationMatrix(a.makeBasis(f, p, t)).multiply(rest[side]); }; })();

class Hands extends Avatar {
  constructor(color) {
    super('hands', color); const R = this.rig, g = (n) => R.get(n); this.B = { pelvis: g('pelvis'), s1: g('spine_01'), s2: g('spine_02'), s3: g('spine_03'), neck: g('neck_01'), head: g('Head') };
    this.legs = ['l', 'r'].map((s) => ({ s, sg: s === 'l' ? 1 : -1, th: g('thigh_' + s), ca: g('calf_' + s), fo: g('foot_' + s), ba: g('ball_' + s), at: V(), pole: V(), q: Q(), w: { x: 0, z: 0, a: 0 }, k: 1, from: { x: 0, z: 0, a: 0 } }));
    this.arms = ['l', 'r'].map((s) => ({ s, cl: g('clavicle_' + s), up: g('upperarm_' + s), lo: g('lowerarm_' + s), ha: g('hand_' + s), hq: Q(), hp: V(), pole: V(), fing: ['index', 'middle', 'ring', 'pinky', 'thumb'].map((f) => [1, 2, 3].map((n) => g(`${f}_0${n}_${s}`))) })); this.L = this.arms[0]; this.Rr = this.arms[1];
    this.footUp = this.legs[0].fo.rp.y - GAIT.stand.f[0][8]; for (const q of this.legs) { q1.copy(q.fo.rq).invert(); q.sole = [V(q.fo.rp.x, SOLE, q.fo.rp.z - .06), V(q.ba.rp.x, SOLE, q.ba.rp.z)].map((p) => p.sub(q.fo.rp).applyQuaternion(q1)); } if (!GAIT.planted) plant(this.legs, this.footUp); this.ph = 0; this.sm = 0; this.cr = 0; this.air = 0; this.sl = 0; this.rev = false; this.dir = 0; this.w = 0; this.spr = 0; this.ads = 0; this.pose = new Float32Array(31); this.vf = 0; this.vl = 0; this.yawV = 0; this.lh = null; this.fig.scale.setScalar(SCALE); this.curl = { l: 0, r: 0 };
  }
  set(s, dt) {
    dt = min(dt, .05); this.common(s, dt); const r = this.root, v = s.v || [0, 0, 0], h = s.h; if (this.lh === null || this.first) { this.lh = h; } this.yawV = damp(this.yawV, wrap(h - this.lh) / max(dt, .001), 10, dt); this.lh = h; r.position.set(s.p[0], s.p[1], s.p[2]); r.rotation.y = h;
    if (!this.mesh.visible) return; const ground = s.ground !== false, fx = sin(h), fz = cos(h), f = v[0] * fx + v[2] * fz, l = v[0] * fz - v[2] * fx, sp = hypot(f, l), k = this.first ? 1e3 : 1; this.vf = damp(this.vf, f, 14 * k, dt); this.vl = damp(this.vl, l, 14 * k, dt);
    const speed = hypot(this.vf, this.vl); this.sm = damp(this.sm, speed, 12 * k, dt); this.cr = damp(this.cr, s.crouch ? 1 : 0, 12 * k, dt); this.air = damp(this.air, ground ? 0 : 1, ground ? 16 : 11, dt); const slide = s.slide ?? (s.crouch && ground && sp > 4.4); this.sl = damp(this.sl, slide ? 1 : 0, 12, dt); this.w = damp(this.w, sp > .35 && ground ? 1 : 0, sp > .35 ? 14 : 9, dt); const sprinting = (s.sprint ?? (f > 6.1)) && f > 5 && ground && !s.scoped && !this.act && !slide && this.kick < .02; this.spr = damp(this.spr, sprinting ? 1 : 0, sprinting ? 7 : 16, dt); this.ads = damp(this.ads, s.scoped ? 1 : 0, 14, dt);
    this.lower(s, dt); this.upper(s, dt); this.rig.write(); this.putGun(); this.tilt(.95); this.first = false;
  }
  tilt(c) { const F = this.fig; if (this.flip || this.roll) { q1.setFromAxisAngle(X, this.flip).multiply(q2.setFromAxisAngle(Z, this.roll)); F.quaternion.copy(q1); F.position.set(0, c, 0).sub(t1.set(0, c, 0).applyQuaternion(q1)); } else { F.quaternion.identity(); F.position.set(0, 0, 0); } }
  /* ---- legs ---- */
  lower(s, dt) {
    const sp = this.sm, cr = this.cr, G = GAIT, P = this.pose, T = rowOut.a;
    /* direction of travel against the way he looks; more than ~100 degrees = the cycle runs backwards */
    if (this.w > .02 && hypot(this.vf, this.vl) > .2) { const a = atan2(this.vl, this.vf); if (abs(a) > (this.rev ? 1.45 : 1.8)) this.rev = true; else this.rev = false; const want = this.rev ? wrap(a - PI) : a; this.dir = this.first ? want : this.dir + wrap(want - this.dir) * (1 - exp(-13 * dt)); this.dir = wrap(this.dir); }
    const d = this.dir, hip = clamp(d * .55, -.85, .85) * this.w * (1 - this.air), tj = clamp((sp - 1.4) / 3.6, 0, 1), tr = clamp((sp - 5.6) / 1.4, 0, 1); let L = lerp(lerp(G.walk.v * G.walk.T, G.jog.v * G.jog.T, tj), G.run.v * G.run.T, tr); const cA = clamp(sp / 1.6, .75, 1.75), Lc = G.crouch.v * G.crouch.T * cA; L = lerp(L, Lc, cr);
    if (s.ground !== false) this.ph += (this.rev ? -1 : 1) * sp * dt / (L * SCALE); this.ph -= floor(this.ph); const ph = this.ph;
    sample(P, G.walk, ph); if (tj > 0) mixRow(P, sample(T, G.jog, ph), tj); if (tr > 0) mixRow(P, sample(T, G.run, ph), tr); if (cr > .001) { sample(T, G.crouch, ph); const m7 = -.12, m17 = -.12; T[9] = m7 + (T[9] - m7) * cA; T[19] = m17 + (T[19] - m17) * cA; mixRow(P, T, cr); }
    const w = this.w * (1 - this.sl), bob = 1; let py = lerp(lerp(.905, .52, cr), P[1], w) + this.landY * (1 - this.air) , px = P[0] * w, pz = P[2] * w; const breathe = sin(this.t * 1.7) * .004 * (1 - w); py += breathe; { const low = cr * (1 - this.air) * (1 - this.sl); py -= lerp(.09, .04, w) * low; pz -= lerp(.24, .0, w) * low; }
    /* feet of the standing pose stay planted in the world and step when he turns */
    const st = this.root, H = st.rotation.y, wx = st.position.x, wz = st.position.z, c0 = cos(H), s0 = sin(H), wide = lerp(1, 1.15, cr); let stepping = this.legs.some((q) => q.k < 1);
    for (const q of this.legs) {
      const lx = q.sg > 0 ? .12 * wide : -.135 * wide, lz = q.sg > 0 ? lerp(.15, .27, cr) : lerp(-.17, -.2, cr), la = q.sg > 0 ? -.12 : -.72, tx = wx + (c0 * lx + s0 * lz) * SCALE, tz = wz + (-s0 * lx + c0 * lz) * SCALE, ta = H + la, W = q.w;
      if (this.first || w > .5 || this.air > .5) { W.x = tx; W.z = tz; W.a = ta; q.k = 1; } else if (q.k >= 1) { const e = hypot(tx - W.x, tz - W.z), ea = abs(wrap(ta - W.a)); if (!stepping && (e > .13 || ea > .5)) { q.k = 0; Object.assign(q.from, W); stepping = true; } }
      let up = 0; if (q.k < 1) { q.k = min(1, q.k + dt / clamp(.24 - abs(this.yawV) * .02, .1, .24)); const e = q.k * q.k * (3 - 2 * q.k); W.x = lerp(q.from.x, tx, e); W.z = lerp(q.from.z, tz, e); W.a = q.from.a + wrap(ta - q.from.a) * e; up = sin(q.k * PI) * .07; }
      const dx = (W.x - wx) / SCALE, dz = (W.z - wz) / SCALE, ix = c0 * dx - s0 * dz, iz = s0 * dx + c0 * dz, ia = wrap(W.a - H), o = q.sg > 0 ? 7 : 17, S = G.stand.f[0];
      /* step cycle: sideways place turns with the hips, forward swing follows the real direction of travel */
      const ch = cos(hip), sh = sin(hip), gx = P[o] * ch + sin(d) * P[o + 2], gz = -P[o] * sh + cos(d) * P[o + 2], gy = P[o + 1] + this.footUp, kx = P[o + 7] - P[o] * .5, kz = P[o + 9] - P[o + 2] * .5;
      q.at.set(lerp(ix, gx, w), lerp(q.fo.rp.y - SOLE + up, gy, w), lerp(iz, gz, w)); q1.set(S[o + 3], S[o + 4], S[o + 5], S[o + 6]).normalize(); q2.set(P[o + 3], P[o + 4], P[o + 5], P[o + 6]).normalize(); q.flat ||= Q().copy(q1);
      q.q.copy(q.fo.rq).premultiply(q3.setFromAxisAngle(Y, ia)); if (up) q.q.premultiply(q3.setFromAxisAngle(t1.set(cos(ia), 0, -sin(ia)), up * 3)); q2.premultiply(q3.setFromAxisAngle(Y, hip + (d - hip) * .3)); q.q.slerp(q2, w); const ka = lerp(ia * .8, hip + (d - hip) * .3, w); q.pole.set(sin(ka) + q.sg * .12, .15, cos(ka));
    }
    /* in the air: knees up on the way up, reaching for the ground on the way down */
    const A = this.air; if (A > .001) { const up = clamp((this.fallV + 2) / 8, 0, 1); for (const q of this.legs) { const a = q.sg > 0; t1.set(q.sg * .13, a ? lerp(.24, .5, up) : lerp(.16, .34, up), a ? lerp(.2, .27, up) : lerp(-.22, -.34, up)); q.at.lerp(t1, A); q1.copy(q.fo.rq).premultiply(q3.setFromAxisAngle(X, a ? lerp(.25, .15, up) : lerp(.75, 1.05, up))); q.q.slerp(q1, A); q.pole.lerp(t1.set(q.sg * .25, .2, 1), A); } py = lerp(py, lerp(.9, .88, up), A); px *= 1 - A; pz *= 1 - A; if (this.stunt) { const k = sin(min(1, this.stuntK || 0) * PI) * A; for (const q of this.legs) { q.at.lerp(t1.set(q.sg * .13, .52, .24), k * .8); } } }
    const S = this.sl; if (S > .001) { for (const q of this.legs) { const a = q.sg > 0; q.at.lerp(a ? t1.set(.14, .13, .82) : t1.set(-.2, .1, .3), S); q1.copy(q.fo.rq).premultiply(q3.setFromAxisAngle(X, a ? -.55 : .5)).premultiply(q3.setFromAxisAngle(Y, a ? .1 : -.5)); q.q.slerp(q1, S); q.pole.lerp(a ? t1.set(.15, 1, .3) : t1.set(-.7, .5, .8), S); } py = lerp(py, .33, S); pz = lerp(pz, -.12, S); }
    this.hip = hip; this.py = py; const b = this.B.pelvis, sway = w * (1 - A); q2.set(P[3], P[4], P[5], P[6]).normalize(); q1.setFromAxisAngle(Y, hip + lerp(-.35, 0, w) * (1 - A)); b.mp.set(px, py, pz); this.rig.fk(this.rig.b[0]); b.mq.copy(q1).multiply(b.rq); q1.setFromAxisAngle(Y, hip).multiply(q2); b.mq.slerp(q1, sway * (1 - S)); if (S > .001) b.mq.premultiply(q3.setFromAxisAngle(X, -.55 * S));
    for (const q of this.legs) { const R = this.rig; q.th.mp.copy(q.th.lp).applyQuaternion(b.mq).add(b.mp); if (!q.rp) q.rp = V(0, 0, 1); R.reach(q.th, q.ca, q.fo, q.at, q.pole, q.rp); q.fo.mq.copy(q.q); R.fk(q.ba); /* toes stay flat while the heel lifts */ t1.set(0, 0, 1).applyQuaternion(q3.copy(q.fo.mq).multiply(q2.copy(q.fo.rq).invert())); const tip = -Math.asin(clamp(t1.y, -1, 1)); if (tip > .05 && A < .9) { q3.setFromAxisAngle(t2.set(1, 0, 0).applyQuaternion(q3), -min(tip, 1.05) * .97 * (1 - A)); q.ba.mq.premultiply(q3); } for (const n of ['ball_leaf_' + q.s]) { const e = R.i[n]; if (e !== undefined) R.fk(R.b[e]); } }
  }
  /* ---- spine, head, gun, arms ---- */
  upper(s, dt) {
    const R = this.rig, B = this.B, G = this.gun, pistol = G.id === 'rattler', p = clamp(s.pitch, -1.35, 1.35), w = this.w * (1 - this.air), cr = this.cr, S = this.sl, E = this.spr, ads = this.ads, P = this.pose, k = max(0, this.kick), t = this.t;
    const blade = lerp(pistol ? -.12 : -.62, -.15, E), lean = lerp(.1, .06, w) + clamp(this.vf, -5, 7.5) * .012 + cr * LOW.lean - S * .75 + E * .16 - this.air * .05 - this.landY * .9, run = sin(this.ph * TAU), side = -clamp(this.vl, -6, 6) * .012;
    /* the chest turns to the target, the hips keep running: the spine in between shares the difference */
    const chestP = p * .5 - lean, yaw0 = this.hip * w - .35 * (1 - w); const q = Q.t ||= Q(); [[B.s1, .3], [B.s2, .65], [B.s3, 1]].forEach(([b, f]) => { eul(q, 0, lerp(-S * .5 - lean * .4, chestP, f), side * f + run * .02 * w * (1 - f), lerp(yaw0, blade, f) + run * .05 * w * E); R.turn(b, q); });
    const np = lerp(chestP, p, .6), hr = lerp(.03, pistol ? .02 : .2, ads) * (1 - E); R.turn(B.neck, eul(q, 0, np - .12, hr * .5 + side * .3, blade * .35)); R.turn(B.head, eul(q, 0, p * .94 - (pistol ? 0 : .06) * (1 - E), hr, -.02));
    const chest = B.s3, onChest = (o, x, y, z) => o.set(x, y, z).sub(chest.rp).applyQuaternion(q2.copy(chest.mq).multiply(q3.copy(chest.rq).invert())).add(chest.mp);
    /* gun in the shoulder: the butt plate sits in the pocket of the right shoulder, the barrel points exactly where he aims */
    const aim = this.gq, dir = t1.set(0, 0, 1).applyQuaternion(eul(q1, 0, p)), D = V.d ||= V(), U = V.u ||= V(), pos = this.gp; D.copy(dir); U.set(0, cos(p), sin(p) * -1); const breathe = sin(t * 1.7) * .003;
    const act = this.act, A = max(0, this.actT), rel = act === 'reload' ? ss(0, .12, A) * (1 - ss(.86, 1, A)) : 0, bolt = act === 'bolt' ? ss(0, .12, A) * (1 - ss(.82, 1, A)) : 0, sw = act === 'swap' ? sin(clamp(A, 0, 1) * PI) : 0, beh = this.stunt === 'behind' ? sin(min(1, this.stuntK) * PI) : 0;
    if (pistol) { onChest(pos, -.03, 1.43, .1); pos.addScaledVector(D, .4 - k * .05).addScaledVector(U, .09 + ads * .035); pos.x = lerp(pos.x, -.03, .8); }
    else { onChest(pos, -.142, 1.452, .118); pos.addScaledVector(D, G.back - k * .07).addScaledVector(U, -.012 + ads * .012); const eye = V.e ||= V(); eye.set(-.032, 1.69, .11).sub(B.head.rp).applyQuaternion(q2.copy(B.head.mq).multiply(q3.copy(B.head.rq).invert())).add(B.head.mp); const off = eye.sub(pos), lat = off.x, up = off.dot(U) - G.k.sight; pos.x += lat * lerp(.35, .7, ads); pos.addScaledVector(U, up * lerp(.35, .95, ads)); }
    const roll = rel * .45 + sw * .2 + bolt * .1, drop = rel * .28 + sw * .9 + bolt * .03; this.aimQ(aim, rel * .25 + sin(t * .9) * .004, p - drop + k * .22 + breathe + run * .008 * w).multiply(q3.setFromAxisAngle(Z, roll)); pos.y += run * .006 * w - sw * .16 - rel * .05; pos.z -= sw * .05;
    if (E > .001) { /* sprint: gun carried across the chest */ const c = V.c ||= V(); onChest(c, pistol ? -.12 : -.15, pistol ? 1.33 : 1.2, .27); c.y += abs(run) * .02; c.x += run * .025; q1.setFromAxisAngle(Y, pistol ? .3 : .95).multiply(q3.setFromAxisAngle(X, pistol ? .3 : -.5)).multiply(q3.setFromAxisAngle(Y, PI)); if (!pistol) q1.multiply(q3.setFromAxisAngle(Z, -.35)); aim.slerp(q1, E); pos.lerp(c, E); }
    if (beh) { aim.multiply(q3.setFromAxisAngle(X, this.stuntK * TAU)); pos.addScaledVector(D, .1 * beh); }
    /* hands */
    const F = V.f ||= V(), N = V.n ||= V(), hp = V.h ||= V(), rr = this.Rr, ll = this.L;
    F.set(0, -.16, -1).applyQuaternion(aim); N.set(-1, -.06, .12).applyQuaternion(aim); handQ(rr.hq, 'r', F, N); hp.set(.0, -.043, .014).applyQuaternion(aim).add(pos); this.seat(rr, hp, -.079, .036, .004);
    if (bolt > 0) { /* right hand works the bolt: up, back, forward, down */ const u = clamp((A - .12) / .7, 0, 1), up = ss(0, .2, u) * (1 - ss(.8, 1, u)), bk = ss(.2, .45, u) * (1 - ss(.52, .78, u)); hp.set(.062 - up * .012, .05 + up * .04, -.045 + bk * .1).applyQuaternion(aim).add(pos); handQ(q1, 'r', F.set(-.45, .25, -.8).applyQuaternion(aim), N.set(-.75, -.35, .3).applyQuaternion(aim)); rr.hq.slerp(q1, bolt); this.seat({ hq: rr.hq, hp: t1 }, hp, -.11, .03, 0); rr.hp.lerp(t1, bolt); }
    if (pistol) { F.set(.35, -.3, -.9).applyQuaternion(aim); N.set(1, -.1, .2).applyQuaternion(aim); handQ(ll.hq, 'l', F, N); hp.set(-.012, -.062, -.004).applyQuaternion(aim).add(pos); this.seat(ll, hp, -.074, .05, 0); }
    else { F.set(.62, .12, -.78).applyQuaternion(aim); N.set(.18, 1, .05).applyQuaternion(aim); handQ(ll.hq, 'l', F, N); this.onGun(hp, G.sup); this.seat(ll, hp, -.082, .029, 0); }
    if (rel > 0) { /* left hand: old magazine out, new one from the vest, in */ const u = A, away = ss(.14, .3, u) * (1 - ss(.5, .68, u)), mag = V.m ||= V(); mag.set(0, -.15, pistol ? .02 : -.1).applyQuaternion(aim).add(pos); onChest(t2, .07, 1.13, .2); hp.copy(mag).lerp(t2, away); hp.addScaledVector(U, -.05 * sin(clamp((u - .1) / .2, 0, 1) * PI)); handQ(q1, 'l', F.set(.35, .45, -.8).applyQuaternion(aim), N.set(.5, .8, .1).applyQuaternion(aim)); const m = ss(0, .14, u) * (1 - ss(.78, .94, u)); ll.hq.slerp(q1, m); this.seat({ hq: ll.hq, hp: t1 }, hp, -.082, .035, 0); ll.hp.lerp(t1, m); }
    ll.pole.set(.55, -1, -.15); rr.pole.set(-.75, -.75, -.35); if (E) rr.pole.lerp(t1.set(-1, -.3, -.5), E);
    this.arm(ll, .1 + .12 * (1 - E)); this.arm(rr, .02);
    /* fingers */
    this.fingers(rr, bolt > .5 ? .8 : 1, bolt > .5 ? .8 : lerp(.42, .62, clamp(k * 3, 0, 1))); this.fingers(ll, pistol ? .92 : lerp(.62, .5, rel), pistol ? .9 : .6);
    for (const b of R.b) if (/leaf/.test(b.name) && !/ball/.test(b.name)) R.fk(b);
  }
  /** wrist position so that the palm point lies on hp: along the fingers, into the palm */
  seat(a, hp, along, palm, thumb) { const s = a === this.Rr || (a.hq === this.Rr.hq) ? 'r' : 'l', H = HAND[s]; t2.copy(H.f).applyQuaternion(a.hq); a.hp.copy(hp).addScaledVector(t2, along); t2.copy(H.p).applyQuaternion(a.hq); a.hp.addScaledVector(t2, -palm); t2.copy(Z).applyQuaternion(a.hq); a.hp.addScaledVector(t2, -thumb); }
  arm(a, shrug) {
    const R = this.rig, c = a.cl; R.fk(c); /* the collar bone helps when the target is far */ t1.copy(c.lq); R.fk(a.up); const L = (a.up.len || .25) + (a.lo.len || .245), d = a.hp.distanceTo(a.up.mp), need = clamp((d - L * .86) / .1, 0, 1) * .42 + shrug; t2.copy(a.up.mp).sub(c.mp).normalize(); t3.copy(a.hp).sub(c.mp).normalize(); q1.setFromUnitVectors(t2, t3); q2.identity().slerp(q1, clamp(need, 0, .5)); c.mq.premultiply(q2); R.fk(a.up);
    a.rp ||= V(0, 0, -1); R.reach(a.up, a.lo, a.ha, a.hp, a.pole, a.rp); a.ha.mq.copy(a.hq).multiply(a.ha.rq);
    /* half of the wrist twist is taken by the forearm */ const ax = t1.copy(a.ha.mp).sub(a.lo.mp).normalize(); q1.copy(a.lo.mq).multiply(q2.copy(a.lo.rq).invert()); q2.copy(a.hq).multiply(q1.invert()); const tw = 2 * atan2(q2.x * ax.x + q2.y * ax.y + q2.z * ax.z, q2.w); a.lo.mq.premultiply(q3.setFromAxisAngle(ax, clamp(wrap(tw), -1.9, 1.9) * .5));
  }
  /** curl the fingers round whatever the palm lies on; idx = the trigger finger */
  fingers(a, c, idx) {
    const R = this.rig, side = a.s === 'r' ? 1 : -1, bend = t1.set(0, 0, 1).applyQuaternion(a.hq), across = t2.set(1, 0, 0).applyQuaternion(a.hq), acc = q1;
    for (let n = 0; n < 5; n++) for (let i = 0; i < 3; i++) { const b = a.fing[n][i]; if (!i) acc.identity(); q2.setFromAxisAngle(n < 4 ? bend : across, n < 4 ? side * (n ? c : idx) * CURL[i] : c * THUMB[i]); acc.premultiply(q2); R.fk(b); b.mq.copy(acc).multiply(q3.copy(a.hq).multiply(b.rq)); }
  }
}
/* Step tables: while a boot is on the ground its ball has to move back at exactly the travel speed and stay at deck height, otherwise
   the feet slide. The library clips are not that exact, so stance frames are straightened once and the correction fades out in the swing. */
function plant(legs, footUp) {
  const P = V(), o = V(), qq = Q();
  for (const k of ['walk', 'jog', 'run', 'crouch']) { const G = GAIT[k], n = G.f.length, dt = G.T / n, sets = [];
    legs.forEach((q, side) => { const c = side ? 17 : 7, pts = q.sole.map((p) => p.clone()), low = [], ballZ = [];
      for (let f = 0; f < n; f++) { const r = G.f[f]; qq.set(r[c + 3], r[c + 4], r[c + 5], r[c + 6]).normalize(); let y = 9; pts.forEach((p, i) => { o.copy(p).applyQuaternion(qq); y = min(y, r[c + 1] + footUp + o.y); if (i === 1) ballZ[f] = r[c + 2] + o.z; }); low[f] = y; }
      /* stance = the longest run of frames that are low and moving back */
      const lo = min(...low), back = (f) => (ballZ[f] - ballZ[(f + 1) % n]) / dt, ok = low.map((y, f) => y < lo + .035 && (back(f) > G.v * .5 || back((f + n - 1) % n) > G.v * .5)); let best = 0, at = 0; for (let f = 0; f < n; f++) { let m = 0; while (m < n && ok[(f + m) % n]) m++; if (m > best) { best = m; at = f; } }
      sets.push({ c, at, m: best, low, ballZ }); });
    /* one travel speed for both feet */
    let sum = 0, cnt = 0; for (const s of sets) if (s.m > 1) { sum += s.ballZ[s.at] - s.ballZ[(s.at + s.m - 1) % n]; cnt += (s.m - 1) * dt; } if (cnt) G.v = sum / cnt;
    for (const s of sets) { if (s.m < 2) continue; let mid = 0; for (let i = 0; i < s.m; i++) mid += s.ballZ[(s.at + i) % n] / s.m; const dz = [], dy = []; for (let i = 0; i < s.m; i++) { const f = (s.at + i) % n; dz[i] = mid - G.v * dt * (i - (s.m - 1) / 2) - s.ballZ[f]; dy[i] = -s.low[f]; }
      const gap = n - s.m; for (let i = 0; i < n; i++) { const f = (s.at + i) % n, r = G.f[f]; let z, y; if (i < s.m) { z = dz[i]; y = dy[i]; } else { const e = (i - s.m + 1) / (gap + 1), w = e * e * (3 - 2 * e); z = lerp(dz[s.m - 1], dz[0], w); y = max(lerp(dy[s.m - 1], dy[0], w), .004 + .03 * sin(e * PI) - s.low[f]); } r[s.c + 1] += y; r[s.c + 2] += z; } }
  }
  GAIT.planted = true;
}
const LOW = { lean: .44, drop: .15, tilt: .3, curl: 1.05 };   // crouch depth: silhouettes have to match HULL in phys.js
const SIT = { lean: .17, z: .08 };   // in the chair: alert, not leaning back, and centred on the hit shape
const SOLE = -.006;   // height of the boot sole in the model
const CURL = [1.05, 1.35, .8], THUMB = [.45, .3, .3];
const SCALE = .975;

/* ------------------------------------------------ in the chair ------------------------------------------------ */
class Link extends Avatar {
  constructor(color, skin) {
    super('link', color, skin); const g = (n) => this.rig.get(n); this.C = g('chassis'); this.S = ['pelvis', 'spine_01', 'spine_02', 'spine_03'].map(g); this.neck = g('neck_01'); this.head = g('Head'); this.wh = ['l', 'r'].map((s) => ({ sg: s === 'l' ? 1 : -1, w: g('wheel_' + s), c: g('caster_' + s), cw: g('castw_' + s), pod: g('pod_' + s), a: 0, ca: 0, cs: 0 }));
    this.arms = ['l', 'r'].map((s) => ({ up: g('upperarm_' + s), lo: g('lowerarm_' + s), ha: g('hand_' + s) })); for (const a of this.arms) { /* elbow side of the resting pose, so that the arms stay as they were modelled */ const d = V().subVectors(a.ha.rp, a.up.rp).normalize(), e = V().subVectors(a.lo.rp, a.up.rp); a.pole = e.addScaledVector(d, -e.dot(d)).normalize(); }
    this.A = { turn: g('arm_turn'), up: g('arm_upper'), lo: g('arm_fore'), ha: g('arm_hand'), jl: g('jaw_l'), jr: g('jaw_r'), tr: g('trig') };
    this.yaw = null; this.acc = V(); this.pv = V(); this.lean = 0; this.dive = 0; this.bump = 0; this.jet = 0; this.pod = 0; this.cr = 0; this.look = 0; this.rel = 0; this.reachQ = Q(); this.gripP = V(-.43, 1.17, .03); this.trg = 0;
    /* flames of the two pods: one instanced additive mesh */
    const n = 14, pos = [], uv = []; for (const [r0, r1, l] of [[.034, .002, 1], [.02, .001, .6]]) for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, p = (a, r, z) => { pos.push(cos(a) * r, sin(a) * r, -z); uv.push(r1 === .001 ? 1 : 0, z / l); }; p(a0, r0, 0); p(a1, r0, 0); p(a1, r1, l); p(a0, r0, 0); p(a1, r1, l); p(a0, r1, l); }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: this.color }, t: { value: 0 }, k: { value: 0 } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float t, k; void main() { float f = 1. - u.y, d = .75 + .25 * sin(u.y * 38. - t * 60.); gl_FragColor = vec4(mix(c * 1.6, vec3(2.2), u.x * .8), f * f * d * min(1., k * 1.6) * (.55 + .45 * u.x)); }' });
    this.flame = new THREE.InstancedMesh(fg, fm, 2); this.flame.frustumCulled = false; this.flame.visible = false; this.fig.add(this.flame);
    /** ends of the two nozzles for smoke and light of the effects module: getJets() -> [{p,d}] in world space */ this.jets = [{ p: V(), d: V() }, { p: V(), d: V() }];
  }
  getJets() { this.root.updateMatrixWorld(true); this.wh.forEach((w, i) => { const j = this.jets[i]; q1.copy(w.pod.mq).multiply(q2.copy(w.pod.rq).invert()); j.d.set(0, 0, -1).applyQuaternion(q1); j.p.copy(j.d).multiplyScalar(.14).add(w.pod.mp); this.fig.localToWorld(j.p); j.d.transformDirection(this.fig.matrixWorld); }); return this.jets; }
  fire() { super.fire(); this.trg = 1; this.dive -= .04; }
  set(s, dt) {
    dt = min(dt, .05); const f0 = this.first || this.yaw === null; this.common(s, dt); const v = s.v || [0, 0, 0], ground = s.ground !== false, R = this.rig, k = f0 ? 1e3 : 1;
    /* the chair looks where it drives, but never so far away that the arm would have to aim through Zach */
    let face = s.face ?? s.h; const off = wrap(face - s.h); face = s.h + clamp(off, -.42, 1.75); const old = this.yaw ?? face; this.yaw = f0 ? face : old + wrap(face - old) * (1 - exp(-16 * dt)); const yr = wrap(this.yaw - old) / max(dt, .001), rel = wrap(s.h - this.yaw); this.root.position.set(s.p[0], s.p[1], s.p[2]); this.root.rotation.y = this.yaw; if (!this.mesh.visible) { this.flame.visible = false; this.first = false; return; }
    const sn = sin(this.yaw), c = cos(this.yaw), vf = v[0] * sn + v[2] * c, vl = v[0] * c - v[2] * sn, sp = hypot(vf, vl), af = f0 ? 0 : clamp((vf - this.pv.z) / max(dt, .001), -30, 30), al = f0 ? 0 : clamp((vl - this.pv.x) / max(dt, .001), -30, 30); this.pv.set(vl, v[1], vf); this.acc.x = damp(this.acc.x, al, 7, dt); this.acc.z = damp(this.acc.z, af, 7, dt);
    this.lean = damp(this.lean, clamp(this.acc.x * .008 - vl * .012 + yr * vf * -.006, -.2, .2), 9, dt); this.dive = damp(this.dive, clamp(-this.acc.z * .008, -.14, .14) - (ground ? 0 : clamp(v[1] * .018, -.12, .16)), 8, dt); this.cr = damp(this.cr, s.crouch ? 1 : 0, 10 * k, dt);
    const cr = this.cr, hum = ground ? min(1, sp / 6) : 0, sus = this.landY * .8 + hum * (sin(this.t * 31) + sin(this.t * 47)) * .0016;
    /* chassis turns about the rear axle: tilts back when he goes low */
    const C = this.C, ax = t1.set(0, .305, -.1), tilt = -this.dive + cr * LOW.tilt; R.fk(R.b[0]); eul(q1, 0, tilt, this.lean); C.mp.copy(C.rp).sub(ax).applyQuaternion(q1).add(ax); C.mp.y += sus - cr * LOW.drop; C.mq.copy(q1).multiply(C.rq); const onC = this.onC ||= (o, p) => { q3.copy(this.C.rq).invert(); return o.copy(p).sub(this.C.rp).applyQuaternion(q3).applyQuaternion(this.C.mq).add(this.C.mp); };
    /* body: sits still, only the trunk gives with the ride; the head follows the aim */
    const Sp = this.S, body = clamp(this.acc.z * .004, -.07, .07) - cr * LOW.curl - (1 - cr) * SIT.lean, side = -this.lean * .7 + clamp(this.acc.x * .003, -.06, .06); R.fk(Sp[0]); for (let i = 1; i < 4; i++) { eul(q1, 0, tilt * (1 - i * .2) + body * i / 3 + sin(this.t * 1.5) * .004 * i, this.lean + side * i / 3); R.turn(Sp[i], q1); }
    this.look = damp(this.look, clamp(rel, -1.25, 1.25), 16 * k, dt); R.turn(this.neck, eul(q1, this.look * .4, clamp(s.pitch, -1, 1) * .25 + tilt * .3 - cr * .3)); R.turn(this.head, eul(q1, this.look, clamp(s.pitch, -.9, .9) * .62, s.scoped ? .06 : 0));
    this.arms.forEach((a, i) => { for (const n of ['clavicle_']) R.fk(R.get(n + (i ? 'r' : 'l'))); R.fk(a.up); q2.copy(C.mq).multiply(q3.copy(C.rq).invert()); const pole = t3.copy(a.pole).applyQuaternion(q2), P = V.w ||= V(); (V.q ||= V()).copy(pole); onC(P, a.ha.rp); R.reach(a.up, a.lo, a.ha, P, V.q, a.pole); a.ha.mq.copy(C.mq).multiply(q3.copy(C.rq).invert()).multiply(a.ha.rq); });
    /* wheels, casters, pods */
    const hov = !ground && (s.hover || v[1] > 1.5), dash = sp > 8.6 ? 1 : 0; this.jet = damp(this.jet, s.jet ?? (hov ? 1 : dash ? .8 : ground ? min(.22, sp * .03) : .3), hov || dash ? 20 : 6, dt); this.pod = damp(this.pod, ground ? 0 : 1, 11, dt);
    for (const w of this.wh) { w.a += (vf - yr * w.sg * .31) * dt / .305; w.a %= TAU; R.fk(w.w); w.w.mq.premultiply(q1.setFromAxisAngle(X, w.a)); w.w.mp.y += min(0, this.landY) * -.0;
      const cx = vl + yr * .3, cz = vf - yr * w.sg * .25; if (hypot(cx, cz) > .15 && ground) w.ca += wrap(atan2(cx, cz) - w.ca) * (1 - exp(-min(14, 3 + sp * 3) * dt)); w.cs += hypot(cx, cz) * dt / .08; w.cs %= TAU; w.c.mp.copy(w.c.rp); if (!ground) w.c.mp.y -= .02 * this.pod; w.c.mq.setFromAxisAngle(Y, w.ca).multiply(w.c.rq); R.fk(w.cw); q1.copy(w.c.mq).multiply(q2.copy(w.c.rq).invert()); t1.set(1, 0, 0).applyQuaternion(q1); w.cw.mq.premultiply(q2.setFromAxisAngle(t1, w.cs));
      R.fk(w.pod); q1.copy(C.mq).multiply(q3.copy(C.rq).invert()); t1.set(1, 0, 0).applyQuaternion(q1); w.pod.mq.premultiply(q2.setFromAxisAngle(t1, -1.3 * this.pod - clamp(vf, -4, 4) * -.04 * this.pod)); }
    this.robot(s, dt, rel, onC); for (const b of R.b) if (!b.done) { b.done = 1; b.auto = !this.isPosed(b.name); } for (const b of R.b) if (b.auto) R.fk(b);
    R.write(); this.putGun(); this.tilt(); this.flames(); this.first = false;
  }
  isPosed(n) { return /^(root|chassis|pelvis|spine|neck|Head|clavicle|upperarm|lowerarm|hand_|wheel|cast|pod|arm_|jaw|trig)/.test(n); }
  tilt() { Hands.prototype.tilt.call(this, .72); this.fig.position.add(t1.set(0, 0, SIT.z).applyQuaternion(this.fig.quaternion)); }
  flames() { const F = this.flame, j = this.jet * (1 - this.dis); F.visible = j > .02; if (!F.visible) return; F.material.uniforms.t.value = this.t % 60; F.material.uniforms.k.value = j; this.wh.forEach((w, i) => { q1.copy(w.pod.mq).multiply(q2.copy(w.pod.rq).invert()); t1.set(0, 0, -.13).applyQuaternion(q1).add(w.pod.mp); F.setMatrixAt(i, m1.compose(t1, q1, t2.set(1 + j * .15, 1 + j * .15, j * (.62 + .1 * sin(this.t * 53 + i * 2))))); }); F.instanceMatrix.needsUpdate = true; }
  /* ---- the robot arm: gun orientation is exact, the wrist sits under the pistol grip, shoulder and elbow follow by IK ---- */
  robot(s, dt, rel, onC) {
    const R = this.rig, A = this.A, k = max(0, this.kick), act = this.act, a = max(0, this.actT), p = clamp(s.pitch, -1.35, 1.35), re = act === 'reload' ? ss(0, .18, a) * (1 - ss(.82, 1, a)) : 0, bo = act === 'bolt' ? sin(clamp(a, 0, 1) * PI) : 0, sw = act === 'swap' ? sin(clamp(a, 0, 1) * PI) : 0, be = this.stunt === 'behind' ? sin(min(1, this.stuntK) * PI) : 0;
    const P = V.r ||= V(), D = V.d ||= V(), pistol = this.gun.id === 'rattler'; P.set(-.44, 1.16 - this.cr * .02, pistol ? .2 : .04); P.z += max(0, rel) * .1; P.x -= max(0, rel) * .06 + max(0, -rel - .6) * .02; onC(P, t2.copy(P)); P.y += abs(p) * -.03 + sin(this.t * 1.3) * .0025; P.lerp(t2.set(-.5, 1.0, -.02), re).lerp(t2.set(-.5, .92, .1), sw); if (be) P.lerp(t2.set(-.06, 1.52, -.5), be);
    eul(q1, rel, p); D.set(0, 0, 1).applyQuaternion(q1); P.addScaledVector(D, -k * .085); const roll = re * .7 + bo * .25 + be * 2.2, dq = this.gq; eul(dq, rel - re * .35 - sw * .5, p + k * .2 - re * .75 - sw * .9 + bo * .035, roll); if (re) P.y += sin(a * 40) * .006 * re; this.gp.copy(P);
    /* wrist: under the grip, along its slope */ const G = Q.g ||= Q(); G.copy(dq).multiply(q3.setFromAxisAngle(X, GRIP_TILT)); dq.multiply(q3.setFromAxisAngle(Y, PI)); t1.set(0, 1, 0).applyQuaternion(G); const W = V.v ||= V(); W.copy(P).addScaledVector(t1, -GRIP_TOP);
    R.fk(A.turn); A.up.mp.copy(A.turn.mp); /* out of reach: the gun comes to the arm, it never leaves the gripper */ t2.subVectors(W, A.up.mp); const far = t2.length(), most = (this.armLen ||= A.up.rp.distanceTo(A.lo.rp) + A.lo.rp.distanceTo(A.ha.rp)) * .99; if (far > most) { t2.multiplyScalar(most / far - 1); W.add(t2); this.gp.add(t2); } const pole = V.o ||= V(); pole.set(-.75, .35, -.8); if (be) pole.lerp(t1.set(-1, .2, 0), be); R.reach(A.up, A.lo, A.ha, W, pole, Z); A.ha.mq.copy(G).multiply(A.ha.rq);
    t1.set(1, 0, 0).applyQuaternion(q1.copy(A.up.mq).multiply(q2.copy(A.up.rq).invert())); A.turn.mq.copy(this.C.mq).multiply(q3.copy(this.C.rq).invert()).multiply(q2.setFromAxisAngle(Y, atan2(-t1.z, t1.x))).multiply(A.turn.rq);
    this.trg = max(0, this.trg - dt * 7); for (const [b, ang, axis] of [[A.jl, 0, Z], [A.jr, 0, Z], [A.tr, -this.trg * .16, X]]) { R.fk(b); if (ang) { t1.copy(axis).applyQuaternion(G); b.mq.premultiply(q2.setFromAxisAngle(t1, ang)); } }
  }
}
const GRIP_TILT = 17 * PI / 180, GRIP_TOP = .209;   // slope of the pistol grip, distance wrist joint -> top of the grip

/** debug: draws the hit capsules of phys.js over an avatar. const d = await PARTS(avatar); d.tick(state); d.dispose() */
export async function PARTS(av) {
  const { HULL } = await import('./phys.js'), g = new THREE.Group(), col = { head: 0xff3030, torso: 0xffd030, arm: 0xff60ff, legs: 0x30ff60, chair: 0x3090ff }; av.root.parent.add(g); const sets = {};
  for (const st of ['stand', 'crouch']) { const q = sets[st] = new THREE.Group(); g.add(q); for (const [part, ax, ay, az, bx, by, bz, r] of HULL[av.kind][st]) { const a = V(-ax, ay, az), b = V(-bx, by, bz), m = new THREE.Mesh(new THREE.CapsuleGeometry(r, a.distanceTo(b), 6, 14), new THREE.MeshBasicMaterial({ color: col[part], wireframe: true, transparent: true, opacity: .45, depthTest: false })); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(Y, b.sub(a).lengthSq() ? b.normalize() : Y); m.userData.part = part; q.add(m); } }
  return { group: g, tick(s) { g.position.set(...s.p); g.rotation.y = s.h; sets.stand.visible = !s.crouch; sets.crouch.visible = !!s.crouch; }, dispose() { g.removeFromParent(); g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); } };
}

export function makeAvatar(kind, color = kind === 'link' ? 0x1ef2ff : 0xff8a2a, chair = '') { return kind === 'link' ? new Link(color, chair === 'billy' && KIT.billy ? 'billy' : 'link') : new Hands(color); }
