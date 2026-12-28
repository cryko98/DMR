/* First person guns, hands and Zach's robot arm, plus the light third person gun models.

   await loadGuns()                     models and textures (assets/gun_*)
   const v = makeView('hands'|'link')   add v.root to the first person scene (camera at 0,0,0 looking down -z, FOV 55)
   v.set('longhorn'|'dmr'|'rattler', instant?)   v.fire()   v.reload(empty?)   v.scope(on)   v.inspect()   v.flourish()
   v.tick(dt, {vel:[x,y,z], h, ground, swayX, swayY, scoped, sprint, trick, crouch})   swayX/swayY = change of yaw h and pitch p this frame (rad, + left / + up, as in SPEC)
        trick: null | 'spin' | 'flip' | 'behind'
   v.on(fn)                             fn(name, gunId): fire bolt_open eject bolt_close mag_out mag_in rack swap raised scope_in scope_out inspect
   v.muzzleWorld(out, camera?)          muzzle in view space, or in the world if the world camera is given (FOV corrected); v.ejectWorld the same
   v.zoomFov  world FOV of the gun's optic   v.scopeK 0..1 how far the eye is in the optic   v.lens true while the full screen scope is up
   v.busy     a bolt, reload or swap is running   v.setEnv(tex, k)   v.setLight({dir,color,intensity,ambient})  only when the scene has no lights
   v.setMarks([[metres, dropRad],...])  range marks of the big scope    v.warm(renderer, scene, camera)
   gunModel(id) -> Object3D with children gun, grip, support, muzzle, eject (barrel towards -z, origin = top of the pistol grip)
   Timings follow GUNS in phys.js. */
import * as THREE from 'three';
import { GLTFLoader } from '../game/vendor/GLTFLoader.js';

export const GUN_IDS = ['longhorn', 'dmr', 'rattler'];
const url = (f) => new URL('./assets/' + f, import.meta.url).href;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), lerp = (a, b, k) => a + (b - a) * k, ss = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
/* the models were made with z up: x right, y muzzle, z up */
const P3 = (a) => V(a[0], a[2], -a[1]), Q4 = (q) => new THREE.Quaternion(q[1], q[3], -q[2], q[0]), mm = (a) => P3(a).multiplyScalar(.001);
const D = {}; let loading = null;

/* ------------------------------------------------------------------ loading */
export function loadGuns() { return loading || (loading = load()); }
async function load() {
  const gl = new GLTFLoader(), tl = new THREE.TextureLoader();
  const tex = async (n, srgb) => { const t = await tl.loadAsync(url(n)); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t; };
  const pack = async (n) => { const [g, c, o, r] = await Promise.all([gl.loadAsync(url(`gun_${n}.glb`)), tex(`gun_${n}_c.webp`, true), tex(`gun_${n}_o.webp`), tex(`gun_${n}_n.webp`)]); const by = {}; g.scene.traverse((q) => { if (q.isMesh) by[q.name] = q; });
    const mat = new THREE.MeshStandardMaterial({ map: c, normalMap: r, roughnessMap: o, metalnessMap: o, aoMap: o, roughness: 1, metalness: 1, aoMapIntensity: .9 }); mat.name = 'gun_' + n; return { by, mat }; };
  const [L, M, R, H, K] = await Promise.all([...GUN_IDS, 'hands', 'link'].map(pack));
  [L, M, R].forEach((g, i) => { const id = GUN_IDS[i], info = JSON.parse(g.by.body.userData.info); D[id] = { ...g, info, muzzle: mm([0, info.muzzle, info.bore]), eject: mm(info.eject), support: mm(info.support), knob: mm(info.knob) }; });
  H.mat.metalness = 0; H.mat.envMapIntensity = .7; const js = H.by.hand.userData; D.hands = { ...H, joints: JSON.parse(js.joints), fit: JSON.parse(js.fit) };
  D.link = { ...K, info: JSON.parse(K.by.f0a.userData.info) }; for (const n of ['fore', 'upper']) splitGlow(D.link.by[n].geometry);
  D.glow = new THREE.MeshStandardMaterial({ color: 0x061418, emissive: 0x18d8ff, emissiveIntensity: 2.2, roughness: .4 });
  return D;
}
/* Billy's arm: the same parts, the graphite ones in scarlet and scarlet light */
function billyMats() {
  if (D.billy) return D.billy; const mat = D.link.mat.clone(); mat.name = 'gun_billy'; mat.customProgramCacheKey = () => 'gunBilly';
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nfloat bL = dot(diffuseColor.rgb, vec3(.3, .6, .1)), bK = smoothstep(.035, .055, bL) * (1. - smoothstep(.17, .24, bL)) * smoothstep(1.06, 1.14, diffuseColor.b / max(diffuseColor.r, .001)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .035, .02) * min(1.25, bL / .09), bK);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - bK * .85;'); };
  return (D.billy = { mat, glow: new THREE.MeshStandardMaterial({ color: 0x180503, emissive: 0xff3b30, emissiveIntensity: 2, roughness: .4 }) });
}
/* triangles marked as light strips become a second material group */
function splitGlow(g) { const a = g.attributes._g, I = g.index.array, n = [], y = []; for (let i = 0; i < I.length; i += 3) (a && a.getX(I[i]) > .5 ? y : n).push(I[i], I[i + 1], I[i + 2]); g.setIndex([...n, ...y]); g.clearGroups(); g.addGroup(0, n.length, 0); g.addGroup(n.length, y.length, 1); }

export function gunModel(id) {
  const g = D[id], o = new THREE.Group(), m = new THREE.Mesh(g.by.far.geometry, g.mat), at = (n, p, rx = 0) => { const e = new THREE.Object3D(); e.name = n; e.position.copy(p); e.rotation.x = rx; o.add(e); }; m.name = 'gun'; m.castShadow = true; m.receiveShadow = true; o.name = id; o.add(m);
  at('grip', V(0, -.03, .009)); at('support', g.support); at('muzzle', g.muzzle); at('eject', g.eject); return o;
}

