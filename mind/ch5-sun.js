/* Mind over Mars — chapter five: the mirrors. Sunlight is handed from one big mirror to the next until it burns the crystal off the
   station. One mirror is in his hand at a time: it follows the cursor, a click sets it. Crystal shields stand in some of the ways. */
import * as THREE from 'three';
import { scene, gfx } from './gfx.js';
import * as W from './world5.js';
import { burrGeo } from './ch5-kit.js';
const { sin, cos, abs, min, max, hypot, atan2, PI, exp } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), damp = THREE.MathUtils.damp, R = (a, b) => a + Math.random() * (b - a), H = W.H;
const v1 = V(), v2 = V(), v3 = V(), SUNC = [3.4, 2.5, 1.35];

export function makeSun(C) {
  const { A, F, D } = C, { G, M, me, fx, sfx, at, say, goal, tip, untip, cfg, COL, mouse } = A, S = { on: false, sel: null, stage: 0, burn: 0, hist: 0 };
  const mir = S.mir = [new W.Mirror(34, H + 10, 186, 4.8), new W.Mirror(-33, H + 17, 188, 4.8), new W.Mirror(-14, H - 13, 182, 4.8)]; mir.forEach((m, i) => { m.i = i; m.kind = 'sunm'; m.up = 0; m.lim = 0; W.out.add(m.g); });
  W.Mirror.prototype.hurt = () => {}; /* a late shot may still be on its way to a mirror */
  const node = (x, y, z, ice) => ({ kind: 'sunn', p: V(x, y, z), r: 5, ice, center(o) { return o.copy(this.p); }, hurt() {} }), nodes = [node(44, H + 17, 222, 'A'), node(-44, H - 6, 222, 'B'), node(0, H, 202, 'dock')];
  /* shields: [x, y, z, r, from stage] */
  const slabs = [[8.3, H + 4.7, 198, 4.6, 1], [-16.5, H + 8.5, 195.5, 4.2, 2], [10, H - 1.5, 184, 4.2, 2]].map(([x, y, z, r, s]) => { const o = new THREE.Mesh(burrGeo(1, 30, .9, 2), W.crystalM); o.position.set(x, y, z); o.rotation.set(R(0, 6), R(0, 6), 0); o.visible = false; o.castShadow = true; scene.add(o); return { p: V(x, y, z), r, s, o, k: 0 }; });
  const halo = nodes.map((n) => { const m = new THREE.Mesh(new THREE.TorusGeometry(5.6, .12, 6, 48), W.glowM(0xff6a3a, 2.6)); m.position.copy(n.p); m.position.z -= 7; m.visible = false; scene.add(m); return m; });
  const rays = [0, 1, 2, 3].map(() => new W.Ray(1)), dust = []; const lit = []; let src = V(), sunSeen = 0;

  /* is something in the way from a to b? returns the nearest place, or null */
  function block(a, b) { v1.copy(b).sub(a); const L = v1.length(); v1.multiplyScalar(1 / L); let best = null, bt = 1e9; for (const s of slabs) { if (s.k < .5) continue; v2.copy(s.p).sub(a); const t = v2.dot(v1); if (t < 0 || t > L) continue; const d2 = v2.lengthSq() - t * t; if (d2 < s.r * s.r) { const q = t - Math.sqrt(s.r * s.r - d2); if (q < bt) { bt = q; best = s; } } } return best ? { s: best, p: V().copy(a).addScaledVector(v1, bt) } : null; }
  const upstream = (m) => lit.slice(0, lit.indexOf(m) + 1);
  const wants = () => { const o = []; if (S.sel) { for (const m of mir) if (m.lim <= S.stage && !upstream(S.sel).includes(m)) o.push(m); const n = nodes[S.stage]; if (!n.done) o.push(n); } else for (const m of lit) o.push(m); return o; };
  S.seek = () => { const L = wants(); const t = A.seek(L, .2 + .3 * cfg.aim); return t; };
  S.click = () => {
    const t = me.lock; if (S.burn > .99 || S.win) return; if (!S.sel) { if (t) take(t); else { sfx('click', { vol: .4 }); tip('Take a lit mirror', 2); } return; }
    if (!t) { /* a lit mirror further up may be taken instead */ const u = A.seek(lit.filter((m) => m !== S.sel), .25); if (u) { take(u); return; } tip('Point at a mirror or at the red ring', 2.4); sfx('click', { vol: .4 }); return; }
    const m = S.sel; m.dest = t; S.sel = null; sfx('clang', { vol: .5, pitch: 1.5 }); sfx('lampOn', { vol: .7 }); fx.ring(m.p.x, m.p.y, m.p.z - 1, 7, [2.6, 1.9, .9], .5, A.cam); const b = block(m.p, t.p); if (b) { S.sel = m; say(['', 'Crystal in the way.', 'Blocked. Another way round.'][1 + (S.hist++ & 1)], 2); tip('That way is blocked. Send the light to another mirror.', 4, true); return; } if (t.kind === 'sunm') { if (t.dest && upstream(t).includes(t.dest)) t.dest = null; take(t, true); }
  };
  function take(m, soft) { S.sel = m; for (const q of mir) if (q !== m && q.dest === m && lit.includes(m) && lit.indexOf(q) > lit.indexOf(m)) q.dest = null; m.dest = null; if (!soft) { sfx('grab'); fx.ring(m.p.x, m.p.y, m.p.z - 1, 6, COL.CY, .4, A.cam); } }
  const NAME = [['Send the sunlight to the left wing', 'The red ring. Burn it.'], ['Burn the right wing free', 'Two mirrors. Pass it on.'], ['Open the dock', 'Three mirrors. One door.']];
  S.start = (i) => { S.on = true; S.stage = i; S.burn = 0; S.win = 0; S.sel = mir[0]; for (const m of mir) m.dest = null; lit.length = 0; lit.push(mir[0]); S.hist = 0; F.rg = { c: [0, H + 3], r: 6, z0: 136, z1: 144, cruise: 0, lat: .8, to: V(0, H + 2.5, 200), dist: 60, cam: [6.4, 1.7], look: 30, ly: .2, side: 1, fov: 58 }; F.way = null; goal(NAME[i][0]); say(NAME[i][1]); if (i === 0) tip('The mirror follows you. ' + mouse('attack') + ' on the red ring.', 9); else if (i === 1) tip(mouse('attack') + ' on a mirror: pass the light to it.', 7); D.mark = { p: () => nodes[S.stage].p, t: 'Burn it', up: 7 }; slabs.forEach((s) => { if (s.s === i) { at('crystal', s.p); } }); };
  S.done = (i) => S.win && S.win > 2.2; S.end = () => { S.on = false; S.sel = null; D.mark = null; S.keep = 1; };
  /* 0 asleep and folded, 1 there, 2 there and resting, the light is gone */
  S.show = (k) => { S.vis = k; if (k === 2 || !k) { for (const r of rays) r.off(); } }; S.wake = (k) => { S.awake = k; };
  S.clear = () => { S.on = false; S.sel = null; S.keep = 0; S.win = 0; S.awake = 0; lit.length = 0; for (const m of mir) { m.dest = null; m.lit = 0; m.want.set([-.3, .5, .2][m.i], -.5, -.9).normalize(); m.tick(0, true); } nodes.forEach((n) => { n.done = false; n.ice && (n.heat = 0); }); for (const r of rays) r.off(); for (const s of slabs) { s.k = 0; s.o.visible = false; } halo.forEach((h) => { h.visible = false; }); };
  S.film = (chain) => { /* for the films: light goes along these points without any clicks */ S.fc = chain; };
  const sunP = (o, p) => o.copy(p).addScaledVector(W.sunD, 260);

  S.tick = (dt) => {
    for (const m of mir) m.g.visible = !!S.vis; const out = W.out.visible; for (const s of slabs) { const w = S.on && s.s <= S.stage && !S.win && s.s !== undefined ? 1 : S.on && S.win && s.s <= S.stage ? (S.stage === 2 ? 0 : 1) : 0; s.k = damp(s.k, w, 2.2, dt); s.o.visible = s.k > .02 && out; s.o.scale.setScalar(max(.01, s.k * s.r * .62)); s.o.rotation.z += dt * .03; }
    if (!out || !S.vis) { for (const r of rays) r.off(); halo.forEach((h) => { h.visible = false; }); return; } for (const m of mir) { m.lit = damp(m.lit, lit.includes(m) && S.on ? 1 : 0, 4, dt); m.seam.material.color.setRGB(...(S.sel === m ? [.6, 2.6, 3.2] : [.11, .16, .19].map((x) => x * (1 + m.lit * 6)))); m.p.y = [H + 10, H + 17, H - 13][m.i] + sin(G.t * .3 + m.i * 2) * .12; }
    if (!S.on) { for (const r of rays) r.off(); halo.forEach((h) => { h.visible = false; }); for (const m of mir) m.tick(dt); return; }
    halo.forEach((h, i) => { h.visible = i === S.stage && !S.win; h.scale.setScalar(1 + sin(G.t * 3) * .05); h.rotation.z += dt * .4; });
    /* follow the light from the sun through the chain */
    const was = lit.length; lit.length = 0; lit.push(mir[0]); let from = sunP(v3, mir[0].p).clone(), i = 0, n = 0, hitN = false; rays[n++].set(from, mir[0].p, 1.5, .8, SUNC); let prev = from;
    for (let m = mir[0]; m && i < 3; i++) { let to, sn = false; if (m === S.sel) { const L = A.film ? null : me.lock; if (L && L !== m) { to = L.p; sn = L; } else if (M.armed) { F.cursorDir(v1); const t = (203 - A.camera.position.z) / max(.2, v1.z); to = v2.copy(A.camera.position).addScaledVector(v1, min(t, 160)).clone(); } else to = (m.aim || V(0, H - 20, 215)); m.aim = (m.aim || to.clone()).lerp(to, 1 - exp(-dt * 9)); to = m.aim; } else if (m.dest) { to = m.dest.p; sn = m.dest; m.aim = to.clone(); } else break; m.face2(prev, to); const b = block(m.p, to), end = b ? b.p : to, r = rays[n++]; if (!r) break; const far = sn || b ? end : V().copy(to).sub(m.p).multiplyScalar(1.6).add(m.p); r.set(m.p, far, 1.35, m === S.sel && !sn ? .55 : .85, b ? [3.2, 1.3, .5] : SUNC);
      if (b && Math.random() < dt * 26) { fx.sparks(end.x, end.y, end.z, 3, COL.OR, 5); fx.glow(end.x, end.y, end.z, 1.8, [2, .8, .3], .2); } if (b) break; const close = sn && m.aim.distanceTo(sn.p) < 2.5; if (sn && sn.kind === 'sunn' && close) { hitN = true; break; } if (sn && sn.kind === 'sunm' && close && m.dest === sn) { lit.push(sn); prev = m.p; m = sn; } else break; }
    for (; n < 4; n++) rays[n].off(); if (S.sel && !lit.includes(S.sel)) S.sel = lit[lit.length - 1]; if (lit.length > was) sfx('lampOn', { vol: .6, pitch: 1 + lit.length * .15 }); for (const m of mir) m.tick(dt);
    /* the crystal glows, cracks and goes */
    const q = nodes[S.stage]; if (S.win) { S.win += dt; W.heatIce(q.ice, max(0, W.ice[q.ice].heat - dt * .4)); return; } S.burn = clamp(S.burn + (hitN ? dt / [1.9, 2.4, 2.8][cfg.hard] : -dt * .6), 0, 1); W.heatIce(q.ice, S.burn * 1.1); A.loop('beam', hitN ? .5 : 0); if (hitN) { if (Math.random() < dt * 30) { v1.copy(q.p).add(v2.set(R(-6, 6), R(-7, 7), -1)); fx.glow(v1.x, v1.y, v1.z, R(1, 3), [2.6, 1.2, .4], .3); } G.shake = max(G.shake, S.burn * .22); }
    if (S.burn >= 1) { S.win = .01; S.sel = null; q.done = true; W.setIce(q.ice, 0); W.ice[q.ice].heat = 1.2; for (let k = 0; k < 7; k++) A.after(k * .12, () => { v1.copy(q.p).add(v2.set(R(-9, 9) * (q.ice === 'dock' ? .5 : 1), R(-9, 9) * (q.ice === 'dock' ? .5 : 1), -2)); C.X.burst(v1, 1.8, COL.OR, 12); }); sfx('shatter'); at('explodeBig', q.p); gfx.flash = .2; G.shake = 1; G.slowT = .5; say(['Left wing is free.', 'Right wing too. Good mirrors.', 'Knock knock.'][S.stage], 2.2); D.mark = null; untip(); }
  };
  S.clear(); return S;
}
