/* Mind over Mars — chapter four: the fuel racks. Glass pipes on turning plates; the mind turns them with single clicks and the
   liquid runs on through whatever is joined. Black crystals keep growing over the plates and hold them until they are burned off. */
import * as THREE from 'three';
import { scene, gfx, U, lamps } from './gfx.js';
import * as W from './world4.js';
const { sin, cos, abs, min, max, PI } = Math, H = PI / 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), R = (a, b) => a + Math.random() * (b - a), v1 = V(), v2 = V();
const S = 1.02, Y0 = 1.35, CYAN = [.25, 2.1, 3], AMBER = [3.2, 1.35, .25];
/* sides of a plate as the player sees it: 0 up, 1 right, 2 down, 3 left */
const DC = [0, 1, 0, -1], DR = [-1, 0, 1, 0], JOIN = { I: [0, 2], L: [0, 1] };
const RACKS = [
  { x: 11, n: 4, m: 3, name: 'LIQUID OXYGEN', s: [{ c: CYAN, from: 0, way: [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2]] }] },
  { x: -11, n: 5, m: 4, name: 'FUEL AND OXYGEN', s: [{ c: CYAN, from: 0, way: [[0, 0], [1, 0], [2, 0], [2, 1], [3, 1], [3, 0], [4, 0]] }, { c: AMBER, from: 3, way: [[0, 3], [1, 3], [1, 2], [2, 2], [3, 2], [3, 3], [4, 3]] }] },
];
const liquid = (c) => new THREE.ShaderMaterial({ uniforms: { k: { value: 0 }, f: { value: 0 }, c: { value: new THREE.Vector3(...c) }, uT: U.t }, vertexShader: 'varying vec2 u;varying vec3 n,e;void main(){u=uv;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 u;varying vec3 n,e;uniform float k,f,uT;uniform vec3 c;void main(){float s=mix(u.x,1.-u.x,f);if(s>k)discard;float h=max(dot(normalize(n),normalize(e)),0.);float w=.72+.28*sin((s*3.-uT*2.2)*6.28)*sin(u.y*6.28+uT*2.);gl_FragColor=vec4(c*(.3+.75*h)*w+c*smoothstep(.1,0.,k-s)*1.2*step(k,.999),1.);}' });
const glass = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec3 n,e;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,e;void main(){float h=abs(dot(normalize(n),normalize(e)));float r=pow(1.-h,2.5);float s=pow(max(dot(reflect(-normalize(e),normalize(n)),normalize(vec3(.3,.8,.5))),0.),24.);gl_FragColor=vec4(vec3(.5,.62,.75)*r+s*1.6,.16+r*.6);}' });
class Bend extends THREE.Curve { getPoint(t, o = V()) { const a = -H * t; return o.set(-S / 2 + cos(a) * S / 2, S / 2 + sin(a) * S / 2, 0); } }
class Line extends THREE.Curve { getPoint(t, o = V()) { return o.set(0, S / 2 - S * t, 0); } }

