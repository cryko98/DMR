/* Rolln Texas — renderer, light rig, shadows, wet streets, sun shafts, glow, colour grade and the automatic quality setting */
import * as THREE from 'three';
import { U, day, skyMesh, daylight, cityMat, WET } from './mat.js';
import { coarse } from './lod.js';
import { thin } from './build.js';

/* phones that report a mouse pointer (many of them do) are found by their name */
export const touch = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
/* tier 0 phone, 1 light, 2 normal, 3 high. The look numbers (drunk, speed, hurt, flash) are 0..1 and may be set at any time */
export const gfx = { tier: 2, drunk: 0, speed: 0, hurt: 0, flash: 0, wet: 0, fps: 60, scale: 1, level: 6, calls: 0, tris: 0, cine: 0 };
export const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .25, 1500);
let rd, gl, pm, envScene, envT = null, strong = false; export const get = { get rd() { return rd; } };

/* cheaper light for every surface: no shadow lookup on faces turned from the sun, no light maths where no light arrives, three soft taps instead of five */
{ const C = THREE.ShaderChunk, sub = (k, a, b) => { if (!C[k].includes(a)) console.warn('gfx: three.js changed, ' + k); C[k] = C[k].replaceAll(a, b); };
  sub('lights_fragment_begin', '( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap', 'dot( geometryNormal, directLight.direction ) <= 0.0 ? 0.0 : ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap'); sub('lights_fragment_begin', 'RE_Direct( directLight,', 'if ( directLight.color.r + directLight.color.g > 0.0001 ) RE_Direct( directLight,');
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(/shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5[\s\S]*?\) \* 0\.2;/, () => 'shadow = ( ' + [0, 1, 2].map((i) => 'texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( ' + i + ', 3, phi ) * radius, shadowCoord.z ) )').join(' + ') + ' ) * 0.33334;'); }

/* ---------- the picture passes ---------- */
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', IGN = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';
const LZ = 'uniform highp sampler2D tD; uniform vec4 uP;\nfloat lz(vec2 u){ float d = textureLod(tD, u, 0.0).x * 2.0 - 1.0; return 2.0 * uP.x * uP.y / (uP.y + uP.x - d * (uP.y - uP.x)); }\nvec3 vp(vec2 u){ float z = lz(u); return vec3((u * 2.0 - 1.0) * uP.zw * z, -z); }\n';
/* darker corners and places where things touch, half size; r = light, g = depth for the blur */
const AO = `varying vec2 vUv; uniform vec2 uR;\n${LZ}void main(){ vec3 p = vp(vUv); float z = -p.z; if (z > 120.0) { gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0); return; }
  vec3 l = p - vp(vUv - vec2(uR.x, 0.0)), r = vp(vUv + vec2(uR.x, 0.0)) - p, b = p - vp(vUv - vec2(0.0, uR.y)), t = vp(vUv + vec2(0.0, uR.y)) - p; vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
  float a = ${IGN} * 6.2832, o = 0.0, R = mix(0.65, 3.0, clamp(z / 50.0, 0.0, 1.0)); vec2 k = min(vec2(0.15), R / (z * uP.zw * 2.0));
  for (int i = 0; i < 8; i++) { float f = (float(i) + 0.5) / 8.0, an = a + float(i) * 2.39996; vec3 v = vp(vUv + vec2(cos(an), sin(an)) * k * f) - p; float d = length(v); o += max(0.0, dot(v, n) / (d + 1e-4) - 0.09) * smoothstep(R * 1.8, R * 0.4, d); }
  gl_FragColor = vec4(mix(clamp(1.0 - o / 8.0 * 2.5, 0.0, 1.0), 1.0, smoothstep(75.0, 120.0, z)), min(1.0, z / 120.0), 0.0, 1.0); }`;
