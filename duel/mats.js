/* Shared surface materials. Every surface is one photographed CC0 scan packed in ONE texture (tone, normal xy, roughness)
   that is projected in world metres, so geometry needs no UVs.

   await loadMats(renderer, tier)            once, before mat()
   mat(name, opt) -> shared MeshStandardMaterial   (same name + same options = same object, never dispose or edit it)
     opt.color   0xRRGGBB  repaint (hullGrey, crate, tarp, rubber ... any)
     opt.local   true for things that MOVE: the pattern sticks to the object instead of the world
     opt.uv      true: use the geometry's own uv (in metres) instead of the projection
     opt.scale   pattern size factor (2 = twice as large)
     opt.side    THREE.DoubleSide etc.
   names: deck hullGrey darkSteel paintWhite paintYellow paintRed paintBlack paintTeal rust rubber glass tarp crate concrete wood tread
   vertex colour (attribute `color`, optional): R = AO/edge grime (1 clean .. 0 dark corner), G = wear (1 none .. 0 rust and bare metal), B = dryness (1 dry .. 0 always wet) */
import * as THREE from 'three';

const BASE = new URL('./assets/', import.meta.url).href;
/* tex, metres per tile, colour, second colour (shows where the scan is dark), rough factor, metal, flags */
const M = {
  deck: { t: 'deck', m: 1.7, c: 0x5c6064, r: .95, metal: 0, nrm: 1.25, f: ['TWO', 'WET', 'DECK'] },
  hullGrey: { t: 'paint', m: 2.3, c: 0x7a848b, r: 1.05, metal: 0, nrm: 1, f: ['TWO', 'RUN', 'WEAR'] },
  darkSteel: { t: 'paint', m: 1.6, c: 0x3c4146, r: .85, metal: .55, nrm: 1.1, f: ['TWO', 'WEAR'] },
  paintWhite: { t: 'paint', m: 2.1, c: 0xd9dbd8, r: 1, metal: 0, nrm: 1, f: ['TWO', 'RUN', 'WEAR'] },
  paintYellow: { t: 'paint', m: 1.5, c: 0xd99a16, r: .95, metal: 0, nrm: 1.2, f: ['TWO', 'WEAR'] },
  paintRed: { t: 'paint', m: 1.5, c: 0xa8281c, r: .95, metal: 0, nrm: 1.2, f: ['TWO', 'WEAR'] },
  paintBlack: { t: 'paint', m: 1.5, c: 0x24272a, r: .9, metal: 0, nrm: 1.1, f: ['TWO', 'WEAR'] },
  paintTeal: { t: 'paint', m: 1.5, c: 0x2b7f86, r: .95, metal: 0, nrm: 1.2, f: ['TWO', 'WEAR'] },
  rust: { t: 'rust', m: 1.4, c: 0x6b625a, c2: 0x5a2812, r: 1, metal: .15, nrm: 1.4, f: ['TWO', 'RAMP'] },
  rubber: { t: 'rubber', m: .6, c: 0x26282b, r: .92, metal: 0, nrm: .9, f: ['TWO'] },
  tarp: { t: 'tarp', m: .75, c: 0x59604a, r: 1.1, metal: 0, nrm: .9, f: ['TWO'] },
  crate: { t: 'crate', m: 2, c: 0x2f6d84, r: .9, metal: 0, nrm: 1, f: ['RUN', 'WEAR'] },
  concrete: { t: 'concrete', m: 2.2, c: 0x8d8b85, r: 1.15, metal: 0, nrm: 1.1, f: ['TWO'] },
  wood: { t: 'wood', m: 1.6, c: 0x8a6a48, r: 1.05, metal: 0, nrm: 1, f: [] },
  tread: { t: 'tread', m: 1, c: 0x5d6266, r: .8, metal: .6, nrm: 1, f: ['WET'] },
  glass: { c: 0x8fb0b8, r: .06, metal: 0, glass: true },
};
/* shared values: gfx.js moves the clock and the wetness */
export const MU = { uTime: { value: 0 }, uWet: { value: 1 }, uNoise: { value: null } };
const tex = {}, cache = new Map(); let ready = null, two = true;

