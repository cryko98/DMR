/* Renderer, sun shadows, glow, colour grade and automatic quality.

   const G = await initGfx(canvas, {tier?})      loads sky and materials too
   G.scene, G.camera          the world            G.viewScene, G.viewCamera   first person gun, drawn over the world, same light
   G.render(dt)               one frame            G.resize()                  after the canvas changed size
   G.bakeShadows()            once after the map is built (again only if static things change)
   G.addCaster(obj, radius)   a thing that moves and throws a shadow; G.removeCaster(obj)
   G.setTier(0..3 | 'auto')   0 phone 1 low 2 medium 3 high; G.tier, G.fps, G.auto
   Look controls (0..1, set them any time): G.scope lens view, G.spin extra motion blur, G.speed streaks, G.hurt red edge, G.slow final-cam grade, G.flash white
   G.cut() when the camera jumps to another place
   G.ripple(x,y,z,s) air bending round a world point this frame; G.probe = (x,y,z) => 0..1 "is the eye in the sun" lights the gun in hand
   G.sun direction to the sun; G.sky from sky.js; G.stats {calls, tris} of the last frame */
import * as THREE from 'three';
import { loadMats, MU } from './mats.js';
import { initSky, SUN, SUN_COLOR } from './sky.js';

const touch = typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));
/* [quality, share of full resolution]: the automatic setting walks along this */
const LADDER = [[0, .6], [0, .8], [0, 1], [1, .8], [1, 1], [2, .82], [2, 1], [3, 1]];
const PIXELS = [.75e6, 1.0e6, 1.6e6, 3.2e6], SHADOW = [[1536, 640], [2560, 1024], [3584, 1408], [4096, 1728]], SAMPLES = [0, 0, 0, 4];      // multisampling is far too slow on built-in graphics: there tier 3 keeps the FXAA of tier 2
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HDR = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
const SUN_POWER = 10.2, AMBIENT = .84;
const VIEW = .06;      // the gun in hand owns the first 6 % of the depth range, so it never cuts into a wall and needs no depth clear

/* half size ambient occlusion from depth: r = light, g = depth for the blur */
const AO = `varying vec2 vUv; uniform highp sampler2D tD; uniform vec4 uP; uniform vec2 uR;
float lz(vec2 u){ float d = (textureLod(tD, u, 0.0).x - ${VIEW}) / ${1 - VIEW} * 2.0 - 1.0; return 2.0 * uP.x * uP.y / (uP.y + uP.x - d * (uP.y - uP.x)); }
vec3 vp(vec2 u){ float z = lz(u); return vec3((u * 2.0 - 1.0) * uP.zw * z, -z); }
void main(){ float raw = texture2D(tD, vUv).x; vec3 p = vp(vUv); float z = -p.z; if (raw < ${VIEW} || z > 120.0) { gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0); return; }
  vec3 l = p - vp(vUv - vec2(uR.x, 0.0)), r = vp(vUv + vec2(uR.x, 0.0)) - p, b = p - vp(vUv - vec2(0.0, uR.y)), t = vp(vUv + vec2(0.0, uR.y)) - p; vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
  float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, o = 0.0, R = mix(0.55, 2.4, clamp(z / 50.0, 0.0, 1.0)); vec2 k = min(vec2(0.14), R / (z * uP.zw * 2.0));
  for (int i = 0; i < 8; i++) { float f = (float(i) + 0.5) / 8.0, an = a + float(i) * 2.39996; vec2 q = vUv + vec2(cos(an), sin(an)) * k * f; vec3 v = vp(q) - p; float d = length(v); o += max(0.0, dot(v, n) / (d + 1e-4) - 0.10) * smoothstep(R * 1.7, R * 0.35, d); }
  gl_FragColor = vec4(mix(clamp(1.0 - o / 8.0 * 2.3, 0.0, 1.0), 1.0, smoothstep(70.0, 120.0, z)), min(1.0, z / 120.0), 0.0, 1.0); }`;