const AOB = 'varying vec2 vUv; uniform sampler2D tA; uniform vec2 uR; void main(){ vec2 m = texture2D(tA, vUv).rg; float s = 0.0, w = 0.0; for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec2 q = texture2D(tA, vUv + (vec2(float(x), float(y)) + 0.5) * uR).rg; float k = exp(-abs(q.g - m.g) * 220.0 / (0.35 + m.g * 12.0)) + 1e-3; s += q.r * k; w += k; } gl_FragColor = vec4(s / w, m.g, 0.0, 1.0); }';
/* glow: bright parts first, then down and up again through ever smaller pictures */
const DOWN = 'varying vec2 vUv; uniform sampler2D tA; uniform vec2 uR; uniform vec2 uCut; void main(){ vec3 c = (texture2D(tA, vUv + uR * vec2(-1.0, -1.0)).rgb + texture2D(tA, vUv + uR * vec2(1.0, -1.0)).rgb + texture2D(tA, vUv + uR * vec2(-1.0, 1.0)).rgb + texture2D(tA, vUv + uR).rgb) * 0.25; if (uCut.x > 0.0) { if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.0); c *= smoothstep(uCut.x, uCut.y, max(c.r, max(c.g, c.b))); c = min(c, vec3(9.0)); } gl_FragColor = vec4(c, 1.0); }';
const UP = 'varying vec2 vUv; uniform sampler2D tA; uniform vec2 uR; uniform float uG; void main(){ vec3 c = texture2D(tA, vUv).rgb * 2.0 + texture2D(tA, vUv + uR * vec2(1.0, 0.0)).rgb + texture2D(tA, vUv - uR * vec2(1.0, 0.0)).rgb + texture2D(tA, vUv + uR * vec2(0.0, 1.0)).rgb + texture2D(tA, vUv - uR * vec2(0.0, 1.0)).rgb; gl_FragColor = vec4(c / 6.0 * uG, 1.0); }';
/* wet ground mirrors what is on the screen: neon, lamps, tail lights, sky. rgb is already weighted with a */
const MIRROR = `varying vec2 vUv; uniform sampler2D tC, uNoise; uniform mat4 uCW, uPV; uniform vec3 uCam; uniform float uWet, uTime, uRain;\n${LZ}${WET}
  void main(){ gl_FragColor = vec4(0.0); vec3 pv = vp(vUv); if (-pv.z > 110.0) return; vec3 p = (uCW * vec4(pv, 1.0)).xyz; if (p.y > 0.32 || p.y < -0.5) return; vec3 n = normalize(cross(dFdx(p), dFdy(p))); if (n.y < 0.9) return;
    float m = wetAt(p.xz, uWet); if (m < 0.03) return; vec3 v = normalize(p - uCam); vec2 rp = (texture2D(uNoise, p.xz * 0.9 + uTime * 0.07).gb - 0.5) * (0.010 + 0.05 * uRain) + (texture2D(uNoise, p.xz * 2.3).gb - 0.5) * 0.05 * (1.0 - m); n = normalize(vec3(rp.x, 1.0, rp.y)); vec3 r = reflect(v, n); if (r.y < 0.004) r.y = 0.004;
    float j = ${IGN}; r.y *= 1.0 + (j - 0.5) * (0.2 - 0.14 * m); float fr = 0.09 + 0.91 * pow(1.0 - clamp(-v.y, 0.0, 1.0), 4.0), t = 0.25 + 0.3 * j, st = 0.3; vec3 hit = vec3(0.0); float ok = 0.0;
    for (int i = 0; i < 20; i++) { vec4 c = uPV * vec4(p + r * t, 1.0); vec2 u = c.xy / c.w * 0.5 + 0.5; if (c.w < 0.3 || u.x < 0.0 || u.x > 1.0 || u.y > 1.0 || u.y < 0.0) break; float d = c.w - lz(u);
      if (d > 0.0) { if (d < st * 1.6 + 0.35) { float a = t - st, b = t; for (int k = 0; k < 4; k++) { float q = (a + b) * 0.5; c = uPV * vec4(p + r * q, 1.0); u = c.xy / c.w * 0.5 + 0.5; if (c.w > lz(u)) b = q; else a = q; } vec2 e = smoothstep(vec2(0.0), vec2(0.09, 0.05), min(u, 1.0 - u)); hit = min(textureLod(tC, u, 0.0).rgb, vec3(7.0)); ok = e.x * e.y; break; } }
      t += st; st *= 1.32; }
    float a = fr * m * ok * smoothstep(110.0, 70.0, -pv.z); gl_FragColor = vec4(hit * a, a); }`;
