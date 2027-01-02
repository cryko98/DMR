/* Mind over Mars — renderer, the one material everything is made of, wet ground with reflections, sky, bloom and colour grade */
import * as THREE from 'three';

export const touch = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
/* tier 0 phone, 1 light, 2 normal, 3 ultra. Auto starts at ultra and settles by measuring. The look numbers may be set at any time.
   exposure and grade: what the scene asks for; the picture glides there. shot: the same, only for the running film shot. eye: how strongly the lens opens in the dark (0..1) */
export const gfx = { tier: touch ? 1 : 3, auto: true, scale: 1, fps: 60, hurt: 0, flash: 0, rush: 0, still: 0, white: 0, boot: 1, calls: 0, black: 0, blackTo: 0, blackT: .5, blur: 0, shot: null, key: null,
  exposure: 1, eye: .55, eyeMin: .6, eyeMax: 2.6, grade: { contrast: 1, sat: 1, tint: [1, 1, 1], lift: [.006, .008, .015], vig: 1, bloom: 1, haze: 1, grain: 1 }, mist: { d: .012, f: .32, c: [.050, .056, .105] } };
const GR0 = JSON.parse(JSON.stringify(gfx.grade)), cur = { exposure: 1, ...JSON.parse(JSON.stringify(gfx.grade)) }; let cutN = 2, eyeSnap = 2, disT = 0, disL = 1, hasHold = false;
/* a hard cut: grade and eye jump to the new picture at once (0 = glide) */
gfx.cut = (hard = 1) => { if (hard) { cutN = 2; eyeSnap = 2; } noBlur = 2; }; let noBlur = 2;
/* the last picture stays and melts into the next one */
gfx.dissolve = (s = .8) => { if (ldr && hold) { const h = hold; hold = ldr; ldr = h; disT = disL = s; hasHold = true; } else { gfx.black = 1; gfx.blackTo = 0; gfx.blackT = s * .6; } };
function gradeTick(dt) { const k = cutN > 0 ? 1 : 1 - Math.exp(-dt * 2.2), w = gfx.shot || {}; cutN--; const g = (n) => w[n] ?? gfx.grade[n] ?? GR0[n]; cur.exposure += (gfx.exposure * (w.exposure ?? 1) - cur.exposure) * k; for (const n of ['contrast', 'sat', 'vig', 'bloom', 'haze', 'grain']) cur[n] += (g(n) - cur[n]) * k; for (const n of ['tint', 'lift']) { const q = g(n); for (let i = 0; i < 3; i++) cur[n][i] += (q[i] - cur[n][i]) * k; } if (gfx.black !== gfx.blackTo && !(gfx.black < gfx.blackTo)) gfx.black = Math.max(gfx.blackTo, gfx.black - dt / gfx.blackT); disT = Math.max(0, disT - dt);
  /* the hero's own light: it stands beside the camera, so he reads against any background. key {yaw,pitch: degrees from the lens, k, c, fill, rim} */
  const q = gfx.key || {}, y = (q.yaw ?? -48) * Math.PI / 180, p = (q.pitch ?? 38) * Math.PI / 180; U.keyD.value.lerp(v1.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)), k).normalize(); U.keyC.value.lerp(v1.set(...(q.c || [1, .93, .84])).multiplyScalar(q.k ?? .68), k); U.fillC.value.lerp(v1.set(...(q.fc || [.55, .68, 1])).multiplyScalar(q.fill ?? .30), k); U.rimK.value += ((q.rim ?? 1) - U.rimK.value) * k; }
export const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, .1, 900);
/* live: everything nearer than this z is free of the Stillness; the street lights and crystals follow it */
export const U = { t: { value: 0 }, live: { value: -50 }, wind: { value: 1 }, refl: { value: null }, reflM: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2(1, 1) }, heroP: { value: new THREE.Vector3() }, keyD: { value: new THREE.Vector3(-.6, .6, .5) }, keyC: { value: new THREE.Vector3(.85, .8, .7) }, fillC: { value: new THREE.Vector3(.2, .25, .35) }, rimK: { value: 1 } };
let rd, gl; export const get = { get rd() { return rd; } };

/* ---------- models: one file, one vertex format ---------- */
export const kit = {};
export async function loadKit(onP) {
  const r = await fetch(new URL('./assets/kit.bin', import.meta.url)); if (!r.ok) throw new Error('kit ' + r.status); let b;
  if (r.body && onP) { const n = 4.6e6, rd = r.body.getReader(), L = []; let g = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; L.push(value); g += value.length; onP(Math.min(1, g / n)); } const u = new Uint8Array(g); let o = 0; for (const c of L) { u.set(c, o); o += c.length; } b = u.buffer; } else b = await r.arrayBuffer();
  const h = new DataView(b).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, h))), base = 4 + h;
  for (const [k, d] of Object.entries(J)) {
    const s16 = new Int16Array(b, base + d.o, d.n * 10), s8 = new Int8Array(b, base + d.o, d.n * 20), u8 = new Uint8Array(b, base + d.o, d.n * 20), P = new Float32Array(d.n * 3), N = new Int8Array(d.n * 4), C = new Uint8Array(d.n * 4), M = new Uint8Array(d.n * 4), B = d.joints && new Uint8Array(d.n * 4);
    for (let i = 0; i < d.n; i++) for (let q = 0; q < 4; q++) { if (q < 3) { P[i * 3 + q] = s16[i * 10 + q] / 32767 * d.s; N[i * 4 + q] = s8[i * 20 + 8 + q]; } C[i * 4 + q] = u8[i * 20 + 12 + q]; M[i * 4 + q] = u8[i * 20 + 16 + q]; if (B && !q) B[i * 4] = s16[i * 10 + 3]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(M, 4, true));
    if (B) { const W = new Uint8Array(d.n * 4); for (let i = 0; i < d.n; i++) W[i * 4] = 255; g.setAttribute('skinIndex', new THREE.BufferAttribute(B, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true)); }
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(b.slice(base + d.o + d.n * 20, base + d.o + d.n * 20 + d.i * 4)), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.joints = d.joints; kit[k] = g;
    /* the light version shares every vertex and only has fewer faces */
    const e = base + d.o + d.n * 20 + d.i * 4, q = new THREE.BufferGeometry(); if (d.l) { for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); q.setIndex(new THREE.BufferAttribute(new Uint32Array(b.slice(e, e + d.l * 4)), 1)); q.boundingSphere = g.boundingSphere; q.boundingBox = g.boundingBox; } g.userData.lo = d.l ? q : g;
  }
}
/* many placed pieces in one mesh */
export function merge(list) {
  let n = 0, ni = 0; const ix = (k) => kit[k].userData.lo.index; for (const [k] of list) { n += kit[k].attributes.position.count; ni += ix(k).count; } const P = new Float32Array(n * 3), N = new Int8Array(n * 4), C = new Uint8Array(n * 4), M = new Uint8Array(n * 4), I = new Uint32Array(ni), v = new THREE.Vector3(), nm = new THREE.Matrix3(); let o = 0, oi = 0;
  for (const [k, m, tint] of list) { const g = kit[k], p = g.attributes.position, q = g.attributes.normal; nm.getNormalMatrix(m); C.set(g.attributes.aC.array, o * 4); M.set(g.attributes.aM.array, o * 4);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(P, (o + i) * 3); v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); N[(o + i) * 4] = v.x * 127; N[(o + i) * 4 + 1] = v.y * 127; N[(o + i) * 4 + 2] = v.z * 127; if (tint) for (let c = 0; c < 3; c++) C[(o + i) * 4 + c] = Math.min(255, C[(o + i) * 4 + c] * tint[c]); }
    const A = ix(k).array; for (let i = 0; i < A.length; i++) I[oi + i] = A[i] + o; o += p.count; oi += A.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(M, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); return g;
}

