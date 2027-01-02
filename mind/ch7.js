/* Mind over Mars — chapter seven, "Mind over Mars": the red desert, the storm, the black citadel, the quiet room, the Stillness.
   This file is the way through the chapter; each part has its own file. */
import * as THREE from 'three'; import { chair } from './zach.js';
import { gfx, touch, light } from './gfx.js';
import * as W from './world7.js';
import { atRoom, roomReset, R as RoomR } from './world7-room.js';
import { makeJets } from './ch7-jets.js';
import { mk5, mk4, makeSigns, makeWisp } from './ch7-kit.js';
import { makeStorm, boltTick } from './ch7-storm.js';
import { makeClimb } from './ch7-climb.js';
import { makeRoom } from './ch7-room.js';
import { makeBoss } from './ch7-boss.js';
import { makeFilms } from './ch7-film.js';
const { sin, cos, abs, min, max, hypot, atan2, PI } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), damp = THREE.MathUtils.damp, R = (a, b) => a + Math.random() * (b - a), $ = (s) => document.querySelector(s);
const v1 = V(), v2 = V(), P = W.P;
export const info = { n: 7, name: 'seven', title: 'Mind over Mars' };

export function makeStory(A) {
  const m0 = A.mouse; A.mouse = (k) => touch && k === 'dash' ? cm ? 'MIDDLE BUTTON' : 'JET JUMP' : touch && k === 'force' ? cm ? 'RIGHT BUTTON' : 'MIND' : m0(k);
  const { G, me, M, fx, sfx, say, hush, goal, tip, untip, card, after, play, cfg, camera, cam, camL, COL, mouse, wave, alive, hurtMe } = A;
  const st = document.createElement('style'); st.textContent = 'body.still7 #acts{opacity:0!important;pointer-events:none!important}body.calm7 #acts,body.calm7 #hp,body.calm7 #ret,body.calm7 #lock{opacity:0!important;pointer-events:none!important}'; document.head.append(st); let cm = null;
  const Q = { targets: [], free: true, mode: null, dot: null, picking: false, hidden: false, test: { F: {} } }; A.Q = Q; Q.has = () => false; Q.wall = () => 0;
  const J = makeJets(A), signs = makeSigns(), wisp = makeWisp(); let cp = 0, step = -1, cur = null, pin = null, mk = null, wp = V(), low = 0, wallTo = 900, fw = { g: '', i: 0 }, X4 = null, X5 = null, suit = 4;
  for (const k in P) P[k].name = k;
  /* damage inside a mode of its own: the engine keeps its hands off there, so it is asked for a moment */
  const hit = (d, p) => { const m = Q.mode; Q.mode = null; hurtMe(d, p); Q.mode = m; if (me.dead && cm) { me.walk = 0; untip(); } };
  const C = { A, Q, J, signs, wisp, hit, test: {}, smile: (k) => smile(k), fit() { gfx.key = null; W.noPrints(); W.photo(me.p.x, me.p.y + (W.here === 'home' ? 1.5 : 5), me.p.z - (W.here === 'home' ? .4 : 0), [me.bot.root, A.zach].filter(Boolean)); } };
  const S = makeStorm(C), K = makeClimb(C), H = makeRoom(C), B = makeBoss(C); Object.defineProperties(C, Object.getOwnPropertyDescriptors({ S, K, H, B, pin: (p) => { pin = p; }, get X5() { return X5; }, get X4() { return X4; }, suit: (n) => wear(n), get step() { return step; } }));
  const F = makeFilms(C);

  /* ---------- stones that can be lifted ---------- */
  const STONES = [[-5, 34], [6, 40], [-8.5, 46], [7.5, 84], [-6, 90], [3, 97], [-9, 101], [8, 132], [-7, 137], [4.6, 2995.4, 5], [-4.4, 2993.6, 5], [1.5, 2992.6, 5], [5.8, 3000, 5], [-9, 3094, 64], [9.5, 3096, 64], [-7, 3107, 64], [8, 3108, 64]].map(([x, z, y]) => [x, z, y ?? W.dune(x, z)]); for (const [x, z, y] of STONES) { const p = new W.Prop('mstone', x, z, { y }); p.p.y = y; }
  const stones = () => { for (const q of W.props) if (q.state === 'rest' && !q.fix7) { q.fix7 = 1; const s = STONES.find((c) => abs(c[0] - q.p.x) < .01 && abs(c[1] - q.p.z) < .01); if (s) q.p.y = s[2]; q.u.uLit.value = 1; } };

  /* ---------- what he wears ---------- */
  function wear(n) { suit = n; if (!X4) { X4 = mk4(me.bot); X5 = mk5(me.bot); } const a = n === 4; J.wear(true); for (const k of ['mkchest', 'mkforeL', 'mkforeR']) me.bot.show(k, a); for (const k of ['shoulders', 'back', 'shins']) X4.show(k, a && k !== 'back'); X5.wear(n === 5); J.gear.pack.visible = a; J.gear.lL.visible = J.gear.lR.visible = a; X5.want = 0; }

  /* ---------- his chair, only in this chapter: dark frame, black tyres, a thin cyan line; nothing pink ---------- */
  C.chair = () => A.zach && chair(A.zach);

  /* ---------- the smile: the corners of his mouth ---------- */
  let sm = null; function smile(k) { const z = A.zach; if (!z) return; if (!sm) { sm = []; z.updateMatrixWorld(true); z.traverse((o) => { if (!o.isMesh || o.geometry.type === 'PlaneGeometry') return; const at = o.geometry.attributes.position; if (!at || !o.isSkinnedMesh) return; const L = [], head = o.skeleton.bones.findIndex((b) => b.name === 'Head'); if (head < 0) return; const si = o.geometry.attributes.skinIndex; for (let i = 0; i < at.count; i++) { let h = false; for (let j = 0; j < 4; j++) if (si.getComponent(i, j) === head) h = true; if (!h) continue; v1.fromBufferAttribute(at, i).applyMatrix4(o.bindMatrix); L.push([i, v1.x, v1.y, v1.z]); } if (L.length > 200) { let y0 = 1e9, y1 = -1e9, z1 = -1e9; for (const q of L) { y0 = min(y0, q[2]); y1 = max(y1, q[2]); z1 = max(z1, q[3]); } sm.push({ o, at, L, y0, h: y1 - y0, z1, base: Float32Array.from(at.array), was: -1 }); } }); } for (const q of sm) { if (abs(q.was - k) < .004) continue; q.was = k; for (const [i, x, y, z] of q.L) { const c = C.SM, u = abs(x) / q.h, w = (y - q.y0) / q.h, e = Math.exp(-((u - c.x) ** 2) / c.rx - ((w - c.y) ** 2) / c.ry) * (z > q.z1 - q.h * .42 ? 1 : 0), ch = Math.exp(-((u - c.cx) ** 2) / c.crx - ((w - c.cy) ** 2) / c.cry) * (z > q.z1 - q.h * .5 ? 1 : 0), j = i * 3; q.at.array[j] = q.base[j] + Math.sign(x) * q.h * k * (e * c.out + ch * .006); q.at.array[j + 1] = q.base[j + 1] + q.h * k * (e * c.up + ch * .014); q.at.array[j + 2] = q.base[j + 2] + q.h * k * ch * .012; } q.at.needsUpdate = true; } }
  C.SM = { x: .13, y: .27, rx: .006, ry: .004, up: .075, out: .036, cx: .2, cy: .42, crx: .012, cry: .015 };

  /* ---------- everything as it must be at a checkpoint ---------- */
  const AIRS = ['golden', 'storm', 'blind', 'canyon', 'murk', 'murk', 'dusk', 'dusk', 'room', 'fury', 'frozen', 'fury', 'silence'], MUSIC = ['street', 'signal', 'signal', 'road', 'space', 'space', 'space', 'street', 'garage', 'boss', 'off', 'boss', 'off'];
  function state(i) {
    drop(); pin = null; mk = null; NV.t = -1; NV.k = 0; W.frost.k = 0; gfx.key = null; gfx.black = 0; F.reset(); signs.clear(); wisp.hide(); B.clear(); B.twinOff(); atRoom(false); G.zv = false; A.key(false); me.bot.root.visible = true; Q.hidden = false; for (const k of ['rumble', 'wind', 'jets', 'beam']) A.loop(k, 0); W.noPrints(); W.earthK.value = 0; W.crystalM.userData.u.uLight.value = W.crystalM.userData.u.uBurn.value = 0; W.beam.k = 1; W.beam.u.c.value.set(2.4, .30, .10); for (const k of ['front', 'back']) W.towers[k].userData.grow(1); Q.targets.length = 0;
    W.go(i < 3 ? 'dunes' : i === 3 ? 'canyon' : i === 8 ? 'home' : 'cit'); W.air(AIRS[i]); W.mode.air = null; W.half(i < 3 ? 13 : 26); W.pace(4.6); wear(i >= 8 ? 5 : 4); NV.on = i >= 8; J.next = null; J.pad = J.home = null; J.fell = 0; W.P.b3.on = i >= 6;
    K.reset({ gate: i < 5, top: i < 7, eye: i < 6 }); wallTo = W.wall.o.position.z = i === 0 ? 900 : 2000; W.wall.o.visible = i === 0; W.far.visible = i === 0; ground(i); gfx.shY = me.p.y; low = 0;
  }
  function ground(i) { const L = W.lim; Object.assign(L, i === 0 ? { x0: -13, x1: 13, z0: -12, z1: 156 } : i === 1 ? { x0: -17, x1: 17, z0: 140, z1: 330 } : i === 2 ? { x0: -34, x1: 34, z0: 296, z1: 446 } : { x0: -40, x1: 40, z0: 900, z1: 3200 }); J.lim = i === 0 ? [-12, 12, -11, 155] : null; }

  /* ---------- the last ability: one move. Everything stands still, one thought goes to each of them ---------- */
  const NV = { on: false, k: 0, t: -1, L: [], told: 0 };
  const nova = () => { if (!NV.on || NV.k < 1 || NV.t >= 0 || me.held || me.dead || !(alive().length || A.boss && !B.over)) return false; NV.k = 0; NV.t = 0; NV.n = 0; NV.L = alive().slice().sort((a, b) => a.d - b.d).slice(0, 8); X5.want = 1; me.bot.play('force', true); sfx('whoosh', { pitch: .5 }); sfx('upgrade'); gfx.flash = .1; fx.ring(me.p.x, me.p.y + .3, me.p.z, 12, [3.4, 2, .8], .6); light(0xffc070, me.p.x, me.p.y + 2, me.p.z, 90, 30); untip(); NV.used = true; return true; };
  function novaTick(dt) {
    if (NV.on && G.fight && NV.t < 0 && !Q.mode && !me.dead) { const w = NV.k; NV.k = min(1, NV.k + dt / [10, 13, 15][cfg.hard]); if (w < 1 && NV.k >= 1) { sfx('node'); if (NV.told < 2) { NV.told++; tip(mouse('force') + ': one move', 6, true); } } }
    if (NV.t < 0) return; NV.t += dt / max(.05, G.slow); const t = NV.t; W.frost.k = 1; G.slowT = max(G.slowT, .06); for (const f of alive()) { f.cd = max(f.cd, .8); if (f.kind === 'husk') f.stun = max(f.stun || 0, .2); } me.inv = max(me.inv, .3); const n = A.boss ? 4 : NV.L.length, want = Math.floor((t - .42) / .11); while (NV.n <= want && NV.n < n) { const f = NV.L[NV.n++]; if (A.boss) { A.boss.center(v2); v2.x += R(-1, 1); v2.y += R(-1, 1); } else { if (!f || f.dead || f.gone) continue; f.center(v2); } me.bot.at3('handL', v1, -.15); fx.beam(v1, v2, [3.6, 2.2, .9], .07, .28); fx.hit(v2, [3.6, 2.2, .9], 1.8); light(0xffc070, v2.x, v2.y, v2.z, 40, 14); sfx('deflect', { pitch: 1 + NV.n * .06 }); G.shake = max(G.shake, .5); if (A.boss) B.hit([44, 38, 34][cfg.hard], v2, 'nova'); else { f.ward = false; f.hurt(600, v1.copy(v2).sub(me.p).setY(0).normalize().clone(), true, true); } }
    if (t > .5 + n * .11 + .35) { NV.t = -1; W.frost.k = 0; X5.want = 0; me.bot.stop(); }
  }

  /* ---------- the way through the chapter: a list of steps, each one starts something and knows when it is done ---------- */
  const drop = () => { if (cm) { const m = cm; cm = null; Q.mode = null; m.leave?.(); } Q.mode = null; W.mode.air = null; document.body.classList.remove('calm7', 'still7'); };
  const walk = (z, g, o = {}) => ({ on() { goal(g); wp.set(o.x || 0, 0, z + 4); mk = { p: V(o.x || 0, W.floorY(o.x || 0, z + 2) + 1.7, z + 2), t: '', walk: true }; o.on?.(); }, ok: () => me.p.z > z && !J.air });
  const film = (f) => ({ isFilm: f, on() { mk = null; drop(); G.fight = false; J.stop(); J.thrust(0); J.next = null; A.drop(); this.d = false; untip(); hush(); wisp.hide(); f(() => { pin = null; G.zv = false; A.key(false); this.d = true; }); }, ok() { return this.d; } });
  const fight = (g, list, o = {}) => ({ isFight: g, on() { this.i = o.keep && fw.g === g ? fw.i : 0; this.t = 0; G.wave = 0; goal(g); mk = null; G.fight = true; A.music('fight'); o.on?.(); list[this.i](); }, ok(dt) { if (alive().length || NV.t >= 0) { this.t = 0; return false; } this.t += dt; if (this.t < 1) return false; this.t = 0; if (++this.i < list.length) { if (o.keep) { fw = { g, i: this.i }; me.hp = min(100, me.hp + 25); } list[this.i](); return false; } fw.i = 0; G.fight = false; A.music(o.music || 'street'); me.hp = min(100, me.hp + 40); sfx('heal'); o.off?.(); return true; } });
  const save = (i) => ({ cpn: i, on() { cp = i; A.saveZone(i); }, ok: () => true });
  /* who strays or falls back to a lower ledge is led up again one ledge at a time */
  const ROUTE = ['gate', 'a1', 'a2', 'a3', 'eye', 'b1', 'b2', 'b3', 'light', 'c1', 'top'], lead = (n) => { if (J.air || !J.pad || !mk) return; const i = ROUTE.findIndex((q) => P[q] === J.pad), w = i >= 0 && i < ROUTE.indexOf(n) - 1 ? ROUTE[i + 1] : n; if (mk.n === w) return; mk.n = w; J.next = P[w]; P[w].mid(mk.p); };
  const hop = (n, g, o = {}) => ({ nm: n, on() { J.next = P[n]; mk = { p: P[n].mid(V()), t: '', hop: true, n }; if (g) goal(g); o.on?.(); }, ok() { const k = !J.air && J.pad === P[n]; if (k) { o.off?.(); J.next = null; } else lead(n); return k; } });
  const run = (f) => ({ on: f, ok: () => true });
  const mode = (m, g, done, o = {}) => ({ isMode: m.name, on() { mk = null; J.stop(); J.next = null; A.drop(); cm = m; Q.mode = m.name; goal(g); m.enter(); J.ok = false; A.snap(); A.regain(); o.on?.(); }, ok() { if (!done() || me.dead) return false; drop(); untip(); me.bot.stop(); me.h = Math.atan2(sin(me.h), cos(me.h)); A.snap(); A.regain(); o.off?.(); return true; } });
  const near = (list) => { const k = min(list.length, 3 + cfg.hard); wave(list.slice(0, k)); }, D = W.dune, husk = (x, z, o = {}) => ['husk', x, z, { y: P.top && z > 2900 ? undefined : D(x, z), ...o }], dr = (x, z, o = {}) => ['drone', x, z, o];

  const FLOW = [
    /* 0: the dunes */
    save(0), film((d) => F.opening(d)), run(() => { A.startPlay(); A.music('street'); goal('Walk to the black citadel'); tip(touch ? 'Slide your finger to look around' : 'Move the cursor to look around. You walk by yourself.', 6); }), walk(15, 'Walk to the black citadel'),
    fight('Clear the dunes', [() => { say('There they are. I was starting to feel alone.'); near([husk(-4, 30), husk(4, 32), dr(0, 36), dr(7, 34)]); tip(mouse('force') + ': lift a stone. ' + mouse('attack') + ': throw it', 7); }, () => { near([husk(0, 38, { scale: 1.3, hp: 90, shield: true }), dr(-6, 40), dr(6, 41), husk(-7, 37)]); say('Sand, stones, and a wall with legs.'); }]),
    walk(62, 'Go on over the dunes', { on: () => { wallTo = 520; W.air('brew', 16); after(3, () => say('Something is standing on the horizon.')); after(7.5, () => say('The sand obeys me here.', 3, 'still')); } }),
    fight('They come with the wind', [() => { near([husk(-5, 78), husk(5, 80), dr(-3, 84, { weave: true }), dr(4, 84), husk(0, 83)]); }, () => { wallTo = 330; say('Sand obeys nobody. I have kids. I know sand.', 3.2); near([husk(-4, 82, { scale: 1.35, hp: 110, shield: true }), dr(-7, 86), dr(7, 86), husk(5, 81), husk(0, 85, { scale: 1.2, hp: 80 })]); }], { keep: 1 }),
    walk(118, 'Hurry. The storm is close', { on: () => { wallTo = 236; W.pace(5.6); } }),
    fight('Break through', [() => near([husk(-3, 134), husk(3, 135), dr(0, 138), husk(0, 138, { scale: 1.25, hp: 80, shield: cfg.hard > 0 }), dr(6, 138)])], { on: () => { W.pace(4.6); say('Nobody crosses this.', 2.6, 'still'); } }), film((d) => F.wall(d)),
    /* 1, 2, 3: the storm */
    save(1), mode(S.storm, 'Run from stone to stone', () => S.ST.done, { on: () => { A.music('signal'); tip(mouse('attack') + ': run to the next stone. Cursor: which one', 7); } }),
    save(2), run(() => { W.go('dunes'); ground(2); W.air('blind', 1.5); say('Now I see nothing at all.'); say('But I can hear you.'); }), mode(S.blind, 'Turn to the signal. He walks by himself', () => S.BL.done), film((d) => F.canyon(d)),
    save(3), mode(S.slide, 'Down the canyon', () => S.SL.done, { on: () => { A.music('road'); tip('Cursor left and right: steer', 5); } }), film((d) => F.citadel(d)),
    /* 4: the climb. Throw, leap */
    save(4), run(() => { A.music('space'); }), seal('gate', 'Break the gate'), hop('a1', 'Climb the citadel', { on: () => tip(mouse('dash') + ': jet jump to the ring', 7) }), hop('a2', null, { off: () => say('Every stair is a fight with somebody. I am used to it.') }), fight('Clear the stairs', [() => wave([dr(-10, 3030), dr(-28, 3012), dr(-22, 3034, { weave: false })].slice(0, 2 + min(1, cfg.hard)))], { music: 'space' }), hop('a3', 'Higher'), hop('eye', 'Up to the watcher', { off: () => say('It looks at me. Good. Look.') }),
    /* 5: the blade, then the mind */
    save(5), mode(K.guard, 'Send its bolts back', () => K.EY.done), hop('b1', 'Go on up'), hop('b2', 'Up, before it grows back', { off: () => say('No way on. Somebody locked the next step.') }), mode(K.net, 'Lead the thought to the golden light', () => K.NT.done, { off: () => { bridge(); } }), hop('b3', 'The step is free', { on: () => tip(mouse('dash') + ' to the ring', 4) }), fight('Shoot them down', [() => wave([dr(4, 3068), dr(22, 3050), dr(12, 3070), dr(26, 3060)].slice(0, 2 + cfg.hard))], { music: 'space' }), hop('light', 'Up to the crystals'),
    /* 6: light */
    save(6), mode(K.light7, 'Lead the light to the red heart', () => K.LG.done, { off: () => { K.seals.top.break(); say('Light in, darkness out. That one is from the Moon.'); } }), run(() => { W.air('dusk', 6); }), hop('c1', 'The way is open'), hop('top', 'The last jump'), film((d) => F.mark5(d)),
    /* 7: the fifth armour, and one move */
    save(7), run(() => { wear(5); NV.on = true; NV.k = 1; A.music('street'); }), fight('Try what you can do now', [() => { NV.k = 1; NV.told = 1; NV.used = false; wave([husk(-7, 3108), husk(7, 3109), husk(0, 3111), dr(-9, 3112), dr(9, 3112), husk(-11, 3102)].slice(0, 5 + min(1, cfg.hard))); tip(mouse('force') + ': one move', 12, true); }, () => { say('One small move. All of them.'); wave([husk(-5, 3109, { scale: 1.35, hp: 120, shield: true }), husk(5, 3109, { scale: 1.35, hp: 120, shield: true }), dr(0, 3113, { weave: true }), husk(0, 3111), dr(8, 3112), husk(9, 3105)].slice(0, 4 + cfg.hard)); }], { keep: 1 }), film((d) => F.toRoom(d)),
    /* 8: the quiet room */
    save(8), mode(H.room, 'Move the cursor', () => H.S.done), film((d) => F.meet(d)),
    /* 9..12: the Stillness */
    save(9), boss(0), film((d) => F.freeze(d)), save(10), mode(B.freeze, 'Only the cursor still moves', () => B.F.done), film((d) => F.copies(d)), save(11), boss(2), film((d) => F.duel(d)), save(12), mode(B.duel, 'Answer each move', () => B.D.done), film((d) => F.ending(d)), run(finish),
  ];
  const CPI = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => FLOW.findIndex((s) => s.cpn === i));
  function next() { step++; cur = FLOW[step]; cur?.on.call(cur); }
  function jump(i) { step = i; cur = FLOW[i]; cur.on(); }
  function goTo(i) { step = CPI[i]; cur = FLOW[step]; cur.on(); if (i === 0) step = 1, cur = { on() {}, ok: () => true }; }
  function seal(n, g) { const s = () => K.seals[n]; return { on() { goal(g); mk = null; G.fight = false; Q.targets.push(s()); tip(mouse('force') + ' on a stone: lift it. Then ' + mouse('attack').toLowerCase() + ' at the red heart', 8); say('A door with a heart. Strange taste.'); }, ok() { /* there is always a stone to throw */ if (!s().dead && !me.held && !W.props.some((p) => p.k === 'mstone' && p.p.z > 2980 && p.p.z < 3010)) { const p = new W.Prop('mstone', 4, 2996, { y: 5 }); p.p.y = 5; p.fix7 = 1; } return s().dead; } }; }
  function bridge() { const q = P.b3; q.on = true; sfx('door'); G.shake = .8; for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; fx.sparks(q.x + sin(a) * 4, q.y, q.z + cos(a) * 4, 4, COL.CY, 4); } fx.ring(q.x, q.y + .2, q.z, 6, COL.CY, .8); light(0x60e0ff, q.x, q.y + 2, q.z, 60, 26); say('There. It only had to think of it.'); }
  function boss(ph) { return { isBoss: ph, on() { mk = null; G.fight = true; NV.k = .5; B.start(ph); J.pad = J.home = P.top; }, ok() { if (!B.over) return false; if (A.boss) { A.boss.dead = true; A.boss = null; } $('#boss').classList.remove('on'); G.fight = false; signs.clear(); untip(); return true; } }; }

  /* ---------- the last picture ---------- */
  function finish() { G.fight = false; G.mode = 'end'; document.body.classList.remove('play'); F.last(); A.saveZone(-1); A.done(); const e = $('#card'); e.innerHTML = '<h2>MIND OVER MARS</h2><p>Thank you for playing.</p><p>Inspired by Zach McManus, a real Neuralink participant who lives with ALS.</p><div><button data-e="title">Main menu</button><button data-e="again">Play again</button></div>'; e.className = 'on end'; }

  /* ---------- what the engine asks ---------- */
  const mkE = $('#mark'), mt = mkE.querySelector('b'), ms = mkE.querySelector('span'), mp = V(); Q.mk = () => { mkE.style.opacity = 0; };
  Q.hud = (w, h, on) => {
    let p = null, t = '', s = ''; if (on && !Q.hidden || on && cm) { const o = cm ? cm.mk?.() : null; if (o) { p = o.p; t = o.t; s = o.s || ''; } else if (cm) { /* this part shows its own way */ } else if (Q.targets.length && !me.held) { const q = W.props.filter((q) => q.state === 'rest' && hypot(q.p.x - me.p.x, q.p.z - me.p.z) < 18 && abs(q.p.y - me.p.y) < 2).sort((a, b) => hypot(a.p.x - me.p.x, a.p.z - me.p.z) - hypot(b.p.x - me.p.x, b.p.z - me.p.z))[0]; if (q) { p = mp.copy(q.p); p.y += 1; t = mouse('force'); s = 'lift it'; } } else if (Q.targets.length) { p = Q.targets[0].p; t = mouse('attack'); s = 'throw it'; } else if (A.boss && B.ph === 0 && A.boss.open > 0) { p = mp.copy(B.aim); t = mouse('attack'); s = 'strike'; } else if (mk) { p = mk.p; const d = hypot(p.x - me.p.x, p.z - me.p.z); t = mk.hop && !J.air && J.ok && d < 26 ? mouse('dash') : d > 3 ? Math.round(d) + ' m' : ''; if (J.air && !J.air.far) p = null; } }
    if (!p) { mkE.style.opacity = 0; return; } v1.copy(p); v1.y += .6; v1.project(camera); const beh = v1.z > 1; let x = beh ? -v1.x : v1.x, y = beh ? -v1.y : v1.y; const off = beh || abs(x) > .9 || abs(y) > .8; if (off) { if (beh && abs(y) < .3) y = -.3; const k = 1 / max(abs(x) / .88, abs(y) / .68); x *= k; y *= k; } mkE.style.opacity = 1; mkE.classList.toggle('off', off); mkE.classList.toggle('up', y < -.12); mkE.style.transform = `translate(${(x * .5 + .5) * w}px,${min((-y * .5 + .5) * h, h - 128)}px)`; mkE.style.setProperty('--a', atan2(-y * h, x * w) + 'rad'); if (mt.textContent !== t) mt.textContent = t; if (ms.textContent !== s) ms.textContent = s; };
  Q.way = () => { if (cm) return null; if (Q.targets.length) return { p: Q.targets[0].p, near: 1e3 }; if (mk?.hop) return { p: mk.p, near: J.pad ? 1e3 : 10.5 }; if (mk) return { p: wp, near: 0 }; return J.pad ? { p: v2.set(me.p.x + sin(me.h) * 5, 0, me.p.z + cos(me.h) * 5), near: 1e3 } : null; };
  Q.link = () => false; Q.seek = () => null; Q.input = (k) => { if (!me.dead) cm?.input(k); }; Q.label = () => cm ? cm.label() : { attack: me.held ? 'Throw' : A.boss?.open > 0 ? 'Strike!' : 'Strike', dash: J.air?.far ? 'Push!' : 'Jet jump', force: me.held ? 'Throw' : NV.on && NV.k >= 1 && G.fight ? 'One move' : 'Mind grab' }; Q.view = (a, b) => cm ? cm.view(a, b) : 56; Q.choose = () => {}; Q.start = () => {}; Q.fresh = () => { S.resetCp(); };
  Q.reset = (i) => { cur = null; step = -1; if (A.boss) { A.boss.bot.free(); A.boss = null; } $('#boss').classList.remove('on'); if (i !== cp) S.resetCp(); state(clamp(i, 0, 12)); Q.mk(); };
  Q.tick = (dt) => { stones(); K.tick(dt); novaTick(dt); if (cm && G.mode === 'play' && !me.dead && !A.film) { cm.tick(dt); if (Q.mode !== cm?.name) Q.mode = cm ? cm.name : null; } if (!cm && G.mode === 'play' && !A.film) G.fight = alive().length > 0 || !!(A.boss && !A.boss.dead); if (cur && !A.film && G.mode === 'play' && !me.dead) for (let i = 0; i < 6; i++) if (cur && !A.film && cur.ok(dt)) next(); else break; };
  Q.test.auto = (m, n, at) => { cm?.auto?.(m, n, at); }; Q.test.mark = () => step + (cm?.mark?.() || '');

  const SPAWN = [[0, 0, 0], [0, 168, 0], [0, 318, .9], [0, 1012, 0], [0, 2996, -.4, 5], [-24, 3039, 0, 26], [25, 3061, 0, 48], [0, 3093, 0, 64], [0, .9, PI, 300], [0, 3094, 0, 64], [0, 3099, PI, 64], [0, 3094, 0, 64], [0, 3098, 0, 64]];
  return { Q, waves: [], startZone() {}, holds: () => true, bounds: () => [-1e4, 1e4], freed() {}, garage() {}, endLens: 46,
    begin() { A.startPlay(); G.zone = 0; G.step = 'quest'; G.cp = 0; cp = 0; step = CPI[0]; cur = FLOW[step]; cur.on(); },
    reset() { Q.reset(0); }, spot: () => cp, again() { if (step <= CPI[0] + 2) { A.toZone(0, true); return true; } return false; },
    spawn(i) { i = clamp(i, 0, 12); cp = i; const [x, z, h, y] = SPAWN[i], X = i === 3 ? W.cx(z) : x; return { x: X, y: y ?? W.floorY(X, z), z, h, live: 999, goal: '', music: MUSIC[i], then() { G.zone = 0; G.step = 'quest'; stones(); J.home = J.pad = W.padAt(me.p); if (i !== 8) C.fit(); goTo(i); } }; },
    title: { x: -2.1, y: W.dune(-2.1, 1), z: 1, yaw: .1, live: 999, on() { state(0); me.bot.base = null; me.p.y = W.dune(-2.1, 1); C.fit(); }, cam(t, c, l) { c.set(1.1 + sin(t) * .3, W.dune(1, -5) + 1.0, -4.6 + cos(t) * .2); l.set(1.0, W.dune(0, 20) + 4.4, 20); return 50; } },
    bossTick(dt) { if (NV.t < 0) B.tick(dt); }, hitBoss: (d, p, k) => B.hit(d, p, k), dash: () => J.click(), force: () => nova(),
    rise(dt) { if (pin) { me.p.copy(pin); return pin.y; } if (cm?.rise && !me.dead) return cm.rise(dt); if (cm || A.film && !J.air) return W.groundAt(me.p); return J.rise(dt); },
    tick(dt) {
      W.worldTick(dt, G.t); H.tick(dt); signs.tick(NV.t >= 0 ? dt * .2 : dt); boltTick(dt); B.world(dt); F.tick(dt); X4?.tick(dt, G.t); X5?.tick(dt); J.flames(dt); if (G.mode === 'play' && !A.film && !cm) J.look(); else J.ok = false; J.draw(dt); gfx.shY = me.p.y; W.pace(J.pad ? 0 : W.PACE || 4.6);
      if (W.wall.o.visible && !A.film) { const z = W.wall.o.position.z; W.wall.o.position.z = z + clamp(wallTo - z, -dt * 46, dt * 46); if (Math.random() < dt * .5) W.wallFlash(); }
      if (!cm && G.mode === 'play' && !A.film) A.loop('wind', cp === 0 ? clamp((700 - W.wall.o.position.z) / 900, .06, .5) : cp > 3 && cp < 8 ? .22 : cp > 8 ? .3 : 0);
      /* steps in the sand leave marks */
      if (W.here === 'dunes' && cp < 1 && me.walk > .6 && !J.air && G.mode !== 'title') { pr += me.walk * dt; if (pr > .78) { pr = 0; ps = -ps; W.print(me.p.x + cos(me.h) * ps * .13, me.p.z - sin(me.h) * ps * .13, me.h, me.p.y); } }
    },
    camera(cs, cl, dt) {
      const gi = A.boss && B.ph === 0, on = !gi && (J.pad || J.air) && me.p.y > 3 && W.here === 'cit' && !A.boss; low = damp(low, on ? 1 : 0, 2.5, dt); if (gi) { /* the giant fills the sky: the lens stands low behind me and looks up at it */ const s = sin(me.h), c = cos(me.h); v1.set(me.p.x - s * 8.6 - c * .9, me.p.y + 2.1, me.p.z - c * 8.6 + s * .9); const o = B.st === 'down' ? .15 : B.st === 'slam' || B.st === 'half' ? .55 : 1; gk = damp(gk, o, 2.2, dt); cam.lerp(v1, .8); camL.y += 7.5 * gk; camera.fov += 9; return; }
      if (low < .01) return; v1.copy(cam); v1.y += 1.3 * low; /* on the way up the lens rises with him, over the edge of the ledge */ rise = damp(rise, J.air && J.air.to ? clamp((J.air.to.y - me.p.y) * .5, 0, 3) : 0, 4, dt); v1.y += rise * low; v2.set(me.p.x, me.p.y + 1.75, me.p.z); const f = W.camHit(v2, v1); cam.lerpVectors(v2, v1, max(.2, f)); camL.y -= ((J.next && J.next.y > me.p.y + 2 && !J.air ? .2 : 1.7) + (J.air ? .7 : 0)) * low; camera.fov += 6 * low; },
    warm() { C.chair(); wear(4); S.warm(); B.warm(); B.twin(); B.N.show(true); smile(.5); smile(0); return []; },
    test: { R: RoomR, atRoom, roomReset, C, W, J, S, K, H, B, F, NV, FLOW, CPI, get step() { return step; }, get cur() { return cur; }, get cp() { return cp; }, get cm() { return cm; }, get mk() { return mk; }, goTo, state, next, jump, hurt: hurtMe, gfx, set lag(v) { C.test.lag = v; }, get X5() { return X5; } },
  };
}
let pr = 0, ps = 1, gk = 1, rise = 0;