/* four tileable cloud noises in one small texture: r 4 cells, g 16, b 64, a 8 */
export function noiseTexture(S = 256) {
  let seed = 9; const r = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const d = new Uint8Array(S * S * 4);
  [[4, 6], [16, 4], [64, 2], [8, 3]].forEach(([p0, oct], ch) => {
    const o = new Float32Array(S * S); let amp = .5, per = p0;
    for (let k = 0; k < oct; k++) {
      const g = Float32Array.from({ length: per * per }, r);
      for (let y = 0; y < S; y++) { const fy = y / S * per, y0 = fy | 0, v = fy - y0, sv = v * v * (3 - 2 * v), a = y0 * per, b = ((y0 + 1) % per) * per; for (let x = 0; x < S; x++) { const fx = x / S * per, x0 = fx | 0, u = fx - x0, su = u * u * (3 - 2 * u), q = (x0 + 1) % per; o[y * S + x] += amp * ((g[a + x0] * (1 - su) + g[a + q] * su) * (1 - sv) + (g[b + x0] * (1 - su) + g[b + q] * su) * sv); } }
      amp *= .5; per *= 2;
    }
    let lo = 9, hi = -9; for (const v of o) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < o.length; i++) d[i * 4 + ch] = (o[i] - lo) / (hi - lo) * 255;
  });
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/* the grey 2x2 sheet from disk becomes one RGBA texture on the graphics card */
const packMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, glslVersion: THREE.GLSL3, uniforms: { tS: { value: null }, uN: { value: 1 }, uK: { value: 1 } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tS; uniform int uN, uK; out vec4 o; float g(ivec2 q){ float s = 0.0; for (int y = 0; y < uK; y++) for (int x = 0; x < uK; x++) s += texelFetch(tS, q + ivec2(x, y), 0).g; return s / float(uK * uK); }
    void main(){ ivec2 p = ivec2(gl_FragCoord.xy) * uK; o = vec4(g(p), g(p + ivec2(uN, 0)), g(p + ivec2(0, uN)), g(p + ivec2(uN))); }` });
async function loadPack(rd, name, half) {
  const b = await (await fetch(`${BASE}tex_${name}.webp`)).blob(), img = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const src = new THREE.Texture(img); src.flipY = false; src.generateMipmaps = false; src.minFilter = src.magFilter = THREE.NearestFilter; src.needsUpdate = true;
  const n = img.width / 2, k = half && n > 256 ? 2 : 1, rt = new THREE.WebGLRenderTarget(n / k, n / k, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: half ? 2 : 8 });
  packMat.uniforms.tS.value = src; packMat.uniforms.uN.value = n; packMat.uniforms.uK.value = k;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const q = new THREE.Mesh(geo, packMat); q.frustumCulled = false;
  const old = rd.getRenderTarget(), cam = new THREE.Camera(); rd.setRenderTarget(rt); rd.render(q, cam); rd.setRenderTarget(old); src.dispose(); img.close?.(); geo.dispose(); return rt.texture;
}
export function loadMats(renderer, tier = 2) {
  return ready ||= (async () => { two = tier > 0; MU.uNoise.value = noiseTexture(); await Promise.all([...new Set(Object.values(M).map((o) => o.t).filter(Boolean))].map(async (t) => { tex[t] = await loadPack(renderer, t, tier < 1); })); })();
}

const VPARS = `varying vec3 vW; varying vec3 vWN; varying vec3 vTint;
#ifdef LOCAL
varying mat3 vNM;
#endif
#ifdef OWN_UV
varying vec2 vUvM;
#endif
`;
const FPARS = VPARS + `uniform sampler2D uPack, uNoise; uniform vec3 uC2; uniform vec4 uK; uniform float uWet, uTime; float gRough, gAO, gMetal; vec3 gNrm;
`;
/* reads the scan once (twice against visible tiling) and works out colour, roughness, metal, normal and grime */
const FBODY = `{
  vec3 N = normalize(vWN);
  #ifdef DOUBLE_SIDED
  if (!gl_FrontFacing) N = -N;
  #endif
  vec3 U, V; float flat_ = step(0.707, abs(N.y));
  if (flat_ > 0.5) { U = vec3(1.0, 0.0, 0.0); V = vec3(0.0, 0.0, -sign(N.y)); } else { float a = floor(atan(N.x, N.z) * 1.27324 + 0.5) * 0.785398; U = vec3(cos(a), 0.0, -sin(a)); V = vec3(0.0, 1.0, 0.0); }
  #ifdef OWN_UV
  vec2 q = vUvM;
  #else
  vec2 q = vec2(dot(vW, U), -dot(vW, V));
  #endif
  vec4 cl = texture2D(uNoise, q * 0.043), s = texture2D(uPack, q * uK.x);
  #ifdef TWO
  { vec4 b = texture2D(uPack, vec2(q.x * 0.61 - q.y * 0.35, q.x * 0.35 + q.y * 0.61) * uK.x + 0.37); vec2 bn = b.yz - 0.5; b.yz = vec2(0.867 * bn.x - 0.498 * bn.y, 0.498 * bn.x + 0.867 * bn.y) + 0.5; s = mix(s, b, smoothstep(0.36, 0.64, cl.g + (b.r - s.r) * 0.6)); }
  #endif
  float ao = 1.0, wear = 0.0, wet = 0.0; 
  #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
  ao = vColor.r; wear = 1.0 - vColor.g; wet = 1.0 - vColor.b;
  #endif
  vec3 base = diffuseColor.rgb * vTint; float tone = min(s.r * 2.0, 1.45);
  #ifdef RAMP
  base = mix(uC2, base, smoothstep(0.38, 0.72, s.r)); tone = 0.55 + s.r * 0.9;
  #endif
  base *= tone * tone * (0.8 + 0.4 * cl.r); gRough = clamp(s.a * 1.35 * uK.y, 0.06, 1.0); gMetal = uK.z; vec2 nn = (s.yz * 2.0 - 1.0) * uK.w;
  #ifdef RUN
  /* water marks that run down walls */
  if (flat_ < 0.5) { float r = texture2D(uNoise, vec2(q.x * 0.21, q.y * 0.018)).g * texture2D(uNoise, vec2(q.x * 0.9, q.y * 0.05)).a; base *= 1.0 - 0.5 * smoothstep(0.34, 0.62, r); base = mix(base, base * vec3(0.95, 0.74, 0.56), smoothstep(0.46, 0.66, r + wear * 0.2)); }
  #endif
  #ifdef WEAR
  /* chips: rust round the edges and bare metal inside; more where the vertex colour asks for it */
  { float n = texture2D(uNoise, q * 0.31).b * 0.55 + cl.a * 0.45, k = n + wear * 0.62 + (1.0 - ao) * 0.1 - 0.78; float ru = smoothstep(-0.015, 0.03, k), me = smoothstep(0.045, 0.075, k); base = mix(base, vec3(0.13, 0.052, 0.024) * (0.6 + cl.b), ru * 0.9); gRough = mix(gRough, 0.85, ru); base = mix(base, vec3(0.19, 0.195, 0.2), me); gMetal = mix(gMetal, 0.9, me); gRough = mix(gRough, 0.42, me); }
  #endif
  #ifdef DECK
  if (N.y > 0.7) {
    /* tyre and skid marks along the ship, oil, tie-down cups every three metres */
    float sk = texture2D(uNoise, vec2(vW.x * 0.33, vW.z * 0.011)).g * texture2D(uNoise, vec2(vW.x * 0.045, vW.z * 0.02) + 0.4).r; base *= 1.0 - 0.6 * smoothstep(0.2, 0.42, sk); base *= 1.0 - 0.5 * smoothstep(0.7, 0.9, cl.a);
    #ifndef OWN_UV
    vec2 c = (fract(vW.xz / 3.0) - 0.5) * 3.0; float d = length(c), w = fwidth(d) + 0.004, cup = 1.0 - smoothstep(0.1 - w, 0.1 + w, d), rim = (1.0 - smoothstep(0.128 - w, 0.128 + w, d)) - cup; cup *= smoothstep(0.012, 0.012 + w, min(abs(c.x), abs(c.y))); base = mix(base, vec3(0.012), cup * 0.9); base = mix(base, vec3(0.16, 0.165, 0.17), rim * 0.7); gRough = mix(gRough, 0.45, rim); nn *= 1.0 - max(cup, rim);
    #endif
  }
  #endif
  /* corners collect dirt */
  float gr = clamp(ao + (cl.g - 0.5) * 0.35 * (1.0 - ao) * 2.0, 0.0, 1.0); base *= mix(vec3(0.34, 0.31, 0.28), vec3(1.0), gr);
  #ifdef WET
  { float pud = N.y > 0.9 ? smoothstep(0.56, 0.7, cl.r * 0.75 + cl.a * 0.32 - (s.r - 0.5) * 0.3) : 0.0; wet = max(wet, pud) * uWet; float film = max(wet, 0.3 * uWet * smoothstep(0.35, 0.8, cl.r)); base *= 1.0 - 0.45 * film; gRough = mix(gRough, 0.07, wet); gRough = mix(gRough, gRough * 0.72, film); nn *= 1.0 - 0.94 * wet; nn += wet * (texture2D(uNoise, q * 0.35 + uTime * vec2(0.021, 0.013)).ab - 0.5) * 0.035; }
  #endif
  gNrm = normalize(U * nn.x + V * nn.y + N); gAO = ao; diffuseColor.rgb = base;
}`;

function build(name, o) {
  const d = M[name]; if (!d) throw new Error('no material called ' + name);
  const m = new THREE.MeshStandardMaterial({ color: o.color ?? d.c, roughness: d.r, metalness: d.metal, side: o.side ?? THREE.FrontSide }); m.name = name;
  if (d.glass) {
    m.transparent = true; m.opacity = .3; m.depthWrite = false; m.envMapIntensity = 1.6;
    /* clear when you look straight through, a mirror at a flat angle */
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '{ float fr = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 4.0); diffuseColor.a = mix(diffuseColor.a, 0.95, fr); }\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'duel-glass'; return m;
  }
  m.vertexColors = true; m.defaultAttributeValues = { color: [1, 1, 1] };
  m.defines = { ...m.defines }; for (const f of d.f) if (f !== 'TWO' || two) m.defines[f] = 1; if (o.uv) m.defines.OWN_UV = 1; if (o.local) m.defines.LOCAL = 1;
  const u = { uPack: { value: tex[d.t] }, uC2: { value: new THREE.Color(d.c2 ?? d.c) }, uK: { value: new THREE.Vector4(1 / (d.m * (o.scale || 1)), d.r, d.metal, d.nrm) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, MU);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS).replace('#include <color_vertex>', `vColor = vec4(1.0); vTint = vec3(1.0);
#ifdef USE_COLOR_ALPHA
vColor = color;
#elif defined(USE_COLOR)
vColor.rgb = color;
#endif
#ifdef USE_INSTANCING_COLOR
vTint = instanceColor.rgb;
#endif`).replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal;
#ifdef USE_INSTANCING
  #ifndef LOCAL
  wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
  #endif
#endif
#ifdef LOCAL
  vW = wp.xyz; vWN = wn; vNM = normalMatrix;
  #ifdef USE_INSTANCING
  vNM = normalMatrix * mat3(instanceMatrix);
  #endif
#else
  vW = (modelMatrix * wp).xyz; vWN = mat3(modelMatrix) * wn;
#endif
#ifdef OWN_UV
  vUvM = uv;
#endif
}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FPARS ).replace('#include <color_fragment>', FBODY).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', o.local ? 'normal = normalize(vNM * gNrm);' : 'normal = normalize((viewMatrix * vec4(gNrm, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', '{ float a = gAO; reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= clamp(a * a * 1.2, 0.0, 1.0); }');
  };
  return m;
}
export function mat(name, o = {}) { const k = name + '|' + (o.color ?? '') + (o.local ? 'L' : '') + (o.uv ? 'U' : '') + '|' + (o.scale || 1) + '|' + (o.side ?? 0); let m = cache.get(k); if (!m) cache.set(k, m = build(name, o)); return m; }
export const matNames = Object.keys(M);