/* ---------- the material ---------- */
const NOISE = `float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}\n`;
/* o.fixed: part of the street (crystals sink when freed). Each robot and prop gets its own glow, flash and dissolve */
export function mat(o = {}) {
  const u = { uGlow: { value: o.glow ?? 3 }, uFlash: { value: 0 }, uDis: { value: 0 }, uPaint: { value: new THREE.Color(o.paint ?? 0xffffff) }, uHeat: { value: 0 }, uLit: { value: 1 }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) } };
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, envMapIntensity: o.env ?? 1, side: o.side ?? THREE.FrontSide }); m.userData.u = u;
  m.defines = { ...(o.fixed ? { FIXED: 1 } : {}), ...(gfx.tier > 0 ? { WEAR: 1 } : {}) }; m.customProgramCacheKey = () => 'uber' + (o.fixed ? 1 : 0) + (gfx.tier > 0);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uT: U.t, uLive: U.live });
    const head = `attribute vec4 aC,aM;varying vec4 vC,vM;varying vec3 vO,vW;varying float vF;uniform float uLive,uT;\n`;
    s.vertexShader = head + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vC=aC;vC.rgb*=vC.rgb;vM=aM;vO=position;vF=1.;
      #ifdef FIXED
      { vec4 w0=modelMatrix*vec4(position,1.); float k=floor(aM.w*8.+.5); vF=smoothstep(uLive+1.5,uLive-1.5,w0.z); if(k>.5&&k<1.5){ float s=smoothstep(uLive+2.,uLive-9.,w0.z); transformed.y-=s*s*7.; vF=1.-s; } }
      #endif`).replace('#include <fog_vertex>', `#include <fog_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;`);
    s.fragmentShader = `varying vec4 vC,vM;varying vec3 vO,vW;varying float vF;uniform float uT,uGlow,uFlash,uDis,uHeat,uLit;uniform vec4 uTint;uniform vec3 uPaint;\n` + NOISE + s.fragmentShader
      .replace('#include <color_fragment>', `
#ifdef FIXED
if(vW.y<-.02)discard;
#endif
float kd=floor(vM.w*8.+.5),rgh=vM.y,mtl=vM.x,lit=vM.z; vec3 alb=vC.rgb; if(kd>1.5&&kd<2.5)alb*=uPaint;
      #ifdef WEAR
      { float a=vn(vO*9.),b=vn(vO*46.+a*3.),c=vn(vO*vec3(210.,34.,210.)); if(lit<.05){ float scr=smoothstep(.74,.9,c*.62+b*.42)*smoothstep(.35,.7,a); alb=mix(alb,vec3(.34),scr*.55*step(.2,mtl)); rgh=clamp(rgh+(b-.5)*.26+(a-.5)*.2-scr*.1,.05,1.); alb*=mix(.72,1.08,a*.5+b*.5); alb*=mix(.42,1.,smoothstep(.1,.75,vC.a)); } }
      #endif
      if(uDis>0.){ float d=vn(vO*14.)*.7+vn(vO*50.)*.3; if(d<uDis)discard; if(d<uDis+.07){lit=3.;alb=vec3(1.,.25,.08);} }
      diffuseColor.rgb=lit>.05?alb*.25:alb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(rgh,.13);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=lit>.05?0.:mtl;')
      .replace('#include <emissivemap_fragment>', `{ float g=lit*uGlow; bool em=vC.r>.8&&vC.g<.12&&vC.b<.1; if(em)g*=.75+.45*sin(uT*2.6+vO.y*3.+vO.x*2.); alb=mix(alb,uTint.rgb*max(alb.r,max(alb.g,alb.b)),uTint.a*step(.05,lit));
      #ifdef FIXED
      if(!em)g*=.02+.98*vF; if(!em&&kd>2.5)g*=.55;
      #else
      if(kd>1.5)g*=uLit;
      #endif
      totalEmissiveRadiance+=alb*g+uFlash*vec3(1.,.9,.8)*1.6+uHeat*vec3(1.,.3,.05)*vn(vO*6.+uT); }`)
      .replace('#include <aomap_fragment>', 'float ao_=vC.a; reflectedLight.indirectDiffuse*=ao_; reflectedLight.indirectSpecular*=clamp(ao_*ao_*1.15,0.,1.); reflectedLight.directDiffuse*=mix(1.,ao_,.45); reflectedLight.directSpecular*=mix(1.,ao_,.6);');
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'if(!(dot(outgoingLight,vec3(1.))<1e4))outgoingLight=vec3(.01);\n#include <opaque_fragment>');
    /* thin light along the silhouette, so dark robots read against the night */
    if (o.rim) { u.uRim = { value: new THREE.Color(o.rim) }; Object.assign(s.uniforms, { uRim: u.uRim, uKeyD: U.keyD, uKeyC: U.keyC, uFillC: U.fillC, uRimK: U.rimK }); s.fragmentShader = s.fragmentShader.replace('uniform vec3 uPaint;', 'uniform vec3 uPaint,uRim,uKeyD,uKeyC,uFillC;uniform float uRimK;').replace('#include <opaque_fragment>', `{ float nk=clamp((dot(normal,uKeyD)+.22)/1.22,0.,1.); nk*=nk; float rk=max(roughnessFactor,.24); float sp=pow(max(dot(normal,normalize(uKeyD+normalize(vViewPosition))),0.),mix(70.,7.,rk))*mix(1.5,.3,rk); vec3 df=diffuseColor.rgb*(1.-.45*metalnessFactor)+.012; outgoingLight+=(uKeyC*(df*nk*.8+mix(vec3(.05),diffuseColor.rgb+.04,metalnessFactor)*sp*nk)+uFillC*df*(.62+.38*normal.y))*vC.a*step(lit,.05); }
outgoingLight+=uRimK*uRim*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.5)*(.35+.65*clamp(normal.y*.5+.5,0.,1.))*vC.a;\n#include <opaque_fragment>`); }
  };
  if (o.rim) { const k = m.customProgramCacheKey(); m.customProgramCacheKey = () => k + 'r'; }
  return m;
}
const tl = new THREE.TextureLoader(); export const tex = (f, rep = 1, srgb = false) => { const t = tl.load(new URL('./assets/' + f, import.meta.url).href); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = gfx.tier ? 8 : 2; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };

/* wet ground: puddles from noise, the mirrored scene smeared by the bumps */
export function ground(o) {
  const m = new THREE.MeshStandardMaterial({ map: o.map, normalMap: o.normal, color: o.color ?? 0xffffff, roughness: .9, metalness: 0, envMapIntensity: .6 }); m.customProgramCacheKey = () => 'gnd' + (o.kind || '') + (gfx.tier > 0);
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uT: U.t, uRefl: U.refl, uRM: U.reflM, uLive: U.live, uWet: { value: o.wet ?? 1 }, uOn: { value: gfx.tier > 0 ? 1 : 0 } });
    s.vertexShader = 'varying vec3 vW;varying vec4 vR;uniform mat4 uRM;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvec4 w1=modelMatrix*vec4(transformed,1.);vW=w1.xyz;vR=uRM*w1;');
    s.fragmentShader = 'varying vec3 vW;varying vec4 vR;uniform sampler2D uRefl;uniform float uT,uWet,uLive,uOn;\n' + NOISE + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float n1=vn(vec3(vW.xz*.22,1.)),n2=vn(vec3(vW.xz*.9,4.)); float pud=smoothstep(.46,.66,n1*.75+n2*.3)*uWet; float damp=mix(.35,1.,pud)*uWet; diffuseColor.rgb*=mix(1.,.45,damp);
        ${o.kind === 'road' ? `float ax=abs(vW.x); float line=smoothstep(.09,.06,abs(vW.x))*step(.42,fract(vW.z/7.)); line+=smoothstep(.1,.07,abs(ax-5.1)); float worn=smoothstep(.25,.6,vn(vec3(vW.xz*3.,2.))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.42,.2),line*worn*.75); diffuseColor.rgb*=.8+.4*vn(vec3(vW.x*.9,7.,vW.z*.05));` : ''}
        float fr=smoothstep(uLive-2.,uLive+6.,vW.z); float vein=1.-smoothstep(0.,.022,abs(vn(vec3(vW.xz*.42,9.))+.14*vn(vec3(vW.xz*2.6,1.))-.57)); vein+=.35*(1.-smoothstep(0.,.03,abs(vn(vec3(vW.xz*1.3,3.))-.5))); vein*=smoothstep(.38,.62,vn(vec3(vW.xz*.13,5.)));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.82,.13,pud); roughnessFactor=mix(roughnessFactor,.4,(1.-pud)*.7*uWet);')
      .replace('#include <normal_fragment_maps>', `vec3 flatN=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,flatN,pud*.94));`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=vec3(1.,.06,.03)*vein*fr*(1.1+.7*sin(uT*1.7+vW.z*.6))*${o.kind === 'floor' ? '0.' : '.9'};`)
      .replace('#include <opaque_fragment>', `if(uOn>.5){ vec3 vd=normalize(vViewPosition); float fz=.035+.965*pow(1.-clamp(dot(flatN,vd),0.,1.),5.); vec2 uv=vR.xy/vR.w; vec2 off=(normal.xy-flatN.xy)*.05; off+=(vec2(vn(vec3(vW.xz*7.,uT*1.6)),vn(vec3(vW.zx*7.,uT*1.6)))-.5)*.006*pud; float sp=mix(.03,.0035,pud);
        vec3 r=texture2D(uRefl,uv+off).rgb*.28+texture2D(uRefl,uv+off+vec2(0.,sp)).rgb*.2+texture2D(uRefl,uv+off-vec2(0.,sp)).rgb*.2+texture2D(uRefl,uv+off+vec2(sp*.3,sp*2.2)).rgb*.16+texture2D(uRefl,uv+off-vec2(sp*.3,sp*2.2)).rgb*.16;
        outgoingLight+=min(r,vec3(9.))*mix(.16,1.,pud)*clamp(fz*1.5+.05,0.,1.)*max(damp,.3); } outgoingLight=min(outgoingLight,vec3(7.));\nif(!(dot(outgoingLight,vec3(1.))<1e4))outgoingLight=vec3(.01);\n#include <opaque_fragment>`);
  }; return m;
}

/* ---------- sky ---------- */
export const skyTex = { value: null };
export const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSky: skyTex, uT: U.t, uRift: { value: 1 }, uMoon: { value: new THREE.Vector3(-.42, .5, .76).normalize() }, uMars: { value: new THREE.Vector3(.3, .46, .84).normalize() } },
  vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
  fragmentShader: `varying vec3 vD;uniform sampler2D uSky;uniform float uT,uRift;uniform vec3 uMoon,uMars;${NOISE}
  float fb(vec3 p){return vn(p)*.5+vn(p*2.1+3.)*.25+vn(p*4.3+7.)*.125+vn(p*8.7)*.0625;}
  void main(){ vec3 d=normalize(vD); float h=d.y; vec3 c=mix(vec3(.030,.034,.075),vec3(.004,.006,.018),smoothstep(-.02,.55,h)); c+=vec3(.10,.07,.085)*exp(-max(h,0.)*9.)*.5; c+=vec3(.035,.085,.13)*exp(-max(h,0.)*3.)*.4;
  vec3 s=d*240.; float st=h31(floor(s)); vec3 f=fract(s)-.5; c+=step(.9972,st)*smoothstep(.45,.0,length(f))*(.6+.6*sin(uT*2.+st*900.))*vec3(.9,.95,1.1)*1.3*smoothstep(.0,.25,h);
  float md=dot(d,uMoon); vec3 mx=normalize(cross(uMoon,vec3(0,1,0))),my=cross(mx,uMoon); vec2 mp=vec2(dot(d,mx),dot(d,my))/.062; float mr=length(mp); if(md>0.&&mr<1.){ float z=sqrt(1.-mr*mr); vec3 n=vec3(mp,z); float cr=fb(n*2.3+4.); float li=clamp(dot(n,normalize(vec3(.55,.35,.75))),0.,1.); c=vec3(1.,.96,.88)*(.12+1.5*cr*cr)*li*1.7*smoothstep(1.,.96,mr)+c*.1; } c+=vec3(.5,.6,.85)*pow(max(md,0.),90.)*.16;
  float ma=dot(d,uMars); c+=vec3(1.,.26,.09)*(smoothstep(.99995,.99998,ma)*6.+pow(max(ma,0.),9000.)*1.2+pow(max(ma,0.),700.)*.12);
  vec3 ph=texture2D(uSky,vec2(fract(atan(d.z,d.x)/6.28318+.5+.18+uT*.0004),.5+asin(clamp(d.y,-1.,1.))/3.14159)).rgb; float cl=clamp(dot(ph,vec3(.3,.5,.2))*3.2,0.,1.)*smoothstep(-.02,.1,h); c+=ph*vec3(.34,.4,.62); c=mix(c,vec3(.035,.032,.06)+vec3(.10,.04,.07)*exp(-h*4.)+vec3(.12,.15,.22)*pow(max(md,0.),8.),cl*.82);
  if(uRift>0.&&d.z>0.){ float x=d.x/d.z,y=h/d.z; float jag=(vn(vec3(y*9.,1.,2.))-.5)*.16+(vn(vec3(y*34.,5.,2.))-.5)*.05; float w=.012*smoothstep(.62,.1,y)*uRift; float q=abs(x-.02-jag); float on=smoothstep(.02,.06,y)*smoothstep(.66,.5,y); c+=vec3(.5,.03,.03)*exp(-length(vec2(x-.02,y-.05))*3.)*.2*uRift; }
  gl_FragColor=vec4(c,1.); }` })); sky.frustumCulled = false; sky.renderOrder = 9; scene.add(sky);

