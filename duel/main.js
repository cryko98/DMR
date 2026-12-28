/* MIND VS HANDS: the main program. Puts the parts together:
   gfx (picture) + map + fx + guns (first person) + avatars (third person) + audio + phys/nav/bots/rules/tricks (pure logic) + input/hud/menu + net.
   session.js holds the match (practice or online); this file draws it, plays it and reads the player. */
import * as THREE from 'three';
import { initGfx } from './gfx.js';
import { fx, initFx } from './fx.js';
import { buildMap } from './map.js';
import { loadGuns, makeView, gunModel } from './guns.js';
import { loadAvatars, loadBilly, hasBilly, makeAvatar, setGunMaker } from './avatar.js';
import * as P from './phys.js';
import * as D from './deck.js';
import { GUN_LIST, TEAM_NAMES, tickArms, fireArms } from './rules.js';
import { newStunt, stepStunt } from './tricks.js';
import { Nav, probe } from './nav.js';
import * as I from './input.js';
import { makeHud } from './hud.js';
import { makeMenu } from './menu.js';
import { net, newCode } from './net.js';
import * as A from './audio.js';
import { LocalGame, OnlineGame } from './session.js';
import { RoomBots } from './roombots.js';
import { Replay } from './replay.js';
import { Drones } from './drones.js';