const AOB = `varying vec2 vUv; uniform sampler2D tA; uniform vec2 uR; void main(){ vec2 m = texture2D(tA, vUv).rg; float s = 0.0, w = 0.0; for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec2 q = texture2D(tA, vUv + (vec2(float(x), float(y)) + 0.5) * uR).rg; float k = exp(-abs(q.g - m.g) * 220.0 / (0.35 + m.g * 12.0)) + 1e-3; s += q.r * k; w += k; } gl_FragColor = vec4(s / w, m.g, 0.0, 1.0); }`;
/* glow: bright pass, then down and up again through ever smaller pictures */
const DOWN = `varying vec2 vUv; uniform sampler2D tA; uniform vec2 uR; uniform float uFirst; void main(){ vec3 c = texture2D(tA, vUv + uR * vec2(-1.0, -1.0)).rgb + texture2D(tA, vUv + uR * vec2(1.0, -1.0)).rgb + texture2D(tA, vUv + uR * vec2(-1.0, 1.0)).rgb + texture2D(tA, vUv + uR).rgb; c *= 0.25; if (uFirst > 0.5) { if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.0); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.35, 3.0, l); c = min(c, vec3(12.0)); } gl_FragColor = vec4(c, 1.0); }`;
const UP = `varying vec2 vUv; uniform sampler2D tA; uniform vec2 uR; uniform float uG; void main(){ vec3 c = texture2D(tA, vUv).rgb * 2.0 + texture2D(tA, vUv + uR * vec2(1.0, 0.0)).rgb + texture2D(tA, vUv - uR * vec2(1.0, 0.0)).rgb + texture2D(tA, vUv + uR * vec2(0.0, 1.0)).rgb + texture2D(tA, vUv - uR * vec2(0.0, 1.0)).rgb; gl_FragColor = vec4(c / 6.0 * uG, 1.0); }`;
const FINAL = `varying vec2 vUv; uniform sampler2D tC, tA, tB; uniform highp sampler2D tD; uniform vec2 uPx; uniform vec4 uOn, uRip; uniform vec4 uLook, uLook2; uniform mat3 uMb; uniform vec2 uTan; uniform float uT, uAsp;
float lm(vec3 c){ return dot(min(c, vec3(3.0)), vec3(0.3, 0.6, 0.1)); }
vec3 hdr(vec2 u){ return textureLod(tC, u, 0.0).rgb; }
vec3 aces(vec3 c){ const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777), B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602); c = A * c; c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081); return clamp(B * c, 0.0, 1.0); }
float n1(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 uv = vUv, q = vUv - 0.5, qa = q * vec2(uAsp, 1.0); float r = length(qa), scope = uLook.x;
  /* air bending round the bullet */
  if (uRip.w > 0.0) { vec2 d = (uv - uRip.xy) * vec2(uAsp, 1.0); float L = length(d) / uRip.z; uv -= d / vec2(uAsp, 1.0) * uRip.w * (0.35 * exp(-L * L * 1.4) + 0.12 * sin(L * 16.0 - uT * 30.0) * exp(-L * 1.5)); }
  vec3 c = hdr(uv); if (scope > 0.01) { vec2 ca = q * r * 0.007 * scope; c.r = hdr(uv - ca).r; c.b = hdr(uv + ca).b; }
  /* smooth edges */
  if (uOn.x > 0.5) { float a = lm(hdr(uv + uPx * vec2(-1.0, 1.0))), b = lm(hdr(uv + uPx)), e = lm(hdr(uv - uPx)), g = lm(hdr(uv + uPx * vec2(1.0, -1.0))), m = lm(c), lo = min(m, min(min(a, b), min(e, g))), hi = max(m, max(max(a, b), max(e, g))); if (hi - lo > max(0.025, hi * 0.11)) { vec2 dr = vec2(e + g - a - b, a + e - b - g); float rd = max((a + b + e + g) * 0.031, 0.002); dr = clamp(dr / (min(abs(dr.x), abs(dr.y)) + rd), -8.0, 8.0) * uPx; vec3 A = 0.5 * (hdr(uv - dr / 6.0) + hdr(uv + dr / 6.0)), B = A * 0.5 + 0.25 * (hdr(uv - dr * 0.5) + hdr(uv + dr * 0.5)); float lB = lm(B); c = lB < lo || lB > hi ? A : B; } }
  /* fast turns smear the world, never the gun */
  if (uOn.y > 0.001 && texture2D(tD, uv).x > ${VIEW}) { vec3 v = uMb * vec3((uv * 2.0 - 1.0) * uTan, -1.0); vec2 p = (v.xy / -v.z / uTan) * 0.5 + 0.5, mv = clamp((p - uv) * uOn.y, vec2(-0.09), vec2(0.09)); float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5; vec3 s = c; for (int i = 1; i < 7; i++) s += min(hdr(uv + mv * ((float(i) + j) / 6.5 - 0.5)), vec3(6.0)); c = s / 7.0; }
  if (uOn.z > 0.5) { float a = texture2D(tA, uv).r, l = lm(c); a = mix(a, 1.0, smoothstep(1.0, 2.6, l)); c *= mix(vec3(a), vec3(1.0), 0.0) + (1.0 - a) * a * vec3(0.05, 0.05, 0.07); }
  /* the part of the picture outside the lens is out of focus */
  if (scope > 0.01) { float o = smoothstep(uLook2.w * 0.93, uLook2.w * 1.12, r) * scope; if (o > 0.0) { vec2 k = 0.013 * vec2(1.0 / uAsp, 1.0); vec3 s = hdr(uv + k) + hdr(uv - k) + hdr(uv + k * vec2(1.0, -1.0)) + hdr(uv + k * vec2(-1.0, 1.0)) + hdr(uv + vec2(k.x * 1.5, 0.0)) + hdr(uv - vec2(k.x * 1.5, 0.0)) + hdr(uv + vec2(0.0, k.y * 1.5)) + hdr(uv - vec2(0.0, k.y * 1.5)); c = mix(c, s / 8.0, o) * mix(1.0, 0.34, o); } }
  if (uOn.w > 0.0) c += texture2D(tB, uv).rgb * uOn.w;
  if (uLook.y > 0.01) { float an = atan(qa.y, qa.x), k = n1(vec2(floor(an * 38.0), floor(uT * 24.0))); float w = fract(an * 38.0); c += vec3(0.62, 0.72, 0.80) * uLook.y * step(0.80, k) * smoothstep(0.0, 0.5, w) * smoothstep(1.0, 0.5, w) * smoothstep(0.30 + 0.25 * n1(vec2(k, 3.0)), 0.95, r) * 0.55; }
  if (!(c.r + c.g + c.b < 1e5)) c = vec3(0.0);
  c = aces(c * uLook2.x); c = pow(c, vec3(1.0 / 2.2));
  /* grade: cool shadows, warm light, a little contrast */
  float l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(l), c, 1.07 - 0.35 * uLook.w); c = mix(c, c * c * (3.0 - 2.0 * c), 0.10 + 0.2 * uLook.w); c += vec3(-0.010, 0.002, 0.014) * (1.0 - l) + vec3(0.012, 0.004, -0.012) * l;
  float v = dot(q, q); c *= 1.0 - (0.30 + 0.45 * uLook.w) * pow(v * 1.75, 1.45); c = mix(c, vec3(0.62, 0.06, 0.05), uLook.z * smoothstep(0.1, 0.5, v) * 0.8); c = mix(c, vec3(1.0), uLook2.y);
  c += (n1(vUv * 917.0 + fract(uT * 7.0)) - 0.5) * (0.018 - 0.010 * l); gl_FragColor = vec4(c, 1.0);
}`;

