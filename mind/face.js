/* Zach's face as a hologram on the front screen of the helmet: the head of his game character is drawn into a small picture, the dark visor glass shows it */
import * as THREE from 'three';
import { kit, get, U, gfx } from './gfx.js';
const v = new THREE.Vector3();
/* everything of the character that belongs to the head, in one upright space */
function headOf(zach) {
  const G = new THREE.Group(), B = new THREE.Box3(); let inv = null, headB = null;
  zach.traverse((o) => { if (!o.isSkinnedMesh) return; const bones = o.skeleton.bones, hi = bones.findIndex((b) => b.name === 'Head'); if (hi < 0) return; const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = g.attributes.position, n = pos.count, own = new Uint8Array(n);
    for (let i = 0; i < n; i++) { let w = 0; for (let k = 0; k < 4; k++) if (/^(Head|neck)/.test(bones[si.getComponent(i, k)]?.name || '')) w += sw.getComponent(i, k); own[i] = w > .55 ? 1 : 0; }
    const mats = Array.isArray(o.material) ? o.material : [o.material], ix = g.index.array, gr = g.groups.length ? g.groups : [{ start: 0, count: ix.length, materialIndex: 0 }], L = []; for (const r of gr) { if (r.materialIndex) continue; for (let t = r.start; t < r.start + r.count; t += 3) if (own[ix[t]] && own[ix[t + 1]] && own[ix[t + 2]]) L.push(ix[t], ix[t + 1], ix[t + 2]); }
    if (!L.length) return; const q = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'tangent']) if (g.attributes[k]) q.setAttribute(k, g.attributes[k]); q.setIndex(L); const src = mats[0], m = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, color: src.color, roughness: .6, metalness: 0, envMapIntensity: 0 });
    const h = new THREE.Mesh(q, m); h.applyMatrix4(o.bindMatrix); G.add(h); if (/Superhero/.test(src.name)) { for (const i of L) if (own[i]) { v.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix); if (bones[si.getX(i)]?.name === 'Head') B.expandByPoint(v); } inv = o.skeleton.boneInverses[hi].clone().invert(); headB = bones[hi]; } });
  /* hair, beard and cap hang on the head bone */
  if (headB) { headB.updateMatrixWorld(true); const w = headB.matrixWorld.clone().invert(); headB.traverse((o) => { if (!o.isMesh) return; const c = new THREE.Mesh(o.geometry, o.material); c.applyMatrix4(inv.clone().multiply(w.clone().multiply(o.matrixWorld))); G.add(c); }); }
  return { G, B };
}
/* cuts the visor out of the robot's own mesh and turns it into the screen */
export function addFace(bot, zach) {
  const g = kit[bot.kind], js = g.userData.joints, id = js.findIndex((j) => j[0] === 'visor'); if (id < 0) return null; const si = g.attributes.skinIndex, ix = g.index.array, L = []; for (let t = 0; t < ix.length; t += 3) if (si.getX(ix[t]) === id) L.push(ix[t], ix[t + 1], ix[t + 2]);
  const q = new THREE.BufferGeometry(); q.setAttribute('position', g.attributes.position); q.setAttribute('normal', g.attributes.normal); q.setIndex(L); const box = new THREE.Box3(); for (const i of L) box.expandByPoint(v.fromBufferAttribute(g.attributes.position, i));
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), R = new THREE.WebGLRenderTarget(320, 384, { type: THREE.HalfFloatType }), F = new THREE.Scene(), cam = new THREE.PerspectiveCamera(17, 320 / 384, .1, 9); let wrap = null;
  if (zach) { const { G, B } = headOf(zach), b = B.getCenter(new THREE.Vector3()), h = B.getSize(new THREE.Vector3()); wrap = new THREE.Group(); G.position.copy(b).negate(); wrap.add(G); wrap.scale.setScalar(1 / h.y); F.add(wrap); cam.position.set(0, .06, 3.75); cam.lookAt(0, .03, 0); const a = new THREE.DirectionalLight(0xffffff, 3.4), e = new THREE.DirectionalLight(0xffffff, 2.2), t = new THREE.DirectionalLight(0xffffff, 1.3); a.position.set(-2, 1.2, 3); e.position.set(3, .8, -1.2); t.position.set(1, -1.5, 3); F.add(a, e, t, new THREE.AmbientLight(0xffffff, .55)); }
  const u = { uF: { value: R.texture }, uT: U.t, uK: { value: 1 }, uTalk: { value: 0 }, uC: { value: new THREE.Vector4(c.x, c.y, box.max.z - .014, s.y) } };
  const m = new THREE.MeshPhysicalMaterial({ color: 0x010305, roughness: .07, metalness: 0, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.6 }); m.onBeforeCompile = (S) => { Object.assign(S.uniforms, u); S.vertexShader = 'varying vec3 hP,hE;\n' + S.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nhP=position;hE=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-position;');
    S.fragmentShader = `varying vec3 hP,hE;uniform sampler2D uF;uniform float uT,uK,uTalk;uniform vec4 uC;float hh(float x){return fract(sin(x*91.7)*4373.5);}\n` + S.fragmentShader.replace('#include <emissivemap_fragment>', `{ vec3 e=normalize(hE); float dz=(hP.z-uC.z)/max(e.z,.25); vec2 p=hP.xy-e.xy*dz; vec2 q=(p-uC.xy)/uC.w; float row=floor(q.y*46.),gl=step(.965,hh(floor(uT*9.)))*(hh(row+floor(uT*20.))-.5)*.14; q.x+=gl;
      vec2 uv=q*vec2(1.2,1.)*.92+vec2(.5,.5); vec4 f=texture2D(uF,uv),f2=texture2D(uF,uv+vec2(.006,0.)); f*=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.); float l=dot(f.rgb,vec3(.35,.5,.15)); l=pow(clamp(l*1.15,0.,1.6),1.15); float edge=clamp(abs(f.a-f2.a)*1.4,0.,1.);
      float scan=.72+.28*sin(p.y*2600.-uT*9.); float sweep=exp(-pow((fract(uT*.23)*1.6-.3-(q.y+.5))*14.,2.)); vec3 c=mix(vec3(.01,.16,.30),vec3(.50,1.25,1.55),clamp(l,0.,1.))*(.10+1.75*l)+f.rgb*.22; c=c*f.a*scan+vec3(.1,.8,1.1)*edge*.5; c*=1.+.35*uTalk*(.5+.5*sin(uT*31.)*sin(uT*17.))+.5*sweep;
      vec2 gr=abs(fract(q*13.)-.5); float grid=smoothstep(.47,.5,max(gr.x,gr.y)); c+=vec3(.006,.05,.075)*(1.-f.a)*(1.+2.*grid)*(.7+.3*scan); c+=vec3(.05,.5,.7)*pow(1.-clamp(e.z,0.,1.),2.5)*.5; totalEmissiveRadiance+=c*uK*(.96+.04*sin(uT*47.)); }`); };
  const glass = new THREE.Mesh(q, m); glass.position.copy(bot.restHead).negate(); bot.b.head.add(glass); bot.show('visor', 0); let n = 0; bot.face = { glass, u, talk(k) { u.uTalk.value += (k - u.uTalk.value) * .2; },
    /* the face looks around a little on its own. A new picture every third frame is enough */
    tick(k) { u.uK.value = k; if (!wrap || k < .02 || n++ % 3) return; const t = U.t.value; wrap.rotation.set(Math.sin(t * .8) * .03, Math.sin(t * .47) * .1 + Math.sin(t * 1.1) * .03, Math.sin(t * .6) * .02); const rd = get.rd, was = rd.getRenderTarget(), ac = rd.getClearAlpha(), sh = rd.shadowMap.autoUpdate; rd.shadowMap.autoUpdate = false; rd.setClearAlpha(0); rd.setRenderTarget(R); rd.render(F, cam); rd.setRenderTarget(was); rd.setClearAlpha(ac); rd.shadowMap.autoUpdate = sh; } };
  return bot.face;
}