export function makeFuel(A) {
  const { G, me, M, fx, sfx, say, tip, goal, cfg, camera, COL } = A, F = { rack: null, racks: [], busy: false, hint: 0 };
  const geo = { I: [new THREE.TubeGeometry(new Line(), 2, .115, 12), new THREE.TubeGeometry(new Line(), 2, .165, 14)], L: [new THREE.TubeGeometry(new Bend(), 12, .115, 12), new THREE.TubeGeometry(new Bend(), 12, .165, 14)] };
  const plate = new THREE.BoxGeometry(S * .93, S * .93, .1), pm = W.lit(new THREE.MeshStandardMaterial({ color: 0x3c424c, roughness: .5, metalness: .6, envMapIntensity: .9 }), { key: 'pl' }), fr = new THREE.TorusGeometry(.19, .035, 8, 20), fm = W.lit(new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: .35, metalness: .9 }), { key: 'fm' });
  const hv = new THREE.Mesh(new THREE.RingGeometry(S * .62, S * .69, 4, 1, PI / 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 2.4, 3), side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false })); hv.visible = false; scene.add(hv);

  for (const D of RACKS) {
    const K = { ...D, tiles: [], g: new THREE.Group(), won: false, lamp: null }; K.g.position.set(D.x, 0, 160); scene.add(K.g); F.racks.push(K); const w = D.n * S, h = D.m * S, B = W.builder(0), cy = Y0 + h / 2 - S / 2;
    B.box('steel', 0, cy, .22, w + .5, h + .5, .2, [.2, .21, .24]); for (const s of [-1, 1]) { B.box('steel', s * (w / 2 + .32), cy / 2 + h / 4 + .35, .2, .3, cy + h / 2 + .7, .5, [.62, .64, .68]); B.box('conc', s * (w / 2 + .32), .15, .2, .8, .3, 1.2); } B.box('steel', 0, cy + h / 2 + .42, .15, w + 1, .36, .6, [.62, .64, .68]); B.box('haz', 0, cy + h / 2 + .42, -.16, w + .7, .22, .03); B.box('steel', 0, cy + h / 2 + 1.15, -.5, w * .8, .1, .5, [.2, .21, .24]); B.glow(0, cy + h / 2 + 1.09, -.5, w * .74, .03, .3, 0xfff0d8); for (const s of [-1, 1]) B.box('steel', s * w * .3, cy + h / 2 + .86, -.2, .08, .66, .7, [.3, .3, .34]);
    D.s.forEach((q) => { const y = Y0 + (D.m - 1 - q.from) * S, last = q.way[q.way.length - 1], y2 = Y0 + (D.m - 1 - last[1]) * S; B.tube('frost', w / 2 + .9, y, 0, .2, 1.1, [1.25, 1.25, 1.25], { rz: H, n: 14 }); B.ball('frost', w / 2 + 1.45, y, 0, .22, [1.25, 1.25, 1.25], { n: 14, m: 10 }); B.tube('frost', w / 2 + 1.45, y / 2, 0, .2, y, [1.25, 1.25, 1.25], { n: 14 }); B.tube('frost', -w / 2 - .9, y2, 0, .2, 1.1, [1.25, 1.25, 1.25], { rz: H, n: 14 }); B.ball('frost', -w / 2 - 1.45, y2, 0, .22, [1.25, 1.25, 1.25], { n: 14, m: 10 }); B.tube('frost', -w / 2 - 1.45, y2, 2.2, .2, 4.4, [1.25, 1.25, 1.25], { rx: H, n: 14 });
      for (const [X, Y] of [[w / 2 + .62, y], [-w / 2 - .62, y2]]) B.tube('steel', X, Y, 0, .28, .16, [.62, .64, .68], { rz: H, n: 16 }); q.in = V(D.x + w / 2 + .1, y, 159.95); q.out = V(D.x - w / 2 - .1, y2, 159.95); });
    B.end(K.g); for (let i = -2; i <= 2; i++) W.blocks.push({ x: D.x + i * (w + 2.4) / 5, z: 160.2, r: .75 }); W.camSolids.push({ box: [D.x - w / 2 - .6, D.x + w / 2 + .6, 0, cy + h / 2 + .7, 159.8, 160.5] });
    /* a label over the rack */
    { const c = document.createElement('canvas'); c.width = 512; c.height = 48; const x = c.getContext('2d'); x.fillStyle = '#e8eef4'; x.font = '800 34px Segoe UI,Arial'; x.textAlign = 'center'; x.fillText(D.name, 256, 36); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const l = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .24), new THREE.MeshBasicMaterial({ map: t, transparent: true })); l.rotation.y = PI; l.position.set(0, cy + h / 2 + .13, -.105); K.g.add(l); }
    for (let r = 0; r < D.m; r++) for (let c = 0; c < D.n; c++) {
      const t = { c, r, type: 'I', rot: 0, ang: 0, good: null, s: -1, ice: 0, K }; for (const q of D.s) { const i = q.way.findIndex((a) => a[0] === c && a[1] === r); if (i < 0) continue; const a = q.way[i - 1] || [c - 1, r], b = q.way[i + 1] || [c + 1, r], e = DC.findIndex((_, k) => c + DC[k] === a[0] && r + DR[k] === a[1]), f = DC.findIndex((_, k) => c + DC[k] === b[0] && r + DR[k] === b[1]); t.type = (e + 2) % 4 === f ? 'I' : 'L'; t.good = [0, 1, 2, 3].filter((k) => { const j = JOIN[t.type].map((z) => (z + k) % 4); return j.includes(e) && j.includes(f); }); } if (!t.good) t.type = (c * 7 + r * 5) % 3 ? 'L' : 'I';
      const g = t.g = new THREE.Group(); g.position.set(((D.n - 1) / 2 - c) * S, Y0 + (D.m - 1 - r) * S, 0); const p = new THREE.Mesh(plate, pm); p.position.z = .1; p.receiveShadow = true; t.liq = liquid(CYAN); const a = new THREE.Mesh(geo[t.type][0], t.liq), b = new THREE.Mesh(geo[t.type][1], glass); b.renderOrder = 3; g.add(p, a, b); for (const d of JOIN[t.type]) { const f = new THREE.Mesh(fr, fm); f.position.set(-DC[d] * S * .46, -DR[d] * S * .46, 0); f.rotation.y = d % 2 ? H : 0; if (d % 2 === 0) f.rotation.x = H; g.add(f); } K.g.add(g);
      const x = t.x = new THREE.Group(); for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(W.shard(), W.crystalM); m.rotation.set(-H + R(-.5, .5), R(-.3, .3), R(0, 6)); m.position.set(R(-.2, .2), R(-.2, .2), -.05); m.scale.setScalar(R(.7, 1)); x.add(m); } x.position.copy(g.position); x.visible = false; K.g.add(x); K.tiles.push(t);
    }
    K.lamp = { x: D.x, y: cy + h / 2 + 1, z: 156.4, c: 0xfff0d8, i: 34, r: 14, always: true }; lamps.push(K.lamp);
  }
  const at = (K, c, r) => c < 0 || r < 0 || c >= K.n || r >= K.m ? null : K.tiles[r * K.n + c], pos = (t, o) => o.copy(t.g.position).add(t.K.g.position), joins = (t) => JOIN[t.type].map((z) => (z + t.rot) % 4);

  F.reset = (won) => { F.close(); F.racks.forEach((K, i) => { K.won = i < won; K.tiles.forEach((t, j) => { t.rot = K.won && t.good ? t.good[0] : (j * 3 + i * 2 + 1) % 4; if (!K.won && t.good?.includes(t.rot) && j % 4) t.rot = (t.rot + 1) % 4; t.ang = t.rot; t.ice = t.hp = 0; t.x.visible = false; t.s = -1; t.liq.uniforms.k.value = 0; }); K.s.forEach((s) => { s.p = []; s.cell = null; s.done = K.won; s.wait = 0; s.spill = 0; }); if (K.won) K.s.forEach((s, n) => s.way.forEach(([c, r], k) => { const t = at(K, c, r), prev = s.way[k - 1] || [c - 1, r]; fill(t, n, DC.findIndex((_, z) => c + DC[z] === prev[0] && r + DR[z] === prev[1]), 1); })); }); };
  function fill(t, s, from, k) { t.s = s; t.liq.uniforms.c.value.set(...t.K.s[s].c); t.from = from; const j = joins(t); t.liq.uniforms.f.value = j[0] === from ? 0 : 1; t.liq.uniforms.k.value = k; }
  const drain = (t) => { const s = t.K.s[t.s]; if (!s) return; const i = s.p.indexOf(t); if (i < 0) return; for (const q of s.p.splice(i)) { q.s = -1; q.liq.uniforms.k.value = 0; } s.wait = 0; };

  F.open = (i) => { const K = F.rack = F.racks[i]; F.next = [7, 6, 5][cfg.hard]; F.hint = 0; F.told = 0; K.s.forEach((s) => { s.wait = .8; }); A.Q.mode = 'fuel'; A.Q.mk(); me.bot.play('force', true); sfx('boot'); gfx.white = .5; A.snap(); };
  F.close = () => { if (A.Q?.mode === 'fuel') { A.Q.mode = null; me.bot.stop(); gfx.white = .4; A.snap(); A.regain(); } hv.visible = false; F.rack = null; F.over = null; };
  F.view = (cs, cl) => { const K = F.rack, h = K.m * S, cy = Y0 + h / 2 - S / 2, asp = innerWidth / innerHeight, d = max((h + 2.1) / 2, (K.n * S + 3) / 2 / asp) / Math.tan(23 * PI / 180); cs.set(K.x + M.x * -.35, cy + .35 + M.y * .25, 160 - d - .3); cl.set(K.x, cy + .1, 160); return 46; };
  const ray = new THREE.Raycaster(), pl = new THREE.Plane(V(0, 0, -1), 159.9);
  const under = () => { const K = F.rack; if (!K) return null; ray.setFromCamera(v1.set(M.x, M.y, 0), camera); if (!ray.ray.intersectPlane(pl, v2)) return null; const c = Math.round((K.n - 1) / 2 - (v2.x - K.x) / S), r = K.m - 1 - Math.round((v2.y - Y0) / S); return at(K, c, r); };
  const turn = (t, n = 1) => { drain(t); t.rot = (t.rot + n) % 4; sfx('lampOn', { vol: .35, pitch: 1.6 }); sfx('click'); pos(t, v1); fx.sparks(v1.x, v1.y, v1.z - .2, 5, COL.OR, 3); };
  F.input = (k) => {
    const K = F.rack; if (!K || K.won) return; if (k === 'attack') { const t = under(); if (!t) return; if (t.ice) { t.hp--; pos(t, v1); v1.z -= .35; fx.hit(v1, COL.CY, .7); fx.beam(me.bot.b.handL.getWorldPosition(v2), v1, COL.CY, .03, .14); sfx('shotHit', { vol: .6 }); t.hitT = 1; if (t.hp <= 0) { t.ice = 0; t.x.visible = false; A.shatter(v1, 5, .7); } return; } turn(t); return; }
    if (k === 'dash') { if (F.hint > 0) { tip('Give it a moment', 1.5); return; } /* the next plate on the right way turns by itself */ for (const s of K.s) { if (s.done) continue; for (const [c, r] of s.way) { const t = at(K, c, r); if (t.ice) { t.ice = 0; t.x.visible = false; A.shatter(pos(t, v1), 4, .6); } if (!t.good.includes(t.rot)) { let n = 1; while (!t.good.includes((t.rot + n) % 4)) n++; turn(t, n); pos(t, v1); fx.glow(v1.x, v1.y, v1.z - .3, 1.3, COL.CY, .4); sfx('node', { pitch: 1.3 }); F.hint = [3, 8, 14][cfg.hard]; return; } } } return; }
    F.leave?.();
  };
  F.warm = () => F.racks.map((K) => K.g);
  F.tick = (dt) => {
    for (const K of F.racks) for (const t of K.tiles) { let d = t.rot - t.ang; d = ((d % 4) + 4) % 4; if (d > 3.5) d -= 4; t.ang += d * min(1, dt * 14); t.g.rotation.z = t.ang * H; if (t.ice) { t.ice = min(1, t.ice + dt * 1.6); t.hitT = max(0, (t.hitT || 0) - dt * 5); t.x.scale.setScalar(t.ice * (1 - t.hitT * .15)); } }
    const K = F.rack; if (!K) return; F.hint = max(0, F.hint - dt); const o = F.over = under(); hv.visible = !!o && !K.won && !A.film; if (o) { pos(o, hv.position); hv.position.z -= .22; hv.rotation.y = PI; hv.material.color.setRGB(...(o.ice ? [3.4, .6, .3] : [.5, 2.4, 3])); }
    if (K.won) return; /* crystals grow back over plates that matter */
    if ((F.next -= dt) <= 0) { F.next = [12, 8, 5.5][cfg.hard]; const L = K.tiles.filter((t) => !t.ice && t.s < 0 && t.good), n = K.tiles.filter((t) => t.ice).length; if (L.length && n < 1 + cfg.hard) { const t = L[Math.random() * L.length | 0]; t.ice = .01; t.hp = 1 + cfg.hard; t.x.visible = true; sfx('crystal', { vol: .6 }); pos(t, v1); fx.sparks(v1.x, v1.y, v1.z - .2, 10, COL.RD, 4); if (!F.told) { F.told = 1; tip('Crystal holds that plate. Click it away.', 5, true); } } }
    let all = true; for (const s of K.s) { if (s.done) continue; all = false; const n = K.s.indexOf(s); let t = s.p[s.p.length - 1]; const full = !t || t.liq.uniforms.k.value >= 1;
      if (t && !full) { t.liq.uniforms.k.value = min(1, t.liq.uniforms.k.value + dt * [1.05, 1, .95][cfg.hard]); if (t.liq.uniforms.k.value >= 1) sfx('node', { vol: .5, pitch: .8 + s.p.length * .09 }); continue; }
      if (s.wait > 0 && (s.wait -= dt) > 0) continue; let c, r, from; if (!t) { [c, r] = [0, s.from]; from = 3; } else { const ex = joins(t).find((z) => z !== t.from); c = t.c + DC[ex]; r = t.r + DR[ex]; from = (ex + 2) % 4; if (t.c === K.n - 1 && ex === 1 && r === s.way[s.way.length - 1][1]) { s.done = true; sfx('upgrade', { vol: .6 }); pos(t, v1); fx.glow(v1.x - .6, v1.y, v1.z - .2, 2, s.c, .6); continue; } }
      const q = at(K, c, r); if (q && !q.ice && q.s < 0 && joins(q).includes(from)) { fill(q, n, from, .001); s.p.push(q); s.spill = 0; continue; }
      /* an open end: it sprays and waits */ s.spill += dt; if ((s.fx = (s.fx || 0) - dt) <= 0) { s.fx = .07; if (t) { pos(t, v1); const ex = joins(t).find((z) => z !== t.from); v1.x -= DC[ex] * S * .5; v1.y -= DR[ex] * S * .5; } else v1.copy(s.in); fx.puff(v1.x, v1.y, v1.z - .15, 1, .22, n ? [.5, .32, .14] : [.34, .46, .54], .35, .9); fx.sparks(v1.x, v1.y, v1.z - .15, 1, s.c, 2.4); } if (s.spill > .1 && !s.hiss) { s.hiss = 2.2; sfx('steam', { vol: .3, pitch: 1.3 }); } s.hiss = max(0, (s.hiss || 0) - dt); }
    if (all) { K.won = true; hv.visible = false; for (const t of K.tiles) if (t.ice) { t.ice = 0; t.x.visible = false; A.shatter(pos(t, v1), 3, .6); } F.done?.(F.racks.indexOf(K)); }
  };
  F.labels = () => ({ attack: F.over?.ice ? 'Burn off' : 'Turn', dash: 'Think', force: 'Go back' });
  /* used by the tests: the plate the player should click next */
  F.todo = () => { const K = F.rack; if (!K) return null; const i = K.tiles.find((t) => t.ice); if (i) return pos(i, V()); for (const s of K.s) for (const [c, r] of s.way) { const t = at(K, c, r); if (!t.good.includes(t.rot)) return pos(t, V()); } return null; };
  return F;
}
