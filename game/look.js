/* DMR: Last Man Rolln — the look of the island: sky, water, ground, grass, storm wall, evening light.
   Everything reads one small pre-computed noise texture instead of running noise loops for every pixel. */
import * as THREE from 'three';

/* tiling noise. r: big soft clouds, g: medium blotches, b: fine grain, a: slope of r along x (for waves) */
function noiseTexture(S = 256) {
  const rnd = (() => { let s = 98317; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const layer = (per0, oct) => {
    const out = new Float32Array(S * S); let amp = 0.5, per = per0;
    for (let o = 0; o < oct; o++) {
      const g = new Float32Array(per * per); for (let i = 0; i < g.length; i++) g[i] = rnd();
      for (let y = 0; y < S; y++) { const fy = y / S * per, y0 = Math.floor(fy), v = fy - y0, sv = v * v * (3 - 2 * v), a = (y0 % per) * per, b = ((y0 + 1) % per) * per;
        for (let x = 0; x < S; x++) { const fx = x / S * per, x0 = Math.floor(fx), u = fx - x0, su = u * u * (3 - 2 * u), p = x0 % per, q = (x0 + 1) % per; out[y * S + x] += amp * ((g[a + p] * (1 - su) + g[a + q] * su) * (1 - sv) + (g[b + p] * (1 - su) + g[b + q] * su) * sv); } }
      amp *= 0.5; per *= 2;
    }
    let lo = 9, hi = -9; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo); return out;
  };
  const r = layer(4, 6), g = layer(8, 4), b = layer(32, 3), d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, sl = (r[y * S + (x + 2) % S] - r[y * S + (x + S - 2) % S]) * 4 + 0.5; d.set([r[i] * 255, g[i] * 255, b[i] * 255, Math.max(0, Math.min(1, sl)) * 255], i * 4); }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

const GRASS = `
  vec3 grassCol(vec4 a, vec4 b){
    vec3 c = mix(vec3(0.060,0.235,0.045), vec3(0.150,0.370,0.055), smoothstep(0.25,0.75,a.r));
    c = mix(c, vec3(0.300,0.400,0.085), smoothstep(0.50,0.85,a.g)*0.60);
    c = mix(c, vec3(0.040,0.185,0.075), smoothstep(0.55,0.20,b.r)*0.45);
    return c; }`;

export function makeLook(scene, { low, size, seg, heights, mask, SUN_DIR, sun, hemi }) {
  const uN = { value: noiseTexture() }, uT = { value: 0 }, uMood = { value: 0 }, uFog = { value: new THREE.Color(0xcfe6f7) }, uSun = { value: SUN_DIR }, uSunC = { value: new THREE.Color(1, 0.9, 0.7) };
  /* the exact grid the terrain is drawn from, for grass, foam and the foot of the storm */
  const n = seg + 1, hd = new Uint16Array(n * n); for (let i = 0; i < hd.length; i++) hd[i] = THREE.DataUtils.toHalfFloat(heights[i]);
  const hTex = new THREE.DataTexture(hd, n, n, THREE.RedFormat, THREE.HalfFloatType); hTex.magFilter = hTex.minFilter = THREE.LinearFilter; hTex.needsUpdate = true;
  const uH = { value: hTex }, H = `float landH(vec2 p){ vec2 g = (p/${size.toFixed(1)}+0.5)*${seg.toFixed(1)}; if (g.x<0.0||g.y<0.0||g.x>${seg.toFixed(1)}||g.y>${seg.toFixed(1)}) return -12.0; return texture2D(uH, (g+0.5)/${n.toFixed(1)}).r; }`;
  const L = {};

  /* ----- sky: drawn last, only where nothing covers it ----- */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uT, uN, uMood, uSun, uFog },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.0); gl_Position = vec4(p.xy, p.w*0.999999, p.w); }',
    fragmentShader: `varying vec3 vP; uniform float uT, uMood; uniform vec3 uSun, uFog; uniform sampler2D uN;
      void main(){
        vec3 d = normalize(vP); float h = d.y;
        vec3 zen = mix(vec3(0.030,0.170,0.560), vec3(0.055,0.030,0.200), uMood), mid = mix(vec3(0.160,0.440,0.860), vec3(0.420,0.120,0.420), uMood);
        vec3 c = mix(mid, zen, smoothstep(0.02,0.62,h));
        c = mix(uFog*0.94, c, smoothstep(-0.02,0.17,h));
        float sd = max(dot(d,uSun),0.0), s2 = sd*sd, s8 = s2*s2*s2*s2;
        vec3 warm = mix(vec3(1.0,0.80,0.50), vec3(1.0,0.42,0.26), uMood);
        c += warm*s8*0.30 + warm*pow(sd,64.0)*0.60;
        c += vec3(1.0,0.95,0.84)*smoothstep(0.9988,0.9994,sd)*3.0;
        if (h > 0.015) {
          vec2 uv = d.xz/(h+0.16); float t = uT*0.0016;
          vec4 a = texture2D(uN, uv*0.120+vec2(t,t*0.4)), b = texture2D(uN, uv*0.410-vec2(t*1.7,0.0));
          float cov = a.r*0.70 + b.r*0.30, cl = smoothstep(0.50-uMood*0.05,0.74,cov);
          float under = texture2D(uN, uv*0.120+vec2(t,t*0.4)+uSun.xz*0.035).r*0.70 + b.r*0.30;
          float lit = clamp(0.62+(cov-under)*3.4,0.0,1.0);
          vec3 cc = mix(mix(vec3(0.46,0.56,0.74), vec3(0.24,0.12,0.36), uMood), mix(vec3(1.05,1.02,0.97), vec3(1.10,0.50,0.40), uMood), lit) + warm*s8*0.45;
          c = mix(c, cc, cl*smoothstep(0.015,0.20,h)*0.92);
          float w = texture2D(uN, vec2(uv.x*0.05+t, uv.y*0.26)).g; c = mix(c, cc*1.02, smoothstep(0.62,0.95,w)*0.28*smoothstep(0.1,0.4,h));
        }
        c = mix(c, uFog*0.55, smoothstep(0.0,-0.2,h));
        gl_FragColor = vec4(c,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat); sky.frustumCulled = false; sky.renderOrder = 100; scene.add(sky);
  scene.fog = new THREE.Fog(0xcfe6f7, 170, 780); scene.fog.color = uFog.value;

  /* ----- ground: grass, dry patches, sand, cliffs and snow, chosen per pixel from height, slope and noise ----- */
  L.ground = (detail) => {
    const m = new THREE.MeshLambertMaterial({ map: detail });
    m.onBeforeCompile = (s) => {
      s.uniforms.uN = uN; s.uniforms.uT = uT;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = position; vWn = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn; uniform sampler2D uN; uniform float uT;' + GRASS).replace('#include <map_fragment>', `
        { vec2 p = vWp.xz; vec4 a = texture2D(uN, p*0.0065), b = texture2D(uN, p*0.047); float det = texture2D(map, vMapUv).r, fine = texture2D(uN, p*0.33).b;
          float h = vWp.y, hn = h + (b.r-0.5)*2.6, slope = 1.0 - normalize(vWn).y;
          vec3 c = grassCol(a, b); c *= 0.80 + fine*0.40;
          c = mix(c, vec3(0.260,0.165,0.085)*(0.75+fine*0.5), smoothstep(0.74,0.86,b.g)*0.60*smoothstep(26.0,18.0,h));
          vec3 rock = mix(vec3(0.155,0.150,0.185), vec3(0.330,0.310,0.330), smoothstep(0.3,0.75,b.r*0.6+fine*0.4)); rock *= 0.82+0.30*smoothstep(0.40,0.62,texture2D(uN, vec2((p.x+p.y)*0.03, h*0.085)).r);
          float rk = max(smoothstep(0.155,0.235, slope+(b.g-0.5)*0.12), smoothstep(30.0,40.0,hn)); c = mix(c, rock, rk);
          vec3 sand = mix(vec3(0.620,0.470,0.245), vec3(0.780,0.640,0.370), fine*0.5+b.r*0.5); sand = mix(sand, sand*vec3(0.50,0.47,0.46), smoothstep(1.0,0.15,h));
          c = mix(c, sand, smoothstep(3.3,2.2,hn)*(1.0-rk*0.7));
          c = mix(c, vec3(0.80,0.86,0.96), smoothstep(52.0,60.0,hn+(1.0-slope)*4.0)*smoothstep(0.42,0.20,slope));
          diffuseColor.rgb *= c*(0.50+det*0.60); }`);
    };
    return m;
  };

  /* ----- water ----- */
  const waterMat = new THREE.ShaderMaterial({
    transparent: true, fog: false, uniforms: { uT, uN, uSun, uFog, uH, uMood, uSunC },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW; uniform float uT, uMood; uniform vec3 uSun, uFog, uSunC; uniform sampler2D uH, uN; ${H}
      void main(){
        vec2 p = vW.xz; vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
        float amp = clamp(1.0-dist/480.0, 0.12, 1.0);
        vec2 q = p*0.022; vec4 a = texture2D(uN, q+vec2(uT*0.010,uT*0.006)), b = texture2D(uN, q.yx*2.3-vec2(uT*0.015,uT*0.009)), e = texture2D(uN, p*0.11+vec2(-uT*0.03,uT*0.02));
        vec3 N = normalize(vec3((a.a-0.5)*1.1+(e.a-0.5)*0.7, 2.4/amp, (b.a-0.5)*1.1+(e.r-0.5)*0.5));
        float ground = landH(p), depth = clamp(-ground, 0.0, 14.0);
        vec3 shallow = mix(vec3(0.060,0.560,0.580), vec3(0.200,0.230,0.420), uMood), deep = mix(vec3(0.008,0.120,0.330), vec3(0.030,0.020,0.130), uMood);
        vec3 col = mix(shallow, deep, smoothstep(0.1,6.5,depth)); col += shallow*smoothstep(0.55,0.80,a.r*0.5+b.r*0.5)*0.22;
        float fres = 1.0-max(dot(N,V),0.0); fres *= fres; fres *= fres;
        vec3 R = reflect(-V,N); vec3 skyc = mix(uFog*0.85, mix(vec3(0.10,0.34,0.78), vec3(0.24,0.08,0.34), uMood), smoothstep(0.0,0.5,R.y));
        col = mix(col, skyc, 0.07+fres*0.66);
        float g = max(dot(R,uSun),0.0), g2 = g*g; g2 *= g2; g2 *= g2; g2 *= g2; col += uSunC*(pow(g,260.0)*2.6 + g2*0.16);
        float lace = e.r*0.55+b.g*0.45, foam = smoothstep(1.7,0.0,depth)*smoothstep(0.42,0.62, lace+0.20*sin(depth*4.6-uT*1.4));
        foam = max(foam, smoothstep(0.30,0.02,depth)*0.8);
        col = mix(col, mix(vec3(1.0), uFog, 0.35), clamp(foam,0.0,1.0)*0.88);
        float alpha = max(mix(0.50, 0.97, smoothstep(0.0,2.6,depth)), clamp(foam,0.0,1.0));
        col = mix(col, uFog*0.94, smoothstep(240.0,860.0,dist));
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const water = new THREE.Mesh(new THREE.CircleGeometry(1400, 48).rotateX(-Math.PI / 2), waterMat); scene.add(water);

  /* ----- grass: a patch of blades that travels with the camera, planted on the ground by the graphics card ----- */
  const R = low ? 24 : 34, COUNT = low ? 2600 : 11000, uC = { value: new THREE.Vector2() }, uHero = { value: new THREE.Vector3() };
  { const pos = [], uv = [], idx = [], B = low ? 3 : 4;
    for (let k = 0; k < B; k++) { const a = k * 2.4, ca = Math.cos(a), sa = Math.sin(a), ox = Math.cos(a * 1.7) * 0.16, oz = Math.sin(a * 1.7) * 0.16, w = 0.055, h = 0.78 + (k % 3) * 0.18, b = pos.length / 3;
      for (const [x, y] of [[-w, 0], [w, 0], [-w * 0.75, 0.5], [w * 0.75, 0.5], [0, 1]]) { const lean = y * y * 0.34; pos.push(ox + ca * x + sa * lean, y * h, oz + sa * x - ca * lean); uv.push(x, y); }
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const of = new Float32Array(COUNT * 4); for (let i = 0; i < of.length; i++) of[i] = Math.random(); g.setAttribute('aO', new THREE.InstancedBufferAttribute(of, 4)); g.instanceCount = COUNT;
    const mt = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    const mTex = new THREE.CanvasTexture(mask); mTex.flipY = false; mTex.generateMipmaps = false; mTex.minFilter = THREE.LinearFilter;
    mt.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uN, uT, uH, uC, uHero, uMask: { value: mTex } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aO; varying vec3 vG; uniform sampler2D uN, uH, uMask; uniform float uT; uniform vec2 uC; uniform vec3 uHero; ${GRASS}
        float gH(ivec2 c){ return texelFetch(uH, clamp(c, ivec2(0), ivec2(${seg})), 0).r; }
        float gndH(vec2 p){ vec2 g = (p/${size.toFixed(1)}+0.5)*${seg.toFixed(1)}, f = fract(g); ivec2 c = ivec2(floor(g)); float a = gH(c), b = gH(c+ivec2(0,1)), d = gH(c+ivec2(1,0)), e = gH(c+ivec2(1,1)); return f.x+f.y <= 1.0 ? a+(d-a)*f.x+(b-a)*f.y : e+(b-e)*(1.0-f.x)+(d-e)*(1.0-f.y); }`)
        .replace('#include <begin_vertex>', `
        const float S = ${(R * 2).toFixed(1)}; vec2 gp = uC + mod(aO.xy*S - uC, S) - S*0.5; float gy = gndH(gp), ge = 1.0 - smoothstep(${(R * 0.68).toFixed(1)}, ${(R * 0.98).toFixed(1)}, distance(gp, uC));
        float sl = abs(gndH(gp+vec2(1.6,0.0))-gy) + abs(gndH(gp+vec2(0.0,1.6))-gy);
        vec4 na = textureLod(uN, gp*0.0065, 0.0), nb = textureLod(uN, gp*0.047, 0.0);
        float ok = step(0.5, textureLod(uMask, gp/${size.toFixed(1)}+0.5, 0.0).r) * smoothstep(3.4,4.4,gy) * (1.0-smoothstep(27.0,33.0,gy)) * (1.0-smoothstep(0.95,1.35,sl)) * (1.0-smoothstep(0.74,0.84,nb.g)*0.8);
        float sc = ge*ok*(0.42+aO.z*0.55)*(0.65+na.g*0.75), an = aO.w*6.2832, sA = sin(an), cA = cos(an);
        vec3 transformed = vec3(position.x*cA-position.z*sA, position.y, position.x*sA+position.z*cA)*vec3(1.15,1.0,1.15)*sc;
        float wind = textureLod(uN, gp*0.018-vec2(uT*0.055,uT*0.03), 0.0).r-0.45, y2 = uv.y*uv.y;
        transformed.xz += (vec2(0.85,0.5)*wind*1.25 + vec2(sin(uT*3.1+an*3.0), cos(uT*2.7+an))*0.045)*y2*sc;
        vec2 aw = gp-uHero.xz; float al = length(aw), press = (1.0-smoothstep(0.7,1.9,al))*step(abs(gy-uHero.y),1.5); transformed.xz += aw/max(al,0.05)*press*0.5*uv.y; transformed.y *= 1.0-press*0.72;
        transformed += vec3(gp.x, gy-0.03, gp.y);
        vG = grassCol(na, nb)*mix(0.72,1.85,uv.y)*(0.88+aO.z*0.26) + vec3(0.05,0.045,0.0)*max(wind,0.0)*y2*2.0;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0,1.0,0.0);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <color_fragment>', 'diffuseColor.rgb = vG;').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    const m = new THREE.Mesh(g, mt); m.frustumCulled = false; m.receiveShadow = !low; m.renderOrder = 2; scene.add(m); L.grass = m; }

  /* ----- drifting pollen by day, sparks by evening ----- */
  { const N = low ? 40 : 110, g = new THREE.BufferGeometry(), a = new Float32Array(N * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT, uMood },
      vertexShader: `uniform float uT; varying float vA; void main(){ const vec3 S = vec3(44.0,13.0,44.0); vec3 o = position*S + vec3(uT*0.7, sin(uT*0.6+position.x*40.0)*0.8, sin(uT*0.4+position.z*30.0)); vec3 w = cameraPosition + mod(o - cameraPosition, S) - S*0.5; vec4 v = viewMatrix*vec4(w,1.0); float d = -v.z; vA = smoothstep(22.0,10.0,d)*smoothstep(1.5,4.0,d)*(0.55+0.45*sin(uT*2.0+position.y*50.0)); gl_PointSize = 70.0*(0.6+position.y)/max(d,1.0); gl_Position = projectionMatrix*v; }`,
      fragmentShader: `uniform float uMood; varying float vA; void main(){ float r = length(gl_PointCoord-0.5)*2.0, a = (1.0-r)*(1.0-r)*step(r,1.0)*vA; gl_FragColor = vec4(mix(vec3(1.0,0.95,0.7)*0.45, vec3(1.0,0.45,0.85)*1.4, uMood)*a, a); }` }));
    m.frustumCulled = false; m.renderOrder = 6; scene.add(m); }

  /* ----- storm wall: rolling violet cloud, a burning foot where it meets the ground, lightning ----- */
  const stormMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true, fog: false, uniforms: { uT, uN, uH },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform float uT; varying vec2 vUv; varying vec3 vW; uniform sampler2D uN, uH; ${H}
      float h1(float x){ return fract(sin(x*91.7)*43758.5); }
      void main(){
        float y = vUv.y, dist = distance(cameraPosition, vW), nearK = 1.0-smoothstep(25.0,240.0,dist);
        vec2 q = vec2(vUv.x*8.0, y*0.9);
        float w = texture2D(uN, q*0.5+vec2(0.0,-uT*0.018)).g, a = texture2D(uN, q+vec2(uT*0.012,-uT*0.045)+w*0.16).r, b = texture2D(uN, q*vec2(3.0,2.4)+vec2(-uT*0.03,-uT*0.09)).r;
        float d = a*0.68+b*0.32, top = smoothstep(0.98,0.22,y);
        float dens = smoothstep(0.36,0.72,d)*top, rim = smoothstep(0.10,0.0,abs(d-0.52))*top;
        float hg = max(vW.y-max(landH(vW.xz),0.0), 0.0), foot = exp(-hg*0.42), haze = exp(-hg*0.055);
        float cell = floor(vUv.x*20.0), tick = floor(uT*5.0+h1(cell)*9.0), on = step(0.965, h1(cell*3.1+tick)), lx = fract(vUv.x*20.0)-0.5+(texture2D(uN, vec2(cell*0.13+tick*0.37, y*1.7)).r-0.5)*0.9;
        float bolt = on*smoothstep(0.035,0.0,abs(lx))*top, glow = on*smoothstep(0.5,0.0,abs(lx))*top*0.35;
        vec3 c = mix(vec3(0.075,0.020,0.190), vec3(0.420,0.070,0.560), smoothstep(0.4,0.8,d));
        float al = (dens*0.62+haze*0.16)*mix(0.30,1.0,nearK);
        vec3 em = vec3(0.95,0.20,0.95)*rim*0.16*mix(0.4,1.0,nearK) + vec3(1.0,0.25,0.90)*foot*(0.55+0.75*b) + vec3(0.45,0.20,1.0)*haze*0.10 + vec3(0.75,0.85,1.0)*(bolt*2.4+glow);
        gl_FragColor = vec4(c*al+em, al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  L.storm = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 190, 96, 1, true), stormMat); L.storm.position.y = 80; L.storm.renderOrder = 5; scene.add(L.storm);

  /* ----- time of day: 0 = bright afternoon, 1 = neon dusk. The match drifts there as the storm closes in ----- */
  const day = { fog: new THREE.Color(0xcfe6f7), sun: new THREE.Color(0xfff0d2), sky: new THREE.Color(0xc4e4ff), gnd: new THREE.Color(0x5a7a3e), sc: new THREE.Color(1, 0.92, 0.74) }, dusk = { fog: new THREE.Color(0xd9789c), sun: new THREE.Color(0xff9d6e), sky: new THREE.Color(0xb48cff), gnd: new THREE.Color(0x5a3560), sc: new THREE.Color(1, 0.5, 0.36) };
  L.mood = -1;
  L.setMood = (k) => { if (Math.abs(k - L.mood) < 0.002) return; L.mood = k; uMood.value = k; uFog.value.lerpColors(day.fog, dusk.fog, k); sun.color.lerpColors(day.sun, dusk.sun, k); sun.intensity = 3.0 - k * 0.5; hemi.color.lerpColors(day.sky, dusk.sky, k); hemi.groundColor.lerpColors(day.gnd, dusk.gnd, k); hemi.intensity = 1.55 + k * 0.1; uSunC.value.lerpColors(day.sc, dusk.sc, k); };
  L.uMood = uMood; L.uT = uT; L.uN = uN;
  L.update = (t, cam, dir, hero) => { uT.value = t % 3600; uC.value.set(cam.x + dir.x * R * 0.72, cam.z + dir.z * R * 0.72); if (hero) uHero.value.copy(hero); L.grass.visible = cam.y - 60 < heights.max; };
  return L;
}