/* ---------- lights ---------- */
export const moon = new THREE.DirectionalLight(0xa9c2ff, 2.3), hemi = new THREE.HemisphereLight(0x6f86c8, 0x1a1016, .8); scene.add(moon, moon.target, hemi);
scene.fog = new THREE.FogExp2(0x0d0e1c, .0125);
/* lamps: a list of places; only the nearest few are real lights. hi: weaker by this much on the higher levels, where more of them burn at once */
export const lamps = []; const pool = [], fxL = [];
export function light(c, x, y, z, i, d = 14) { const L = fxL.reduce((a, b) => b.userData.t < a.userData.t ? b : a); L.color.set(c); L.position.set(x, y, z); L.userData.i = i; L.userData.t = L.userData.T = d > 20 ? .5 : .22; L.distance = d; }
function lampsTick(dt, p) {
  for (const l of lamps) { const on = l.always || l.z < U.live.value; l.on = THREE.MathUtils.damp(l.on ?? (on ? 1 : 0), on ? 1 : 0, 5, dt); l.d = Math.hypot(l.x - p.x, l.z - p.z - 4) + (l.on < .05 ? 1e4 : 0) + (l.in ? (p.z > 1 ? 60 : 0) : p.z < -2 ? 60 : 0); if (l.pin) l.d = -30; else if (l.pin === false) l.d = 1e4; }
  lamps.sort((a, b) => a.d - b.d); pool.forEach((L, i) => { const l = lamps[i]; if (!l) { L.intensity = 0; return; } L.position.set(l.x, l.y, l.z); L.color.set(l.c); L.distance = l.r || 20; L.userData.dry = l.dry; /* dry: a light without a glow in the air */ const edge = lamps[pool.length]?.d ?? 99; L.intensity = l.i * l.on * (pool.length > 4 ? l.hi ?? 1 : 1) * THREE.MathUtils.clamp((edge - l.d) / 6, 0, 1); });
  for (const L of fxL) { L.userData.t = Math.max(0, L.userData.t - dt); L.intensity = L.userData.i * (L.userData.t / L.userData.T) ** 2 || 0; }
}

/* ---------- frame ---------- */
const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); quad.frustumCulled = false; const qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(); qs.add(quad);
const VS = 'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', pass = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 v;' + fs, uniforms: u, depthTest: false, depthWrite: false });
const down = pass(`uniform sampler2D a;uniform vec2 p;uniform float first;vec3 g(vec2 o){vec3 c=min(texture2D(a,v+o*p).rgb,vec3(30.));if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.55,2.1,l);c/=1.+l*.11;}return c;}
void main(){vec3 c=g(vec2(0))*.25;c+=(g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.125;c+=(g(vec2(-2,0))+g(vec2(2,0))+g(vec2(0,-2))+g(vec2(0,2)))*.0625;gl_FragColor=vec4(c,1.);}`, { a: { value: null }, p: { value: new THREE.Vector2() }, first: { value: 0 } });
const up = pass(`uniform sampler2D a;uniform vec2 p;uniform float k;void main(){vec3 c=texture2D(a,v).rgb*.25;c+=(texture2D(a,v+p*vec2(-1,-1)).rgb+texture2D(a,v+p*vec2(1,-1)).rgb+texture2D(a,v+p*vec2(-1,1)).rgb+texture2D(a,v+p*vec2(1,1)).rgb)*.0625;c+=(texture2D(a,v+p*vec2(-1,0)).rgb+texture2D(a,v+p*vec2(1,0)).rgb+texture2D(a,v+p*vec2(0,-1)).rgb+texture2D(a,v+p*vec2(0,1)).rgb)*.125;gl_FragColor=vec4(c*k,1.);}`, { a: { value: null }, p: { value: new THREE.Vector2() }, k: { value: 1 } }); up.blending = THREE.AdditiveBlending; up.transparent = true;
const fin = pass(`uniform sampler2D a,b,b2,hz;uniform float t,hurt,fl,rush,still,white,boot,asp,ex,ct,sat,vig,blm,hzOn,mb,grn;uniform vec2 px;uniform vec3 tint,lift;uniform vec4 pr;uniform mat4 pvm;uniform sampler2D eyeT;uniform float eyeK,eyeA,eyeB;
uniform sampler2D ao,df,sk;uniform float aoOn,dfOn;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 agx(vec3 c){ c=mat3(.842479,.0423282,.0423756,.0784335,.878468,.0784336,.0792237,.0791661,.879142)*c; c=clamp((log2(max(c,1e-6))+12.47393)/16.5,0.,1.); vec3 x2=c*c,x4=x2*x2; c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
 float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(1.22)); c=l+1.32*(c-l); c=mat3(1.19688,-.0528969,-.0529716,-.0980209,1.1519,-.0980435,-.0990297,-.0989612,1.15107)*c; return clamp(c,0.,1.); }
void main(){ vec2 q=v-.5; float r=dot(q,q); vec2 uv=v; float bt=clamp(boot,0.,1.); if(bt<1.){ uv.x+=(h(vec2(floor(v.y*90.),floor(t*24.)))-.5)*.09*(1.-bt)*step(.45,h(vec2(floor(v.y*14.),floor(t*11.)))); }
 float ca=.0007+rush*.006+hurt*.006; vec2 d=q*ca*(1.+r*5.); vec3 c; vec2 mv=vec2(0.); if(mb>.01){ float z=texture2D(ao,uv).g; vec4 w=pvm*vec4((uv*2.-1.)*pr.xy*z,-z,1.); mv=(uv-(w.xy/w.w*.5+.5))*mb; float ml=length(mv*vec2(asp,1.)); mv*=min(1.,.03/max(ml,1e-5)); if(ml<.0012)mv=vec2(0.); }
 if(rush>.02||dot(mv,mv)>0.){ c=vec3(0.); for(int i=0;i<6;i++){ vec2 o=uv-q*rush*.018*float(i)*(.4+r*3.)-mv*(float(i)/5.-.5); c+=vec3(texture2D(a,o+d).r,texture2D(a,o).g,texture2D(a,o-d).b); } c/=6.; } else c=vec3(texture2D(a,uv+d).r,texture2D(a,uv).g,texture2D(a,uv-d).b);
 if(dfOn>.01){ vec4 f=texture2D(df,uv); c=mix(c,f.rgb,smoothstep(.06,.45,f.a)*dfOn); } if(aoOn>.5){ float o=texture2D(ao,uv).r; c*=mix(o,1.,smoothstep(.35,2.2,max(c.r,max(c.g,c.b)))); } if(hzOn>.5){ vec4 h4=texture2D(hz,uv); c=c*(1.-h4.a)+h4.rgb; }
 float av=exp(texture2D(eyeT,vec2(.5)).r); float eye=clamp(pow(.085/max(av,.002),eyeK),eyeA,eyeB); c+=texture2D(b,uv).rgb*.085*blm; c+=texture2D(b2,uv).rgb*vec3(1.,.30,.12)*.045*blm; c+=texture2D(sk,uv).rgb*vec3(.3,.62,1.)*.04*blm; c*=1.18*ex*eye*tint; float l=dot(c,vec3(.25,.6,.15)); c=mix(c,vec3(l)*vec3(1.05,.93,.93),still*.5); c*=1.-r*.72*vig; c+=fl*vec3(.8,.9,1.);
 c=agx(c); float g1=dot(c,vec3(.25,.6,.15)); c=clamp(g1+(c-g1)*sat,0.,1.); c=mix(c,c*c*(3.-2.*c),.42*ct); c=lift+c*(1.-lift); c=mix(c,vec3(.55,.02,.03)*(.35+c.r),clamp(hurt*smoothstep(.06,.5,r)*1.3,0.,1.));
 if(bt<1.){ float sl=.5+.5*sin(v.y*900.); c=mix(c*vec3(.3,1.,1.05)*(.6+.5*sl),c,bt); float op=smoothstep(0.,.35,bt)*.52; c*=smoothstep(op+.01,op-.03,abs(q.y)); c+=vec3(.1,.9,1.)*smoothstep(.02,.0,abs(abs(q.y)-op))*(1.-bt)*step(.001,bt); }
 c+=(h(v*px+fract(t)*91.)-.5)*grn; c=mix(c,vec3(1.),white); gl_FragColor=vec4(c,1.); }`, { a: { value: null }, b: { value: null }, ao: { value: null }, df: { value: null }, sk: { value: null }, aoOn: { value: 0 }, dfOn: { value: 0 }, t: U.t, hurt: { value: 0 }, fl: { value: 0 }, rush: { value: 0 }, still: { value: 0 }, white: { value: 0 }, boot: { value: 1 }, asp: { value: 1 }, px: U.px, b2: { value: null }, hz: { value: null }, hzOn: { value: 0 }, ex: { value: 1 }, ct: { value: 1 }, sat: { value: 1 }, vig: { value: 1 }, blm: { value: 1 }, grn: { value: .028 }, mb: { value: 0 }, tint: { value: new THREE.Vector3(1, 1, 1) }, lift: { value: new THREE.Vector3() }, pr: { value: new THREE.Vector4() }, pvm: { value: new THREE.Matrix4() }, eyeT: { value: null }, eyeK: { value: .5 }, eyeA: { value: .6 }, eyeB: { value: 2.5 } });
