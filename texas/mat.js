/* Rolln Texas — light, sky and materials. One material draws the whole city: windows, bricks, asphalt and neon are all painted in the shader. */
import * as THREE from 'three';
import { TEX, FHEAD, FBODY } from './facade.js';
import { MAP, CX, CZ, clamp, lerp, rng } from './plan.js';

export const U = { uTime: { value: 0 }, uNight: { value: 0 }, uLamp: { value: null }, uNoise: { value: null }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uFlash: { value: new THREE.Color(0, 0, 0) }, uRain: { value: 0 }, uWet: { value: 0 } };
/* where the ground is wet: puddles first, then everything. Shared by the street surface and the mirror in gfx.js */
export const WET = `float wetAt(vec2 w, float k){ float a = texture2D(uNoise, w * 0.017).r * 0.62 + texture2D(uNoise, w * 0.071 + 0.31).g * 0.38; return k * mix(smoothstep(0.60 - 0.22 * k, 0.68 - 0.18 * k, a), 1.0, 0.34 + 0.4 * k * k); }
`;
function noise(S = 256) {
  const r = rng(9), d = new Uint8Array(S * S * 4);
  [[4, 6], [16, 4], [64, 2], [8, 3]].forEach(([p0, oct], ch) => { const o = new Float32Array(S * S); let amp = .5, per = p0; for (let k = 0; k < oct; k++) { const g = Float32Array.from({ length: per * per }, r); for (let y = 0; y < S; y++) { const fy = y / S * per, y0 = fy | 0, v = fy - y0, sv = v * v * (3 - 2 * v), a = y0 * per, b = ((y0 + 1) % per) * per; for (let x = 0; x < S; x++) { const fx = x / S * per, x0 = fx | 0, u = fx - x0, su = u * u * (3 - 2 * u), q = (x0 + 1) % per; o[y * S + x] += amp * ((g[a + x0] * (1 - su) + g[a + q] * su) * (1 - sv) + (g[b + x0] * (1 - su) + g[b + q] * su) * sv); } } amp *= .5; per *= 2; } let lo = 9, hi = -9; for (const v of o) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < o.length; i++) d[i * 4 + ch] = (o[i] - lo) / (hi - lo) * 255; });
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
U.uNoise.value = noise();