/* light shafts: how much open sky lies between here and the sun */
const RAYS = `varying vec2 vUv; uniform sampler2D tC; uniform highp sampler2D tD; uniform vec2 uSun; uniform float uAsp; void main(){ vec2 d = (uSun - vUv) * 0.92; float L = length(d * vec2(uAsp, 1.0)); if (L > 0.62) d *= 0.62 / L; float j = ${IGN}, s = 0.0, w = 1.0, W = 0.0; for (int i = 0; i < 14; i++) { vec2 u = vUv + d * (float(i) + j) / 14.0; float o = textureLod(tD, u, 0.0).x > 0.99999 ? 1.0 : 0.0; vec3 c = min(textureLod(tC, u, 0.0).rgb, vec3(3.0)); s += o * (0.35 + 0.3 * c.r) * w; W += w; w *= 0.95; } gl_FragColor = vec4(vec3(s / W * exp(-L * 2.1)), 1.0); }`;
const FINAL = `varying vec2 vUv; uniform sampler2D tC, tA, tB, tW, tR; uniform vec2 uPx; uniform vec4 uOn, uLook; uniform vec3 uRay, uTone; uniform mat4 uCW; uniform float uT, uAsp, uHot;\n${LZ}
float lm(vec3 c){ return dot(c, vec3(0.3, 0.6, 0.1)); }
vec3 hdr(vec2 u){ return textureLod(tC, u, 0.0).rgb; }
vec3 sq(vec3 c){ return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 un(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.02); }
vec3 hq(vec2 u){ return sq(hdr(u)); }
vec3 aces(vec3 c){ const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777), B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602); c = A * c; c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081); return clamp(B * c, 0.0, 1.0); }
float n1(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){ vec2 uv = vUv, q = vUv - 0.5; float r2 = dot(q, q), drunk = uLook.x, speed = uLook.y, z0 = lz(vUv);
  uv += drunk * 0.018 * vec2(sin(uT * 1.7 + q.y * 7.0), cos(uT * 1.3 + q.x * 6.0));
  /* hot air over the road, far away */
  if (uHot > 0.01 && z0 > 45.0) { float up = (uCW * vec4((vUv * 2.0 - 1.0) * uP.zw, -1.0, 0.0)).y, h = uHot * smoothstep(45.0, 160.0, z0) * smoothstep(0.05, 0.0, abs(up + 0.004)); uv += h * vec2(sin(vUv.y * 620.0 + uT * 7.0), sin(vUv.y * 480.0 - uT * 9.0)) * vec2(0.0012, 0.0007); }
  vec3 c = hdr(uv); vec2 ca = q * r2 * (0.004 + 0.035 * speed + 0.09 * drunk); if (uOn.w > 0.0 || drunk > 0.02) { c.r = hdr(uv - ca).r; c.b = hdr(uv + ca).b; }
  if (uOn.x > 0.5) { float a = lm(hq(uv + uPx * vec2(-1.0, 1.0))), b = lm(hq(uv + uPx)), e = lm(hq(uv - uPx)), g = lm(hq(uv + uPx * vec2(1.0, -1.0))), m = lm(sq(c)), lo = min(m, min(min(a, b), min(e, g))), hi = max(m, max(max(a, b), max(e, g))); if (hi - lo > max(0.018, hi * 0.11)) { vec2 dr = vec2(e + g - a - b, a + e - b - g); float rd = max((a + b + e + g) * 0.031, 0.0078); dr = clamp(dr / (min(abs(dr.x), abs(dr.y)) + rd), -4.0, 4.0) * uPx; vec3 A = 0.5 * (hq(uv - dr / 6.0) + hq(uv + dr / 6.0)), B = A * 0.5 + 0.25 * (hq(uv - dr * 0.5) + hq(uv + dr * 0.5)); float lB = lm(B); vec3 M = 0.25 * (hq(uv + uPx * vec2(0.5)) + hq(uv - uPx * vec2(0.5)) + hq(uv + uPx * vec2(0.5, -0.5)) + hq(uv + uPx * vec2(-0.5, 0.5))); float sb = clamp(abs((a + b + e + g) * 0.25 - m) / (hi - lo), 0.0, 1.0); c = un(mix(lB < lo || lB > hi ? A : B, M, 0.8 * sb * sb)); } }
  if (uOn.y > 0.5) { float a = texture2D(tA, uv).r; a = mix(a, 1.0, smoothstep(0.9, 2.6, lm(c))); c *= mix(vec3(a), vec3(1.0), (1.0 - a) * vec3(0.16, 0.07, 0.0)); }
  if (uOn.z > 0.5) { vec3 pv = vec3((uv * 2.0 - 1.0) * uP.zw, -1.0) * lz(uv); if ((uCW * vec4(pv, 1.0)).y < 0.36) { vec2 o = uPx * vec2(0.85, 1.7) * uOn.z; vec4 w = (texture2D(tW, uv) * 2.0 + texture2D(tW, uv + o) + texture2D(tW, uv - o) + texture2D(tW, uv + vec2(o.x, -o.y)) + texture2D(tW, uv + vec2(-o.x, o.y)) + texture2D(tW, uv + vec2(0.0, o.y * 1.9)) + texture2D(tW, uv - vec2(0.0, o.y * 1.9))) * 0.125; c = c * (1.0 - w.a) + w.rgb; } }
  if (speed > 0.02) { float j = ${IGN} - 0.5; vec3 s = c; vec2 k = q * smoothstep(0.02, 0.4, r2) * speed * 0.085; for (int i = 1; i < 7; i++) s += min(hdr(uv - k * (float(i) + j) / 3.0), vec3(6.0)); c = s / 7.0; }
  if (drunk > 0.02) c = mix(c, hdr(uv + vec2(0.014 * sin(uT * 0.9), 0.008) * drunk), 0.4 * min(drunk, 1.0));
  if (uRay.r + uRay.g > 0.002) { vec2 o = uPx * 3.0; float s = (texture2D(tR, uv + o).r + texture2D(tR, uv - o).r + texture2D(tR, uv + vec2(o.x, -o.y)).r + texture2D(tR, uv + vec2(-o.x, o.y)).r) * 0.25; c += uRay * s; }
  if (uOn.w > 0.0) c += texture2D(tB, uv).rgb * uOn.w;
  if (!(c.r + c.g + c.b < 1e5)) c = vec3(0.0);
  c = aces(c * uTone.x); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(0.41667)) - 0.055, step(0.0031308, c));
  /* grade: cool shadows, warm light, a little contrast */
  float l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(l), c, uTone.y); c = mix(c, c * c * (3.0 - 2.0 * c), uTone.z); c += vec3(-0.008, 0.003, 0.014) * (1.0 - l) + vec3(0.012, 0.004, -0.012) * l;
  c *= 1.0 - 0.28 * pow(r2 * 1.7, 1.45); c = mix(c, vec3(0.72, 0.05, 0.07), uLook.z * r2 * 1.6); c = mix(c, vec3(1.0), uLook.w);
  c += (n1(vUv * 917.0 + fract(uT * 7.0)) - 0.5) * (0.018 - 0.010 * l); gl_FragColor = vec4(c, 1.0); }`;