/* ------------------------------------------------------------------ hands */
const FING = ['index', 'middle', 'ring', 'pinky', 'thumb'];
/* finger angles come from guns_fit.py: they close each joint until the glove touches the gun */
class Hand {
  constructor(side, bare) {
    const J = D.hands.joints, src = D.hands.by[bare ? 'bare' : 'hand'].geometry, g = new THREE.BufferGeometry(), n = src.attributes.position.count, jn = src.attributes._j, wn = src.attributes._w, F = (a) => { const o = new Float32Array(a.array.length); for (let i = 0; i < n; i++) { o[i * 3] = a.getX(i) * side; o[i * 3 + 1] = a.getY(i); o[i * 3 + 2] = a.getZ(i); } return new THREE.BufferAttribute(o, 3); };
    g.setAttribute('position', F(src.attributes.position)); g.setAttribute('normal', F(src.attributes.normal)); g.setAttribute('uv', src.attributes.uv);
    const si = new Uint8Array(n * 4), sw = new Float32Array(n * 4), sg = J.sgn || 1; for (let i = 0; i < n; i++) { const a = [jn.getX(i), jn.getY(i), jn.getZ(i)], b = [wn.getX(i), wn.getY(i), wn.getZ(i)]; for (let k = 0; k < 3; k++) { si[i * 4 + k] = Math.round(Math.abs(a[k])); sw[i * 4 + k] = Math.abs(b[k]) * sg; } }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); const I = Array.from(src.index.array); if (side < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } g.setIndex(I);
    this.side = side; this.b = {}; const bones = [], S = (v) => { v.x *= side; return v; }, ax = (v) => { v.y *= side; v.z *= side; return v; }; this.ax = {};
    const at = {}; for (const nm of J.names) { const b = new THREE.Bone(); b.name = nm; this.b[nm] = b; bones.push(b); at[nm] = nm === 'hand' ? V() : nm === 'fore' || nm === 'upper' ? V(0, 0, J.fore) : S(P3(J[nm].p)); }
    const root = new THREE.Group(); for (const nm of ['upper', 'fore', 'hand']) { root.add(this.b[nm]); this.b[nm].position.copy(at[nm]); }
    for (const f of FING) for (let i = 1; i < 4; i++) { const nm = f + i, p = i === 1 ? 'hand' : f + (i - 1), q = J[nm], d = P3(q.e).sub(P3(q.p)).normalize(), x = P3(q.x); x.addScaledVector(d, -x.dot(d)).normalize(); const nn = V().crossVectors(x, d).normalize(); this.b[p].add(this.b[nm]); this.b[nm].position.copy(at[nm]).sub(at[p]); this.ax[nm] = [ax(x), ax(nn), ax(d.clone())]; }
    this.mesh = new THREE.SkinnedMesh(g, D.hands.mat); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; root.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4()); root.add(this.mesh); this.root = root; this.fore = J.fore; this.mesh.matrixAutoUpdate = false;
    this.p = V(); this.q = Q(); this.a = new Float32Array(25); this.shoulder = V(); this.pole = V(side * .5, -1, .1).normalize();
  }
  fingers(a) { let k = 0; for (const f of FING) { const A = this.ax, b = this.b, x = A[f + 1]; b[f + 1].quaternion.setFromAxisAngle(x[0], a[k]).multiply(q0.setFromAxisAngle(x[1], a[k + 1])).multiply(q0.setFromAxisAngle(x[2], a[k + 2])); b[f + 2].quaternion.setFromAxisAngle(A[f + 2][0], a[k + 3]); b[f + 3].quaternion.setFromAxisAngle(A[f + 3][0], a[k + 4]); k += 5; } }
  /* wrist is given, the elbow follows: two bones from the shoulder */
  place() {
    const b = this.b, W = this.p, S = this.shoulder, LU = .29, LF = this.fore; b.hand.position.copy(W); b.hand.quaternion.copy(this.q); v0.subVectors(W, S); let d = v0.length(); v0.multiplyScalar(1 / d); d = Math.min(d, LU + LF - .002); const c = clamp((LU * LU + d * d - LF * LF) / (2 * LU * d), -1, 1), s = Math.sqrt(1 - c * c); v1.copy(this.pole).addScaledVector(v0, -this.pole.dot(v0)).normalize();
    /* elbow measured back from the wrist, so a far reach only pulls the shoulder along */
    v2.copy(W).addScaledVector(v0, -(d - LU * c)).addScaledVector(v1, LU * s); v3.subVectors(W, v2).normalize(); v4.set(0, 0, -1).applyQuaternion(this.q); q0.setFromUnitVectors(v4, v3); b.fore.quaternion.copy(q0).multiply(this.q); b.fore.position.copy(W).addScaledVector(v3, -LF);
    v5.copy(v2).sub(S).normalize(); v4.set(0, 0, -1).applyQuaternion(b.fore.quaternion); q0.setFromUnitVectors(v4, v5); b.upper.quaternion.copy(q0).multiply(b.fore.quaternion); b.upper.position.copy(b.fore.position);
  }
}
const q0 = Q(), q1 = Q(), q2 = Q(), v0 = V(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), v6 = V(), v7 = V(), m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), e0 = new THREE.Euler(0, 0, 0, 'YXZ'), ONE = V(1, 1, 1), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
function pose(f, side) { const a = new Float32Array(25); FING.forEach((n, i) => f.a[n].forEach((x, k) => { a[i * 5 + k] = x; })); return { p: P3(f.p), q: Q4(f.q), a, m: new THREE.Matrix4().compose(P3(f.p), Q4(f.q), ONE) }; }

/* ------------------------------------------------------------------ timelines
   every track is [[time, value...], ...] with soft steps between the keys. off = extra gun move: x y z (m) pitch yaw roll (rad) */