/* cheaper lighting for every standard material: no shadow lookup on faces turned from the sun, no light maths where no light arrives, three soft taps instead of five */
{ const C = THREE.ShaderChunk, sub = (k, a, b) => { if (!C[k].includes(a)) console.warn('gfx: three.js changed, ' + k); C[k] = C[k].replaceAll(a, b); };
  sub('lights_fragment_begin', '( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap', 'dot( geometryNormal, directLight.direction ) <= 0.0 ? 0.0 : ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap'); sub('lights_fragment_begin', 'RE_Direct( directLight,', 'if ( directLight.color.r + directLight.color.g > 0.0001 ) RE_Direct( directLight,');
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(/shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5[\s\S]*?\) \* 0\.2;/, () => 'shadow = ( ' + [0, 1, 2].map((i) => 'texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( ' + i + ', 3, phi ) * radius, shadowCoord.z ) )').join(' + ') + ' ) * 0.33334;'); }

export async function initGfx(canvas, opt = {}) {
  const rd = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false, alpha: false }), gl = rd.getContext();
  rd.outputColorSpace = THREE.LinearSRGBColorSpace; rd.toneMapping = THREE.NoToneMapping; rd.autoClear = false; rd.info.autoReset = false; rd.shadowMap.enabled = true; rd.shadowMap.type = THREE.PCFShadowMap; rd.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, 16 / 9, .08, 9000), viewScene = new THREE.Scene(), viewCamera = new THREE.PerspectiveCamera(55, 16 / 9, .01, 12); viewScene.add(viewCamera);
  const G = { renderer: rd, scene, camera, viewScene, viewCamera, tier: 2, auto: true, fps: 60, scale: 1, level: 5, scope: 0, scopeR: .43, spin: 0, speed: 0, hurt: 0, slow: 0, flash: 0, exposure: .92, blur: 1, sun: SUN, probe: null, stats: { calls: 0, tris: 0 }, time: 0, onTier: null };
  const guess = firstTier(), strong = guess === 3, first = opt.tier ?? guess, samples = () => strong ? SAMPLES[G.tier] : 0; await loadMats(rd, first); const sky = G.sky = await initSky(rd, scene, first);

  /* ---------- light ---------- */
  const sun = G.sunLight = new THREE.DirectionalLight(SUN_COLOR, SUN_POWER); sun.castShadow = true; sun.position.copy(SUN).multiplyScalar(170).add(new THREE.Vector3(1, 0, 0)); sun.target.position.set(1, 0, 0); scene.add(sun, sun.target);
  scene.environment = viewScene.environment = sky.env; scene.environmentIntensity = AMBIENT;
  { const c = sun.shadow.camera; c.left = -66; c.right = 66; c.bottom = -27; c.top = 27; c.near = 60; c.far = 260; c.layers.enableAll(); c.updateProjectionMatrix(); sun.shadow.bias = -.0006; sun.shadow.normalBias = .035; sun.shadow.radius = 1.5; }
  const vSun = new THREE.DirectionalLight(SUN_COLOR, SUN_POWER); viewScene.add(vSun, vSun.target); let vis = 1;
  /* one light for shots and thrusters in the world and one for the gun in hand; fx.js drives them */
  G.boom = new THREE.PointLight(0xffb060, 0, 14, 1.6); G.viewBoom = new THREE.PointLight(0xffb060, 0, 3, 1.4); scene.add(G.boom); viewScene.add(G.viewBoom);

  /* ---------- shadows: the ship is drawn into the map once, people are stamped in every frame ---------- */
  let store = null, baked = false; const casters = [], cs = new THREE.Scene(), v3 = new THREE.Vector3(); cs.matrixWorldAutoUpdate = false; cs.overrideMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); cs.overrideMaterial.colorWrite = false;
  const depthRt = (w, h, cmp) => { const r = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), d = r.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); d.format = THREE.DepthFormat; if (cmp) { d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; } return r; };
  const fb = (rt) => rd.properties.get(rt).__webglFramebuffer;
  function copyDepth(x0, y0, x1, y1) { const m = sun.shadow.map; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb(store)); rd.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb(m)); gl.blitFramebuffer(x0, y0, x1, y1, x0, y0, x1, y1, gl.DEPTH_BUFFER_BIT, gl.NEAREST); }
  function newShadow() { const [w, h] = SHADOW[G.tier]; if (sun.shadow.map?.width === w) return; sun.shadow.map?.depthTexture.dispose(); sun.shadow.map?.dispose(); store?.depthTexture.dispose(); store?.dispose(); sun.shadow.mapSize.set(w, h); sun.shadow.map = depthRt(w, h, true); store = depthRt(w, h, false); rd.initRenderTarget(sun.shadow.map); rd.initRenderTarget(store); baked = false; }
  G.bakeShadows = () => { baked = false; };
  function bake() {
    const back = casters.map((c) => { const l = []; c.o.traverse((m) => { if (m.castShadow) { m.castShadow = false; l.push(m); } }); return l; }); rd.shadowMap.needsUpdate = true; const t = rd.getRenderTarget(); rd.setRenderTarget(rts.tiny); rd.render(scene, camera); rd.setRenderTarget(t); for (const l of back) for (const m of l) m.castShadow = true;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb(sun.shadow.map)); rd.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb(store)); const [w, h] = SHADOW[G.tier]; gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST); for (const c of casters) c.w = 0; buildPre(); baked = true;
  }
  G.addCaster = (o, radius = 1.4) => { if (!casters.some((c) => c.o === o)) casters.push({ o, r: radius, x: 0, y: 0, w: 0, h: 0 }); };
  G.removeCaster = (o) => { const i = casters.findIndex((c) => c.o === o); if (i >= 0) { casters[i].gone = true; } };
  function stamp() {
    const m = sun.shadow.map, W = m.width, H = m.height, cam = sun.shadow.camera; cs.children.length = 0; let dirty = false;
    for (const c of casters) if (c.w > 0) { copyDepth(c.x, c.y, c.x + c.w, c.y + c.h); c.w = 0; dirty = true; }
    for (let i = casters.length - 1; i >= 0; i--) if (casters[i].gone) casters.splice(i, 1);
    for (const c of casters) { if (!c.o.visible || !c.o.parent) continue; c.o.updateWorldMatrix(true, false); c.o.updateMatrixWorld(true); /* also renews the inverse that skinned figures need */ v3.setFromMatrixPosition(c.o.matrixWorld); v3.y += c.r * .6; v3.project(cam); const rx = c.r / 132 * W + 3, ry = c.r / 54 * H + 3, x = (v3.x * .5 + .5) * W, y = (v3.y * .5 + .5) * H, x0 = Math.max(0, Math.floor(x - rx)), y0 = Math.max(0, Math.floor(y - ry)), x1 = Math.min(W, Math.ceil(x + rx)), y1 = Math.min(H, Math.ceil(y + ry)); if (x1 <= x0 || y1 <= y0) continue; c.x = x0; c.y = y0; c.w = x1 - x0; c.h = y1 - y0; cs.children.push(c.o); }
    if (cs.children.length) { rd.setRenderTarget(m); rd.render(cs, cam); } else if (dirty) rd.setRenderTarget(null);
  }

  /* ---------- depth first: the ship is drawn once without colour, big merged parts only: the expensive surface shader then never runs for hidden walls ---------- */
  const pre = new THREE.Scene(), pairs = [], preMat = [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide].map((side) => new THREE.MeshBasicMaterial({ side, colorWrite: false })); pre.matrixWorldAutoUpdate = false; G.prepass = true;
  function buildPre() {
    pre.children.length = pairs.length = 0; const moving = new Set(); for (const c of casters) c.o.traverse((o) => moving.add(o));
    scene.traverse((o) => { const m = o.material; if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || moving.has(o) || !m || Array.isArray(m) || !m.isMeshStandardMaterial || m.transparent || m.alphaTest > 0 || m.map || m.alphaMap || m.polygonOffset || !m.depthWrite || o.name === 'cases' || o.userData.noPre) return;
      const p = new THREE.Mesh(o.geometry, preMat[m.side]); p.matrixAutoUpdate = p.matrixWorldAutoUpdate = false; p.frustumCulled = o.frustumCulled; pre.children.push(p); pairs.push(o, p); });
  }
  function drawPre() { for (let i = 0; i < pairs.length; i += 2) { const o = pairs[i], p = pairs[i + 1]; let v = o.visible; for (let q = o.parent; v && q !== scene; q = q.parent) { if (!q) v = false; else v = q.visible; } p.visible = v; if (v) p.matrixWorld.copy(o.matrixWorld); } rd.render(pre, camera); }

  /* ---------- picture buffers ---------- */
  const rts = { tiny: new THREE.WebGLRenderTarget(4, 4) }, pass = (fragmentShader, uniforms, o) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });
  const main = new THREE.WebGLRenderTarget(4, 4, { ...HDR }); main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); const aoA = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), aoB = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), bl = [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(4, 4, { ...HDR, depthBuffer: false }));
  const V2 = () => new THREE.Vector2(), V4 = () => new THREE.Vector4(), uni = (v) => ({ value: v });
  const mAo = pass(AO, { tD: uni(main.depthTexture), uP: uni(V4()), uR: uni(V2()) }), mAob = pass(AOB, { tA: uni(aoA.texture), uR: uni(V2()) }), mDown = pass(DOWN, { tA: uni(null), uR: uni(V2()), uFirst: uni(0) }), mUp = pass(UP, { tA: uni(null), uR: uni(V2()), uG: uni(1) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
  const mFin = pass(FINAL, { tC: uni(main.texture), tA: uni(aoB.texture), tB: uni(bl[0].texture), tD: uni(main.depthTexture), uPx: uni(V2()), uOn: uni(V4()), uRip: uni(V4()), uLook: uni(V4()), uLook2: uni(V4()), uMb: uni(new THREE.Matrix3()), uTan: uni(V2()), uT: uni(0), uAsp: uni(1) });
  const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)), mFin), flat = new THREE.Camera(); tri.frustumCulled = false;
  const full = (m, t) => { tri.material = m; rd.setRenderTarget(t); rd.render(tri, flat); };

  G.resize = () => {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, dpr = Math.min(globalThis.devicePixelRatio || 1, Math.sqrt(PIXELS[G.tier] / (w * h))) * G.scale, W = Math.max(2, Math.round(w * dpr)), H = Math.max(2, Math.round(h * dpr));
    camera.aspect = viewCamera.aspect = w / h; camera.updateProjectionMatrix(); viewCamera.updateProjectionMatrix(); if (main.width === W && main.height === H && main.samples === samples()) return;
    rd.setPixelRatio(1); rd.setSize(W, H, false); if (main.samples !== samples()) { main.samples = samples(); main.dispose(); } main.setSize(W, H); aoA.setSize(W >> 1, H >> 1); aoB.setSize(W >> 1, H >> 1); mAo.uniforms.uR.value.set(1 / W, 1 / H); mAob.uniforms.uR.value.set(2 / W, 2 / H); mFin.uniforms.uPx.value.set(1 / W, 1 / H); let a = W >> 1, b = H >> 1; for (const t of bl) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); t.setSize(a, b); }
  };
  const apply = (t, s) => { G.scale = s; if (t !== G.tier || !store) { G.tier = t; newShadow(); G.onTier?.(t); } G.resize(); };
  let cap = touch ? 3 : strong ? 7 : 6;
  const setLevel = (i) => { G.level = Math.max(0, Math.min(cap, i)); apply(...LADDER[G.level]); };
  G.setTier = (t) => { if (t === 'auto') { G.auto = true; warm = -2; setLevel([1, 4, 6, 7][G.tier]); return; } G.auto = false; t = Math.max(0, Math.min(3, t | 0)); G.level = [2, 4, 6, 7][t]; apply(t, 1); };

  /* ---------- one frame ---------- */
  const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), qd = new THREE.Quaternion(), m4 = new THREE.Matrix4(), rip = V4(), cp = new THREE.Vector3(); let had = false, stampN = 0;
  G.ripple = (x, y, z, s = 1) => { v3.set(x, y, z); cp.setFromMatrixPosition(camera.matrixWorld); const d = v3.distanceTo(cp); v3.project(camera); if (v3.z > 1 || Math.abs(v3.x) > 1.4) return; rip.set(v3.x * .5 + .5, v3.y * .5 + .5, Math.min(.5, .22 / d / Math.tan(camera.fov * Math.PI / 360)), s); };
  G.cut = () => { had = false; };   // call when the camera jumps, or the jump would be smeared
  G.render = (dt = 1 / 60) => {
    G.time += dt; MU.uTime.value = G.time % 3600; rd.info.reset(); if (!camera.parent) camera.updateMatrixWorld(); if (!baked) { scene.updateMatrixWorld(); bake(); } if (G.tier > 0 || (stampN++ & 1)) stamp(); sky.tick(dt, camera);
    /* the gun in hand stands in the same light as the player */
    camera.getWorldQuaternion(q1); if (G.probe) { cp.setFromMatrixPosition(camera.matrixWorld); const p = G.probe(cp.x, cp.y, cp.z); vis += ((p === true ? 1 : +p || 0) - vis) * Math.min(1, dt * 9); } viewCamera.updateMatrixWorld(); qd.copy(viewCamera.quaternion).multiply(q0.copy(q1).invert()); vSun.position.copy(SUN).applyQuaternion(qd).multiplyScalar(5); vSun.intensity = SUN_POWER * vis; viewScene.environmentRotation.setFromQuaternion(qd); viewScene.environmentIntensity = AMBIENT * (.6 + .5 * vis);
    rd.setRenderTarget(main); rd.clear(true, true, false); gl.depthRange(VIEW, 1); if (G.prepass) { scene.updateMatrixWorld(); drawPre(); } rd.render(scene, camera); gl.depthRange(0, VIEW); if (G.viewVisible !== false) rd.render(viewScene, viewCamera); gl.depthRange(0, 1);
    const t = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1), u = mFin.uniforms, ao = G.tier > 1;
    if (ao) { mAo.uniforms.uP.value.set(camera.near, camera.far, t * camera.aspect, t); full(mAo, aoA); full(mAob, aoB); }
    if (G.tier > 0) { let src = main; for (let i = 0; i < bl.length; i++) { mDown.uniforms.tA.value = src.texture; mDown.uniforms.uFirst.value = i ? 0 : 1; mDown.uniforms.uR.value.set((i ? .75 : 1) / src.width, (i ? .75 : 1) / src.height); full(mDown, bl[i]); src = bl[i]; } for (let i = bl.length - 1; i > 0; i--) { mUp.uniforms.tA.value = bl[i].texture; mUp.uniforms.uR.value.set(1 / bl[i].width, 1 / bl[i].height); mUp.uniforms.uG.value = .82; full(mUp, bl[i - 1]); } }
    /* how far did the view turn since the last frame */
    let mb = 0; if (had && G.tier > 0) { const an = q1.angleTo(prev), rate = an / Math.max(dt, .004); mb = an < 1.2 ? Math.min(1, Math.max(0, (rate - 2.2) / 5) + G.spin * .6) * .55 * G.blur * Math.min(2, .0167 / Math.max(dt, .004)) : 0; if (mb > 0) { qd.copy(prev).invert().multiply(q1); u.uMb.value.setFromMatrix4(m4.makeRotationFromQuaternion(qd)); } } prev.copy(q1); had = true;
    u.uTan.value.set(t * camera.aspect, t); u.uAsp.value = camera.aspect; u.uT.value = G.time % 600; u.uOn.value.set(main.samples ? 0 : 1, mb, ao ? 1 : 0, G.tier > 0 ? .16 : 0); u.uLook.value.set(G.scope, G.speed, G.hurt, G.slow); u.uLook2.value.set(G.exposure, G.flash, 0, G.scopeR); u.uRip.value.copy(rip); rip.w = 0; full(mFin, null);
    G.stats.calls = rd.info.render.calls; G.stats.tris = rd.info.render.triangles; adapt(dt);
  };
  const prev = new THREE.Quaternion();

  /* ---------- automatic quality: slow frames lower it, a calm stretch tries the next step; a step that failed waits longer each time ---------- */
  const wait = [], until = []; let clock = 0, slow = 0, fast = 0, warm = -3;
  function adapt(dt) {
    G.fps += (1 / Math.max(dt, .001) - G.fps) * Math.min(.2, dt * 2.5); if (!G.auto || document.hidden || dt > .4 || (warm += dt) < 3) return; clock += dt; const L = G.level;
    if (G.fps < (L < 3 ? 32 : 45)) { fast = 0; if ((slow += dt) > 1.8 && L > 0) { slow = 0; warm = 1; wait[L] = Math.min(240, (wait[L] || 10) * 2); until[L] = clock + wait[L]; setLevel(L - (G.fps < 22 ? 2 : 1)); G.fps = 50; } }
    else { slow = 0; if (G.fps > (L < 3 ? 48 : 56) && L < cap && clock > (until[L + 1] || 0)) { if ((fast += dt) > 6) { fast = 0; warm = 1; setLevel(L + 1); } } else fast = Math.max(0, fast - dt * .5); }
  }
  addEventListener('resize', G.resize); G.tier = -1; if (opt.tier != null) { G.setTier(opt.tier); } else setLevel([1, 4, 5, 7][first]); G.resize();
  return G;
}
function firstTier() { if (touch) return 0; let n = ''; try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); n = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; g.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) {} return /apple m|rtx|radeon (rx|pro)|geforce gtx 1[0-9]{3}|arc/i.test(n) ? 3 : /swift|basic|llvm/i.test(n) ? 0 : 2; }