const HDR = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, val = (v) => ({ value: v }), V2 = () => new THREE.Vector2(), V4 = () => new THREE.Vector4();
const mk = (fragmentShader, uniforms, o) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });
const target = (o) => new THREE.WebGLRenderTarget(4, 4, { ...HDR, depthBuffer: false, ...o });
let main, aoA, aoB, wet, rays, tiny, bl, mAo, mAob, mDown, mUp, mWet, mRay, mFin, tri; const flat = new THREE.Camera(), uP = val(V4()), uCW = val(new THREE.Matrix4()), uPV = val(new THREE.Matrix4());
const full = (m, t) => { tri.material = m; rd.setRenderTarget(t); rd.render(tri, flat); };
function passes() {
  main = new THREE.WebGLRenderTarget(4, 4, HDR); main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); const plain = { type: THREE.UnsignedByteType, format: THREE.RGBAFormat }; aoA = target(plain); aoB = target(plain); wet = target({ type: THREE.HalfFloatType, format: THREE.RGBAFormat }); rays = target(plain); tiny = new THREE.WebGLRenderTarget(4, 4); bl = [0, 1, 2, 3, 4].map(() => target()); const tD = val(main.depthTexture), tC = val(main.texture);
  mAo = mk(AO, { tD, uP, uR: val(V2()) }); mAob = mk(AOB, { tA: val(aoA.texture), uR: val(V2()) }); mDown = mk(DOWN, { tA: val(null), uR: val(V2()), uCut: val(V2()) }); mUp = mk(UP, { tA: val(null), uR: val(V2()), uG: val(1) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
  mWet = mk(MIRROR, { tC, tD, uP, uCW, uPV, uNoise: U.uNoise, uTime: U.uTime, uRain: U.uRain, uWet: U.uWet, uCam: val(new THREE.Vector3()) }); mRay = mk(RAYS, { tC, tD, uSun: val(V2()), uAsp: val(1) });
  mFin = mk(FINAL, { tC, tD, tA: val(aoB.texture), tB: val(bl[0].texture), tW: val(wet.texture), tR: val(rays.texture), uP, uCW, uPx: val(V2()), uOn: val(V4()), uLook: val(V4()), uRay: val(new THREE.Vector3()), uTone: val(new THREE.Vector3(1.3, 1, .1)), uT: val(0), uAsp: val(1), uHot: val(0) });
  tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)), mFin); tri.frustumCulled = false;
}