const T_BOLT = .16;
const HOLD = {
  longhorn: { hip: [.092, -.178, -.300, .006, .030, -.03], run: [.055, -.215, -.270, .10, .62, .34], low: [.13, -.42, -.22, -.75, .3, .35], kick: [.052, .014, .115, .018], bob: 1.15, ease: 11 },
  dmr: { hip: [.090, -.172, -.300, .006, .032, -.03], run: [.055, -.200, -.270, .10, .60, .34], low: [.13, -.40, -.22, -.75, .3, .35], kick: [.024, .006, .036, .010], bob: 1, ease: 13 },
  rattler: { hip: [.088, -.150, -.390, .010, .030, -.02], run: [.085, -.170, -.300, .55, .22, .10], low: [.11, -.38, -.26, -.9, .1, .2], kick: [.022, .010, .115, .016], bob: .8, ease: 17 },
};
/* the robot arm holds the gun a little further out, so the cradle and the arm can be seen */
const HOLD_L = {
  longhorn: { ...HOLD.longhorn, hip: [.165, -.138, -.590, .004, .060, -.04], run: [.175, -.160, -.580, .20, .30, .20], low: [.32, -.42, -.36, -.6, -.5, -.5] },
  dmr: { ...HOLD.dmr, hip: [.165, -.138, -.590, .004, .060, -.04], run: [.175, -.160, -.580, .20, .30, .20], low: [.32, -.42, -.36, -.6, -.5, -.5] },
  rattler: { ...HOLD.rattler, hip: [.150, -.120, -.580, .006, .05, -.04], run: [.160, -.135, -.540, .4, .15, .12], low: [.32, -.40, -.34, -.6, -.5, -.5] },
};
const o6 = (t, ...a) => [t, ...a];
const ACT = {
  longhorn: {
    bolt: { dur: .89, R: [[0, .17, 'bolt'], [.66, .87, 'grip']], lift: [[.15, 0], [.25, 1], [.50, 1], [.61, 0]], pull: [[.23, 0], [.36, 1], [.40, 1], [.53, 0]], ev: [[.22, 'bolt_open'], [.34, 'eject'], [.57, 'bolt_close']], helper: [[0, .13, 'bolt'], [.66, .88, 'idle']],
      off: [o6(0, 0, 0, 0, 0, 0, 0), o6(.16, -.012, .006, .006, .03, .03, .13), o6(.25, -.014, .012, .004, .045, .03, .19), o6(.36, -.010, .004, .024, .055, .015, .15), o6(.53, -.012, .004, -.008, .015, .03, .13), o6(.61, -.012, -.004, -.004, 0, .03, .08), o6(.89, 0, 0, 0, 0, 0, 0)] },
    reload: { dur: 2.9, L: [[.10, .42, 'mag'], [1.60, 1.95, 'support']], mag: [[.50, 0], [.62, .12], [.92, 1], [1.05, 1], [1.38, .10], [1.50, 0]], ev: [[.56, 'mag_out'], [1.47, 'mag_in']], helper: [[.05, .45, 'mag'], [1.60, 2.0, 'idle']], swap: .98,
      off: [o6(0, 0, 0, 0, 0, 0, 0), o6(.34, -.015, .030, .020, .16, -.05, .34), o6(.56, -.012, .024, .022, .14, -.05, .36), o6(.66, -.014, .032, .020, .18, -.05, .33), o6(1.35, -.012, .026, .020, .15, -.04, .36), o6(1.47, -.010, .042, .018, .21, -.04, .30), o6(1.62, -.012, .024, .018, .12, -.03, .28), o6(2.05, 0, 0, 0, .02, 0, .04), o6(2.9, 0, 0, 0, 0, 0, 0)] },
  },
  dmr: {
    cycle: { dur: .11, soft: 1, pull: [[0, 0], [.035, 1], [.05, 1], [.10, 0]], ev: [[.03, 'eject']] },
    reload: { dur: 2.1, L: [[.06, .32, 'mag'], [1.22, 1.55, 'support']], mag: [[.38, 0], [.48, .12], [.72, 1], [.82, 1], [1.06, .10], [1.15, 0]], ev: [[.43, 'mag_out'], [1.12, 'mag_in']], helper: [[.03, .34, 'mag'], [1.22, 1.6, 'idle']], swap: .77,
      off: [o6(0, 0, 0, 0, 0, 0, 0), o6(.28, -.016, .030, .018, .17, -.05, .36), o6(.43, -.013, .022, .020, .14, -.05, .38), o6(.52, -.014, .032, .018, .18, -.05, .34), o6(1.0, -.012, .024, .018, .15, -.04, .36), o6(1.12, -.010, .044, .016, .22, -.04, .30), o6(1.25, -.012, .022, .016, .11, -.03, .25), o6(1.7, 0, 0, 0, .01, 0, .02), o6(2.1, 0, 0, 0, 0, 0, 0)] },
  },
  rattler: {
    cycle: { dur: .10, soft: 1, pull: [[0, 0], [.03, 1], [.045, 1], [.09, 0]], ev: [[.028, 'eject']] },
    reload: { dur: 1.35, L: [[.04, .24, 'mag'], [.82, 1.05, 'support']], mag: [[.16, 0], [.24, .2], [.40, 1], [.50, 1], [.68, .12], [.76, 0]], ev: [[.18, 'mag_out'], [.74, 'mag_in']], helper: [[.02, .20, 'mag'], [.82, 1.1, 'idle']], swap: .45,
      off: [o6(0, 0, 0, 0, 0, 0, 0), o6(.16, -.018, .030, .030, .26, .05, .30), o6(.40, -.016, .026, .034, .24, .06, .34), o6(.66, -.016, .024, .032, .22, .06, .30), o6(.74, -.014, .046, .030, .30, .05, .24), o6(.86, -.012, .022, .026, .14, .04, .16), o6(1.35, 0, 0, 0, 0, 0, 0)] },
  },
};
/* an empty gun also gets its first round in: the end of the reload plus a pull on the bolt, handle or slide */
/* reloads turn the gun clockwise and lift it, so the magazine well faces the eye */
for (const id in ACT) { const O = ACT[id].reload.off, m = Math.max(...O.map((k) => k[6])); for (const k of O) { const w = k[6] / m, p = id === 'rattler'; k[1] -= .02 * w; k[2] += (p ? .045 : .035) * w; k[3] -= (p ? .02 : .07) * w; k[5] += (p ? .30 : .34) * w; k[6] = -(p ? .55 : .60) * w; } }
{ const join = (r, b, at, dur) => ({ ...r, dur, ev: [...r.ev, ...b.ev.map(([t, n]) => [t + at, n])], R: b.R?.map(([a, c, p]) => [a + at, c + at, p]), L: b.L ? [r.L[0], ...b.L.map(([a, c, p]) => [a + at, c + at, p])] : r.L, helper: [r.helper[0], ...b.helper.map(([a, c, p]) => [a + at, c + at, p])], lift: b.lift?.map(([t, x]) => [t + at, x]), pull: b.pull.map(([t, x]) => [t + at, x]), off: [...r.off.filter((k) => k[0] < at), ...b.off.map((k) => [k[0] + at, ...k.slice(1)])] });
  const A = ACT, z = [0, 0, 0, 0, 0, 0]; A.longhorn.empty = join(A.longhorn.reload, { ...A.longhorn.bolt, ev: [[.22, 'bolt_open'], [.57, 'bolt_close']] }, 2.36, 3.4); A.longhorn.empty.off.push(o6(3.4, ...z));
  const rk = { R: [[0, .20, 'bolt'], [.52, .74, 'grip']], pull: [[.22, 0], [.34, 1], [.38, 1], [.45, 0]], ev: [[.30, 'rack']], helper: [[0, .18, 'bolt'], [.52, .8, 'idle']], off: [o6(0, -.004, .006, .006, .04, 0, .10), o6(.2, -.012, .008, .006, .05, .03, .16), o6(.34, -.010, .004, .024, .06, .01, .13), o6(.45, -.010, .004, -.006, .02, .03, .10), o6(.78, ...z)] }; A.dmr.empty = join(A.dmr.reload, rk, 1.72, 2.6); A.dmr.empty.off.push(o6(2.6, ...z));
  const rs = { L: [[0, .20, 'rack'], [.42, .66, 'support']], pull: [[.20, 0], [.29, 1], [.33, 1], [.38, 0]], ev: [[.27, 'rack']], helper: [[0, .18, 'slide'], [.42, .68, 'idle']], off: [o6(0, -.012, .022, .026, .14, .04, -.16), o6(.2, -.018, .020, .030, .12, .05, -.26), o6(.29, -.016, .014, .044, .12, .05, -.26), o6(.38, -.016, .018, .018, .08, .05, -.20), o6(.70, ...z)] }; A.rattler.empty = join(A.rattler.reload, rs, .98, 1.7); A.rattler.empty.off.push(o6(1.7, ...z)); }
const track = (K, t, j = 1) => { if (!K) return 0; if (t <= K[0][0]) return K[0][j]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) return lerp(K[i - 1][j], K[i][j], ss((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]))); return K[K.length - 1][j]; };