/* the glow of every lamp and sign, seen from above */
const LS = 1024, lampCv = document.createElement('canvas'); lampCv.width = lampCv.height = LS; const lc = lampCv.getContext('2d'); lc.fillStyle = '#000'; lc.fillRect(0, 0, LS, LS); lc.globalCompositeOperation = 'lighter';
export function lamp(x, z, r, color, a = .8) { const k = LS / MAP, px = (x - CX + MAP / 2) * k, pz = (z - CZ + MAP / 2) * k, g = lc.createRadialGradient(px, pz, 0, px, pz, r * k), s = new THREE.Color(color).getStyle().replace('rgb', 'rgba').replace(')', ''); g.addColorStop(0, `${s},${a})`); g.addColorStop(.4, `${s},${a * .38})`); g.addColorStop(1, `${s},0)`); lc.fillStyle = g; lc.fillRect(px - r * k, pz - r * k, 2 * r * k, 2 * r * k); }
export function bakeLamps() { const t = new THREE.CanvasTexture(lampCv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; U.uLamp.value = t; }
U.uLamp.value = new THREE.CanvasTexture(lampCv);

const HEAD = `varying vec3 vW; uniform float uTime, uNight; uniform sampler2D uLamp, uNoise; uniform vec3 uSunD, uSunC, uHaze, uFlash; uniform float uWet, uRain;
${WET}vec2 lampUv(vec2 p){ return (p - vec2(${CX.toFixed(1)}, ${CZ.toFixed(1)})) / ${MAP.toFixed(1)} + 0.5; }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cloudS(vec2 p){ return mix(1.0, 0.72, smoothstep(0.5, 0.7, texture2D(uNoise, p * 0.0021 + uTime * vec2(0.0016, 0.0009)).r) * (1.0 - uNight)); }
`;
const VPOS = `#include <project_vertex>
{ vec4 wp4 = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
wp4 = instanceMatrix * wp4;
#endif
vW = (modelMatrix * wp4).xyz; }`;
/* the air glows around the sun */
const FOG = `#ifdef USE_FOG
{ vec3 vd = vW - cameraPosition; float L = length(vd); vd /= L; float ff = 1.0 - exp(-fogDensity * fogDensity * L * L); ff *= mix(1.0, 0.55, clamp(vW.y / 90.0, 0.0, 1.0)); vec3 fc = mix(fogColor, uHaze, pow(max(dot(vd, uSunD), 0.0), 5.0) * 0.75); gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, ff); }
#endif`;
const LAMP = `{ vec3 wn = inverseTransformDirection(normal, viewMatrix), lp = texture2D(uLamp, lampUv(vW.xz)).rgb * uNight * 2.5 * (1.0 - 0.9 * clamp((vW.y - 0.5) / 9.0, 0.0, 1.0)); lp *= vW.y > 0.3 ? 0.55 + 0.45 * wn.y : 2.7; vec3 lit = min(diffuseColor.rgb, vec3(0.62)) * lp; totalEmissiveRadiance += lit / (1.0 + 0.9 * max(lit.r, max(lit.g, lit.b))) + diffuseColor.rgb * uFlash; }`;

/* ---------- the city ---------- */
export const T = { plain: 0, glass: 1, wall: 2, shop: 3, road: 4, walk: 5, land: 6, neon: 7, tin: 8, wood: 9, tile: 10, brick: 11, conc: 12, water: 13, grid: 14 };
export const cityMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: 0 });
cityMat.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, U, TEX);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aU; attribute vec4 aK; varying vec2 vU; varying vec4 vK; varying vec3 vW, vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = aU; vK = aK; vN = normal;').replace('#include <project_vertex>', VPOS);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vU; varying vec4 vK; varying vec3 vN;\n' + HEAD + FHEAD).replace('#include <color_fragment>', '#include <color_fragment>\n' + FBODY)
    .replace('#include <roughnessmap_fragment>', '{ float wm = vW.y < 0.32 && vN.y > 0.7 && vK.x < 5.5 ? wetAt(vW.xz, uWet) : 0.0; diffuseColor.rgb *= 1.0 - 0.42 * wm; gRough = mix(gRough, 0.13, wm); gN *= 1.0 - 0.8 * wm; } float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (gN != vec3(0.0)) normal = normalize(normal + (viewMatrix * vec4(gN, 0.0)).xyz);')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEmi;\n' + LAMP).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 q = reflectedLight.directDiffuse; float m = max(q.r, max(q.g, q.b)); reflectedLight.directDiffuse = mix(q, q / (1.0 + m * 1.15), uNight); q = reflectedLight.directSpecular; m = max(q.r, max(q.g, q.b)); reflectedLight.directSpecular = mix(q, q / (1.0 + m * 2.2), uNight); }').replace('#include <fog_fragment>', FOG);
};