/* ---------- shadows: what stands still is drawn a slice per frame into a spare map; when the map is complete it is swapped in. What moves is stamped on top every frame.
   So the sun can wander and the chair can race through town while a frame only ever pays for a tenth of the houses and trees. ---------- */
const SH = [[1024, 44], [2048, 60], [2560, 76], [3072, 92]], SLICES = 9; let still = [], move = [], sliceAt = 0, job = [], shR = 66, stores = [], live = null, scan = 0; const box = new THREE.Scene(), v3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(); box.matrixWorldAutoUpdate = false;
const depthRt = (s, cmp) => { const r = new THREE.WebGLRenderTarget(s, s, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), d = r.depthTexture = new THREE.DepthTexture(s, s, THREE.UnsignedIntType); d.format = THREE.DepthFormat; if (cmp) { d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; } rd.initRenderTarget(r); return r; }, drop = (r) => { r?.depthTexture?.dispose(); r?.dispose(); };
const cam = () => new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 420);
/* a stand-in shares everything with the real thing except its surface, so drawing depth never touches the original */
const stand = new WeakMap(), depths = new Map(), FLIP = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
function shade(o) { let p = stand.get(o); if (p) return p; const m = o.material, side = m.shadowSide ?? FLIP[m.side], cut = m.alphaTest > 0 && m.map, kind = o.isInstancedMesh ? 1 : o.isSkinnedMesh ? 2 : 0, k = [side, cut ? m.map.uuid : '', kind].join(); let d = o.customDepthMaterial; if (!d) { d = depths.get(k); if (!d) { d = new THREE.MeshDepthMaterial({ side, map: cut ? m.map : null, alphaTest: cut ? m.alphaTest : 0 }); d.colorWrite = false; depths.set(k, d); } } p = Object.create(o); p.children = []; p.material = d; if (Object.hasOwn(o, 'onBeforeShadow')) { p.onBeforeRender = o.onBeforeShadow; p.onAfterRender = o.onAfterShadow; } else if (!kind && !cut && o.geometry.index?.count > 24000 && o.geometry.drawRange.count === Infinity) p.geometry = rough(o.geometry); stand.set(o, p); return p; }
/* a finely made thing throws the shadow of a rough copy: nobody counts spokes on the asphalt */
const roughs = new WeakMap(), rough = (geo) => { let r = roughs.get(geo); if (!r) { geo.computeBoundingBox(); const s = geo.boundingBox.getSize(new THREE.Vector3()), a = new THREE.BufferGeometry(); a.setAttribute('position', geo.attributes.position); a.setIndex(coarse(geo, Math.max(s.x, s.y, s.z) / 38)); a.boundingSphere = geo.boundingSphere; r = a; roughs.set(geo, r); } return r; };
const seen = (o) => { for (let q = o; q && q !== scene; q = q.parent) if (!q.visible) return false; return true; };
function sort() { still = []; move = []; pre.children.length = 0; scene.traverse((o) => { const m = o.material; if (!o.isMesh || !m || Array.isArray(m)) return; if (m === cityMat) { let p = first.get(o); if (!p) { p = Object.create(o); p.children = []; p.material = preMat; first.set(o, p); } pre.children.push(p); } if (o.castShadow) (o.matrixAutoUpdate ? move : still).push(o); }); }
/* depth first: walls and streets once without colour, so their rich surface is only painted where it is really seen */
const pre = new THREE.Scene(), first = new WeakMap(), preMat = new THREE.MeshBasicMaterial({ colorWrite: false }); pre.matrixWorldAutoUpdate = false;
const aimSun = (s, f) => { const q = shR * 2 / SH[gfx.tier][0], c = s.cam; s.x = f.x; s.z = f.z; c.position.copy(U.uSunD.value).multiplyScalar(190).add(v3.set(f.x, 0, f.z)); c.up.copy(up); c.lookAt(f.x, 0, f.z); /* whole texels, or the edges swim */ c.updateMatrixWorld(); m4.copy(c.matrixWorld).invert(); const o = v3.set(0, 0, 0).applyMatrix4(m4), dx = o.x - Math.round(o.x / q) * q, dy = o.y - Math.round(o.y / q) * q; c.left = -shR + dx; c.right = shR + dx; c.top = shR + dy; c.bottom = -shR + dy; c.updateProjectionMatrix(); };
function slice(s, list, clear) { box.children.length = 0; for (const o of list) { if (!o.parent || !seen(o)) continue; const p = shade(o); p.visible = true; box.children.push(p); } rd.setRenderTarget(s.rt); if (clear) rd.clear(true, true, false); if (box.children.length) rd.render(box, s.cam); }
const swap = (s) => { live = s; const h = day.sun.shadow; h.camera.copy(s.cam); h.matrix.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(s.cam.projectionMatrix).multiply(s.cam.matrixWorldInverse); };
function newMaps() { const n = SH[gfx.tier][0]; shR = gfx.shR = SH[gfx.tier][1]; if (stores[0]?.n === n) return; for (const s of stores) drop(s.rt); drop(day.sun.shadow.map); stores = [0, 1].map(() => ({ rt: depthRt(n), cam: cam(), n })); day.sun.shadow.mapSize.set(n, n); day.sun.shadow.map = depthRt(n, true); live = null; }
const fb = (rt) => rd.properties.get(rt).__webglFramebuffer; let odd = 0;
function shadows(f) {
  if (!live || Math.hypot(f.x - live.x, f.z - live.z) > shR * .42) { sort(); scan = 0; const s = stores[0]; aimSun(s, f); slice(s, still, true); swap(s); sliceAt = 0; }
  else { const s = stores[live === stores[0] ? 1 : 0]; if (!sliceAt) { if (++scan > 6) { scan = 0; sort(); } aimSun(s, f); job = still.slice(); } const a = Math.floor(job.length * sliceAt / SLICES), b = Math.floor(job.length * (sliceAt + 1) / SLICES); slice(s, job.slice(a, b), !sliceAt); if (++sliceAt === SLICES) { sliceAt = 0; swap(s); } }
  if (gfx.tier < 1 && (odd ^= 1) && live.shown) return; live.shown = 1; const map = day.sun.shadow.map, n = map.width; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb(live.rt)); rd.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb(map)); gl.blitFramebuffer(0, 0, n, n, 0, 0, n, n, gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); rd.setRenderTarget(null); slice({ rt: map, cam: live.cam }, move, false);
}