/* the eye: one point that holds the mean (log) brightness and follows slowly */
const eyeP = pass(`uniform sampler2D a;uniform float r;void main(){ float s=0.,w=0.; for(int i=0;i<10;i++)for(int j=0;j<7;j++){ vec2 u=(vec2(float(i),float(j))+.5)/vec2(10.,7.); vec3 c=min(texture2DLodEXT(a,u,0.).rgb,vec3(4.)); float k=1.-.55*length(u-.5); s+=log(dot(c,vec3(.25,.6,.15))+.004)*k; w+=k; } s/=w; if(!(s>-9.&&s<5.))s=-2.5; gl_FragColor=vec4(s,s,s,r); }`, { a: { value: null }, r: { value: 1 } }); eyeP.transparent = true;
/* air: light scattered around every lamp, ended by what stands in front, and mist that lies on the ground. Solved exactly, so there are no steps and no noise */
const NL = 8, hazeP = pass(`uniform sampler2D z;uniform mat4 cw;uniform vec4 pr;uniform vec3 cp,mc,md;uniform vec4 lp[${NL}];uniform vec3 lc[${NL}];uniform vec3 mi;uniform float k,t;
float h1(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
void main(){ float d=texture2DLodEXT(z,v,0.).g; vec3 r=vec3((v*2.-1.)*pr.xy,-1.); float L=length(r); vec3 D=mat3(cw)*(r/L); float T=min(d*L,120.); vec3 s=vec3(0.);
 for(int i=0;i<${NL};i++){ if(lc[i].r+lc[i].g+lc[i].b<.001)continue; vec3 q=cp-lp[i].xyz; float b=dot(D,q),c=dot(q,q),e=inversesqrt(max(c-b*b,.03)),R=lp[i].w; float I=e*(atan((T+b)*e)-atan(b*e))-2.4/R; s+=lc[i]*max(I,0.)*.5/(1.+c*.0022); }
 float y=max(cp.y,0.),f=mi.y,g=f*D.y*T; float od=mi.x*exp(-f*y)*T*(abs(g)<.001?1.:(1.-exp(-clamp(g,-12.,40.)))/g); vec2 w=cp.xz+D.xz*min(T,26.)*.6; od*=.55+.9*n2(w*.11+vec2(t*.05,t*.03)); float al=1.-exp(-od);
 vec3 fc=mc*(1.+1.6*pow(max(dot(D,md),0.),6.)); gl_FragColor=vec4(min(s*k,vec3(3.))+fc*al,al); }`, { z: { value: null }, cw: { value: new THREE.Matrix4() }, pr: { value: new THREE.Vector4() }, cp: { value: new THREE.Vector3() }, mc: { value: new THREE.Vector3() }, md: { value: new THREE.Vector3(-.42, .5, .76).normalize() }, mi: { value: new THREE.Vector3() }, lp: { value: Array.from({ length: NL }, () => new THREE.Vector4()) }, lc: { value: Array.from({ length: NL }, () => new THREE.Vector3()) }, k: { value: 0 }, t: U.t });
/* last step, at the full size of the window: smooth edges, a little crispness, grain, melting cuts. The 3D picture may be smaller than the window and nobody sees it */
const outP = pass(`uniform sampler2D a,o;uniform vec2 p,px;uniform float t,g,mx,bk,sh;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){ vec3 m=texture2D(a,v).rgb,nw=texture2D(a,v+p*vec2(-.75,-.75)).rgb,ne=texture2D(a,v+p*vec2(.75,-.75)).rgb,sw=texture2D(a,v+p*vec2(-.75,.75)).rgb,se=texture2D(a,v+p*vec2(.75,.75)).rgb; float lm=L(m),a1=L(nw),a2=L(ne),a3=L(sw),a4=L(se),mi=min(lm,min(min(a1,a2),min(a3,a4))),ma=max(lm,max(max(a1,a2),max(a3,a4)));
 vec3 c=m; if(ma-mi>max(.035,ma*.11)){ vec2 d=vec2(-((a1+a2)-(a3+a4)),(a1+a3)-(a2+a4)); float q=max((a1+a2+a3+a4)*.03,.008),rc=1./(min(abs(d.x),abs(d.y))+q); d=clamp(d*rc,-7.,7.)*p; vec3 A=.5*(texture2D(a,v+d*(1./3.-.5)).rgb+texture2D(a,v+d*(2./3.-.5)).rgb),B=A*.5+.25*(texture2D(a,v-d*.5).rgb+texture2D(a,v+d*.5).rgb); float lb=L(B); c=(lb<mi||lb>ma)?A:B; } else { vec3 av=(nw+ne+sw+se)*.25; c=clamp(m+(m-av)*sh,min(m,min(min(nw,ne),min(sw,se))),max(m,max(max(nw,ne),max(sw,se)))); }
 if(mx>.001)c=mix(c,texture2D(o,v).rgb,mx); float l=L(c),n=h(floor(v*px)+fract(t*7.13)*91.)+h(floor(v*px*.5)+fract(t*5.31)*57.)-1.; c+=n*g*(.35+1.3*sqrt(clamp(l,0.,1.))*(1.-l)); gl_FragColor=vec4(c*(1.-bk),1.); }`, { a: { value: null }, o: { value: null }, p: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, t: U.t, g: { value: .03 }, mx: { value: 0 }, bk: { value: 0 }, sh: { value: .35 } });
/* contact shadows where surfaces meet, worked out from the depth picture at half size; the blurred result also carries the distance */
const ZL = 'uniform vec4 pr;float lz(float d){return pr.z*pr.w/(pr.w-d*(pr.w-pr.z));}', PR = { value: new THREE.Vector4() };
const aoP = pass(`uniform sampler2D d;uniform vec2 p;${ZL} vec3 at(vec2 u){float z=lz(texture2DLodEXT(d,u,0.).r);return vec3((u*2.-1.)*pr.xy*z,-z);}
void main(){ vec3 P=at(v); float z=-P.z; if(z>60.){gl_FragColor=vec4(1.,z,0.,1.);return;} vec3 r=at(v+vec2(p.x,0.))-P,l=P-at(v-vec2(p.x,0.)),t=at(v+vec2(0.,p.y))-P,b=P-at(v-vec2(0.,p.y)); vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
 float R=.25+.03*z,a=6.2831*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),s=0.; vec2 k=min(vec2(R*.5)/(pr.xy*z),vec2(.16)); for(int i=0;i<9;i++){ float q=(float(i)+.5)/9.; a+=2.4; vec3 w=at(v+vec2(cos(a),sin(a))*q*k)-P; float e=dot(w,w); s+=max(0.,dot(w,n)-.012*z*.4-.006)/(e+.004)*max(0.,1.-e/(R*R*2.6)); }
 float o=max(0.,1.-s*R*.31); gl_FragColor=vec4(mix(o,1.,smoothstep(24.,58.,z)),z,0.,1.); }`, { d: { value: null }, p: { value: new THREE.Vector2() }, pr: PR });