const $ = (i) => document.getElementById(i), { ctl, input } = I, EV = P.EV, TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k, ss = (k) => k * k * (3 - 2 * k), damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
const COLOR = { link: 0x1ef2ff, hands: 0xff8a2a }, SIDE = { link: 'MIND', hands: 'HANDS' }, TEAM = [0x1ef2ff, 0xff8a2a] /* blue, orange: in a team match the colour says who belongs to whom */, /* 1v1 with the same kind on both sides (Mind against Mind): the two still differ, Zach blue and Billy orange, two of the same by their side */ twins = () => !!g && !g.teams && g.all.length > 1 && g.all[0].kind === g.all[1].kind, toneOf = (e) => (g?.teams ? sideOf(e.team) : !twins() ? e.kind : e.kind === 'link' && g.all[0].chair !== g.all[1].chair ? (e.chair === 'billy' ? 'hands' : 'link') : sideOf(e.team)), colorOf = (e) => COLOR[toneOf(e)] ?? COLOR.hands, sideOf = (t) => (t ? 'hands' : 'link') /* these two styles are the two colours */, canvas = $('game'), rand = Math.random;
const V = () => new THREE.Vector3(), v1 = V(), v2 = V(), v3 = V(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ');

let G, M, drones, views = {}, view = null, g = null, replay = null, clockT = 0, fatal = false, lastEnd = null, endT = 0, entered = false;
const menuCb = {}, menu = makeMenu($('menu'), menuCb), hud = makeHud($('hud'));

/* ================================================================== start */
async function boot() {
  menu.load(.05, 'Loading the deck'); A.preloadAudio().catch(() => {});
  G = await initGfx(canvas, { tier: { low: 1, medium: 2, high: 3 }[ctl.tier] }); menu.load(.3); const parts = [initFx(G), loadGuns(), loadAvatars(), buildMap(G.scene, { tier: G.tier }).then((m) => { M = m; })]; let n = 0; for (const p of parts) p.then(() => menu.load(.3 + .45 * ++n / parts.length)); await Promise.all(parts);
  fx.setRay((o, d, m) => P.ray(o, d, m)); A.setOcclusion(P.clear); setGunMaker(gunModel); hud.setMap(D.BOX, D.BOUNDS); drones = new Drones(G.scene); for (const s of M.smoke || []) fx.smoke(s.p, { size: s.size, dark: s.dark, rate: 6, rise: 1.6 });
  for (const k of ['hands', menu.state.chair === 'billy' ? 'billy' : 'link']) viewOf(k); if (menu.state.chair === 'billy' && menu.state.side === 'link') await loadBilly();
  G.probe = (x, y, z) => sunAt(x, y, z); G.onTier = (t) => { M.setTier(t); }; if (ctl.tier === 'auto') G.setTier('auto'); addEventListener('resize', () => G.resize());
  menu.load(.8, 'Lighting the deck'); cast('a', 'link', menu.state.chair); cast('b', 'hands'); menuCam(0); marks(); G.bakeShadows(); G.resize(); const old = G.viewCamera;
  try { await Promise.race([Promise.all([M.warm(G.renderer, G.camera), G.renderer.compileAsync(G.scene, G.camera), ...Object.values(views).map((v) => { v.root.visible = true; return v.warm(G.renderer, G.viewScene, old); })]), new Promise((r) => setTimeout(r, 9000))]); } catch (e) { console.warn('warm', e); }
  for (const v of Object.values(views)) v.root.visible = false; menu.load(1, 'Ready'); applySettings(); entered = true; requestAnimationFrame(frame);
  if (menu.invite) { menu.show('join', { code: menu.invite }); } else menu.show(menu.online ? 'online' : 'title');
}
/* first person: hands, Zach's arm or Billy's arm */
function viewOf(k) { if (views[k]) return views[k]; const v = views[k] = makeView(k === 'hands' ? 'hands' : 'link', k === 'billy' ? 'billy' : ''); v.root.visible = false; G.viewScene.add(v.root); v.set('longhorn', true); v.on((name, id) => gunSound(name, id, v)); markFov = 0; return v; }
const myView = (e) => viewOf(e.kind !== 'link' ? 'hands' : e.chair === 'billy' ? 'billy' : 'link');
function fail(e) { console.error(e); if (fatal) return; fatal = true; const gl = /webgl|context/i.test(e?.message || ''); $('menu').hidden = false; menu.error(gl ? 'This browser cannot show 3D pictures right now. Turn on hardware acceleration in its settings, or try another browser.' : 'The deck could not be loaded. Check the connection and try again.', { title: 'The game did not start', retry: () => location.reload(), retryText: 'Try again' }); }
function applySettings() { A.setVol('master', ctl.vol); A.setVol('world', ctl.volWorld); A.setVol('ui', ctl.volUi); }
/* the sun is one fixed direction, so "is this place lit" is one ray */
let sunK = 1, sunT = 0; function sunAt(x, y, z) { if (clockT - sunT > .06) { sunT = clockT; sunK = P.ray([x, y, z], [G.sun.x, G.sun.y, G.sun.z], 90) ? 0 : 1; } return sunK; }
/* lines in the scope for 50, 100, 150 m: where the bullet really is at that range */
let markFov = 0; function marks() { const f = scopedFov('longhorn'); if (f === markFov) return; markFov = f; const k = Math.tan(P.GUNS.longhorn.fov * Math.PI / 360) / Math.tan(f * Math.PI / 360), a = [50, 100, 150, 200].map((d) => [d, Math.atan(Math.tan(.5 * P.BULLET_G * d / P.GUNS.longhorn.vel ** 2) * k)]); for (const v of Object.values(views)) v.setMarks(a); }

/* ================================================================== people on the deck */
const people = {};   // one figure per slot and kind, kept between matches
const skinOf = (kind, chair) => (kind === 'link' && chair === 'billy' && hasBilly() ? 'billy' : kind);
function cast(slot, kind, chair, c = COLOR[kind]) { const k = slot + skinOf(kind, chair); if (!people[k]) { const a = people[k] = makeAvatar(kind, c, chair); G.scene.add(a.root); G.addCaster?.(a.root, 1.6); a.slot = slot; } return people[k].paint(c); }
/* Billy's files come when the first Billy shows up; whoever waited for them changes the figure then */
function needBilly() { if (hasBilly()) return; loadBilly().then((ok) => { if (!ok) return; if (!g) { hideAll(); cast('a', 'link', menu.state.chair); return; } g.all.forEach((e, i) => { if (e.kind !== 'link' || e.chair !== 'billy' || !e.av || e.av.skin === 'billy') return; e.av.root.visible = false; e.av.used = false; dress(e, i ? 'b' : 'a'); e.av.respawn(); e.av.root.visible = false; }); }); }
const pool = []; function dress(e, slot) { if (e.kind === 'link' && e.chair === 'billy') needBilly(); if (!g.teams) return (e.av = cast(slot, e.kind, e.chair, colorOf(e))); const c = TEAM[e.team], skin = skinOf(e.kind, e.chair); let a = pool.find((q) => !q.used && q.skin === skin && q.tint === c); if (!a) { a = makeAvatar(e.kind, c, e.chair); a.tint = c; G.scene.add(a.root); G.addCaster?.(a.root, 1.6); pool.push(a); } a.used = true; return (e.av = a); }
const hideAll = () => { for (const a of [...Object.values(people), ...pool]) a.root.visible = false; };
function drawPerson(e, dt, s = e.body) {
  const a = e.av; a.root.visible = true; a.set({ p: s.rp || s.p, h: s.h, pitch: s.pitch, v: s.v, ground: s.ground, crouch: s.crouch, gun: s.gun || e.arms.gun, scoped: s.scoped ?? e.scoped, trick: e.behind ? 'behind' : null, alive: s.alive ?? e.alive, slide: s.slide, sprint: e.sprint, face: s.face, hover: s.hover, flip: s.flip ?? e.flip, roll: s.roll ?? e.roll, jet: s.hover || e.jetT > 0 }, dt);
}
const chest = (b, out = [0, 0, 0]) => { out[0] = b.p[0]; out[1] = b.p[1] + b.tall * .66; out[2] = b.p[2]; return out; };

/* ================================================================== start and end of a match */
const you = { h: 0, p: 0, rh: 0, rp: 0, vh: 0, vp: 0, flip: 0, roll: 0, dip: 0, dv: 0, fov: 62, sway: 0, fireBuf: 0, zoom: false, stunt: null, dead: 0, killer: null, camP: [0, 0, 0], camH: 0, camPitch: 0, circle: false, blind: 0 };
const nav = new Nav(), shots = [], swayT = { a: 0 }; let vis = {}, visT = 0, targets = [], pr = null, prT = 0, lastShot = null, best = null, chairs = {}, ropes = {}, paused = false, boardOn = false, watchI = 0;
const other = () => g?.foe;
function begin(game) {
  stopGame(); g = game; for (const a of pool) a.used = false; g.last = null; replay = null; lastEnd = null; endT = 0; best = null; paused = false; shots.length = 0; hideAll(); fx.clearDecals(); hud.reset(); hud.visible(true); A.music(null); A.ambience(true);
  g.all.forEach((e, i) => { dress(e, i ? 'b' : 'a'); e.av.respawn(); e.jetT = 0; }); view = g.watch ? null : myView(g.me); for (const v of Object.values(views)) v.root.visible = v === view; if (view) { view.cancel(); view.set('longhorn', true); }
  for (const e of g.all) if (e.kind === 'link') chairs[e.id] = A.chairSound(e === g.me && !g.watch, e.body.p); if (!g.watch) I.setMode(I.isTouch ? 'touch' : g.me.kind === 'link' ? 'link' : 'hands', g.me.kind); I.resetClicks(); nav.stop(); vis = {}; you.dead = 0; menu.hide(); I.setPlaying(true, { online: g.online, watch: g.watch }); G.cut();
  if (view && g.online && g.phase === 'live' && !g.me.alive) view.root.visible = false; /* came into a running match: the first place on the deck is on its way */
}
function stopGame() { if (!g) return; g.leave(); g = null; replay = null; shots.length = 0; for (const c of Object.values(chairs)) c.stop(); chairs = {}; ropes = {}; fx.reset(); I.setPlaying(false); hud.visible(false); hud.reset(); hideAll(); if (view) view.root.visible = false; view = null; slowT = 1; G.slow = G.scope = G.hurt = G.spin = G.speed = G.flash = 0; drones.tick([], 0); }
function toTitle() { stopGame(); net.leave(); A.music('menu'); menu.show('title'); G.cut(); }
function finish() { const e = lastEnd; if (!e) return; const shot = g.last; if (shot?.final && shot.shot && !g.watch && (g.foe || g.teams)) { startReplay(shot); return; } showEnd(); }
const sum = (l, k) => l.reduce((n, e) => n + (e.stat?.[k] || 0), 0);
/* a team match: both teams as two lists, the best first */
function showTeams() {
  replay = null; slowT = 1; G.slow = 0; hud.final(null); const mine = g.myTeam, w = lastEnd?.team ?? -1, win = lastEnd?.draw || w < 0 ? 'draw' : w === mine ? 'me' : 'foe', T = [mine, 1 - mine].map((t) => ({ name: TEAM_NAMES[t], kind: sideOf(t), score: g.total(t), people: g.all.filter((e) => e.team === t).sort((a, b) => b.score - a.score || b.tagouts - a.tagouts) })), top = [...g.all].sort((a, b) => (b.stat?.best || 0) - (a.stat?.best || 0))[0];
  I.setPlaying(false); hud.visible(false); if (view) view.root.visible = false; A.sfx(g.watch || win === 'draw' ? 'round' : win === 'me' ? 'win' : 'lose'); const row = (k) => T.map((t) => String(sum(t.people, k)));
  menu.end({ win, title: win === 'draw' ? 'DRAW' : `${TEAM_NAMES[w].toUpperCase()} WINS`, me: T[0], foe: T[1], teams: T.map((t) => t.people.map((e) => ({ name: e.name, kind: e.kind, me: e === g.me && !g.watch, score: e.score, tags: e.tagouts, acc: e.stat?.shots ? Math.round((e.stat.hits || 0) / e.stat.shots * 100) + '%' : '' }))), best: top?.stat?.best > 100 ? { name: top.name, tags: top.stat.bestTags, score: top.stat.best } : null, stats: [['Tag-outs', ...row('tagouts')], ['Trick points', ...row('trick')], ['Overboard', ...row('falls')]], online: true, foeLeft: alone() }); g.shown = true;
}
/* nobody to play against */
const alone = () => (net.size > 1 ? !net.enemy : net.players.length < 2);
function showEnd() {
  if (!g) return; if (g.teams) return showTeams(); replay = null; slowT = 1; G.slow = 0; hud.final(null); const a = g.watch ? g.all[0] : g.me, b = g.foe, x = a.stat || {}, y = b?.stat || {}, w = lastEnd?.winner, win = lastEnd?.draw || !w ? 'draw' : w === (g.watch ? a.id : 'me') ? 'me' : b ? 'foe' : 'me';
  if (g.watch && !g.foe) return toTitle(); const acc = (s) => (s.shots ? `${s.hits || 0} of ${s.shots}` : '0'), rows = [['Tag-outs', String(x.tagouts || 0), String(y.tagouts || 0)], ['Shots hit', acc(x), acc(y)], ['Best trick', String(x.best || 0), String(y.best || 0)], ['Trick points', String(x.trick || 0), String(y.trick || 0)], ['Overboard', String(x.falls || 0), String(y.falls || 0)]];
  const top = (x.best || 0) >= (y.best || 0) ? [a, x] : [b, y]; I.setPlaying(false); hud.visible(false); if (view) view.root.visible = false; A.sfx(win === 'me' ? 'win' : win === 'foe' ? 'lose' : 'round');
  const left = g.online && alone(); menu.end({ win, me: { name: a.name, kind: a.kind, tone: toneOf(a), score: a.score }, foe: b && { name: b.name, kind: b.kind, tone: toneOf(b), score: b.score }, best: top[1].best > 100 ? { name: top[0].name, tags: top[1].bestTags, score: top[1].best } : null, stats: rows, online: g.online, foeLeft: left, title: g.mode === 'practice' ? 'PRACTICE OVER' : twins() && win !== 'draw' ? `${(win === 'me' ? a : b).name.toUpperCase()} WINS` : undefined }); g.shown = true;
}
function startReplay(t) {
  const by = g.all.find((e) => e.id === (t.by === 'me' ? g.me.id : t.by)), id = g.all.find((e) => e.id === (t.id === 'me' ? g.me.id : t.id)); if (!by || !id || !by.tape.len) return showEnd(); replay = new Replay({ shot: t.shot, by, id, at: (time) => { const s = by.tape.at(time); return s && [s.p[0], s.p[1] + by.body.eye, s.p[2]]; } }, P.clear);
  I.setPlaying(false); if (view) view.root.visible = false; hud.final({ title: 'FINAL SHOT', name: by.name, kind: toneOf(by), tags: t.tags, score: t.score }); hideAll(); for (const e of [by, id]) { e.av.respawn(); } A.sfx('matchPoint'); G.cut(); menu.hide();
}

/* ================================================================== what the match tells us */
function onEvent(e) {
  const me = g.me, mine = (id) => id === 'me', who = (id) => (mine(id) ? me : g.all.find((x) => x.id === id));
  switch (e.e) {
    case 'count': hud.call(String(e.n), g.mode === 'duel' ? (g.teams ? `Team ${TEAM_NAMES[g.myTeam]}. First to ${g.goal}` : 'First to 10') : g.mode === 'trick' ? 'Best tricks in 5 minutes' : 'Free range', 1.1); A.ui('count'); break;
    case 'go': hud.call('GO', '', .9, 'go'); A.ui('go'); A.sfx('start'); if (input.mode === 'link' && !g.watch) hud.note(ctl.look === 'full' ? 'The switches for your clicks are on the wheel' : 'Click a switch below to change what that click does', 5); break;
    case 'join': { const x = who(e.id); if (!x) break; dress(x); x.av.respawn(); x.av.root.visible = false; x.jetT = 0; if (x.kind === 'link') chairs[x.id] = A.chairSound(false, x.body.p); hud.note(`${x.name} joined ${TEAM_NAMES[x.team]}`); break; }
    case 'lost': case 'left': { const x = e.who || who(e.id); if (!x) break; if (x.av) x.av.root.visible = false; if (x.roped) { x.roped = false; fx.grappleEnd(x.id); } delete ropes[x.id]; if (e.e === 'left') { if (x.av) x.av.used = false; chairs[x.id]?.stop(); delete chairs[x.id]; hud.note(`${x.name} left`); } else hud.note(`${x.name} lost the connection`); break; }
    case 'resume': hud.call('BACK IN THE MATCH', '', 1.4); break;
    case 'pause': hud.call('CONNECTION LOST', `Waiting for the other player, up to ${Math.round((e.ms || 20000) / 1000)} seconds`, 4); break;
    case 'sudden': hud.call('SUDDEN DEATH', 'Next tag-out wins', 2.4, 'warn'); A.sfx('matchPoint'); A.music('tension'); break;
    case 'corr': you.h = me.body.h; nav.stop(); G.cut(); break;
    case 'deny': break;
    case 'spawn': { const x = who(e.id); if (!x) break; if (x === me && !g.watch) { P.placeBody(me.body, e.p, e.h); Object.assign(you, { h: e.h, p: 0, rh: 0, rp: 0, vh: 0, vp: 0, flip: 0, roll: 0, stunt: null, dead: 0, zoom: false, fireBuf: 0, circle: false }); nav.stop(); I.resetLife(); me.trk.reset(); me.tape.clear(); me.lastH = e.h; view.cancel(); view.set('longhorn', true); view.scope(false); view.root.visible = true; x.av.root.visible = false; G.cut(); G.flash = g.phase === 'count' ? 0 : .35; A.sfx('respawn', { vol: .7 }); } else if (x.av) { x.av.respawn(); A.sfx('respawn', { p: e.p, vol: .8 }); } break; }
    case 'shot': { const x = who(e.id); if (x) theirShot(x, e); break; }
    case 'hurt': { const x = who(e.id), b = who(e.by); if (mine(e.id)) { me.hp = e.hp; hurtFrom(b, e.dmg / 100); A.sfx('hit.body', { vol: 1 }); } else if (mine(e.by)) { hud.hit(e.part === 'head' ? 'head' : 'body'); A.sfx(e.part === 'head' ? 'hit.head' : 'hit'); } if (x) fx.burst(e.p, colorOf(x), .5); break; }
    case 'tagout': tagout(e, who(e.id), who(e.by)); break;
    case 'fall': { const x = who(e.id); if (!x) break; const p = x.body.p; fx.splash([p[0], P.SEA, p[2]], 1); A.sfx('splash', { p: [p[0], P.SEA + 1, p[2]] }); if (mine(e.id) && !g.watch) { die(e.by ? who(e.by) : null, true); hud.call('OVERBOARD', e.by ? `Tag-out for ${who(e.by).name}` : g.mode === 'duel' ? 'Minus one' : 'Minus 150 points', 2, 'bad'); } else if (g.teams) hud.kill(null, x.name, '', sideOf(x.team)); else hud.call('OVERBOARD', x.name, 1.8, 'good'); break; }
    case 'drone': fx.burst(e.p, 0xffa14a, 1); A.sfx('drone', { p: e.p }); if (mine(e.by)) { hud.hit('drone'); hud.trick({ tags: e.tags, score: e.score, dist: 0 }); A.sfx('hit'); keep(e); } break;
    case 'over': lastEnd = e; endT = g.last?.final ? .55 : 1.5; nav.stop(); if (!g.last?.final) hud.call(e.why === 'time' ? 'TIME' : 'MATCH OVER', '', 1.6); A.music(null); break;
    case 'fx': theirFx(who(e.id), e); break;
  }
}
const keep = (e) => { if (e.score > (best?.score || 0)) best = e; };
function hurtFrom(b, k) { G.hurt = Math.min(1, G.hurt + .35 + k * .5); if (!b) return; const d = Math.atan2(b.body.p[0] - g.me.body.p[0], b.body.p[2] - g.me.body.p[2]) - you.h; hud.hurt(-Math.atan2(Math.sin(d), Math.cos(d)), k); if (ctl.shake) { you.vp += .5 * k; you.vh += (rand() - .5) * .8 * k; } }
function tagout(e, x, b) {
  if (!x) return; const me = g.me, c = colorOf(x), at = chest(x.body); let shot = null;
  if (g.online) { if (e.o) shot = { o: e.o, d: e.d, gun: e.gun, t0: e.at / 1000, ms: Math.max(20, e.ms), p: e.p }; } else if (g.shotOf) { const r = g.shotOf; shot = { o: r.o, d: r.d, gun: r.s.gun, t0: r.t0, ms: Math.max(20, r.s.t * 1000), p: e.p }; }
  g.last = { ...e, shot }; if (x !== me || g.watch) x.av?.tagOut(); fx.tagOut(at, c); fx.burst(e.p, c, 1); A.sfx('tagOut', { p: at, hrtf: true });
  if (e.by === 'me' && !g.watch) { hud.hit('out'); A.sfx(e.part === 'head' ? 'hit.head' : 'hit'); A.sfx('kill'); hud.trick({ tags: e.tags, score: e.score, dist: e.dist }); hud.call(e.streak > 2 ? `${e.streak} IN A ROW` : e.first ? 'FIRST TAG' : 'TAGGED OUT', x.name, 1.5, 'good'); keep(e); if (e.score >= 800) A.sfx('spin.big', { vol: .6 }); }
  else if (e.id === 'me' && !g.watch) { die(b, false); hud.call('YOU ARE OUT', `${b?.name || ''} · ${P.GUNS[e.gun]?.name || ''}${e.dist > 20 ? ` · ${Math.round(e.dist)} m` : ''}`, 2.2, 'bad'); }
  else if (!g.teams) hud.trick({ tags: e.tags, score: e.score, dist: e.dist });
  if (g.teams && b) hud.kill(b.name, x.name, sideOf(b.team), sideOf(x.team));
  const goal = g.goal; if (goal && !e.final && b && (g.teams ? g.total(b.team) : b.score) === goal - 1) setTimeout(() => { if (g && !lastEnd) { hud.note(`Match point: ${g.teams ? TEAM_NAMES[b.team] : b.name}`); A.music('tension'); } }, 1500);
}
function die(by, sea) { const me = g.me; you.dead = .001; you.killer = by; you.sea = sea; you.camP = [G.camera.position.x, G.camera.position.y, G.camera.position.z]; nav.stop(); I.resetLife(); view.scope(false); view.cancel(); view.root.visible = false; G.scope = 0; const a = me.av; a.respawn(); if (!sea) { drawPerson({ ...me, av: a, alive: true }, .016); a.tagOut(); } else a.root.visible = false; }

/* ================================================================== bullets */
const RANGE = 340; function endOf(o, d) { const h = P.ray(o, d, RANGE); return h ? [h.p ? h.p[0] : o[0] + d[0] * h.t, o[1] + d[1] * h.t, o[2] + d[2] * h.t] : [o[0] + d[0] * RANGE, o[1] + d[1] * RANGE, o[2] + d[2] * RANGE]; }
function shoot(h, p) {
  const me = g.me, b = me.body, a = me.arms, o = P.eyeOf(b, [0, 0, 0]), d = [...P.aimDir(h, p, P.spreadOf(a.gun, b, a.scopeK) * I.steadyHip(a.scopeK), rand, [0, 0, 0])]; const s = P.newShot(o, d, a.gun, 'me'), r = { s, o: [...o], d, who: me, snap: me.trk.snap(b), h, p, t0: g.clock(), mine: true, decide: true }; shots.push(r); g.send(state(true), true); g.fired(r);
  view.muzzleWorld(v1, G.camera); const m = [v1.x, v1.y, v1.z]; fx.muzzle(m, d, a.gun, true); fx.tracer(m, endOf(o, d), a.gun); A.shot(a.gun, null, true); view.fire(); const q = P.GUNS[a.gun], k = lerp(1, .55, a.scopeK) * (me.kind === 'link' ? .8 : 1) * (ctl.shake ? 1 : .7); you.vp += q.kick * 11 * k; you.vh += (rand() - .5) * q.kickSide * 16 * k; if (b.p[1] > -1) fx.dust([m[0], b.p[1] + .05, m[2]], [d[0] * 2, .4, d[2] * 2], .35);
  me.fireT = 0; G.ripple(m[0] + d[0], m[1] + d[1], m[2] + d[2], .5);
}
function theirShot(x, e) {
  const s = P.newShot(e.o, e.d, e.gun, x.id), r = { s, o: [...e.o], d: [...e.d], who: x, snap: e.snap, t0: g.clock(), mine: false, decide: !!e.own }; shots.push(r); x.fireT = 0; if (x.av) { x.av.fire(); x.av.muzzle(v1); } else v1.set(...e.o); const m = [v1.x, v1.y, v1.z], end = endOf(e.o, e.d); fx.muzzle(m, e.d, e.gun, false); fx.tracer(m, end, e.gun); A.shot(e.gun, m, false); A.flyby(e.o, e.d, P.GUNS[e.gun].vel, Math.hypot(end[0] - e.o[0], end[1] - e.o[1], end[2] - e.o[2]));
}
const mark = (m) => { fx.impact(m.p, m.n, m.surf); if (!m.exit) A.impact(m.surf, m.p); };
function runShots(dt) {
  if (!shots.length) return; const all = []; for (const e of g.all) if (!g.teams || e === g.me || e.team !== g.myTeam) /* bullets pass through your own team */ all.push({ id: e === g.me ? 'me' : e.id, body: e.body, alive: e.alive }); for (const d of g.drones) if (d.alive) all.push(d);
  for (let k = shots.length - 1; k >= 0; k--) {
    const r = shots[k], own = r.who === g.me ? 'me' : r.who.id, list = r.decide ? all.filter((t) => t.id !== own) : [];
    for (let i = 0; i < 6 && !r.s.dead; i++) { const h = P.stepShot(r.s, i ? 0 : dt, list); for (const m of r.s.marks) mark(m); r.s.marks.length = 0; if (!h) break; if (h.kind === 'world') mark(h); else { if (h.kind === 'player') A.sfx('hit.body', { p: h.p }); g.hit(r, h); if (!g) return; } }
    if (r.s.dead || r.s.t > 3) shots.splice(k, 1);
  }
}

/* ================================================================== sounds and small effects of moving bodies */
function moveFx(x, ev, own, landV = 5) {
  const b = x.body, p = own ? undefined : [b.p[0], b.p[1] + .3, b.p[2]], o = p ? { p, hrtf: true } : {}, link = x.kind === 'link', feet = [b.p[0], b.p[1] + .05, b.p[2]];
  if (ev & EV.JUMP) A.sfx('jump', o); if (ev & (EV.JET | EV.WALL)) { A.sfx(link ? 'thruster' : 'thruster2', o); x.jetT = .22; if (own) puff(b, .5); } if (ev & EV.DASH) { A.sfx('thruster2', { ...o, rate: 1.2 }); x.jetT = .2; fx.dust(feet, [-b.v[0] * .2, .6, -b.v[2] * .2], .8); }
  if (ev & EV.LAND) { A.land(b.surf, landV, p, link); if (landV > 3) fx.dust(feet, [0, .5, 0], clamp(landV / 12, .2, 1)); if (own) you.dv -= clamp(landV * .11, .1, 1.5); } if (ev & EV.SLIDE) A.sfx(link ? 'chair.drift' : 'slide', o); if (ev & EV.MANTLE) A.sfx('cloth', o);
  if (ev & EV.HOOK) A.sfx('grapple.launch', o); if (ev & EV.HIT_HOOK) A.sfx('grapple.hit', { p: [...b.hp] }); if (ev & EV.UNHOOK) A.sfx('grapple.release', o);
}
const puff = (b, k) => fx.jet([b.p[0], b.p[1] + .35, b.p[2]], [0, -1, 0], k);
function steps(x, own, dt) { const b = x.body, sp = Math.hypot(b.v[0], b.v[2]); if (x.kind === 'link') { chairs[x.id]?.tick(b.ground ? sp : sp * .3, { p: own ? undefined : b.p, ground: b.ground, jet: b.hover || x.jetT > 0, turn: 0 }); return; } if (!b.ground || b.slide || sp < .8) { x.stepD = 1.1; return; } x.stepD += sp * dt; const run = sp > 6; if (x.stepD > (run ? 2.35 : b.crouch ? 1.5 : 1.8)) { x.stepD = 0; if (!b.crouch || own) A.step(b.surf || 'deck', run, own ? null : [b.p[0], b.p[1], b.p[2]], !own); } }
function rope(x, own) {
  const b = x.body, on = own || !g.online ? b.hook > 0 : !!ropes[x.id], to = own || !g.online ? b.hp : ropes[x.id]; if (!on) { if (x.roped) { x.roped = false; fx.grappleEnd(x.id); } return; } x.roped = true; let from; if (own) { v1.set(.28, -.26, -.55).applyMatrix4(G.camera.matrixWorld); from = [v1.x, v1.y, v1.z]; } else from = [b.p[0], b.p[1] + 1.1, b.p[2]];
  const k = b.hook === 1 && b.hookLen ? clamp(1 - b.hookT / (b.hookLen / P.MOVE.hookFly)) : 1; fx.grapple(from, [lerp(from[0], to[0], k), lerp(from[1], to[1], k), lerp(from[2], to[2], k)], x.id);
}
function theirFx(x, e) { if (!x) return; if (e.k === 'reload') { x.av?.reload(2.4); A.gunSfx(x.arms.gun, 'magOut', { p: chest(x.body), hrtf: true }); } else if (e.k === 'grapple') { ropes[x.id] = [...e.a]; moveFx(x, EV.HOOK, false); } else if (e.k === 'unhook') { delete ropes[x.id]; moveFx(x, EV.UNHOOK, false); } else if (e.k === 'ev') moveFx(x, e.a[0] | 0, false, e.a[1] || 4); else if (e.k === 'taunt') { hud.note(`${x.name} taunts you`); x.taunt = 1; } }
const PART = { bolt_open: 'boltOpen', bolt_close: 'boltClose', mag_out: 'magOut', mag_in: 'magIn', rack: 'rack' };
function gunSound(n, id, v) {
  if (v !== view || !g) return; if (PART[n]) { A.gunSfx(id, PART[n]); if (v.link && n === 'mag_out') A.sfx('servo', { vol: .5 }); } else if (n === 'eject') { v.ejectWorld(v1, G.camera); v2.set(1, .5, .15).applyQuaternion(G.camera.quaternion).multiplyScalar(2.4 + rand()); const b = g.me.body.v; if (!v.lens) fx.shell([v1.x, v1.y, v1.z], [v2.x + b[0], v2.y + 1.2 + b[1], v2.z + b[2]], id); A.sfx('shell', { delay: .45, vol: .7 }); } else if (n === 'swap') A.sfx('swap'); else if (n === 'raised') A.sfx('gear', { vol: .6 }); else if (n === 'scope_in') A.sfx('scope.in'); else if (n === 'scope_out') A.sfx('scope.out');
}

/* ================================================================== my own turn: read, move, look, shoot */
const inp = P.newInput(), eye = [0, 0, 0], dir = [0, 0, 0], stuntOut = { dh: 0, dflip: 0, droll: 0, k: 0 };
const hipFov = () => { const a = G.camera.aspect; return a < 1.45 ? Math.min(88, 2 * Math.atan(Math.tan(ctl.fov * Math.PI / 360) * 1.45 / a) * 180 / Math.PI) : ctl.fov; }, scopedFov = (id) => (you.zoom ? P.GUNS[id].fov2 : P.GUNS[id].fov);
const state = (fire) => { const e = g.me; return { gun: e.arms.gun, scoped: e.scoped, scopeK: e.arms.scopeK, trick: e.trick || undefined, trickK: e.trickK, flip: you.flip, roll: you.roll, behind: e.behind, sprint: e.sprint, fire, reload: !!e.arms.reload }; };
function sight(b) { /* who can be seen: a few rays, not every frame */
  visT = .07; targets = []; P.eyeOf(b, eye); vis.foe = false; vis.who = []; for (const f of g.foes) { if (!f.alive) continue; const c = chest(f.body), up = [c[0], c[1] + .45, c[2]]; if (P.clear(eye, c) || P.clear(eye, up)) { vis.foe = true; vis.who.push(f); targets.push(f); } } for (const d of g.drones) if (d.alive && Math.hypot(d.p[0] - eye[0], d.p[2] - eye[2]) < 110 && P.clear(eye, d.p)) targets.push(d);
}
function myTurn(dt) {
  const me = g.me, b = me.body, a = me.arms, t = g.clock(), link = me.kind === 'link', canMove = g.phase === 'live' && me.alive, f = other(), cam = G.camera, sp = Math.hypot(b.v[0], b.v[2]);
  if ((visT -= dt) <= 0) sight(b); const gun = P.GUNS[a.gun]; I.setView({ fov: cam.fov, aspect: cam.aspect, ammo: a.reload ? -1 : a.ammo[a.gun], speed: sp }); I.setNav({ on: nav.on, label: nav.label });
  if (link && (prT -= dt) <= 0) { prT = .05; P.eyeOf(b, eye); cam.getWorldDirection(v1); if (you.aim) v1.set(...you.aim); pr = probe(b, eye, [v1.x, v1.y, v1.z], (vis.who || []).filter((x) => x.alive).map((x) => x.body.p)); I.setProbe(pr.kind === 'none' ? null : { ...pr }); } else if (!link) I.setProbe(null);
  const R = I.readInput(dt, b); if (input.scoped && (a.reload || !canMove)) I.setScope(false);
  /* look */
  const tl = targets.map((x) => (x.drone ? { p: x.p, r: .4, vis: true } : { p: chest(x.body), r: .42, vis: true })), as = I.assist({ h: you.h, p: you.p, eye: P.eyeOf(b, eye), fov: cam.fov, dh: R.dh, dp: R.dp, spinH: R.spinH }, tl, dt); you.h = P.wrap(you.h + as.dh); you.p = clamp(you.p + as.dp, -1.5, 1.5); you.on = as.w > .5 * (I.assistStrength() || 1);
  /* recoil comes back by itself, the scope breathes */
  you.vh += (-you.rh * 170 - you.vh * 21) * dt; you.vp += (-you.rp * 150 - you.vp * 19) * dt; you.rh += you.vh * dt; you.rp += you.vp * dt; you.sway = damp(you.sway, R.scope ? (R.steady ? .12 : 1) * (sp > .6 ? 1.7 : 1) * (b.crouch ? .6 : 1) : 0, 7, dt); swayT.a += dt; const w = you.sway * .0021, sx = (Math.sin(swayT.a * 1.13) + Math.sin(swayT.a * 2.31) * .4) * w, sy = (Math.sin(swayT.a * .87 + 1) + Math.sin(swayT.a * 1.93) * .35) * w;
  /* tricks: flips and rolls turn the body, spins come with the input */
  if (R.trick && canMove) { if (/^\d+$/.test(R.trick)) { me.trick = R.trick; A.sfx('spin', { vol: .7 }); } else you.stunt = newStunt(R.trick, I.spin.dir || 1); }
  let df = 0, dr = 0; me.behind = false; if (you.stunt) { const on = stepStunt(you.stunt, dt, stuntOut); df = stuntOut.dflip; dr = stuntOut.droll; you.flip += df; you.roll += dr; me.trick = you.stunt.id; me.trickK = stuntOut.k; me.behind = you.stunt.id === 'behind'; if (!you.stunt.on || !on) { you.stunt = null; you.flip = you.roll = 0; } } else if (!I.spin.on) me.trick = ''; else me.trickK = R.spin;
  /* move */
  Object.assign(inp, { mx: R.mx, mz: R.mz, jump: R.jump, crouch: R.crouch, sprint: R.sprint, dash: R.dash, grapple: R.grapple, gp: null }); if (R.manual || R.grapple) { nav.stop(); you.circle = false; } if (R.grapple && link && you.aim) { P.eyeOf(b, eye); inp.gp = [eye[0] + you.aim[0] * 36, eye[1] + you.aim[1] * 36, eye[2] + you.aim[2] * 36]; }
  if (R.go && canMove) goTo(R.go, b, f);
  if (nav.on && canMove) { const j = inp.jump, c = inp.crouch; nav.drive(b, dt, inp); inp.jump ||= j; inp.crouch ||= c; if (you.weave && nav.status === 'roll' && vis.foe && sp > 3 && b.ground) { const k = Math.sin(t * 5.2) * .5; inp.mx = clamp(inp.mx + k, -1, 1); } if (nav.status === 'failed') hud.note('No way there'); }
  if (!canMove) Object.assign(inp, { mx: 0, mz: 0, jump: false, crouch: false, dash: false, grapple: false }); else if (you.blind > 0) you.blind -= dt;
  b.h = you.h; b.pitch = you.p; b.scoped = a.scopeK > .5; me.sprint = !!inp.sprint && (Math.abs(inp.mz) + Math.abs(inp.mx) > .1); P.step(b, inp, dt); if (b.ev) { moveFx(me, b.ev, true, Math.abs(b.landHit || b.landV || 4)); const k = b.ev & (EV.JUMP | EV.JET | EV.LAND | EV.DASH | EV.SLIDE | EV.WALL | EV.MANTLE); if (g.online && k && canMove) g.fx('ev', [k, Math.abs(b.landHit || 0)]); } steps(me, true, dt); me.jetT -= dt;
  if (b.out && me.alive && g.phase === 'live') { fx.splash([b.p[0], P.SEA, b.p[2]], 1); g.out(); if (!g || you.dead) return; if (g.online) die(null, true); return; }
  /* gun */
  const sw = typeof R.swap === 'number' ? GUN_LIST[R.swap] : R.swap === 'next' ? GUN_LIST[(GUN_LIST.indexOf(a.gun) + 1) % 3] : R.swap === 'prev' ? a.last : null; let swapped = false; if (sw && canMove && g.swap(sw)) { swapped = true; view.cancel(); view.set(sw); I.setScope(false); you.zoom = false; }
  if (R.reload && canMove && g.reload()) { view.reload(a.ammo[a.gun] === 0); I.setScope(false); if (g.online) g.fx('reload'); } if (R.zoom && gun.fov2 !== gun.fov) { you.zoom = !you.zoom; A.sfx('scope.in', { vol: .5, rate: 1.3 }); marks(); } if (R.inspect) view.inspect(); if (R.taunt && canMove) { view.flourish(); if (g.online) g.fx('taunt'); }
  tickArms(a, t, dt, R.scope && !a.reload && canMove); me.scoped = a.scopeK > .5; me.trk.feed(b, { dh: as.dh, dt, scoped: me.scoped, weaponSwap: swapped, dflip: df, droll: dr, behind: me.behind, enemy: f?.alive ? f.body.p : null });
  /* camera */
  you.dv += (-you.dip * 210 - you.dv * 20) * dt; you.dip += you.dv * dt; const k = ss(clamp(view.scopeK ?? a.scopeK)), hip = hipFov() + (me.sprint && b.ground ? 2.5 : 0); you.fov = damp(you.fov, scopedFov(a.gun), 26, dt); cam.fov = 2 * Math.atan(lerp(Math.tan(hip * Math.PI / 360), Math.tan(you.fov * Math.PI / 360), k)) * 180 / Math.PI; if (k < .02) you.fov = scopedFov(a.gun);
  const lean = clamp((b.v[0] * -Math.cos(you.h) + b.v[2] * Math.sin(you.h)) * -.0022, -.02, .02) * (1 - k); cam.position.set(b.rp[0], b.rp[1] + b.eye + b.lift + you.dip * .11, b.rp[2]); e1.set(clamp(you.p + you.rp + sy, -1.56, 1.56), you.h + you.rh + sx + Math.PI, 0); cam.quaternion.setFromEuler(e1); if (you.flip || you.roll || lean) { e1.set(you.flip, 0, you.roll + lean); cam.quaternion.multiply(q1.setFromEuler(e1)); } cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  /* the shot goes where the crosshair is: the middle, or the cursor in cursor look */
  const T = Math.tan(cam.fov * Math.PI / 360); v2.set(R.aim.x * T * cam.aspect, R.aim.y * T, -1).applyQuaternion(cam.quaternion).normalize(); (you.aim ||= [0, 0, 0])[0] = v2.x; you.aim[1] = v2.y; you.aim[2] = v2.z; you.ax = R.aim.x; you.ay = R.aim.y;
  if (R.fire) you.fireBuf = .16; else you.fireBuf -= dt; let fired = false; if (you.fireBuf > 0 && canMove) { if (fireArms(a, t)) { fired = true; you.fireBuf = 0; shoot(Math.atan2(v2.x, v2.z), Math.asin(clamp(v2.y, -1, 1))); if (!g) return; } else if (a.ammo[a.gun] <= 0 && !a.reload) { you.fireBuf = 0; A.gunSfx(a.gun, 'dry'); if (g.reload()) { view.reload(true); I.setScope(false); if (g.online) g.fx('reload'); } } }
  view.tick(dt, { vel: b.v, h: you.h, ground: b.ground, swayX: as.dh, swayY: as.dp, scoped: input.scoped && !a.reload, sprint: me.sprint, crouch: b.crouch, trick: me.behind ? 'behind' : you.stunt ? 'flip' : I.spin.on ? 'spin' : null }); g.send(state(fired), false);
  me.tape.rec(t, b, { gun: GUN_LIST.indexOf(a.gun), scoped: me.scoped, fire: fired, flip: you.flip, roll: you.roll }); rope(me, true);
  G.scope = view.lens ? k : 0; G.spin = clamp(Math.abs(as.dh) / Math.max(dt, .001) / 14) * (I.spin.on ? 1 : .4); G.speed = clamp((Math.hypot(b.v[0], b.v[1], b.v[2]) - 9) / 10); marks();
  if (b.hover) { const q = [b.p[0], b.p[1] + .3, b.p[2]]; fx.jet([q[0] + Math.cos(you.h) * .3, q[1], q[2] - Math.sin(you.h) * .3], [0, -1, 0], dt); fx.jet([q[0] - Math.cos(you.h) * .3, q[1], q[2] + Math.sin(you.h) * .3], [0, -1, 0], dt); }
}
function goTo(go, b, f) {
  if (go.stop) { nav.stop(); you.circle = false; return; } let x = go.x, y = go.y, z = go.z, kind = go.kind; if (!go.has) { /* a tap on the picture (touch) or a click with nothing under it */ v1.set(go.sx, go.sy, .5).unproject(G.camera).sub(G.camera.position).normalize(); const q = probe(b, P.eyeOf(b, eye), [v1.x, v1.y, v1.z], []); if (!Number.isFinite(q.x) || q.kind === 'none' || q.kind === 'blocked') { hud.note('No way there'); A.ui('error'); return; } x = q.x; y = q.y; z = q.z; kind = q.kind; }
  if (kind === 'blocked') { hud.note('No way there'); A.ui('error'); return; } if (kind === 'player' && f) { /* circle: go to a place beside him */ const a = Math.atan2(b.p[0] - x, b.p[2] - z) + (rand() < .5 ? 1 : -1) * 1.1, r = clamp(Math.hypot(b.p[0] - x, b.p[2] - z) * .8, 6, 24); x += Math.sin(a) * r; z += Math.cos(a) * r; }
  if (nav.goTo([x, y, z], b)) { you.weave = go.strafe; A.ui('click'); goal.p = [x, y, z]; goal.t = 1; } else { hud.note('No way there'); A.ui('error'); }
}
/* the ring on the deck: where the chair is going */
const goal = { p: null, t: 0, o: null }; function goalRing(dt) { if (!goal.o) { const m = new THREE.MeshBasicMaterial({ color: 0x35e6ff, transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide }); goal.o = new THREE.Mesh(new THREE.RingGeometry(.52, .6, 40).rotateX(-Math.PI / 2), m); goal.o.renderOrder = 5; G.scene.add(goal.o); } const on = g && !replay && !g.watch && nav.on && goal.p; goal.o.visible = !!on; if (!on) return; goal.t = Math.max(0, goal.t - dt * 3); goal.o.position.set(goal.p[0], goal.p[1] + .04, goal.p[2]); goal.o.scale.setScalar(1 + goal.t * 1.2 + Math.sin(clockT * 5) * .05); }

/* ================================================================== cameras that are not mine */
function look(p, at, fov) { const c = G.camera; c.position.set(p[0], p[1], p[2]); c.up.set(0, 1, 0); c.lookAt(at[0], at[1], at[2]); if (Math.abs(c.fov - fov) > .01) { c.fov = fov; } c.updateProjectionMatrix(); c.updateMatrixWorld(); }
function deadCam(dt) {
  you.dead += dt; const b = g.me.body, me = g.me, c = you.sea ? [clamp(b.p[0], -46, 46), 3, b.p[2]] : [b.p[0], b.p[1] + 1, b.p[2]], k = you.killer?.body.p, a = k ? Math.atan2(c[0] - k[0], c[2] - k[2]) : you.h + Math.PI, r = lerp(2.2, 4.4, ss(clamp(you.dead / 1.6))), want = [c[0] + Math.sin(a) * r + Math.cos(a) * .8, c[1] + .9 + you.dead * .25, c[2] + Math.cos(a) * r - Math.sin(a) * .8]; let q = want; for (const s of [1, .7, .4, .15]) { q = [lerp(c[0], want[0], s), lerp(c[1], want[1], s), lerp(c[2], want[2], s)]; if (P.clear(c, q)) break; }
  for (let i = 0; i < 3; i++) you.camP[i] = damp(you.camP[i], q[i], 7, dt); const m = ss(clamp((you.dead - .5) / .9)), t = k ? [lerp(c[0], k[0], m * .55), lerp(c[1], k[1] + 1, m * .55), lerp(c[2], k[2], m * .55)] : c; look(you.camP, t, 58); if (!you.sea) drawPerson({ ...me, av: me.av, alive: false }, dt); G.scope = 0; G.spin = 0;
}
function watchCam(dt) {
  const e = g.all[watchI % g.all.length]; if (!e) return; const b = e.body, c = [b.p[0], b.p[1] + b.eye + .15, b.p[2]], d = P.dirOf(b.h, b.pitch * .8, dir), want = [c[0] - d[0] * 2.7 - Math.cos(b.h) * .65, c[1] - d[1] * 2.7 + .3, c[2] - d[2] * 2.7 + Math.sin(b.h) * .65]; let q = want; for (const s of [1, .7, .4, .15]) { q = [lerp(c[0], want[0], s), lerp(c[1], want[1], s), lerp(c[2], want[2], s)]; if (P.clear(c, q)) break; }
  const k = 1 - Math.exp(-14 * dt), far = Math.hypot(q[0] - you.camP[0], q[2] - you.camP[2]) > 9; for (let i = 0; i < 3; i++) you.camP[i] = far ? q[i] : lerp(you.camP[i], q[i], k); if (far) G.cut(); look(you.camP, [c[0] + d[0] * 20, c[1] + d[1] * 20, c[2] + d[2] * 20], 58);
}
/* behind the menu: slow shots of the deck, both sides waiting for each other */
const SHOTS = [[[-9, 1.5, 24], [-6.5, 1.7, 21], [2, 1.7, -14], 40], [[25, 9, 44], [17, 11, 47], [-12, 3, -4], 46], [[13.5, 1.2, -31], [11, 1.4, -27], [-13, 5.5, 6], 44], [[-31, 14, -30], [-31, 12, -18], [6, 0, 12], 44]]; let shotI = 0, shotT = 0;
const pose = { link: { p: [-3.6, 0, 16.4], h: 2.55 }, hands: { p: [3.4, 0, 9.5], h: 3.3 } };
function menuCam(dt) {
  shotT += dt; if (shotT > 13) { shotT = 0; shotI = (shotI + 1) % SHOTS.length; G.cut(); G.flash = 0; } const [a, b, c, f] = SHOTS[shotI], k = shotT / 13; look([lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], c, f);
  for (const [slot, kind] of [['a', 'link'], ['b', 'hands']]) { const av = people[slot + skinOf(kind, menu.state.chair)], q = pose[kind]; if (!av) continue; av.root.visible = true; av.set({ p: q.p, h: q.h, pitch: Math.sin(clockT * .4) * .05, v: [0, 0, 0], ground: true, crouch: false, gun: 'longhorn', scoped: false, alive: true, face: q.h }, dt || .016); } A.listener([G.camera.position.x, G.camera.position.y, G.camera.position.z], Math.atan2(c[0] - a[0], c[2] - a[2]));
}
let round = null, slowT = 1;
function replayFrame(dt) {
  const r = replay, was = r.stage, on = r.tick(dt), c = r.cam; if (!on) { round?.end(); round = null; showEnd(); return 1; } if (r.stage !== was && r.stage === 'hit') G.cut(); look(c.p, c.look, c.fov);
  for (const e of [r.by, r.id]) { const s = e.tape.at(Math.min(r.time, e.tape.t1)); if (!s) continue; e.av.root.visible = true; const hit = e === r.id && r.stage === 'hit'; if (hit && !r.landed) { r.landed = true; e.av.tagOut(); fx.tagOut(chest({ p: s.p, tall: e.body.tall }), colorOf(e)); fx.burst(r.shot.p, colorOf(e), 1.2); A.sfx('tagOut'); A.sfx('hit'); } drawPerson({ ...e, av: e.av, alive: !(hit || r.landed && e === r.id), sprint: false, behind: false, jetT: 0 }, dt * slowT, { ...s, gun: GUN_LIST[s.gun] || r.shot.gun, face: s.h, alive: !(r.landed && e === r.id) }); }
  if (r.stage === 'fly') { if (!r.fired) { r.fired = true; r.by.av.fire(); r.by.av.muzzle(v1); fx.muzzle([v1.x, v1.y, v1.z], r.shot.d, r.shot.gun, false); A.shot(r.shot.gun, r.shot.o, false); round = fx.bullet(1.5); G.cut(); } round.set(r.bullet, r.shot.d, dt); slowT = .12; G.slow = damp(G.slow, 1, 8, dt); G.ripple(r.bullet[0], r.bullet[1], r.bullet[2], .22); } else { if (r.stage === 'hit') { round?.end(); round = null; } slowT = r.stage === 'hit' ? .35 : 1; G.slow = damp(G.slow, r.stage === 'hit' ? .5 : .25, 5, dt); }
  return slowT;
}

/* ================================================================== one frame */
let last = 0, errN = 0;
function frame(now) {
  requestAnimationFrame(frame); const real = Math.min(.25, (now - last) / 1000 || .016), dt = Math.min(.05, real); last = now; clockT += dt; try { tick(dt); } catch (e) { if (errN++ < 5) console.error(e); } }
function tick(dt) {
  let slow = 1; if (g && I.wheel.on && (g.watch || !g.me.alive)) I.closeWheel(); paused = !!g && !g.online && (!input.playing || menu.screen === 'click') && !replay && !g.shown; G.hurt = Math.max(0, G.hurt - dt * 1.3); G.flash = Math.max(0, G.flash - dt * 1.8);
  if (g && replay) slow = replayFrame(dt); else if (g && !paused && !g.shown) play(dt); else if (g?.shown) { slow = .3; endCam(dt); } else if (!g) menuCam(dt); if (paused) slow = 0;
  if (!paused) { M.tick(dt * slow, clockT, G.camera.position); if (g && !g.shown) drones.tick(g.drones, dt * slow); fx.tick(dt * slow); } goalRing(dt); G.viewVisible = !!(view?.root.visible && !replay && !g?.shown); const c = G.camera; c.updateMatrixWorld(); G.render(paused ? 0 : dt);
}
function endCam(dt) { G.scope = G.spin = 0; for (const e of g.all) if (e.av) e.av.root.visible = false; shotT += dt * .4; const a = shotT * .12, p = [Math.sin(a) * 34, 15, Math.cos(a) * 46]; look(p, [0, 1, 0], 44); }
function play(dt) {
  const me = g.me; g.tick(dt); if (!g) return; const f = other(); if (lastEnd && (endT -= dt) <= 0) { finish(); if (!g || replay || g.shown) return; }
  for (const e of g.all) { if (e === me && !g.watch) continue; const b = e.body; e.jetT -= dt; e.fireT += dt; if (!g.online && b.ev) moveFx(e, b.ev, false, Math.abs(b.landHit || 4)); if (e.alive || e.av.disT > 0) drawPerson(e, dt); steps(e, false, dt); rope(e, false); if (e.kind === 'link' && (b.hover || e.jetT > 0) && e.alive && e.av.getJets) for (const j of e.av.getJets()) fx.jet(j.p, j.d, dt); e.tape.rec(g.clock(), b, { gun: GUN_LIST.indexOf(e.arms.gun), scoped: e.scoped, fire: e.fireT < .03, flip: e.flip, roll: e.roll }); }
  if (g.watch) watchCam(dt); else if (you.dead) deadCam(dt); else if (me.alive || g.phase === 'count') myTurn(dt); if (!g) return; runShots(dt); if (!g) return;
  const c = G.camera; c.getWorldDirection(v3); A.listener([c.position.x, c.position.y, c.position.z], Math.atan2(v3.x, v3.z), Math.asin(clamp(v3.y, -1, 1))); A.setSpace(me.body.p[1] < -1.2 && !g.watch ? 1 : 0); A.ambienceMix(Math.max(0, c.position.y), Math.hypot(...me.body.v)); drawHud(dt, f);
}
/* names over the heads of your own team, also through walls: nobody has to guess who is a friend */
const tags = []; function nameTags() { tags.length = 0; if (!g.teams || replay) return tags; const c = G.camera; for (const e of g.watch ? g.all : g.mates) { if (!e.alive || (g.watch && e === g.all[watchI % g.all.length])) continue; v2.set(e.body.p[0], e.body.p[1] + e.body.tall + .38, e.body.p[2]); const d = v2.distanceTo(c.position); v2.project(c); if (v2.z > 1 || Math.abs(v2.x) > 1.05 || Math.abs(v2.y) > 1.05) continue; tags.push({ id: e.id, name: e.name, x: (v2.x + 1) / 2, y: (1 - v2.y) / 2, d, side: sideOf(e.team), hp: e.hp }); } return tags; }
const HS = { me: {}, foe: null, map: {} }; let hudRange = 0, rangeT = 0;
function drawHud(dt, f) {
  const me = g.watch ? g.all[0] || g.me : g.me, a = g.me.arms, q = P.GUNS[a.gun], b = g.me.body, t = g.clock(); if ((rangeT -= dt) <= 0 && me.scoped && you.aim) { rangeT = .1; const h = P.ray(P.eyeOf(b, eye), you.aim, 300); hudRange = h ? h.t : 0; }
  Object.assign(HS.me, { name: me.name, kind: me.kind, score: me.score, hp: g.me.hp, fuel: b.fuel / P.MOVE.fuel, gun: g.watch ? '' : q.name, ammo: a.ammo[a.gun], mag: q.mag, alive: g.me.alive || g.phase === 'count', scoped: g.me.scoped, reload: a.reload ? clamp(1 - (a.reload - t) / (a.ammo[a.gun] ? q.reload : q.reloadEmpty), .01, .99) : 0 });
  HS.foe = f ? { name: f.name, kind: f.kind, score: f.score } : g.online ? null : { name: 'Drones', kind: 'range', score: g.drones.filter((d) => d.alive).length }; const foes = []; for (const x of g.foes) if (x.alive && (vis.who?.includes(x) || x.fireT < 1.2)) foes.push([x.body.p[0], x.body.p[2]]);
  HS.tags = nameTags(); if (g.teams) { const t = g.myTeam, n = (q) => { const l = g.all.filter((e) => e.team === q); return `${l.filter((e) => e.alive).length} of ${l.length} on deck`; }; Object.assign(HS.me, { name: TEAM_NAMES[t], side: sideOf(t), tag: g.watch ? n(t) : `Your team, ${n(t).replace(' on deck', '')}`, score: g.total(t) }); HS.foe = { name: TEAM_NAMES[1 - t], side: sideOf(1 - t), tag: n(1 - t), score: g.total(1 - t) }; } else { HS.me.side = toneOf(me); HS.me.tag = undefined; if (f) HS.foe.side = toneOf(f); }
  HS.map = { x: b.p[0], z: b.p[2], h: you.h, foes, mates: g.teams && !g.watch ? g.mates.filter((e) => e.alive).map((e) => [e.body.p[0], e.body.p[2]]) : null, warm: g.teams && g.myTeam === 0, go: nav.on && goal.p ? [goal.p[0], goal.p[2]] : null }; Object.assign(HS, { time: g.left === Infinity ? null : Math.max(0, g.left), goal: g.goal, goalText: g.sudden ? 'Next tag-out wins' : g.goal ? '' : g.mode === 'trick' ? 'Best tricks win' : 'Drones up', ping: g.online ? net.ping : undefined, spectators: g.online ? net.watchers : 0, air: !b.ground, spin: g.me.trk.yaw * 180 / Math.PI, range: hudRange, scopeOverlay: true, spread: clamp(P.spreadOf(a.gun, b, a.scopeK) / .03), aimX: you.ax || 0, aimY: you.ay || 0, onTarget: you.on, respawn: g.me.alive || lastEnd || g.phase !== 'live' ? 0 : g.me.respawn, watching: g.watch ? g.all[watchI % g.all.length]?.name || 'the deck' : '', final: !!replay });
  hud.set(HS, dt); if (boardOn) board();
}
const helped = (e) => { const p = e && [...(net.players?.values?.() || net.players || [])].find((q) => q.id === e.id || q.id === e.nid) || (g.watch ? null : net.enemy); return p ? p.assist ? 'On' : 'Off' : ''; }; /* what a player set is shown to everyone */
function teamBoard() { const t = g.myTeam, L = [t, 1 - t].map((q) => g.all.filter((e) => e.team === q).sort((a, b) => b.score - a.score)), s = (e) => (e ? `${e.name}  ${e.score}` : ''); hud.board(Array.from({ length: Math.max(L[0].length, L[1].length) }, (_, i) => [String(i + 1), s(L[0][i]), s(L[1][i])]), [{ name: `${TEAM_NAMES[t]} ${g.total(t)}`, kind: sideOf(t) }, { name: `${TEAM_NAMES[1 - t]} ${g.total(1 - t)}`, kind: sideOf(1 - t) }]); }
function board() { if (g.teams) return teamBoard(); const a = g.watch ? g.all[0] : g.me, b = g.foe, x = a?.stat || {}, y = b?.stat || {}; hud.board([['Tag-outs', String(x.tagouts || 0), String(y.tagouts || 0)], ['Shots hit', `${x.hits || 0} of ${x.shots || 0}`, `${y.hits || 0} of ${y.shots || 0}`], ['Best trick', String(x.best || 0), String(y.best || 0)], ['Aim assist', g.watch ? helped(a) : I.assistStrength() ? Math.round(I.assistStrength() * 100) + '%' : 'Off', b && g.online ? helped(b) : '']], [{ name: a.name, kind: toneOf(a) }, b ? { name: b.name, kind: toneOf(b) } : { name: 'Drones', kind: 'range' }]); }

/* ================================================================== menus */
const nice = (e) => ({ full: 'That match is full.', idle: 'You were away for too long, so your place was given up.', busy: 'All decks are busy right now. Try again in a few minutes.', failed: 'The match server does not answer. Check the connection and try again.', 'old version': 'There is a newer version of the game. Reload the page.', lost: 'The connection was lost.', replaced: 'The game was opened in another tab.' }[e] || 'That did not work. Try again.');
const meFor = (who) => ({ size: who.size || 1, name: who.name || (who.side === 'link' ? 'Mind' : 'Hands'), kind: who.side === 'link' ? 'link' : 'hands', chair: menu.state.chair, account: (() => { try { return localStorage.getItem('rolln-island') || ''; } catch { return ''; } })() /* only to keep Zach's name his */, assist: I.isTouch || who.side === 'link' ? (I.isTouch ? ctl.tAssist : ctl.assist) > 0 : false });
addEventListener('keydown', (e) => { if (e.code === 'KeyM' && (I.input.playing || A.isMuted()) && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) menu.toast(A.toggleMute() ? 'Sound off. Press M to turn it on.' : 'Sound on'); }); /* M mutes, but only in play (names and codes are typed in the menus) */
const sound = () => A.initAudio({ muteKey: null }).then((ok) => { if (ok !== false) { applySettings(); A.ambience(true); if (!g) A.music('menu'); } });
function lobby() { const s = net.self, o = net.enemy, twin = s && o && s.kind === o.kind, tone = (p) => (!twin || net.size > 1 ? p.kind : p.kind === 'link' && s.chair !== o.chair ? (p.chair === 'billy' ? 'hands' : 'link') : sideOf(p.team)); if (net.players.some((p) => p.kind === 'link' && p.chair === 'billy')) needBilly(); const v = (p) => p && { tone: tone(p), id: p.id, team: p.team, me: p.id === net.id, on: p.on !== false, name: p.name, kind: p.kind, chair: p.chair, bot: !!p.bot, ready: p.ready, ping: p.id === net.id ? net.ping : p.ping, assist: p.assist ? 'Aim assist on' : 'No aim assist' }; menu.lobby({ size: net.size, fill: net.fill, level: net.level, startAt: net.startAt, people: net.size > 1 ? net.players.map((p) => v(p)) : null, code: net.code, pub: net.pub, host: net.host === net.id, mode: net.opts?.mode || 'duel', me: v(s), foe: v(o) || null }); }
async function connect(job, back) { sound(); menu.show('loading', { p: .5, text: 'Connecting', cancel: true }); try { await job; if ((net.spectator || net.size > 1) && ['live', 'count', 'pause', ...(net.spectator ? ['end'] : [])].includes(net.phase)) { if (!g) begin(new OnlineGame(net, onEvent)); } else if (!g) { menu.show('lobby'); lobby(); } } catch (e) { if (e.message === 'left') return; if (back) menu.show('join', { code: back, error: nice(e.message) }); else menu.error(nice(e.message), { retry: () => menu.show('title'), retryText: 'Back' }); } }
Object.assign(menuCb, {
  quick: (who) => connect(net.quick(meFor(who))), create: (who) => connect(net.join(newCode(), meFor(who))), join: (code, who) => connect(net.join(code, meFor(who)).catch((e) => { if (e.message !== 'full') throw e; /* every seat is taken: watch instead */ return net.join(code, { ...meFor(who), watch: true }).then((r) => { menu.toast('The match is full. You are watching.'); return r; }); }), code),
  /* one click for the kind of private match: 1v1, teams, or teams with a bot in every empty seat */
  host: (who) => connect(net.join(newCode(), meFor(who)).then((r) => { if (who.fill) net.options({ size: who.size, fill: true, level: who.level }); return r; })), format: (o) => { if (net.online) net.options(o); },
  chair: (k) => { if (net.online && !g) net.options({ chair: k }); if (k === 'billy') needBilly(); if (!g) { hideAll(); cast('a', 'link', k); } },
  practice: (o) => { sound(); net.leave(); lastPractice = o; begin(new LocalGame({ mode: o.mode || 'duel', level: o.level || 'pro', name: o.name || 'You', kind: o.side === 'link' ? 'link' : 'hands', chair: menu.state.chair }, onEvent)); },
  ready: (v) => net.ready(v), side: (k) => { if (net.online && !g) net.options({ kind: k, assist: meFor({ side: k }).assist }); }, mode: (k) => { if (net.online) net.options({ mode: k }); }, size: (n) => { if (net.online) net.options({ size: n }); }, team: (t) => { if (net.online) net.options({ team: t }); }, name: (n) => { if (net.online) net.options({ name: n }); }, secsTo: (at) => Math.max(0, Math.ceil((at - net.time()) / 1000)), leave: () => { stopGame(); net.leave(); A.music('menu'); },
  rematch: () => { if (g?.online) net.rematch(); else menuCb.practice(lastPractice); }, resume: () => { if (!g) return; menu.hide(); I.setPlaying(true, { online: g.online, watch: g.watch }); }, quit: () => { if (g?.online && !g.shown && !g.watch) net.forfeit(); toTitle(); }, restart: () => menuCb.practice(lastPractice), quality: (k) => { G.setTier(k === 'auto' ? 'auto' : { low: 1, medium: 2, high: 3 }[k]); }, sound: (n) => A.ui({ tick: 'hover', done: 'confirm', open: 'equip', pick: 'confirm' }[n] || n || 'click'),
});
let lastPractice = { mode: 'duel', level: 'pro', side: 'hands' };
I.initInput(canvas, {
  onWheel: () => hud.wheel(), onPause: () => { if (!g || replay || g.shown || !input.playing) return; I.setPlaying(false); menu.show('pause', { online: g.online, teams: g.teams }); }, onScore: (on) => { boardOn = on; if (!on) hud.board(null); }, onSound: (n) => A.ui({ tick: 'hover', open: 'equip', pick: 'confirm' }[n] || 'click'), onSettings: () => { if (entered) applySettings(); },
  onTouch: () => { menuCb.side(menu.state.side); /* the tap that told us still has to reach its button, so the menu is redrawn a moment later */ setTimeout(() => menu.refresh(), 450); },
  onLock: (on) => { if (!g || replay || g.shown || (!on && input.mode === 'touch')) return; if (on) { if (menu.screen === 'click') menu.hide(); } else if (input.playing && !menu.screen) menu.show('click'); }, onAny: () => { if (g?.watch) watchI++; },
});
const bots = new RoomBots(net);
const ensure = () => { if (!g || !g.online || g.over || g.shown) begin(new OnlineGame(net, onEvent)); };
net.on('spawn', ensure); net.on('count', ensure); net.on('room', () => { if (!g && menu.screen && net.phase === 'lobby') lobby(); if (g?.shown && g.online) menu.endUpdate({ foeLeft: alone(), startAt: net.startAt }); }); net.on('ping', () => { if (!g && menu.screen === 'lobby') lobby(); });
net.on('status', (s) => { if (g?.online && s === 'reconnecting') hud.call('RECONNECTING', 'Hold on', 3, 'warn'); }); net.on('closed', (why) => { const was = g; stopGame(); if (was || menu.screen === 'lobby') menu.error(nice(why), { title: 'Disconnected' }); });
for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => sound(), { once: true });

window.__duel = { get g() { return g; }, get G() { return G; }, get replay() { return replay; }, you, nav, shots, bots, view: () => view, menu, hud, net, I, P, A, D, fx, people, cb: menuCb, onEvent, finish, showEnd, look, SHOTS, set shot(i) { shotI = i; shotT = 0; } };
addEventListener('error', (e) => { if (!entered) fail(e.error || e); }); boot().catch(fail);