/* ---------- start ---------- */
export function initGfx(canvas, tier) {
  rd = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false, alpha: false }); gl = rd.getContext(); rd.outputColorSpace = THREE.LinearSRGBColorSpace; rd.toneMapping = THREE.NoToneMapping; rd.autoClear = false; rd.info.autoReset = false; rd.shadowMap.enabled = true; rd.shadowMap.type = THREE.PCFShadowMap; rd.shadowMap.autoUpdate = false; rd.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id);
  scene.fog = day.fog = new THREE.FogExp2(0xffffff, .002); scene.add(skyMesh); day.hemi = new THREE.HemisphereLight(0xffffff, 0x886644, 1); day.sun = new THREE.DirectionalLight(0xffffff, 3); day.sun.castShadow = true; day.sun.shadow.bias = -.0004; day.sun.shadow.normalBias = .055; day.sun.shadow.radius = 1.9; scene.add(day.hemi, day.sun, day.sun.target); passes();
  pm = new THREE.PMREMGenerator(rd); envScene = new THREE.Scene(); const e = new THREE.Mesh(skyMesh.geometry, skyMesh.material); e.scale.setScalar(50); e.frustumCulled = false; envScene.add(e); /* a ring of dark houses, so that glass and paint have something to mirror */ { const n = 46, b = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), n), o = new THREE.Object3D(), k = new THREE.Color(); for (let i = 0; i < n; i++) { const a = i / n * 6.283, d = 30 + (i * 7 % 5) * 2, h = 4 + (i * 13 % 11) * 1.5; o.position.set(Math.cos(a) * d, h / 2 - 3, Math.sin(a) * d); o.rotation.y = -a; o.scale.set(4, h, 3.4); o.updateMatrix(); b.setMatrixAt(i, o.matrix); b.setColorAt(i, k.setHSL(.08, .12, .1 + (i * 5 % 7) * .03)); } const fl = new THREE.Mesh(new THREE.CircleGeometry(48, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3a3835 })); fl.position.y = -3; envScene.add(b, fl); gfx.envB = [b.material, fl.material]; }
  setLevel(tier); addEventListener('resize', size); size();
}
const PIXELS = [.9e6, 1.25e6, 1.7e6, 3.4e6]; export const pixel = () => Math.min(devicePixelRatio || 1, Math.sqrt(PIXELS[gfx.tier] / (innerWidth * innerHeight))) * gfx.scale;
export function setTier(t) { gfx.tier = Math.max(0, Math.min(3, t)); if (!rd) return; newMaps(); gfx.onTier?.(gfx.tier); size(); }
function size() {
  const w = innerWidth, h = innerHeight, p = pixel(), W = Math.max(2, Math.round(w * p)), H = Math.max(2, Math.round(h * p)), ms = strong && gfx.tier > 2 ? 4 : 0; camera.aspect = w / h; camera.updateProjectionMatrix(); const wd = gfx.tier > 1 ? 2 : 3; wet.setSize(Math.ceil(W / wd), Math.ceil(H / wd)); if (main.width === W && main.height === H && main.samples === ms) return; rd.setPixelRatio(1); rd.setSize(W, H, false); if (main.samples !== ms) { main.samples = ms; main.dispose(); } main.setSize(W, H);
  for (const t of [aoA, aoB]) t.setSize(W >> 1, H >> 1); rays.setSize(W >> 2, H >> 2); let a = W >> 1, b = H >> 1; for (const t of bl) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); t.setSize(a, b); } mAo.uniforms.uR.value.set(1 / W, 1 / H); mAob.uniforms.uR.value.set(2 / W, 2 / H); mFin.uniforms.uPx.value.set(1 / W, 1 / H);
}