const aoB = pass(`uniform sampler2D a;uniform vec2 p;void main(){ vec2 c=texture2DLodEXT(a,v,0.).rg; float s=0.,w=0.; for(int i=0;i<4;i++)for(int j=0;j<4;j++){ vec2 q=texture2D(a,v+(vec2(float(i),float(j))-1.5)*p).rg; float k=max(.001,1.-abs(q.g-c.g)/(.05*c.g+.05)); s+=q.r*k; w+=k; } gl_FragColor=vec4(s/w,c.g,0.,1.); }`, { a: { value: null }, p: { value: new THREE.Vector2() } });
/* lens: what the film camera is not looking at goes soft */
const dofP = pass(`uniform sampler2D a,z;uniform vec2 p;uniform float f,k;float coc(float d){return clamp((abs(d-f)/d-.1)*k,0.,1.);} void main(){ float d=texture2DLodEXT(z,v,0.).g,c0=coc(d); vec3 s=texture2DLodEXT(a,v,0.).rgb; s=min(s,vec3(14.)); float w=1.,a0=0.,m=c0; for(int i=1;i<NS;i++){ a0+=2.39996; float r=sqrt(float(i)/float(NS)); vec2 u=v+vec2(cos(a0),sin(a0))*r*p; float e=texture2DLodEXT(z,u,0.).g,c=coc(e); float q=e<d?c:min(c,c0); q=smoothstep(r-.25,r+.05,q)+.0001; s+=min(texture2DLodEXT(a,u,0.).rgb,vec3(14.))*q; w+=q; if(e<d)m=max(m,c*step(r,c)*.9); } gl_FragColor=vec4(s/w,m); }`, { a: { value: null }, z: { value: null }, p: { value: new THREE.Vector2() }, f: { value: 3 }, k: { value: 1 } }); dofP.defines = { NS: 22 };
/* the long blue streak a wide film lens draws through strong lights */
const stP = pass('uniform sampler2D a;uniform float p;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-9;i<=9;i++){float k=exp(-abs(float(i))*.28);s+=max(texture2DLodEXT(a,v+vec2(float(i)*p,0.),0.).rgb-.9,0.)*k;w+=k;}gl_FragColor=vec4(s/w*2.2,1.);}', { a: { value: null }, p: { value: 0 } });
let aoA, aoR, dofR, stR, hzR, ldr, hold, eyeR; gfx.focus = 4; gfx.dof = 0;
let rt, refl, mips = [], W = 2, H = 2; const draw = (m, t, clear = true) => { quad.material = m; rd.setRenderTarget(t); rd.autoClear = clear; rd.render(qs, qc); rd.autoClear = true; };
const HF = { type: THREE.HalfFloatType, depthBuffer: false };
export function init(canvas) {
  rd = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false }); gl = rd.getContext(); rd.toneMapping = THREE.NoToneMapping; rd.outputColorSpace = THREE.LinearSRGBColorSpace; rd.info.autoReset = false;
  tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const q = +new URLSearchParams(location.search).get('tier'); if (location.search.includes('tier=')) { gfx.tier = q; gfx.auto = false; } const s = +localStorage.getItem('mind.tier'); if (localStorage.getItem('mind.tier')) { gfx.tier = s; gfx.auto = false; }
  rd.shadowMap.enabled = true; rd.shadowMap.type = THREE.PCFShadowMap; setTier(gfx.tier);
  skyTex.value = tex('env/sky.webp', 1, true); skyTex.value.generateMipmaps = false; skyTex.value.minFilter = THREE.LinearFilter;
  const pm = new THREE.PMREMGenerator(rd), es = new THREE.Scene(), box = (c, k, w, h2, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h2, .4), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 1, 0); es.add(m); };
  es.background = new THREE.Color(.018, .022, .042); box(0x9fc0ff, 5, 9, 5, -10, 11, 8); box(0xffb070, 5, 2.2, 1, 9, 6, 3); box(0xffb070, 5, 2.2, 1, -9, 6, -6); box(0xff2a80, 2.6, 7, .5, 11, 3, -8); box(0x20d8ff, 2.6, 7, .5, -12, 3, 2); box(0x6070a0, .8, 30, 4, 0, 2, 16); box(0x503848, .8, 30, 4, 0, 2, -16); const fl = new THREE.Mesh(new THREE.CircleGeometry(30, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(.022, .02, .026) })); fl.rotation.x = -Math.PI / 2; fl.position.y = -2; es.add(fl); scene.environment = pm.fromScene(es, .02).texture; scene.environmentIntensity = .85; pm.dispose(); envLights = es;
}
/* metal mirrors the real street: once everything is built, the surroundings are photographed from the middle of the road. The soft boxes stay as studio light */
let envLights = null;
export function bakeEnv(x, y, z, hide = []) {
  const pm = new THREE.PMREMGenerator(rd), live = U.live.value, fog = scene.fog.density, G = new THREE.Group(); G.position.set(x, y - 1, z); for (const o of envLights.children.slice()) if (o.geometry.type === 'BoxGeometry') { const c = o.clone(); c.material = o.material.clone(); c.material.color.multiplyScalar(.75); G.add(c); } const was = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false; }); U.live.value = 400; scene.fog.density = fog * .6; scene.add(G); sky.position.set(x, y, z); moon.target.position.set(x, 0, z); moon.position.set(x - 23, 26, z + 1); const old = scene.environment, e = pm.fromScene(scene, .012, .3, 800, { size: 256, position: new THREE.Vector3(x, y, z) }); scene.environment = e.texture; e.texture.userData.rt = e; scene.remove(G); scene.fog.density = fog; U.live.value = live; hide.forEach((o, i) => { o.visible = was[i]; }); pm.dispose(); return old;
}
/* what each level may spend. lamps and flash decide how many lights a shader has: 2 and 3 share the number, so a step between them costs no new shaders */
const TIER = [{ pr: 1.25, sh: 1024, soft: 1, ms: 2, refl: .36, lamps: 2, flash: 1, mips: 5, dof: 14 }, { pr: 1, sh: 1024, soft: 1.2, ms: 2, refl: .36, lamps: 3, flash: 1, mips: 6, dof: 18 }, { pr: 1.25, sh: 2048, soft: 1.5, ms: 4, refl: .5, lamps: 5, flash: 2, mips: 6, dof: 26 }, { pr: 1.6, sh: 4096, soft: 2.4, ms: 4, refl: .7, lamps: 5, flash: 2, mips: 6, dof: 48 }];
export function setTier(t) {
  gfx.tier = t; for (const L of [...pool, ...fxL]) { scene.remove(L); L.dispose(); } pool.length = fxL.length = 0; const Q = TIER[t]; for (let i = 0; i < Q.lamps; i++) pool.push(new THREE.PointLight(0xffffff, 0, 20, 1.7)); for (let i = 0; i < Q.flash; i++) { const L = new THREE.PointLight(0xffffff, 0, 14, 1.6); L.userData = { t: 0, T: 1, i: 0 }; fxL.push(L); } scene.add(...pool, ...fxL);
  moon.castShadow = true; const S = Q.sh; moon.shadow.mapSize.set(S, S); moon.shadow.radius = Q.soft; if (dofP.defines.NS !== Q.dof) { dofP.defines.NS = Q.dof; dofP.needsUpdate = true; } moon.shadow.map?.dispose(); moon.shadow.map = null; const c = moon.shadow.camera; c.left = c.bottom = -20; c.right = c.top = 20; c.near = 1; c.far = 90; c.updateProjectionMatrix(); moon.shadow.bias = -.0006; moon.shadow.normalBias = .03; if (rt) size();
}
export function size() {
  const Q = TIER[gfx.tier], w = innerWidth, h = innerHeight; rd.setPixelRatio(1); const pr = Math.min(devicePixelRatio || 1, Q.pr), cw = Math.max(2, w * pr | 0), ch = Math.max(2, h * pr | 0); W = Math.max(2, cw * gfx.scale | 0); H = Math.max(2, ch * gfx.scale | 0); if (CW !== cw || CH !== ch) rd.setSize(CW = cw, CH = ch, false); U.px.value.set(W, H); fin.uniforms.asp.value = w / h; camera.aspect = w / h; camera.updateProjectionMatrix();
  rt?.dispose(); rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: Q.ms }); [aoA, aoR, dofR, stR, hzR, ldr, hold].forEach((m) => m?.dispose()); aoA = ldr = hold = null; hasHold = false; disT = 0; eyeR ||= new THREE.WebGLRenderTarget(1, 1, HF); eyeSnap = Math.max(eyeSnap, 1); if (gfx.tier) { hzR = new THREE.WebGLRenderTarget(W >> 1, H >> 1, HF); ldr = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }); hold = ldr.clone(); rt.depthTexture = new THREE.DepthTexture(W, H); aoA = new THREE.WebGLRenderTarget(W >> 1, H >> 1, { ...HF, format: THREE.RGFormat }); aoR = aoA.clone(); dofR = new THREE.WebGLRenderTarget(W >> 1, H >> 1, HF); stR = new THREE.WebGLRenderTarget(W >> 3, H >> 3, HF); } mips.forEach((m) => m.dispose()); mips = []; for (let i = 0, a = W >> 1, b = H >> 1; i < Q.mips && b > 4; i++, a >>= 1, b >>= 1) mips.push(new THREE.WebGLRenderTarget(a, b, HF));
  refl?.dispose(); refl = new THREE.WebGLRenderTarget(Math.max(2, W * Q.refl | 0), Math.max(2, H * Q.refl | 0), { type: THREE.HalfFloatType }); U.refl.value = refl.texture;
}
const mc = new THREE.PerspectiveCamera(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), mm = new THREE.Matrix4(); export const noMirror = [];
function mirror(cam) {
  cam.updateMatrixWorld(); v1.setFromMatrixPosition(cam.matrixWorld); v2.set(0, 0, -1).transformDirection(cam.matrixWorld); const ux = new THREE.Vector3(0, 1, 0).transformDirection(cam.matrixWorld); mc.position.set(v1.x, -v1.y, v1.z); mc.up.set(ux.x, -ux.y, ux.z); mc.lookAt(v1.x + v2.x, -v1.y - v2.y, v1.z + v2.z); mc.projectionMatrix.copy(cam.projectionMatrix); mc.updateMatrixWorld(); mc.near = cam.near; mc.far = cam.far;
  U.reflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse); const vis = noMirror.map((o) => o.visible); noMirror.forEach((o) => { o.visible = false; }); const sw = []; for (const o of scene.children) { const m = o.isMesh ? o : o.userData.skin; if (!m || !o.visible) continue; const lo = m.geometry.userData.lo; if (lo && lo !== m.geometry) { sw.push(m, m.geometry); m.geometry = lo; } else if (o.userData.far && o.userData.far > v1.z + 48) { o.visible = false; sw.push(o, null); } } /* the shadows are drawn here too, with the light models */ rd.setRenderTarget(refl); rd.render(scene, mc); rd.shadowMap.autoUpdate = false; noMirror.forEach((o, i) => { o.visible = vis[i]; }); for (let i = 0; i < sw.length; i += 2) if (sw[i + 1]) sw[i].geometry = sw[i + 1]; else sw[i].visible = true;
}
let CW = 0, CH = 0, shN = 0, tq = null, tqA = null, tqN = 0; gfx.gpu = 0; const snap = new THREE.Vector3(), pvp = new THREE.Matrix4();
export function render(dt, sc = scene, cam = camera, focus) {
  rd.info.reset(); U.t.value += dt; gradeTick(dt); const main = sc === scene, fresh = noBlur > 1, turn = shN++ & 1; if (tq && !tqA && !(tqN++ & 7)) { tqA = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, tqA); tqA.open = true; } if (main) { lampsTick(dt, focus); const s = 40 / moon.shadow.mapSize.x * 2; snap.set(Math.round(focus.x / s) * s, gfx.shY || 0, Math.round((focus.z + 7) / s) * s); moon.target.position.copy(snap); moon.position.copy(snap).add(gfx.sunV || v1.set(-23, 26, 1)); sky.position.copy(cam.position); /* the light level draws shadows and reflections in turns */ rd.shadowMap.autoUpdate = gfx.tier > 1 || fresh || !turn; if (gfx.tier > 0 && !gfx.noMir && (gfx.tier > 1 || fresh || turn)) mirror(cam); }
  rd.setRenderTarget(rt); rd.render(sc, cam); const D = down.uniforms; let src = rt; mips.forEach((m, i) => { D.a.value = src.texture; D.p.value.set(1 / src.width, 1 / src.height); D.first.value = i ? 0 : 1; draw(down, m); src = m; });
  for (let i = mips.length - 1; i > 0; i--) { up.uniforms.a.value = mips[i].texture; up.uniforms.p.value.set(1 / mips[i].width, 1 / mips[i].height); up.uniforms.k.value = .95; draw(up, mips[i - 1], false); }
  const F = fin.uniforms; const fx2 = !!aoA && !gfx.noFx; F.aoOn.value = fx2 ? 1 : 0; F.dfOn.value = fx2 && gfx.dof > .01 ? Math.min(1, gfx.dof * 2) : 0;
  if (fx2) { const e = cam.projectionMatrix.elements, w = aoA.width, h = aoA.height; PR.value.set(1 / e[0], 1 / e[5], cam.near, cam.far); const u = aoP.uniforms; u.d.value = rt.depthTexture; u.p.value.set(1 / W, 1 / H); draw(aoP, aoA); aoB.uniforms.a.value = aoA.texture; aoB.uniforms.p.value.set(1 / w, 1 / h); draw(aoB, aoR); F.ao.value = aoR.texture; if (F.dfOn.value) { const q = dofP.uniforms; q.a.value = rt.texture; q.z.value = aoR.texture; q.f.value = gfx.focus; q.k.value = 2.4 * gfx.dof; q.p.value.set(.0115 * h / w, .0115); draw(dofP, dofR); F.df.value = dofR.texture; } stP.uniforms.a.value = mips[1].texture; stP.uniforms.p.value = 2.2 / stR.width; draw(stP, stR); F.sk.value = stR.texture;
    F.hzOn.value = main && cur.haze > .01 ? 1 : 0; if (F.hzOn.value) { const q = hazeP.uniforms, L = [...pool, ...fxL]; q.z.value = aoR.texture; q.cw.value.copy(cam.matrixWorld); q.pr.value.copy(PR.value); q.cp.value.setFromMatrixPosition(cam.matrixWorld); for (let i = 0; i < NL; i++) { const l = L[i]; if (!l || l.userData.dry) { q.lc.value[i].set(0, 0, 0); continue; } q.lp.value[i].set(l.position.x, l.position.y, l.position.z, l.distance || 20); q.lc.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity); } q.k.value = .0011 * cur.haze; q.mi.value.set(gfx.mist.d * cur.haze, gfx.mist.f, 0); q.mc.value.set(...gfx.mist.c); draw(hazeP, hzR); F.hz.value = hzR.texture; }
    v1.setFromMatrixPosition(cam.matrixWorld); F.mb.value = main && gfx.tier > 1 && noBlur <= 0 ? gfx.blur * .5 : 0; F.pr.value.copy(PR.value); F.pvm.value.copy(pvp).multiply(cam.matrixWorld); pvp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); } noBlur--;
  { const u = eyeP.uniforms; u.a.value = rt.texture; u.r.value = eyeSnap-- > 0 ? 1 : 1 - Math.exp(-dt * 1.6); draw(eyeP, eyeR, false); F.eyeT.value = eyeR.texture; F.eyeK.value = main ? gfx.eye : 0; F.eyeA.value = main ? gfx.eyeMin : 1; F.eyeB.value = main ? gfx.eyeMax : 1; F.ex.value = main ? cur.exposure : 1; F.ct.value = cur.contrast; F.sat.value = cur.sat; F.vig.value = cur.vig; F.blm.value = cur.bloom; F.tint.value.set(...(main ? cur.tint : GR0.tint)); F.lift.value.set(...(main ? cur.lift : GR0.lift)).addScalar(gfx.tier ? 0 : .02); /* the lowest level has no haze: open its shadows a little */ F.b2.value = (mips[2] || mips[0]).texture; F.grn.value = ldr ? .004 : .026 * cur.grain; } F.a.value = rt.texture; F.b.value = mips[0].texture; F.hurt.value = gfx.hurt; F.fl.value = gfx.flash; F.rush.value = gfx.tier ? gfx.rush : 0; F.still.value = gfx.still; F.white.value = gfx.white; F.boot.value = gfx.boot;
  if (ldr) { draw(fin, ldr); const u = outP.uniforms; u.a.value = ldr.texture; u.o.value = hold.texture; u.mx.value = hasHold && disT > 0 ? THREE.MathUtils.smoothstep(disT / disL, 0, 1) : 0; u.p.value.set(1 / W, 1 / H); u.px.value.set(CW, CH); u.g.value = .019 * cur.grain; u.bk.value = gfx.black; u.sh.value = .3 + .35 * (1 - gfx.scale); draw(outP, null); } else { F.white.value = gfx.white; F.ex.value *= 1 - gfx.black; draw(fin, null); } gfx.calls = rd.info.render.calls;
  if (tqA) { if (tqA.open) { gl.endQuery(tq.TIME_ELAPSED_EXT); tqA.open = false; } else if (gl.getQueryParameter(tqA, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(tq.GPU_DISJOINT_EXT)) { const m = gl.getQueryParameter(tqA, gl.QUERY_RESULT) / 1e6; if (m > .1 && m < 400) gfx.gpu += (m - gfx.gpu) * (gfx.gpu ? .25 : 1); } gl.deleteQuery(tqA); tqA = null; } }
}
/* ---------- automatic quality ----------
   tune(): while the page loads. Starts at ultra, measures real pictures and goes straight to the level this computer can hold. The level is kept for the session, so the next chapter settles at once.
   pace(): while playing. Falls quickly, rises rarely, and only changes the size of the 3D picture (nobody sees that). A whole tier changes at a quiet moment: title, checkpoint. */