/* a damped spring for one number */
class Spring { constructor(k, c) { this.k = k; this.c = c; this.x = 0; this.v = 0; this.to = 0; } step(dt) { const n = Math.ceil(dt / .008) || 1, h = dt / n; for (let i = 0; i < n; i++) { this.v += ((this.to - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; } return this.x; } }

/* ------------------------------------------------------------------ full screen scope */
const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8'];
function digitTex() { const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.font = '600 46px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; DIGITS.forEach((d, i) => g.fillText(d, i * 64 + 32, 34)); const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.anisotropy = 4; return t; }
function scopeQuad() {
  const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { asp: { value: 16 / 9 }, k: { value: 0 }, sh: { value: new THREE.Vector2() }, mk: { value: Array.from({ length: 8 }, () => 0) }, dg: { value: digitTex() }, R: { value: .43 }, mil: { value: .03 }, kick: { value: 0 } },
    vertexShader: 'varying vec2 u; uniform float asp; void main(){ u = position.xy * vec2(asp, 1.0) * .5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 u; uniform float k, R, mil, kick; uniform vec2 sh; uniform float mk[8]; uniform sampler2D dg;
float ln(float d, float w){ float a = fwidth(d) * .75; return 1.0 - smoothstep(w - a * .5, w + a, abs(d)); }
float bx(vec2 p, vec2 b){ vec2 a = fwidth(p) * .75, q = abs(p); return (1.0 - smoothstep(b.x - a.x * .5, b.x + a.x, q.x)) * (1.0 - smoothstep(b.y - a.y * .5, b.y + a.y, q.y)); }
void main(){
  vec2 p = u - sh * .012; float r = length(p), ang = atan(p.y, p.x);
  /* reticle: fine cross, posts, dots every mil, stadia under the centre */
  vec2 c = u - sh * .004; float a = 0.0, rr = length(c), t = .00055;
  float gap = step(.0045, rr); a = max(a, ln(c.x, t) * gap * step(abs(c.y), R)); a = max(a, ln(c.y, t) * gap * step(abs(c.x), R));
  a = max(a, bx(vec2(abs(c.x) - R * .80, c.y), vec2(R * .22, .0026))); a = max(a, bx(vec2(c.x, c.y + R * .92), vec2(.0026, R * .12))); a = max(a, bx(vec2(c.x, c.y - R * .86), vec2(.0026, R * .16)));
  for (int i = 1; i < 9; i++) { float q = float(i) * mil; float w = (i == 5 ? .009 : .0048); if (q < R * .57) { a = max(a, bx(vec2(abs(c.x) - q, c.y), vec2(t, w))); a = max(a, bx(vec2(c.x, c.y - q), vec2(w * .8, t))); } }
  for (int i = 0; i < 8; i++) { float y = mk[i]; if (y > 0.0) { float w = .030 - float(i) * .0026; a = max(a, bx(vec2(c.x, c.y + y), vec2(w, t))); a = max(a, bx(vec2(abs(c.x) - w, c.y + y), vec2(t, .0035)));
    vec2 d = (c - vec2(w + .012, -y)) / .0155 + .5; if (d.x > .02 && d.x < .98 && d.y > .02 && d.y < .98) a = max(a, texture2D(dg, vec2((d.x + float(i)) / 8.0, d.y)).a * .85); } }
  a *= 1.0 - smoothstep(R * .97, R, r); vec3 col = vec3(.004, .005, .006); float al = a * .93;
  /* tiny lit centre */
  float dotc = 1.0 - smoothstep(.0012, .0012 + fwidth(rr) * 1.4, rr); col = mix(col, vec3(1.6, .16, .05), dotc); al = max(al, dotc);
  /* eye box shadow: a dark crescent that slides in when the gun lags behind the eye */
  float s1 = smoothstep(R * .74, R * 1.0, length(u + sh * .060)); float s2 = smoothstep(R * .86, R * 1.005, r); float shade = max(s1 * s1 * .96, s2 * s2 * .92); shade = max(shade, smoothstep(.0, 1.0, kick) * smoothstep(R * .30, R * .95, length(u + vec2(0.0, .05 * kick))));
  /* tube: inner wall catching light, then dark */
  float edge = smoothstep(R - .0035, R + .0015, r), wall = smoothstep(R + .0015, R + .012, r) * (1.0 - smoothstep(R + .012, R + .050, r)); vec3 tube = vec3(.0025) + vec3(.030, .034, .040) * wall * (.25 + .75 * pow(.5 + .5 * sin(ang * 1.0 + .9), 3.0)); float tint = (1.0 - edge) * smoothstep(R * .90, R, r) * .10;
  al = al + (1.0 - al) * shade; col = mix(col, vec3(.02, .05, .09), tint * (1.0 - a)); al = mix(al, .975, edge); col = mix(col * (1.0 - edge), tube, edge);
  gl_FragColor = vec4(col, al * k);
}` });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; q.renderOrder = 50; q.visible = false; q.name = 'scope'; return q;
}
/* glass of the see-through optics: faint coating, lit aiming mark that sits far away (moves with the eye, not with the glass) */
function lensMat(kind) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, uniforms: { on: { value: 1 }, dir: { value: V(0, 0, -1) }, dot: { value: kind ? .0032 : .0028 }, col: { value: kind ? new THREE.Color(3.4, .32, .06) : new THREE.Color(3.2, .20, .10) }, kind: { value: kind } },
    vertexShader: 'varying vec3 p; varying vec2 l; void main(){ l = uv * 2.0 - 1.0; vec4 q = modelViewMatrix * vec4(position, 1.0); p = q.xyz; gl_Position = projectionMatrix * q; }',
    fragmentShader: `varying vec3 p; varying vec2 l; uniform vec3 dir, col; uniform float on, dot; uniform int kind;
void main(){ vec3 d = normalize(p); vec2 q = d.xy / -d.z - dir.xy / -dir.z; float r = length(q), w = fwidth(r) * .9 + 1e-5, a = 1.0 - smoothstep(dot - w * .5, dot + w, r);
  if (kind == 1) { float ring = 1.0 - smoothstep(.0011, .0011 + w, abs(r - .030)); vec2 k = abs(q); ring *= step(.006, min(k.x, k.y)); float tick = (1.0 - smoothstep(.0009, .0009 + w, k.x)) * step(q.y, -.012) * step(-.026, q.y); a = max(a, max(ring, tick) * .9); a = max(a, exp(-r * 260.0) * .3); } else a = max(a, exp(-r * 420.0) * .35);
  float e = smoothstep(.55, 1.05, length(l)); vec3 g = mix(vec3(.02, .05, .07), vec3(.10, .03, .09), l.y * .5 + .5); float ga = .05 + .18 * e;
  gl_FragColor = vec4(mix(g, col, a * on), max(ga, a * on)); }` });
}

/* ------------------------------------------------------------------ the view */
export function makeView(kind = 'hands', chair = '') { return new View(kind, chair); }
class View {
  constructor(kind, chair) {
    this.kind = kind; this.chair = chair; this.link = kind === 'link'; this.root = new THREE.Group(); this.root.name = 'view_' + kind; this.gun = new THREE.Group(); this.root.add(this.gun); this.cb = []; this.id = null; this.act = null; this.t = 0; this.up = 0; this.next = null; this.scopeOn = false; this.scopeK = 0; this.zoomFov = 16; this.lens = false; this.hold = this.link ? HOLD_L : HOLD; this.G = {}; this.opts = null;
    this.s = { yaw: new Spring(190, 17), pit: new Spring(190, 17), rol: new Spring(120, 13), x: new Spring(130, 15), y: new Spring(150, 15), kz: new Spring(260, 21), kp: new Spring(210, 17), kr: new Spring(170, 14), ky: new Spring(170, 15), land: new Spring(150, 13), bolt: new Spring(420, 24) };
    this.run = 0; this.step = 0; this.amp = 0; this.trk = 0; this.trkKind = 'spin'; this.air = 0; this.vy = 0; this.trig = 0; this.kick = 0; this.spinT = -1; this.shake = 0; this.pv = V();
    for (const id of GUN_IDS) this.G[id] = this.build(id);
    this.quad = scopeQuad(); this.root.add(this.quad); this.quad.onBeforeRender = (r, s, c) => { this.quad.material.uniforms.asp.value = c.aspect || 16 / 9; }; this.setMarks([[100, .0011], [200, .0022], [300, .0034], [400, .0046], [500, .0058]].map(([a, b]) => [a, b]));
    this.sh = this.link ? null : [new Hand(1), new Hand(-1)]; if (this.link) this.buildLink(); else { const [r, l] = this.sh; this.root.add(r.root, l.root); r.shoulder.set(.20, -.30, .16); l.shoulder.set(-.17, -.32, .10); r.pole.set(.55, -1, .1).normalize(); l.pole.set(-.6, -1, .1).normalize(); }
    this.shells = []; for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(D.longhorn.by.shell.geometry, D.longhorn.mat); m.visible = false; m.v = V(); m.w = V(); m.t = 9; this.root.add(m); this.shells.push(m); }
    this.root.traverse((o) => { if (o.isMesh && o !== this.quad) { o.frustumCulled = false; o.castShadow = o.receiveShadow = !o.material.isShaderMaterial && o.material.colorWrite !== false; } }); this.set('longhorn', true);
  }
  build(id) {
    const g = D[id], o = new THREE.Group(), r = { o, parts: {}, id, d: g }; for (const n of ['body', 'bolt', 'mag', 'trigger']) { const s = g.by[n], m = new THREE.Mesh(s.geometry, g.mat); m.position.copy(s.position); m.name = n; r.parts[n] = m; r[n + '0'] = s.position.clone(); o.add(m); }
    const L = g.info.lens; if (L) { const kindL = id === 'dmr' ? 1 : 0, mt = lensMat(kindL); r.lens = mt; if (kindL) { const G0 = new THREE.CircleGeometry(.0155, 40), c = new THREE.Mesh(G0, mt), w = r.window = new THREE.Mesh(G0, new THREE.MeshBasicMaterial({ colorWrite: false })); c.position.copy(mm([0, 14 - .3, g.info.scope])); w.position.copy(mm([0, 14, g.info.scope])); o.add(c, w); c.renderOrder = 20; w.renderOrder = -5; w.visible = false; /* aiming: writes only depth, so the world shows through the whole eyepiece and not down a long tube */ } else { const c = new THREE.Mesh(new THREE.PlaneGeometry(.0232, .020), mt); c.position.copy(mm([0, 1 - .5, 54 + 12.8])).sub(r.bolt0); r.parts.bolt.add(c); c.renderOrder = 20; } }
    else { /* coated front glass and dark eyepiece of the big scope */ const mt = new THREE.MeshStandardMaterial({ color: 0x05070c, roughness: .06, metalness: .9, envMapIntensity: 1.6 }), a = new THREE.Mesh(new THREE.SphereGeometry(.060, 28, 6, 0, 6.2832, 0, .235), mt); a.scale.setScalar(1); a.rotation.x = Math.PI / 2; a.position.copy(mm([0, -78 + 13 - 58.6, g.info.scope])); a.rotation.x = -Math.PI / 2; a.rotation.x = Math.PI / 2; const b = new THREE.Mesh(new THREE.CircleGeometry(.0142, 28), mt), c = new THREE.Mesh(new THREE.CircleGeometry(.0298, 32), mt); b.position.copy(mm([0, -78 + 12, g.info.scope])); c.position.copy(mm([0, 312 - 20, g.info.scope])); c.rotation.y = Math.PI; o.add(b, c); }
    const F = D.hands.fit[id], P = {}; for (const k in F) P[k] = pose(F[k]); r.pose = P; o.visible = false; this.gun.add(o); r.knob = g.knob.clone(); r.muz = g.muzzle; r.ej = g.eject; return r;
  }
  /* ---------------------------------------------------------------- Zach's cradle and arm */
  buildLink() {
    const B = D.link.by, I = D.link.info, { mat: mt, glow: gl } = this.chair === 'billy' ? billyMats() : { mat: D.link.mat, glow: D.glow }, mk = (n, p) => { const m = new THREE.Mesh(B[n].geometry, B[n].geometry.groups.length > 1 ? [mt, gl] : n.startsWith('glow') ? gl : mt); m.name = n; m.position.copy(B[n].position); p?.add(m); return m; }, C = this.crad = new THREE.Group(); this.gun.add(C); const L = this.L = { grip: 0, clamp: 0, f: [] };
    mk('cradle', C); mk('glow', C); L.trig = mk('trig', C); L.boom = mk('boom', C); L.jaw = mk('jaw', C); L.jg = mk('glowj'); L.jaw.add(L.jg); L.jg.position.set(0, 0, 0); L.gd = P3(I.gd).normalize();
    for (let k = 0; k < 3; k++) { const a = mk(`f${k}a`, C), b = mk(`f${k}b`); b.position.sub(a.position); a.add(b); L.f.push({ a, b, s: I.fingers['f' + k].s }); }
    L.hb = P3(I.helper); mk('h0', C); L.h1 = mk('h1', C); L.h2 = mk('h2', C); L.h3 = mk('h3', C); L.pa = mk('pa'); L.pb = mk('pb'); L.pa.position.set(0, 0, 0); L.pb.position.set(0, 0, 0); L.h3.add(L.pa, L.pb); L.wr = P3(I.wrist); L.wd = P3(I.wristDir).normalize();
    L.up = mk('upper', this.root); L.fo = mk('fore', this.root); L.base = V(.60, -.38, -.24); L.hp = V(); L.hd = V(0, 0, -1); L.ho = 0; L.from = { p: V(), d: V(), o: 0 }; L.pin = V(); L.now = 'idle'; L.k = 1;
    /* his own left hand rests on the armrest and never moves */
    const r = this.rest = new THREE.Group(), h = new Hand(-1, true); this.root.add(r); mk('rest', r); L.hand = h; h.p.set(.004, .0345, .092); h.q.setFromEuler(new THREE.Euler(-.10, .04, .03)); h.shoulder.set(-.02, .20, .52); h.pole.set(-.4, -.6, .6).normalize(); h.fingers([.06, -.05, 0, .20, .14, .07, 0, 0, .22, .15, .08, .03, 0, .22, .15, .09, .08, 0, .20, .15, .10, -.15, 0, .18, .12].map((x) => x)); h.place(); r.add(h.root); r.position.set(-.350, -.275, -.60); r.rotation.set(.10, -.10, .02);
  }
  gripper(g, clampK) { const L = this.L; for (const f of L.f) { f.a.quaternion.setFromAxisAngle(L.gd, f.s * g * .75); f.b.quaternion.setFromAxisAngle(L.gd, f.s * g * 1.05); } L.jaw.rotation.z = clampK * .62; L.boom.visible = L.jaw.visible = this.id !== 'rattler'; }
  helperTo(name, k) { const L = this.L; if (L.now !== name) { L.from.p.copy(L.hp); L.from.d.copy(L.hd); L.from.o = L.ho; L.now = name; } this.helperGoal(name, v0, v1); L.k = k; L.hp.lerpVectors(L.from.p, v0, k); if (k > 0 && k < 1) L.hp.addScaledVector(X, Math.sin(k * Math.PI) * .035); L.hd.lerpVectors(L.from.d, v1, k).normalize(); L.ho = lerp(L.from.o, L.pg, k) + Math.sin(clamp(k) * Math.PI) * .35; }
  helperGoal(name, p, d) {
    const g = this.cur, L = this.L, r = g.parts, W = this.id === 'longhorn' ? .0085 : .0062; L.pg = 0;
    if (name === 'bolt') { p.copy(this.knobNow(v2)); d.set(-1, .05, -.25).normalize(); p.addScaledVector(d, .006); L.pg = W / .0068 - 1; }
    else if (name === 'slide') { p.copy(r.bolt.position).add(v2.set(.0, .002, .022)); d.set(-.85, -.1, -.5).normalize(); p.x += .014; L.pg = .3; }
    else if (name === 'mag') { const y = this.id === 'longhorn' ? -.062 : this.id === 'dmr' ? -.086 : -.106, z = this.id === 'longhorn' ? -.119 : this.id === 'dmr' ? -.124 : .032; p.set(.0, y, z).sub(g.mag0).applyQuaternion(r.mag.quaternion).add(r.mag.position); d.set(-.12, 1, .0).normalize(); L.pg = this.id === 'rattler' ? 1.3 : 1.15; }
    else { p.set(.066, -.052, -.145); d.set(-.12, .12, -1).normalize(); L.pg = -.15; }
  }
  linkTick(dt) {
    const L = this.L, id = this.id, C = this.crad; if (!this.act || !this.act.helper) this.helperTo('idle', L.now === 'idle' ? Math.min(1, L.k + dt * 4) : 0);
    /* pincher: two bones from the bracket, wrist behind the target */
    v3.copy(L.hp).addScaledVector(L.hd, -.040); v4.subVectors(v3, L.hb); let d = v4.length(); const A = .105, B = .100; if (d > A + B - .002) { v4.multiplyScalar((A + B - .002) / d); d = A + B - .002; } if (d < .03) { v4.multiplyScalar(.03 / Math.max(d, 1e-4)); d = .03; } v3.copy(L.hb).add(v4); v4.normalize(); const c = (A * A + d * d - B * B) / (2 * A * d), s = Math.sqrt(Math.max(0, 1 - c * c)); v5.set(.55, -1, .15); v5.addScaledVector(v4, -v5.dot(v4)).normalize(); v6.copy(L.hb).addScaledVector(v4, A * c).addScaledVector(v5, A * s);
    const side = v7.crossVectors(v4, v5).normalize(); aim(L.h1, L.hb, v0.subVectors(v6, L.hb), side); aim(L.h2, v6, v0.subVectors(v3, v6), side); aim(L.h3, v3, v0.copy(L.hd), Math.abs(L.hd.y) > .7 ? X : Y, true); const o = L.ho * .0068; L.pa.position.x = o; L.pb.position.x = -o;
    L.trig.position.z = .0042 * this.trig;
    /* big arm: from the chair to the wrist of the cradle */
    this.gun.updateMatrix(); v0.copy(L.wr).applyMatrix4(this.gun.matrix); const b = L.base; v1.subVectors(v0, b); let q = v1.length(); const A1 = .34, B1 = .32; v2.copy(b); if (q > A1 + B1 - .004) { v2.addScaledVector(v1, (q - (A1 + B1 - .004)) / q); v1.subVectors(v0, v2); q = v1.length(); } if (q < .1) q = .1; v1.normalize(); const c1 = clamp((A1 * A1 + q * q - B1 * B1) / (2 * A1 * q), -1, 1), s1 = Math.sqrt(1 - c1 * c1); v3.set(.45, .8, -.35); v3.addScaledVector(v1, -v3.dot(v1)).normalize(); v4.copy(v2).addScaledVector(v1, A1 * c1).addScaledVector(v3, A1 * s1); v5.crossVectors(v1, v3).normalize(); aimY(L.up, v2, v6.subVectors(v4, v2), v5); aimY(L.fo, v4, v6.subVectors(v0, v4), v5);
    this.gripper(L.grip, L.clamp); this.rest.visible = this.scopeK < .5; const e = 1 - Math.exp(-dt * 9); this.rest.position.y += (-.275 - this.s.pit.x * .5 + this.s.land.x * .4 - this.rest.position.y) * e; this.rest.position.x += (-.350 + this.s.yaw.x * .35 - this.rest.position.x) * e;
  }
  /* ---------------------------------------------------------------- calls */
  on(fn) { this.cb.push(fn); return this; }
  emit(n) { this.onEvent?.(n, this.id); for (const f of this.cb) f(n, this.id); }
  get cur() { return this.G[this.id]; }
  get busy() { return !!(this.act && !this.act.soft) || this.next !== null || this.up < .98; }
  set(id, now) { if (!this.G[id]) return; if (now) { this.show(id); this.up = 1; this.next = null; if (this.L) this.L.grip = this.L.clamp = 0; return; } if (id === this.id && this.next === null) return; this.next = id; this.act = null; this.scopeOn = false; this.emit('swap'); }
  show(id) { if (this.id) this.cur.o.visible = false; this.id = id; this.cur.o.visible = true; this.act = null; this.wait = 0; this.zoomFov = id === 'longhorn' ? 16 : id === 'dmr' ? 28 : 52; this.hands0 = null; for (const n of ['R', 'Lh']) this[n] = { from: 'grip', to: 'grip', k: 1 }; this.R.from = this.R.to = 'grip'; this.Lh.from = this.Lh.to = 'support'; this.reset(this.cur); }
  reset(g) { const p = g.parts; for (const n in p) { p[n].position.copy(g[n + '0']); p[n].quaternion.identity(); } p.mag.visible = true; }
  start(n, t = 0) { const a = ACT[this.id][n]; if (!a) return false; this.act = a; this.actName = n; this.t = t; this.ev = 0; this.reset(this.cur); return true; }
  /* the game decides when a shot or a reload is allowed: whatever still runs here is cut short */
  settle() { if (this.next !== null) { this.show(this.next); this.next = null; this.up = .7; } if (this.act) { this.act = null; this.reset(this.cur); } this.wait = 0; }
  fire() {
    this.settle(); const k = this.hold[this.id].kick, s = this.s, a = this.scopeK, w = this.link ? .72 : 1; s.kz.v += k[0] * 22 * w; s.ky.v += k[1] * 26 * w * (1 - a * .5); s.kp.v += k[2] * 21 * w * (1 - a * .62); s.kr.v += (Math.random() - .5) * k[3] * 60 * w; s.yaw.v += (Math.random() - .5) * k[3] * 26 * w; this.trig = 1; this.kick = 1; this.emit('fire');
    if (this.id === 'longhorn') this.wait = T_BOLT; else this.start('cycle'); return true;
  }
  reload(empty = false) { this.settle(); this.scopeOn = false; return this.start(empty ? 'empty' : 'reload'); }
  cancel() { this.act = null; this.wait = 0; this.reset(this.cur); }
  scope(on) { on = !!on; if (on && this.act && !this.act.soft && this.actName !== 'bolt') return; if (on !== this.scopeOn) { this.scopeOn = on; this.emit(on ? 'scope_in' : 'scope_out'); } }
  inspect() { if (this.busy || this.scopeOn) return false; this.act = { dur: 3.1, look: 1, ev: [], off: INSPECT[this.link ? 1 : 0] }; this.actName = 'inspect'; this.t = 0; this.ev = 0; this.emit('inspect'); return true; }
  flourish() { if (this.spinT < 0 && !this.busy) this.spinT = 0; }
  setEnv(tex, k = 1) { for (const n of [...GUN_IDS, 'hands', 'link']) { D[n].mat.envMap = tex; D[n].mat.envMapIntensity = k * (n === 'hands' ? .7 : 1); D[n].mat.needsUpdate = true; } }
  setLight(o) { if (!this.lights) { const g = this.lights = new THREE.Group(); g.sun = new THREE.DirectionalLight(0xfff1dd, 4); g.sky = new THREE.HemisphereLight(0xbfd8ff, 0x4a4640, 1); g.add(g.sun, g.sun.target, g.sky); this.root.add(g); } const g = this.lights; if (o.dir) g.sun.position.set(...o.dir).multiplyScalar(4); if (o.color !== undefined) g.sun.color.set(o.color); if (o.intensity !== undefined) g.sun.intensity = o.intensity; if (o.ambient !== undefined) g.sky.intensity = o.ambient; }
  /* drop angles in radians, shown as lines under the centre at the scope's own zoom */
  setMarks(a) { const f = Math.tan(8 * Math.PI / 180), u = this.quad.material.uniforms; this.marks = a; for (let i = 0; i < 8; i++) u.mk.value[i] = a[i] ? Math.max(0, Math.tan(a[i][1]) / f * .5) : 0; u.mil.value = Math.tan(.005) / f * .5; }
  point(p, out, cam) { out.copy(p).applyMatrix4(m0.copy(this.gun.matrix)); if (cam) { const k = Math.tan(cam.fov * Math.PI / 360) / Math.tan(55 * Math.PI / 360) * (cam.zoom ? 1 / cam.zoom : 1); out.x *= k; out.y *= k; out.applyMatrix4(cam.matrixWorld); } return out; }
  muzzleWorld(out, cam) { if (this.lens) { out.set(0, -.02, -.9); if (cam) out.applyMatrix4(cam.matrixWorld); return out; } this.gun.updateMatrix(); return this.point(this.cur.muz, out, cam); }
  ejectWorld(out, cam) { this.gun.updateMatrix(); return this.point(this.cur.ej, out, cam); }
  knobNow(out) { const g = this.cur, b = g.parts.bolt; return out.copy(g.knob).sub(g.bolt0).applyQuaternion(b.quaternion).add(b.position); }
  /* compile every material before the match, no hitch on the first scope-in */
  async warm(r, scene, cam) { const id = this.id, q = this.quad.visible; for (const k in this.G) this.G[k].o.visible = true; this.quad.visible = true; for (const s of this.shells) s.visible = true; try { await r.compileAsync(scene, cam); } catch {} for (const k in this.G) this.G[k].o.visible = k === id; this.quad.visible = q; for (const s of this.shells) s.visible = false; }

  /* ---------------------------------------------------------------- every frame */
  tick(dt, st = {}) {
    dt = Math.min(dt, .05); this.time = (this.time || 0) + dt; const T = this.time, s = this.s, H0 = this.hold, v = st.vel, link = this.link; if (st.scoped !== undefined && !!st.scoped !== this.scopeOn) this.scope(st.scoped);
    /* swap: down, change, up */
    const tm = this.id === 'rattler' ? .28 : this.id === 'dmr' ? .40 : .45; if (this.next !== null) { this.up -= dt / (tm * .42); if (this.up <= 0) { this.up = 0; this.show(this.next); this.next = null; if (this.L) { this.L.grip = 1; this.L.clamp = 1; } } } else if (this.up < 1) { this.up = Math.min(1, this.up + dt / (tm * .58)); if (this.up === 1) this.emit('raised'); }
    if (this.L) { const k = this.up > .35 && this.next === null ? 0 : this.next !== null && this.up < .15 ? 1 : this.L.grip; this.L.grip += clamp(k - this.L.grip, -dt * 9, dt * 9); this.L.clamp += clamp((this.up > .6 ? 0 : this.L.clamp) - this.L.clamp, -dt * 9, dt * 9); }
    const g = this.cur, H = H0[this.id], P = g.parts;
    /* bolt starts by itself after the shot */
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) { const t = -this.wait; this.wait = 0; this.start('bolt', t); } }
    let act = this.act; if (act) { this.t += dt; const E = act.ev; while (E && this.ev < E.length && this.t >= E[this.ev][0]) { const n = E[this.ev++][1]; if (n === 'eject') this.throwShell(); if (n === 'mag_in') s.ky.v += .25; if (n === 'bolt_close' || n === 'rack') s.kz.v -= .12; this.emit(n); } if (this.t >= act.dur) { this.act = act = null; this.reset(g); if (this.L && this.L.now !== 'idle') this.helperTo('idle', 0); } } const t = this.t;
    /* moving parts */
    if (act && !act.look) { const lift = track(act.lift, t), pull = track(act.pull, t); P.bolt.position.copy(g.bolt0); P.bolt.position.z += pull * -g.d.info.boltY * .001; P.bolt.rotation.z = lift * g.d.info.boltLift; if (act.mag) { const m = track(act.mag, t); this.magMove(P.mag, g, m); P.mag.visible = m < .995; } }
    this.trig = Math.max(0, this.trig - dt * 7); P.trigger.rotation.x = -.24 * ss(this.trig * 2);
    /* weights */
    const want = this.scopeOn && this.next === null && this.up > .7 && !(act && !act.soft && this.actName !== 'bolt') ? 1 : 0, si = this.id === 'longhorn' ? .22 : this.id === 'dmr' ? .19 : .12; this.scopeK = clamp(this.scopeK + (want ? dt / si : -dt / (si * .8))); const A = ss(this.scopeK);
    const spd = v ? Math.hypot(v[0], v[2]) : 0, gr = st.ground !== false, sp = st.sprint && gr && spd > 2 && !want && !act ? 1 : 0; this.run += clamp(sp - this.run, -dt * 5.5, dt * 5); const R = ss(this.run) * (1 - A), tk = st.trick && !act?.look ? 1 : 0; if (tk) this.trkKind = typeof st.trick === 'string' ? st.trick : 'spin'; this.trk += clamp(tk - this.trk, -dt * 4.5, dt * 5); const K = ss(this.trk) * (1 - A);
    /* landing and falling */
    if (gr && this.air > .12) { s.land.v -= clamp(-this.vy * .05 + .10, .1, .62); s.kp.v += clamp(-this.vy * .08, 0, .5); } this.air = gr ? 0 : this.air + dt; this.vy = v ? v[1] : 0;
    /* the gun lags behind the view */
    const sx = clamp(-(st.swayX || 0) / Math.max(dt, .004), -7, 7), sy = clamp((st.swayY || 0) / Math.max(dt, .004), -6, 6), lagK = lerp(1, .22, A) * (link ? .8 : 1); s.yaw.to = sx * .017 * lagK; s.pit.to = -sy * .014 * lagK; s.rol.to = -sx * .016 * lagK; s.x.to = -sx * .0035 * lagK; s.y.to = -sy * .0026 * lagK + (gr ? 0 : clamp(-this.vy * .0022, -.02, .02) * (1 - A));
    let sv = 0; if (v && st.h !== undefined) { sv = v[0] * -Math.cos(st.h) + v[2] * Math.sin(st.h); } s.rol.to += clamp(-sv * .007, -.06, .06) * (1 - A * .6); s.x.to += clamp(-sv * .0012, -.01, .01) * (1 - A);
    for (const n in s) if (n !== 'bolt') s[n].step(dt);
    /* walk, or the soft tremble of rolling wheels */
    const mv = gr ? clamp(spd / 5) : 0; this.amp += (mv - this.amp) * Math.min(1, dt * 8); this.step += dt * (link ? 7 + spd * 2.4 : 5.6 + Math.min(spd, 9) * .82); const w = this.amp * H.bob * lerp(1, .10, A) * (1 + R * .9), ph = this.step; let bx, by, br; if (link) { bx = (Math.sin(ph * 2.3) * .4 + Math.sin(ph * 5.1) * .3) * .0011 * w; by = (Math.sin(ph * 3.1) * .5 + Math.sin(ph * 7.3) * .35) * .0014 * w; br = Math.sin(ph * 2.7) * .0035 * w; } else { bx = Math.sin(ph) * .0085 * w; by = -Math.abs(Math.cos(ph)) * .0095 * w + .005 * w; br = Math.sin(ph) * .012 * w; }
    const bi = lerp(1, .22, A) * (1 - this.amp * .5), iy = Math.sin(T * (link ? 1.1 : 1.55)) * .0022 * bi, ix = Math.sin(T * .77 + 1) * .0014 * bi, ir = Math.sin(T * .93) * .004 * bi;
    /* aiming position: the optic's axis runs through the eye */
    const I = g.d.info, eye = (this.id === 'dmr' ? -48 : I.eye) * .001, ax = 0, ay = -I.scope * .001, az = eye; const O = this.pv; let px = lerp(H.hip[0], ax, A), py = lerp(H.hip[1], ay, A), pz = lerp(H.hip[2], az, A), rx = lerp(H.hip[3], 0, A), ry = lerp(H.hip[4], 0, A), rz = lerp(H.hip[5], 0, A); { const c = Math.sin(this.scopeK * Math.PI); py -= c * .010; rz += c * .05; }
    const add = (h, k) => { px += (h[0] - H.hip[0]) * k; py += (h[1] - H.hip[1]) * k; pz += (h[2] - H.hip[2]) * k; rx += (h[3] - H.hip[3]) * k; ry += (h[4] - H.hip[4]) * k; rz += (h[5] - H.hip[5]) * k; }; if (R) add(H.run, R); const dn = ss(1 - this.up); if (dn) add(H.low, dn);
    if (K) { const p = TRICK[this.trkKind] || TRICK.spin; add((link ? p.link : p.hands)[this.id === 'rattler' ? 1 : 0], K); }
    if (act?.off) { const k = 1 - A * .72, z = link ? .75 : 1; px += track(act.off, t, 1) * k * z; py += track(act.off, t, 2) * k * z; pz += track(act.off, t, 3) * k; rx += track(act.off, t, 4) * k * z; ry += track(act.off, t, 5) * k * z; rz += track(act.off, t, 6) * k * z; }
    if (this.spinT >= 0) { this.spinT += dt / .62; if (this.spinT >= 1) this.spinT = -1; else { const k = ss(this.spinT); if (link) rz += k * Math.PI * 2; else rx += (this.id === 'rattler' ? 1 : 0) * k * Math.PI * 2 + Math.sin(k * Math.PI) * .5; py += Math.sin(k * Math.PI) * .03; pz -= Math.sin(k * Math.PI) * .06; } }
    px += bx + ix + s.x.x; py += by + iy + s.y.x + s.land.x * .055 * lerp(1, .3, A) + s.ky.x * .10; pz += s.kz.x; rx += s.pit.x + s.kp.x + s.land.x * .10 * (1 - A); ry += s.yaw.x; rz += s.rol.x + br + ir + s.kr.x; const G = this.gun; G.position.set(px, py, pz); G.quaternion.setFromEuler(e0.set(rx, ry, rz)); G.updateMatrix();
    /* optics */
    this.kick = Math.max(0, this.kick - dt * 4.5); const big = this.id === 'longhorn'; this.lens = big && this.scopeK > .72; const u = this.quad.material.uniforms; this.quad.visible = big && this.scopeK > .62; u.k.value = ss((this.scopeK - .62) / .3); u.sh.value.set(clamp(-(s.yaw.x - s.x.x * 4) * 14 + ix * 60 + bx * 40, -1.6, 1.6), clamp((s.pit.x + s.kp.x * .6 + s.y.x * 4) * 12 + iy * 60 + by * 40, -1.6, 1.6)); u.kick.value = this.kick * this.kick; if (g.lens) { v0.set(0, 0, -1).applyQuaternion(G.quaternion); if (this.id === 'rattler') v0.y += 0; g.lens.uniforms.dir.value.copy(v0); }
    if (g.window) g.window.visible = this.scopeK > .55; const hide = this.lens && this.scopeK > .9; G.visible = !hide; if (!link) for (const h of this.sh) h.root.visible = !hide; else this.L.up.visible = this.L.fo.visible = !hide;
    if (link) { if (act?.helper) { let a = null; for (const h of act.helper) if (t >= h[0]) a = h; if (a) this.helperTo(a[2], ss((t - a[0]) / (a[1] - a[0]))); else this.helperTo('idle', this.L.k = Math.min(1, this.L.k + dt * 4)); } this.linkTick(dt); } else this.handsTick(dt, act, t, R);
    this.shellTick(dt);
  }
  /* the magazine drops out along the well, then leaves the picture and a full one comes back the same way */
  magMove(m, g, k) { const id = this.id, tilt = id === 'rattler' ? .292 : 0, a = Math.min(1, k * 2.2), b = ss((k - .30) / .7); m.position.copy(g.mag0); const l = id === 'rattler' ? .115 : .085; m.position.y -= a * l * Math.cos(tilt) + b * (this.link ? .13 : .20); m.position.z += a * l * Math.sin(tilt) + b * (this.link ? .03 : .10); m.position.x += b * (this.link ? .09 : -.10); m.rotation.set(-b * .35, 0, b * (this.link ? .25 : -.35)); }
  handTo(h, seg, keys, t, rest) { let to = rest, k = 1, from = rest; if (keys) for (const q of keys) { if (t >= q[1]) from = to = q[2]; else if (t >= q[0]) { to = q[2]; k = ss((t - q[0]) / (q[1] - q[0])); break; } } seg.from = from; seg.to = to; seg.k = from === to ? 1 : k; }
  handsTick(dt, act, t, run) {
    const [r, l] = this.sh, g = this.cur, isR = this.R, isL = this.Lh; this.handTo(r, isR, act?.R, t, 'grip'); this.handTo(l, isL, act?.L, t, 'support');
    this.mixHand(r, isR, g, V6.set(.045, .012, .030)); this.mixHand(l, isL, g, V6.set(-.030, -.045, .015));
    /* trigger finger: rests along the frame while running, presses with the shot */
    if (isR.to === 'grip' && isR.k === 1) { const a = r.a, b = g.pose.ready?.a, q = Math.max(run, this.act?.look ? .9 : 0); if (b && q) for (let i = 0; i < 5; i++) a[i] = lerp(a[i], b[i], q); a[3] += .10 * ss(this.trig * 2) * (1 - q); a[4] += .06 * ss(this.trig * 2) * (1 - q); }
    /* elbow out to the side while the hand works the bolt, so the wrist stays straight */
    const w = (isR.to === 'bolt' ? isR.k : 0) + (isR.from === 'bolt' && isR.to !== 'bolt' ? 1 - isR.k : 0); r.shoulder.set(lerp(.20, .40, w), lerp(-.30, -.20, w), lerp(.16, .20, w)); r.pole.set(lerp(.55, 1, w), lerp(-1, -.35, w), lerp(.1, .3, w)).normalize();
    r.fingers(r.a); l.fingers(l.a); r.place(); l.place();
  }
  /* where a hand pose is right now, in gun space */
  poseM(n, g, out) {
    const P = g.pose[n]; out.copy(P.m); if (n === 'bolt') { const b = g.parts.bolt, a = b.rotation.z; this.knobNow(v0); m1.makeRotationZ(a * .42); m1.setPosition(v0); out.premultiply(m2.makeTranslation(-g.knob.x, -g.knob.y, -g.knob.z)).premultiply(m1); } else if (n === 'mag') { const m = g.parts.mag; m1.compose(m.position, m.quaternion, ONE); out.premultiply(m2.makeTranslation(-g.mag0.x, -g.mag0.y, -g.mag0.z)).premultiply(m1); } else if (n === 'rack') { const b = g.parts.bolt; out.premultiply(m1.makeTranslation(0, 0, b.position.z - g.bolt0.z)); } return P;
  }
  mixHand(h, s, g, arc) {
    const B = this.poseM(s.to, g, m0), k = s.k; m0.decompose(v1, q1, v2); if (k < 1) { const A = this.poseM(s.from, g, m0); m0.decompose(v3, q2, v2); v1.lerpVectors(v3, v4.copy(v1), k).addScaledVector(arc, Math.sin(k * Math.PI)); q1.slerpQuaternions(q2, q0.copy(q1), k); const o = Math.sin(k * Math.PI); for (let i = 0; i < 25; i++) { const j = i % 5; h.a[i] = lerp(A.a[i], B.a[i], k) * (j === 1 || j === 2 ? 1 : 1 - .55 * o); } } else h.a.set(B.a);
    h.p.copy(v1).applyMatrix4(this.gun.matrix); h.q.copy(this.gun.quaternion).multiply(q1);
  }
  throwShell() { const m = this.shells.reduce((a, b) => (b.t > a.t ? b : a)), g = this.cur; m.geometry = g.d.by.shell.geometry; m.material = g.d.mat; m.t = 0; m.visible = !this.lens; this.gun.updateMatrix(); m.position.copy(g.ej).applyMatrix4(this.gun.matrix); m.quaternion.copy(this.gun.quaternion); m.v.set(.95 + Math.random() * .5, .75 + Math.random() * .4, .25 + Math.random() * .25); m.w.set(3 + Math.random() * 4, 11 + Math.random() * 9, 4 * (Math.random() - .5)); }
  shellTick(dt) { for (const m of this.shells) { if (m.t > .9) { m.visible = false; continue; } m.t += dt; m.v.y -= 6.5 * dt; m.position.addScaledVector(m.v, dt); m.quaternion.premultiply(q0.setFromEuler(e0.set(m.w.x * dt, m.w.y * dt, m.w.z * dt))); } }
}
const V6 = V();
/* a part whose length runs along -z (gun space) / along y (arm.glb) */
const xa = V(), ya = V(), za = V(), mb = new THREE.Matrix4();
function aim(m, p, dir, side, flip) { za.copy(dir).normalize().negate(); xa.copy(side).addScaledVector(za, -side.dot(za)).normalize(); ya.crossVectors(za, xa); if (flip) { const t = xa.x, b = xa.y, c = xa.z; mb.makeBasis(ya.clone().negate(), xa.set(t, b, c), za); } else mb.makeBasis(xa, ya, za); m.quaternion.setFromRotationMatrix(mb); m.position.copy(p); }
function aimY(m, p, dir, side) { ya.copy(dir).normalize(); xa.copy(side).addScaledVector(ya, -side.dot(ya)).normalize(); za.crossVectors(xa, ya); mb.makeBasis(xa, ya, za); m.quaternion.setFromRotationMatrix(mb); m.position.copy(p); }
/* poses while turning in the air. [long gun, pistol] */
const TRICK = {
  spin: { hands: [[.055, -.165, -.250, .10, .30, .42], [.06, -.13, -.33, .12, .15, .5]], link: [[.10, -.15, -.40, .08, .22, .55], [.09, -.12, -.42, .1, .12, .6]] },
  flip: { hands: [[.05, -.20, -.26, -.22, .22, .22], [.07, -.16, -.34, -.2, .1, .2]], link: [[.12, -.20, -.42, -.18, .15, .25], [.11, -.16, -.42, -.2, .1, .2]] },
  behind: { hands: [[-.12, -.13, -.23, .03, -.12, -1.15], [-.12, -.10, -.32, .02, -.1, -1.3]], link: [[-.19, -.10, -.38, .02, -.10, -1.45], [-.17, -.08, -.40, .02, -.08, -1.5]] },
};
const INSPECT = [
  [[0, 0, 0, 0, 0, 0, 0], [.45, -.06, .035, -.06, .10, .55, .30], [1.25, -.05, .040, -.06, .13, .62, .36], [1.75, -.03, .055, -.05, .20, -.42, -.55], [2.45, -.03, .055, -.05, .22, -.48, -.62], [3.1, 0, 0, 0, 0, 0, 0]],
  [[0, 0, 0, 0, 0, 0, 0], [.5, -.05, .05, -.04, .10, .55, .25], [1.3, -.05, .05, -.04, .12, .62, .30], [1.8, -.03, .07, -.04, .20, -.5, -.9], [2.5, -.03, .07, -.04, .2, -.55, -1.0], [3.1, 0, 0, 0, 0, 0, 0]],
];