/* ---------- light of the hour ---------- */
let envAt = -99, tick = 0, thinAt = 0, foc = new THREE.Vector3();
export function light(h, focus, force) {
  foc.copy(focus); if (force || tick - thinAt > 9 || tick < thinAt) { thinAt = tick; thin(camera.position.x, camera.position.z, [.62, .8, 1, 1.3][gfx.tier]); } daylight(h); const n = U.uNight.value, k = h + U.uRain.value * .7;
  if (force || Math.abs(k - envAt) > .22) { envAt = k; const q = 1.5 - 1.38 * n; gfx.envB[0].color.setScalar(q); gfx.envB[1].color.set(0x3a3835).multiplyScalar(q); const a = rd.autoClear, t = pm.fromScene(envScene, 0, .1, 100); rd.autoClear = a; envT?.dispose(); envT = t; scene.environment = t.texture; } scene.environmentIntensity = .6 + .12 * n; day.sun.position.copy(U.uSunD.value).multiplyScalar(190).add(v3.set(focus.x, 0, focus.z)); day.sun.target.position.set(focus.x, 0, focus.z); day.sun.target.updateMatrixWorld(); skyMesh.position.copy(camera.position);
}

/* ---------- one frame ---------- */
export function draw(sc = scene, dt = .016) {
  tick++; const out = sc === scene, T = gfx.tier, u = mFin.uniforms, night = U.uNight.value; rd.info.reset(); scene.matrixWorldAutoUpdate = true; if (!camera.parent) camera.updateMatrixWorld(); sc.updateMatrixWorld(); if (gfx.blind) return; /* tests that need no picture */
  if (out) shadows(foc); sc.matrixWorldAutoUpdate = false; rd.setRenderTarget(main); rd.clear(true, true, false); if (out && T > 0) rd.render(pre, camera); rd.render(sc, camera); sc.matrixWorldAutoUpdate = true;
  const t = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1), ao = T > 1; uP.value.set(camera.near, camera.far, t * camera.aspect, t); uCW.value.copy(camera.matrixWorld); if (ao) { full(mAo, aoA); full(mAob, aoB); }
  const wetOn = out && T > 0 && U.uWet.value > .02; if (wetOn) { uPV.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); mWet.uniforms.uCam.value.setFromMatrixPosition(camera.matrixWorld); full(mWet, wet); }
  let ray = 0; if (out && T > 0) { v3.copy(U.uSunD.value).multiplyScalar(500).add(camera.position); v3.project(camera); if (v3.z < 1) { const e = Math.max(Math.abs(v3.x), Math.abs(v3.y)); ray = Math.max(0, Math.min(1, (1.7 - e) / .7)) * (1 - night * .85) * (1 - U.uRain.value); if (ray > .01) { mRay.uniforms.uSun.value.set(v3.x * .5 + .5, v3.y * .5 + .5); mRay.uniforms.uAsp.value = camera.aspect; full(mRay, rays); } } } const low = 1 - Math.min(1, Math.max(0, U.uSunD.value.y - .12) / .6); u.uRay.value.set(U.uSunC.value.r, U.uSunC.value.g, U.uSunC.value.b).multiplyScalar(ray > .01 ? ray * (.22 + .75 * low) : 0);
  if (T > 0) { let src = main; for (let i = 0; i < bl.length; i++) { mDown.uniforms.tA.value = src.texture; mDown.uniforms.uCut.value.set(i ? 0 : .85 + .1 * night, 2.4); mDown.uniforms.uR.value.set((i ? .75 : 1) / src.width, (i ? .75 : 1) / src.height); full(mDown, bl[i]); src = bl[i]; } for (let i = bl.length - 1; i > 0; i--) { mUp.uniforms.tA.value = bl[i].texture; mUp.uniforms.uR.value.set(1 / bl[i].width, 1 / bl[i].height); mUp.uniforms.uG.value = .84; full(mUp, bl[i - 1]); } }
  u.uT.value = U.uTime.value % 600; u.uAsp.value = camera.aspect; u.uOn.value.set(main.samples ? 0 : 1, ao ? 1 : 0, wetOn ? (T > 1 ? 2 : 3) : 0, T > 0 ? .22 + .1 * night : 0); u.uLook.value.set(gfx.drunk, T > 0 ? gfx.speed : 0, gfx.hurt, gfx.flash); u.uTone.value.set(1.3 + .25 * night, 1.04, .12); u.uHot.value = out && T > 0 ? (1 - night) * (1 - U.uRain.value) * Math.max(0, Math.min(1, U.uSunD.value.y * 1.6)) : 0; full(mFin, null); gfx.calls = rd.info.render.calls; gfx.tris = rd.info.render.triangles; adapt(dt);
}