/* ---------- models from the Blender kit, props, clothes: colour per corner plus four numbers (paint, roughness, metal, kind of light) ---------- */
export function solidMat(o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: o.side || THREE.FrontSide });
  if (o.map) { m.map = o.map; m.alphaTest = .45; }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, o.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aP; varying vec4 vP; varying vec3 vW; uniform float uTime;\n#ifdef USE_INSTANCING\nattribute vec2 aS;\n#endif\nvarying vec2 vS;\n${o.vhead || ''}`)
      .replace('#include <color_vertex>', `vColor = vec3(1.0);\n#ifdef USE_COLOR\nvColor = color;\n#endif\n#ifdef USE_INSTANCING_COLOR\n${o.tint || 'vColor *= mix(vec3(1.0), instanceColor, aP.x);'}\n#endif\n${o.vcolor || ""}\nvP = aP; vS = vec2(0.0);\n#ifdef USE_INSTANCING\nvS = aS;\n#endif`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (o.vnormal || '')).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vbody || '')).replace('#include <project_vertex>', VPOS);
    if (!s.vertexShader.includes('varying vec3 vColor')) s.vertexShader = s.vertexShader.replace('#include <color_pars_vertex>', 'varying vec3 vColor;\n#ifdef USE_COLOR\nattribute vec3 color;\n#endif'); s.vertexShader = s.vertexShader.replace('attribute vec3 color;', '');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vP; varying vec2 vS;\n' + HEAD + (o.fhead || '')).replace('#include <color_pars_fragment>', 'varying vec3 vColor;').replace('#include <color_fragment>', `diffuseColor.rgb *= vColor; diffuseColor.rgb *= cloudS(vW.xz);${o.fbody || ''}`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (!(dot(vNormal, vNormal) > 1e-6)) normal = normalize(vViewPosition);\n' + (o.nbody || '')).replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${o.rough || 'vP.y'};`).replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vP.z;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${LAMP}
      { float k = floor(vP.w + 0.5); vec3 c = vColor;
        if (k > 0.5 && k < 1.5) totalEmissiveRadiance += c * mix(0.35, 1.9, uNight); else if (k < 2.5 && k > 1.5) totalEmissiveRadiance += c * (0.12 + 0.6 * uNight + 1.8 * vS.x);
        else if (k > 3.5 && k < 4.5) totalEmissiveRadiance += c * vS.y * 5.0 * step(0.5, fract(uTime * 2.6)); else if (k > 4.5 && k < 5.5) totalEmissiveRadiance += c * vS.y * 5.0 * step(fract(uTime * 2.6), 0.5); else if (k > 5.5 && k < 7.5) totalEmissiveRadiance += c * mix(0.8, 1.6, uNight); }
      { float rim = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 3.0); totalEmissiveRadiance += uHaze * rim * ${(o.rim ?? .1).toFixed(2)}${o.rimk ? ' * ' + o.rimk : ''}; }`).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 q = reflectedLight.directDiffuse; float m = max(q.r, max(q.g, q.b)); reflectedLight.directDiffuse = mix(q, q / (1.0 + m * 1.15), uNight); q = reflectedLight.directSpecular; m = max(q.r, max(q.g, q.b)); reflectedLight.directSpecular = mix(q, q / (1.0 + m * 2.2), uNight); }').replace('#include <fog_fragment>', FOG);
  };
  m.customProgramCacheKey = () => 'tx' + (o.key || '') + (o.map ? 'm' : ''); return m;
}
export const kitMat = solidMat({ key: 'kit' });
/* paint, roughness, metal, light */
const SURF = { paint: [1, .22, .35, 0], glass: [0, .06, .6, 0], dark: [0, .6, .2, 0], rubber: [0, .9, 0, 0], chrome: [0, .12, 1, 0], head: [0, .2, 0, 1], tail: [0, .3, 0, 2], amber: [0, .4, 0, 1], blue: [0, .3, 0, 5], red: [0, .3, 0, 4], white: [0, .6, 0, 0], steel: [0, .5, .6, 0], yellow: [0, .4, .3, 0], neon: [0, .5, 0, 6], neon2: [0, .5, 0, 6], horn: [0, .4, 0, 0], boot: [0, .45, 0, 0],
  /* vehicles (kinds from 8 on are read by carMat only): 8 glass, 9 lamp, 10 day light strip, 11 tail light */
  lens: [0, .08, .55, 9], drl: [0, .2, 0, 10], tred: [0, .14, .1, 0], tled: [0, .25, 0, 11], tin: [0, .15, .1, 0], rev: [0, .15, .3, 0], sig: [0, .25, .1, 0], refl: [0, .3, 0, 0], red2: [0, .4, .1, 0], seal: [0, .35, 0, 0], gap: [0, 1, 0, 0], under: [0, .95, 0, 0], liner: [0, .85, 0, 0], mirror: [0, .05, 1, 0], plate: [0, .5, 0, 0], ink: [0, .6, 0, 0], stripe: [0, .25, 0, 0], rim: [1, .24, .75, 0], rimin: [0, .5, .5, 0], rimlo: [0, .4, .5, 0], disc: [0, .35, .8, 0],
  glassS: [0, .05, 0, 8], glassM: [0, .05, 0, 8], glassP: [0, .05, 0, 8], glassU: [0, .05, 0, 8], glassB: [0, .05, 0, 8] };
const NAMES = {};
/* one piece of the kit as a single geometry */
export function kitGeo(node, still = false) {
  const parts = []; node.traverse((o) => { if (o.isMesh) parts.push(o); }); let nv = 0, ni = 0; for (const p of parts) { nv += p.geometry.attributes.position.count; ni += p.geometry.index.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), A = new Float32Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, i = 0;
  for (const p of parts) { const g = p.geometry, s = SURF[p.material.name] || [0, .8, 0, 0], c = p.material.name === 'paint' ? new THREE.Color(1, 1, 1) : p.material.color, lit = still && s[3] > 3.5 && s[3] < 5.5; P.set(g.attributes.position.array, v * 3); N.set(g.attributes.normal.array, v * 3); for (let k = 0; k < g.attributes.position.count; k++) { C.set([c.r, c.g, c.b], (v + k) * 3); A.set(lit ? [0, .4, .1, 0] : s, (v + k) * 4); } for (let k = 0; k < g.index.count; k++) I[i++] = g.index.getX(k) + v; v += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aP', new THREE.BufferAttribute(A, 4)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}

/* ---------- sky and time of day ---------- */
const KEY = [ /* hour, zenith, middle, horizon, sun, sun power, fill, night */
  [0, 0x0a1230, 0x17264a, 0x3a4468, 0x9ab4ff, .85, .95, 1], [5, 0x0f1c3e, 0x33446c, 0x7a7084, 0x9ab4ff, .7, .85, 1], [6.3, 0x2a4a7a, 0x8a94a8, 0xe8b48c, 0xffb27a, 1.5, .8, .45], [7.6, 0x2f62a4, 0x7fa9d0, 0xe0d6c4, 0xffd9b0, 3.0, .95, 0],
  [12, 0x3a72b8, 0x86b2d8, 0xc6d8e2, 0xfff4e2, 4.3, 1.5, 0], [16.5, 0x3f73b2, 0x8fb4d2, 0xd8dad2, 0xffe4bc, 4.2, 1.45, 0], [18.4, 0x3a5c92, 0x9aa6b4, 0xf0c494, 0xffbe78, 3.6, 1.2, .1], [19.4, 0x24386c, 0x8a7484, 0xf09a5c, 0xff8a48, 2.4, .85, .5], [20.3, 0x142042, 0x3e4562, 0xa87468, 0xff7a58, .8, .7, .85], [21.6, 0x0c1536, 0x1c2c54, 0x474a6c, 0x9ab4ff, .8, .95, 1], [24, 0x0a1230, 0x17264a, 0x3a4468, 0x9ab4ff, .85, .95, 1]];
const cA = new THREE.Color(), cB = new THREE.Color();
export const sky = { zen: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, stars: { value: 0 }, disc: { value: 1 } };
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...U, ...sky }, vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }',
  fragmentShader: `varying vec3 vD; uniform vec3 zen, mid, hor, uSunD, uSunC, uHaze, uFlash; uniform float stars, uTime, uNight, disc, uRain; uniform sampler2D uNoise;
  float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float cum(vec2 p){ float a = texture2D(uNoise, p * 0.052 + 0.37 + uTime * 0.0003).r, b = texture2D(uNoise, p * 0.15 + uTime * 0.0005).r, c = texture2D(uNoise, p * 0.37).g, d = texture2D(uNoise, p * 0.9).b; return a * 0.52 + b * 0.27 + c * 0.14 + d * 0.07; }
  void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.0); vec3 c = mix(hor, mid, 1.0 - exp(-y * 7.0)); c = mix(c, zen, 1.0 - exp(-y * 2.1)); float s = max(dot(d, uSunD), 0.0); c *= mix(1.32, 1.0, uNight); c = mix(c, uHaze, pow(s, 7.0) * 0.5 * (1.0 - smoothstep(0.0, 0.7, y)));
    c += uSunC * (pow(s, 900.0) * 1.6 + pow(s, 60.0) * 0.16) * disc; c += vec3(1.0, 0.97, 0.88) * smoothstep(0.99965, 0.99975, s) * 12.0 * disc;
    if (stars > 0.01 && d.y > 0.0) { vec3 q = floor(d * 190.0); float r = h(q); vec3 o = fract(d * 190.0) - 0.5; c += vec3(0.9, 0.95, 1.0) * step(0.9965, r) * smoothstep(0.32, 0.0, length(o)) * stars * (0.6 + 0.4 * sin(uTime * 3.0 + r * 600.0)) * smoothstep(0.0, 0.3, d.y); }
    if (d.y > 0.01) { vec2 p = d.xz / (d.y + 0.1) * 1.25; float n = cum(p); float cl = smoothstep(0.475 - 0.3 * uRain, 0.565 - 0.2 * uRain, n) * smoothstep(0.01, 0.12, d.y);
      if (cl > 0.0) { vec2 sd = normalize(uSunD.xz + 1e-4); float sh = 0.0; for (int i = 1; i < 5; i++) sh += smoothstep(0.46, 0.68, cum(p + sd * float(i) * 0.09)); sh *= 0.25; float th = smoothstep(0.52, 0.78, n); vec3 lite = uSunC * mix(1.35, 0.75, uNight) + mid * 0.2, dark = mix(mid, hor, 0.6) * 0.78 + zen * 0.1; lite = mix(lite, dark * 1.25, uRain); vec3 k = mix(lite, dark, clamp(sh * 0.75 + th * 0.35, 0.0, 1.0)); k += uSunC * pow(s, 10.0) * (1.0 - th) * 0.55 * disc; k *= mix(1.0, 0.16, uNight) * (1.0 - 0.45 * uRain); k += uFlash * (1.5 + 3.0 * th); k = mix(hor, k, smoothstep(0.02, 0.3, d.y)); c = mix(c, k, cl * 0.95); }
      float ci = texture2D(uNoise, p * vec2(0.02, 0.09) + 0.3).r * 0.6 + texture2D(uNoise, p * vec2(0.07, 0.31)).r * 0.4; c = mix(c, uSunC * 0.7 + mid * 0.3, smoothstep(0.5, 0.85, ci) * 0.3 * (1.0 - cl) * smoothstep(0.05, 0.4, d.y) * (1.0 - uNight)); }
    if (d.y < 0.0) c = mix(hor, hor * 0.45, smoothstep(0.0, -0.4, d.y)); gl_FragColor = vec4(c, 1.0); }` });
export const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), skyMat); skyMesh.frustumCulled = false; skyMesh.renderOrder = 50; skyMesh.scale.setScalar(900);
export const day = { h: 18.2, sun: null, hemi: null, fog: null };
export function daylight(h) {
  h = ((h % 24) + 24) % 24; day.h = h; let k = 0; while (KEY[k + 1][0] < h) k++; const a = KEY[k], b = KEY[k + 1], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1), mix = (i, out) => out.copy(cA.set(a[i])).lerp(cB.set(b[i]), t), num = (i) => lerp(a[i], b[i], t);
  mix(1, sky.zen.value); mix(2, sky.mid.value); mix(3, sky.hor.value); mix(4, U.uSunC.value); const night = U.uNight.value = num(7); sky.stars.value = clamp((night - .7) * 3.4, 0, 1);
  /* the sun sets in the west (-x), a little to the south; at night the moon stands in for it */
  const up = h > 5.9 && h < 20.05, p = up ? (h - 5.9) / 14.15 : ((h < 12 ? h + 24 : h) - 20.05) / 9.85, e = Math.sin(p * Math.PI) * (up ? .98 : .75) + (up ? .02 : .12), az = up ? lerp(.35, Math.PI + .35, p) : lerp(.9, 2.3, p); U.uSunD.value.set(Math.cos(az) * Math.cos(e), Math.sin(Math.max(e, .035)), Math.sin(az) * Math.cos(e)).normalize(); sky.disc.value = up ? 1 : .3;
  /* a storm takes the colour and the sun */ const w = U.uRain.value; if (w > .001) { const g = lerp(.36, .035, night); for (const [u, q] of [[sky.zen, .62], [sky.mid, .85], [sky.hor, 1]]) u.value.lerp(cA.setRGB(g * q * .82, g * q * .92, g * q), w * .85); U.uSunC.value.lerp(cA.setRGB(.6, .68, .78), w * .7); sky.disc.value *= 1 - w; sky.stars.value *= 1 - w; }
  U.uHaze.value.copy(sky.hor.value).lerp(U.uSunC.value, .5).multiplyScalar(1.05);
  if (day.sun) { day.sun.color.copy(U.uSunC.value); day.sun.intensity = num(5) * (up ? Math.min(1, .25 + e * 5) : 1) * (1 - .84 * w); day.hemi.color.copy(sky.mid.value).lerp(sky.zen.value, .35).lerp(cA.set(0xfff4e6), .55); day.hemi.groundColor.copy(sky.hor.value).multiplyScalar(.34); day.hemi.intensity = num(6) * 1.6; day.fog.color.copy(sky.hor.value).lerp(sky.mid.value, .38); day.fog.density = lerp(.0016, .0021, night) + .0032 * w; }
}

/* leaves and palm fronds, rendered in Blender (tools/leaves.py) */
const card = (f) => { const t = new THREE.TextureLoader().load(new URL('./assets/' + f, import.meta.url).href); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }; export const leaves = card('leaf.webp'), frond = card('frond.webp');
/* cards are lit as part of a round crown, glow when the sun is behind them, and do not thin out in the distance */
export const leafy = (o) => { const m = solidMat({ side: THREE.DoubleSide, rim: 0, ...o, fbody: `{ vec2 q = fwidth(vMapUv) * ${o.px || '512.0'}; diffuseColor.a *= 1.0 + max(0.0, log2(max(q.x, q.y))) * 0.42; }` }), f = m.onBeforeCompile; m.alphaTest = .42; m.onBeforeCompile = (s, r) => { f(s, r); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'normal = normalize(vNormal);').replace('#ifdef USE_FOG', '{ vec3 vd = normalize(vW - cameraPosition); gl_FragColor.rgb += diffuseColor.rgb * uSunC * pow(max(dot(vd, uSunD), 0.0), 3.0) * 0.5 * (1.0 - uNight); }\n#ifdef USE_FOG'); }; return m; };

/* ---------- vehicles: a clear coat that mirrors the sky, dust on the sills, and glass with a cabin behind it. Only cars pay for this. ---------- */
export const carMat = solidMat({ key: 'car', rim: .05, uniforms: { zen: sky.zen, hor: sky.hor },
  vhead: 'varying vec3 vO, vCam;', vbody: 'vO = position; vCam = vec3(0.0);\n#ifdef USE_INSTANCING\nvCam = (cameraPosition - instanceMatrix[3].xyz) * mat3(instanceMatrix);\n#endif',
  fhead: `varying vec3 vO, vCam; uniform vec3 zen, hor;
  vec3 mirrorSky(vec3 r){ vec3 c = mix(hor, zen, smoothstep(0.02, 0.75, r.y)); c = mix(hor * 0.16, c, smoothstep(0.03, 0.12, r.y + 0.05 * sin(atan(r.z, r.x) * 9.0))); return c * mix(1.0, 0.5, uNight); }
  /* seats, dashboard and floor behind a pane; p = (front seat, rear seat, belt line) */
  vec3 cabin(vec3 o, vec3 d, vec3 p){
    vec3 inv = 1.0 / (d + vec3(1e-4)); float fs = 2.0 - p.x * 5.0, rs = 2.0 - p.y * 5.0, belt = p.z * 3.0; float w = 0.72, tx = ((d.x > 0.0 ? w : -w) - o.x) * inv.x; if (tx < 0.0) tx = 9.0;
    float tz = max(((d.z > 0.0 ? 2.3 : -2.3) - o.z) * inv.z, 0.0), te = min(tx, tz); if (d.y < 0.0) te = min(te, max((belt - 0.45 - o.y) * inv.y, 0.0)); vec3 e = o + d * te;
    float open = smoothstep(belt - 0.02, belt + 0.06, e.y); vec3 c = mix(vec3(0.012), mix(hor * 0.34, hor * 0.62, smoothstep(-0.1, 0.25, d.y)), open);
    for (int i = 0; i < 2; i++) { float z = i == 0 ? fs : rs; if (i == 1 && p.y < 0.01) break; float t = (z - o.z) * inv.z; if (t > 0.0 && t < te) { vec3 q = o + d * t; float ax = abs(abs(q.x) - 0.36), y = q.y - belt; float s = max(smoothstep(0.27, 0.24, ax) * smoothstep(0.17, 0.12, y + ax * ax), smoothstep(0.13, 0.10, ax) * smoothstep(0.32, 0.28, y + ax * ax * 3.0)); c = mix(c, vec3(0.03, 0.027, 0.025) + hor * 0.035 * step(0.0, y), s); } }
    { float z = fs + 0.62, t = (z - o.z) * inv.z; if (t > 0.0 && t < te) { vec3 q = o + d * t; float r = length(vec2(q.x - 0.36, (q.y - belt + 0.02) * 1.1)); c = mix(c, vec3(0.012), max(smoothstep(0.02, 0.0, q.y - belt), smoothstep(0.025, 0.012, abs(r - 0.17)))); } }
    return c * mix(vec3(0.75, 0.85, 0.82), vec3(0.22), uNight); }`,
  fbody: 'bool pane = vP.w > 7.5 && vP.w < 8.5; if (pane) diffuseColor.rgb = vec3(0.012); if (vP.x > 0.5) { float du = smoothstep(0.62, 0.22, vO.y) * (0.35 + 0.65 * texture2D(uNoise, vO.zy * 0.35 + vO.x * 0.1).g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.235, 0.165), du * 0.42); }' });
{ const f = carMat.onBeforeCompile; carMat.onBeforeCompile = (s, r) => { f(s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { float k = floor(vP.w + 0.5); vec3 v = normalize(vViewPosition), wr = inverseTransformDirection(reflect(-v, normal), viewMatrix); float fr = pow(1.0 - clamp(dot(normal, v), 0.0, 1.0), 5.0), on = clamp(vS.x * 5.0, 0.0, 1.0);
    if (pane) { totalEmissiveRadiance += cabin(vO, normalize(vO - vCam), vColor) * (1.0 - fr) + mirrorSky(wr) * (0.07 + 0.85 * fr); }
    else if (vP.x > 0.5) totalEmissiveRadiance += mirrorSky(wr) * (0.035 + 0.6 * fr);
    if (k == 9.0) totalEmissiveRadiance += vColor * on * mix(0.12, 1.7, uNight); else if (k == 10.0) totalEmissiveRadiance += vColor * on * mix(0.75, 1.15, uNight); else if (k == 11.0) totalEmissiveRadiance += vColor * (0.05 + on * (0.1 + 0.6 * uNight) + 1.8 * smoothstep(0.3, 1.0, vS.x)); }`); }; }

/* the bodies have no floor, so their lit side has to throw the shadow */
carMat.shadowSide = THREE.DoubleSide;