const LOW = touch ? 0 : 1, FLOOR = .5, GOAL = 18, keep = () => { try { sessionStorage.setItem('mind.level', JSON.stringify({ t: gfx.tier, s: +gfx.scale.toFixed(2), w: innerWidth * innerHeight })); } catch { /* private mode */ } };
export async function tune(draw) {
  const px = new Uint8Array(4), wait = () => new Promise((r) => setTimeout(r, 0)), set = (t, s) => { gfx.scale = s; if (t !== gfx.tier) setTier(t); else size(); }, ms = async (n) => { const L = []; draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let i = 0; i < n; i++) { const t = performance.now(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); L.push(performance.now() - t); await wait(); } return L.sort((a, b) => a - b)[L.length >> 1]; }; const log = gfx.tuned = [];
  if (!gfx.auto) { await ms(1); return; } let k = null; try { k = JSON.parse(sessionStorage.getItem('mind.level')); } catch { /* private mode */ } if (k && k.t >= LOW && k.t <= 3 && k.s >= FLOOR && k.s <= 1 && Math.abs(k.w / (innerWidth * innerHeight) - 1) < .2) { set(k.t, k.s); await ms(1); log.push('kept'); calm = 2; return; }
  for (let t = gfx.tier; ; t--) { set(t, 1); const a = await ms(4); log.push([t, 1, +a.toFixed(1)]); if (a <= GOAL) break; set(t, .6); const b = await ms(3); log.push([t, .6, +b.toFixed(1)]); const q = Math.max(.1, (a - b) / .64), s = Math.sqrt(Math.max(0, (GOAL - (a - q)) / q)); if (s >= [.5, .5, .75, .8][t] || t <= LOW) { set(t, Math.round(THREE.MathUtils.clamp(s, t <= LOW ? .6 : FLOOR, 1) * 20) / 20); break; } if (t > LOW + 1 && b > GOAL * 1.9) t--; } keep(); calm = 2;
}
let avg = 18, calm = 3, bad = 0, good = 0, want = 0, top = 9, upAt = -99, T = 0; const level = (t, s) => t * 10 + s;
export function pace(ms) {
  if (ms > 250 || document.hidden) return; const s = ms / 1000; T += s; avg += (ms - avg) * .05; gfx.fps = 1000 / avg; if (!gfx.auto) return; if ((calm -= s) > 0) return;
  bad = avg > 25 ? bad + s : Math.max(0, bad - s * 2); good = avg < 17.6 && (!gfx.gpu || gfx.gpu < 10.5) ? good + s : 0;
  if (bad > (avg > 34 ? .5 : 1.2)) { bad = 0; if (T - upAt < 20) top = level(gfx.tier, gfx.scale) - .01; if (gfx.scale > FLOOR + .01) { gfx.scale = Math.max(FLOOR, +(gfx.scale * Math.sqrt(THREE.MathUtils.clamp(21 / avg, .6, .92))).toFixed(2)); size(); calm = 1.6; keep(); } else if (gfx.tier > LOW) { want = -1; if (avg > 48) gfx.moment(true); calm = 4; } }
  else if (good > 7) { good = 0; want = 1; }
}
/* a good moment to change something: a cut, or (big) the title and checkpoints */
gfx.moment = (big) => { if (!gfx.auto || !rt || !want) return; if (want < 0) { if (!big) return; setTier(gfx.tier - 1); gfx.scale = .8; size(); want = 0; calm = 4; keep(); return; } const up = gfx.scale < .99 ? [gfx.tier, Math.min(1, gfx.scale + .12)] : gfx.tier < 3 && big ? [gfx.tier + 1, .8] : null; want = 0; if (!up || level(...up) >= top) return; upAt = T; gfx.scale = up[1]; if (up[0] !== gfx.tier) setTier(up[0]); else size(); calm = 3; keep(); };