/* ---------- automatic quality: slow frames lower it, a calm stretch tries the next step; a step that failed waits longer each time ---------- */
const LADDER = [[0, .68], [0, .84], [0, 1], [1, .84], [1, 1], [2, .86], [2, 1], [3, 1]], wait = [], until = []; let clock = 0, slow = 0, fast = 0, warm = -3, auto = true, cap = 7;
export function setLevel(i) { gfx.level = Math.max(0, Math.min(cap, i)); const [t, s] = LADDER[gfx.level]; gfx.scale = s; setTier(t); try { localStorage.setItem('texas:gfx2', gfx.level); } catch (e) { /* private window */ } }
export const setAuto = (v) => { auto = v; slow = fast = 0; cap = touch ? 3 : strong ? 7 : 6; if (!v) { gfx.scale = 1; cap = 7; } };
export function firstLevel() { let n = ''; try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); n = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; g.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) { /* no matter */ } strong = !touch && /apple m|rtx|radeon (rx|pro)|geforce gtx 1[0-9]{3}|arc/i.test(n); try { const v = localStorage.getItem('texas:gfx2'); if (v !== null) return Math.max(1, +v || 0); } catch (e) { /* private window */ } return touch ? 1 : strong ? 7 : /swift|basic|llvm/i.test(n) ? 1 : /intel|uhd|iris|vega|radeon/i.test(n) ? 4 : 6; }
function adapt(dt) {
  gfx.fps += (1 / Math.max(dt, .001) - gfx.fps) * Math.min(.2, dt * 2.5); if (!auto || document.hidden || dt > .4 || (warm += dt) < 3) return; clock += dt; const L = gfx.level;
  if (gfx.fps < (L < 3 ? 30 : 40)) { fast = 0; if ((slow += dt) > 2 && L > 0) { slow = 0; warm = 1; wait[L] = Math.min(240, (wait[L] || 10) * 2); until[L] = clock + wait[L]; setLevel(L - (gfx.fps < 20 ? 2 : 1)); gfx.fps = 50; } }
  else { slow = 0; if (gfx.fps > (L < 3 ? 46 : 54) && L < cap && clock > (until[L + 1] || 0)) { if ((fast += dt) > 5) { fast = 0; warm = 1; setLevel(L + 1); } } else fast = Math.max(0, fast - dt * .5); }
}
