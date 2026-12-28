/* DMR: Last Man Rolln — game loop, input (keyboard+mouse / cursor-only "thought mode"), AI, HUD */
import * as THREE from 'three';
import { buildWorld, groundAt, heightAt, clamp, lerp, TOWN_Y, SITES, drawMinimapBase, MAP_R, onRoad } from './world.js';
import { loadHero, loadRivals } from './hero.js';
import { EffectComposer } from './vendor/post/EffectComposer.js';
import { RenderPass } from './vendor/post/RenderPass.js';
import { UnrealBloomPass } from './vendor/post/UnrealBloomPass.js';
import { OutputPass } from './vendor/post/OutputPass.js';
import { NET, MAX_PLAYERS, openRooms, join as netJoin, leave as netLeave, send as netSend, cleanName, cleanCode, randomName, newCode, seeded } from './net.js';
import { makeAirship, makeCrate, makeShard, makeRing, makeRocket, RIVALS, FX } from './models.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#game');
const isTouch = matchMedia('(pointer: coarse)').matches;

/* ---------- renderer / scene ---------- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 2));
renderer.shadowMap.enabled = !isTouch; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, 1, 0.3, 3000);
const world = buildWorld(scene, { low: isTouch });
const fx = new FX(scene, isTouch ? 900 : 1800);
const playBtn = document.getElementById('btnPlay'), playLabel = playBtn.textContent; playBtn.disabled = true; playBtn.textContent = 'LOADING…';
/* the two Neuralink characters: 'zach' (DeadManRolln) and 'billy'. ?as=billy opens the game as Billy, the choice is remembered */
const asBilly = new URLSearchParams(location.search).get('as') === 'billy', CHAIRS = { zach: 'DeadManRolln', billy: 'Billy' };
const readChair = () => { try { if (asBilly) localStorage.setItem('dmr.chair', 'billy'); return /billy/.test(localStorage.getItem('dmr.chair') || '') ? 'billy' : 'zach'; } catch (e) { return asBilly ? 'billy' : 'zach'; } };
const chair0 = !isTouch && readChair() === 'billy' && (asBilly || !/kb/.test(localStorage.getItem('dmr.mode') || '')) ? 'billy' : 'zach';
let hero, makeRival; [hero, makeRival] = await Promise.all([loadHero(chair0), loadRivals(), world.ready]); scene.add(hero); playBtn.disabled = false; playBtn.textContent = playLabel;
const ship = makeAirship(); scene.add(ship);
let HU = hero.userData; hero.rotation.order = 'YXZ'; const heroes = { [chair0]: Promise.resolve(hero) };

renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
/* post: bloom on the neon, filmic output (skipped on touch devices) */
let composer = null;
if (!isTouch) {
  composer = new EffectComposer(renderer); composer.renderTarget2.samples = 2; /* the scene is drawn here: without this every edge was jagged */
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.5, 0.6, 0.92), bs = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => bs(w / 2, h / 2); /* glow is soft anyway: half size looks the same for a quarter of the work */
  const out = new OutputPass(), fs = out.material.fragmentShader, cutAt = fs.lastIndexOf('}'); /* finishing touch: a little contrast and colour, darker corners */
  out.material.fragmentShader = fs.slice(0, cutAt) + 'vec3 g = gl_FragColor.rgb; float l = dot(g, vec3(0.299,0.587,0.114)); g = mix(vec3(l), g, 1.10); g = mix(g, g*g*(3.0-2.0*g), 0.22); vec2 q = vUv-0.5; g *= 1.0-dot(q,q)*0.42; gl_FragColor.rgb = g; }';
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(out);
}
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); if (composer) composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); fx.uPx.value = h * renderer.getPixelRatio() * 0.5; }
addEventListener('resize', resize); resize();

/* ---------- state ---------- */
const TOTAL = 20;
const BOT_NAMES = ['PaperHands_Pete', 'JeetLord', 'RugPullRick', 'FUDster', 'BearishBob', 'ExitLiquidity', 'SellWall', 'GasFeeGary', 'DumpItDan', 'WeakHands', 'MrFUD', 'TopBlaster', 'NGMI_Nate', 'RektRandy', 'SnipeBot9000', 'LiquidatedLarry', 'ShortSqueezed', 'PanicSellPaul', 'BagHolderBen', 'FOMO_Fred', 'DelistDave', 'WashTradeWill'];
const PH_DUEL = [{ wait: 26, shrink: 20, r: 40, dps: 3 }, { wait: 16, shrink: 16, r: 20, dps: 6 }, { wait: 12, shrink: 14, r: 8, dps: 9 }, { wait: 8, shrink: 12, r: 0.5, dps: 14 }]; /* a 1v1: over in about three minutes */
const PH_ALL = [{ wait: 38, shrink: 26, r: 150, dps: 2 }, { wait: 24, shrink: 20, r: 92, dps: 4 }, { wait: 20, shrink: 18, r: 52, dps: 6 }, { wait: 14, shrink: 15, r: 24, dps: 9 }, { wait: 10, shrink: 14, r: 0.5, dps: 14 }];
let PHASES = PH_ALL;
const G = { play: 'ffa', team: false, watch: null, seat: null, state: 'menu', prev: 'menu', mode: isTouch ? 'touch' : 'link', t: 0, time: 0, live: false, lock: null, shake: 0, won: false, tip: 0, zone: { x: 0, z: 0, r: 270, fx: 0, fz: 0, fr: 270, tx: 0, tz: 0, tr: 270, phase: 0, timer: 0, shrinking: false, done: false } };
const P = { name: 'DEADMANROLLN', pos: new THREE.Vector3(0, TOWN_Y, 14), vel: new THREE.Vector3(), yaw: Math.PI, pitch: -0.12, hp: 100, shield: 0, energy: 1, surge: 0, rockets: 2, kills: 0, chairSel: readChair(), chair: chair0, grounded: true, fireCd: 0, hand: 0, boostT: 0, alive: true, isPlayer: true, rocketCd: 0 };
let bots = [], crates = [], shards = [], rings = [], rockets = [];
/* online: rivals driven by other players or by the host. Events ride along with the next state message. */
let aiBots = [], netQuiet = false; const remotes = new Map(), netQ = [];
const netEv = (e) => { if (NET.inMatch) netQ.push(e); };
const keyOf = (e) => e === P ? NET.id : e.remote ? e.id : 'b' + e.idx;
const entOf = (k) => k === NET.id ? P : typeof k === 'number' ? (remotes.get(k) || null) : typeof k === 'string' ? (aiBots[+k.slice(1)] || null) : null;
/* online you can play on foot as one of the rivals: same guns, but they jump and cannot fly */
let alt = null, altSkin = 0;
const footY = (x, z) => { const q = 0.35; return Math.max(world.surf(x, z), world.surf(x + q, z), world.surf(x - q, z), world.surf(x, z + q), world.surf(x, z - q)); }; /* the drawn ground under both feet */
/* characters on foot ride a hover board down from the airship and jump off it just above the ground */
const BOARD_H = 7;
function makeBoard(color) {
  const g = new THREE.Group(), deck = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.0, 0.2, 20), new THREE.MeshStandardMaterial({ color: 0x171822, metalness: 0.6, roughness: 0.4 })); deck.position.y = -0.1; deck.castShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.07, 6, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color })); ring.position.y = -0.04;
  const glow = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.2, 16, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); glow.position.y = -1.3;
  g.add(deck, ring, glow); g.userData.glow = glow; g.visible = false; return g;
}
let board = null, boardT = 0;
/* one team: every human in the room fights the bots together. A mate is never a target and never takes damage from us */
const mate = (b) => G.team && b.remote, mates = () => G.team ? [...remotes.values()].filter((r) => r.in && r.alive) : [], rivalsLeft = () => bots.reduce((n, b) => n + (b.alive && !mate(b) ? 1 : 0), 0);
const myChair = () => G.mode === 'link' ? P.chairSel : 'zach'; /* Billy is a Neuralink choice */
function applyChair() {
  const c = P.chair = myChair(); if (HU.who === c) return;
  (heroes[c] || (heroes[c] = loadHero(c))).then((h) => { if (P.chair !== c || hero === h) return; h.rotation.order = 'YXZ'; h.position.copy(hero.position); h.rotation.copy(hero.rotation); h.visible = hero.visible; scene.remove(hero); hero = h; HU = h.userData; scene.add(h); }).catch(() => { delete heroes[c]; });
}
const mySkin = () => G.mode === 'kb' ? (P.skinSel || 0) : 0; /* characters are a Keyboard + Mouse choice: every other control mode plays the chair hero */
function applySkin() { applyChair(); P.skin = mySkin(); if (P.skin === altSkin) return; if (alt) scene.remove(alt); alt = null; altSkin = P.skin; if (P.skin) { alt = makeRival(RIVALS[P.skin - 1]); alt.userData.human = true; if (alt.userData.glow) alt.userData.glow.visible = false; scene.add(alt); } }
const puppet = (b) => b.remote || (NET.inMatch && !NET.host);
const r1 = (n) => Math.round(n * 10) / 10, r2 = (n) => Math.round(n * 100) / 100;
const shipS = { pos: new THREE.Vector3(-150, 120, 0), dir: new THREE.Vector3(1, 0, 0), a: 0 };

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3();
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let RNG = null; const rnd01 = () => (RNG || Math.random)(); /* RNG is set only while an online match is laid out */
const rand = (a, b) => a + rnd01() * (b - a);
const angLerp = (a, b, t) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

/* ---------- audio (synth, no files) ---------- */
let AC = null, master = null, noiseBuf = null, soundOn = true;
function audioInit() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination);
    noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    shotInit(); loadSamples(); musicInit();
  } catch (e) { AC = null; }
}
/* recorded CC0 effects (Kenney Sci-Fi Sounds, Digital SFX Set); the synth below is the fallback when a file cannot be decoded */
const samples = {};
function loadSamples() {
  for (const f of ['boom.ogg', 'rocket.ogg', 'surge.ogg', 'hit.ogg', 'pick.ogg', 'pad.ogg', 'coin.wav', 'confirm.ogg', 'engine.ogg', 'hurt.ogg', 'kill.ogg', 'land.ogg', 'lose.ogg', 'ring.ogg', 'shot.wav', 'botshot.wav'])
    fetch(new URL('./assets/sfx/' + f, import.meta.url)).then((r) => r.arrayBuffer()).then((b) => AC.decodeAudioData(b)).then((buf) => { samples[f.split('.')[0]] = buf; if (f === 'engine.ogg') ambientInit(); }).catch(() => {});
}
function sample(name, vol = 1, rate = 1) {
  if (!AC || !soundOn || !samples[name]) return false; const s = AC.createBufferSource(), gn = AC.createGain();
  s.buffer = samples[name]; s.playbackRate.value = rate * (0.94 + Math.random() * 0.12); gn.gain.value = vol; s.connect(gn); gn.connect(master); s.start(); return true;
}
function tone(type, f0, f1, dur, vol = 0.1, delay = 0) {
  if (!AC || !soundOn) return; const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol, f0, f1, delay = 0) {
  if (!AC || !soundOn) return; const t = AC.currentTime + delay, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
}
/* pistol shot, built in layers like a recorded gunshot: a sharp crack, a noise body that closes down, a chest thump
   and a short energy zap, squeezed by a compressor and given a small room tail so it does not sound dry or thin */
let shotBus = null;
function shotInit() {
  shotBus = AC.createGain(); const comp = AC.createDynamicsCompressor();
  comp.threshold.value = -20; comp.knee.value = 6; comp.ratio.value = 7; comp.attack.value = 0.002; comp.release.value = 0.09;
  shotBus.connect(comp); comp.connect(master);
  const len = Math.floor(AC.sampleRate * 0.5), ir = AC.createBuffer(2, len, AC.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.4); }
  const cv = AC.createConvolver(), wet = AC.createGain(); cv.buffer = ir; wet.gain.value = 0.2; shotBus.connect(cv); cv.connect(wet); wet.connect(master);
}
function gunshot(vol = 1, pitch = 1) {
  if (!AC || !soundOn || !shotBus) return; const t = AC.currentTime, p = pitch * (0.94 + Math.random() * 0.12);
  const env = (peak, dur) => { const gn = AC.createGain(); gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(peak, t + 0.002); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur); gn.connect(shotBus); return gn; };
  const nz = (dur) => { const s = AC.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.03); return s; };
  const crack = AC.createBiquadFilter(); crack.type = 'highpass'; crack.frequency.value = 2200 * p; nz(0.05).connect(crack); crack.connect(env(vol * 0.95, 0.05));
  const body = AC.createBiquadFilter(); body.type = 'lowpass'; body.Q.value = 1.2; body.frequency.setValueAtTime(3600 * p, t); body.frequency.exponentialRampToValueAtTime(320, t + 0.17); nz(0.2).connect(body); body.connect(env(vol * 0.7, 0.2));
  const th = AC.createOscillator(); th.type = 'sine'; th.frequency.setValueAtTime(190 * p, t); th.frequency.exponentialRampToValueAtTime(46, t + 0.12); th.connect(env(vol * 0.9, 0.15)); th.start(t); th.stop(t + 0.18);
  const zap = AC.createOscillator(); zap.type = 'sawtooth'; zap.frequency.setValueAtTime(1700 * p, t); zap.frequency.exponentialRampToValueAtTime(240, t + 0.08); zap.connect(env(vol * 0.13, 0.09)); zap.start(t); zap.stop(t + 0.12);
}
/* ambience: a recorded motor loop that follows the chair's speed, plus soft wind */
const amb = { eng: null, engG: null, windG: null };
function ambientInit() {
  if (!AC || amb.eng) return;
  amb.eng = AC.createBufferSource(); amb.eng.buffer = samples.engine; amb.eng.loop = true; amb.engG = AC.createGain(); amb.engG.gain.value = 0; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; amb.eng.connect(lp); lp.connect(amb.engG); amb.engG.connect(master); amb.eng.start();
  const w = AC.createBufferSource(); w.buffer = noiseBuf; w.loop = true; const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.5; amb.windG = AC.createGain(); amb.windG.gain.value = 0;
  const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.frequency.value = 0.13; lg.gain.value = 260; lfo.connect(lg); lg.connect(bp.frequency); lfo.start(); w.connect(bp); bp.connect(amb.windG); amb.windG.connect(master); w.start();
}
function updateAmbient(dt) {
  if (!AC || !amb.eng) return; const on = soundOn && (G.state === 'play' || G.state === 'drop'), sp = on && G.state === 'play' ? Math.min(1, P.vel.length() / 24) : 0, t = AC.currentTime;
  amb.engG.gain.setTargetAtTime(on && G.state === 'play' ? 0.05 + sp * 0.2 : 0, t, 0.12); amb.eng.playbackRate.setTargetAtTime(0.75 + sp * 0.85, t, 0.15);
  amb.windG.gain.setTargetAtTime(!on ? 0 : G.state === 'drop' ? 0.2 : 0.03 + sp * 0.05, t, 0.4);
}
/* music: a recorded synthwave loop (CC0) that sounds muffled in the airship, opens up on the ground, pushes harder as
   the storm closes, and hands over to a boss track for the final duel */
const mus = { buf: {}, main: null, duel: null, gM: null, gD: null, lp: null, duelOn: false };
let musicOn = store0('dmr.music') !== false;
function store0(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
function musicInit() {
  mus.lp = AC.createBiquadFilter(); mus.lp.type = 'lowpass'; mus.lp.frequency.value = 700; mus.out = AC.createGain(); mus.out.gain.value = 0.95; mus.lp.connect(mus.out); mus.out.connect(AC.destination); /* its own output: not halved by the effects master */
  mus.gM = AC.createGain(); mus.gM.gain.value = 0; mus.gM.connect(mus.lp); mus.gD = AC.createGain(); mus.gD.gain.value = 0; mus.gD.connect(mus.lp);
  for (const n of ['music', 'duel']) fetch(new URL('./assets/sfx/' + n + '.ogg', import.meta.url)).then((r) => r.arrayBuffer()).then((b) => AC.decodeAudioData(b)).then((buf) => { mus.buf[n] = buf; if (n === 'music') { mus.main = AC.createBufferSource(); mus.main.buffer = buf; mus.main.loop = true; mus.main.connect(mus.gM); mus.main.start(); } }).catch(() => {});
}
function musicDuel(on) {
  if (!AC || on === mus.duelOn) return; mus.duelOn = on;
  if (on && mus.buf.duel) { mus.duel = AC.createBufferSource(); mus.duel.buffer = mus.buf.duel; mus.duel.loop = true; mus.duel.connect(mus.gD); mus.duel.start(); }
  else if (mus.duel) { const d = mus.duel; mus.duel = null; setTimeout(() => { try { d.stop(); } catch (e) { /* already stopped */ } }, 1500); }
}
function updateMusic() {
  if (!AC || !mus.gM) return; const t = AC.currentTime, st = G.state, live = st === 'play' || st === 'drop' || st === 'intro';
  const duel = mus.duelOn && !!mus.duel && (st === 'play' || st === 'paused');
  let vol = 0, cut = 700;
  if (soundOn && musicOn) {
    const ph = Math.min(G.zone.phase, 5) / 5;
    if (st === 'menu') { vol = 0.5; cut = 5000; } else if (st === 'intro') { vol = 0.6; cut = 900; } else if (st === 'drop') { vol = 0.65; cut = 2600; }
    else if (st === 'play') { vol = 0.6 + ph * 0.2; cut = 7000 + ph * 11000; }
    else if (st === 'paused') { vol = 0.3; cut = 600; } else { vol = G.won ? 0.8 : 0.35; cut = G.won ? 16000 : 1100; }
  }
  mus.gM.gain.setTargetAtTime(duel ? 0 : vol, t, live ? 0.6 : 0.3); mus.gD.gain.setTargetAtTime(duel ? (st === 'paused' ? 0.3 : 0.85) : 0, t, 0.5);
  mus.lp.frequency.setTargetAtTime(duel && st === 'play' ? 18000 : cut, t, 0.5);
}
function musicLabel() { const t = `Music: ${musicOn ? 'on' : 'off'}`; $('#btnMusic').textContent = t; $('#btnMusicMenu').textContent = '♪ ' + t; }
function toggleMusic() { audioInit(); musicOn = !musicOn; store.set('dmr.music', musicOn); musicLabel(); }
/* the browser only allows sound after a click or key press: start the music on the first one, already on the menu */
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => audioInit(), { capture: true });
/* soft victory swell instead of a beepy arpeggio */
function chord(freqs, dur, vol) { if (!AC || !soundOn) return; const t = AC.currentTime; freqs.forEach((f, i) => { for (const [type, mul, v] of [['sine', 1, 1], ['triangle', 2, 0.25]]) { const o = AC.createOscillator(), gn = AC.createGain(); o.type = type; o.frequency.value = f * mul; gn.gain.setValueAtTime(0.0001, t + i * 0.09); gn.gain.exponentialRampToValueAtTime(vol * v, t + i * 0.09 + 0.08); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(gn); gn.connect(shotBus || master); o.start(t + i * 0.09); o.stop(t + dur + 0.05); } }); }
const SFX = {
  shot: () => { if (sample('shot', 0.75)) { if (shotBus) tone('sine', 150, 50, 0.1, 0.12); } else gunshot(0.6); },
  botShot: (v) => { if (!sample('botshot', 0.5 * v, 0.92)) gunshot(0.34 * v, 0.78); },
  hit: () => { if (!sample('hit', 0.45, 1.3)) tone('triangle', 1500, 900, 0.05, 0.1); },
  kill: () => { sample('kill', 0.8); if (!sample('confirm', 0.55)) tone('sine', 660, 990, 0.16, 0.1); },
  boom: (v) => { sample('boom', 1.1 * v); noise(0.7, 0.3 * v, 1200, 50); tone('sine', 120, 30, 0.5, 0.3 * v); },
  pick: () => { if (!sample('pick', 0.6)) tone('sine', 700, 1050, 0.14, 0.1); },
  coin: () => { if (!sample('coin', 0.7)) tone('sine', 1200, 1800, 0.12, 0.1); },
  ring: () => { if (!sample('ring', 0.5, 1.2)) tone('sine', 520, 1040, 0.22, 0.1); },
  pad: () => { if (!sample('pad', 0.6)) tone('sine', 260, 1300, 0.28, 0.14); },
  hurt: () => { if (!sample('hurt', 0.7)) noise(0.12, 0.2, 900, 120); },
  rocket: () => { sample('rocket', 0.7); noise(0.5, 0.18, 2600, 300); },
  surge: () => { sample('surge', 0.9); tone('sawtooth', 110, 2000, 0.55, 0.1); noise(0.6, 0.16, 6000, 400); },
  win: () => { sample('confirm', 0.6); chord([261.6, 329.6, 392, 523.3, 659.3], 2.6, 0.09); },
  lose: () => { sample('lose', 0.9); chord([196, 233.1, 293.7], 2.2, 0.07); },
  land: () => { if (!sample('land', 0.7)) noise(0.35, 0.3, 700, 80); }
};

/* ---------- collision / ray helpers ---------- */
function floorAt(x, z, y) {
  let g = world.surf(x, z); /* the drawn terrain, not the smooth height function: the two differ on slopes */
  for (const b of world.boxes) if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && y >= b.maxY - 0.8) g = Math.max(g, b.maxY);
  return g;
}
function pushOut(pos, r) {
  for (const b of world.boxes) {
    if (pos.y >= b.maxY - 0.8) continue;
    const x0 = b.minX - r, x1 = b.maxX + r, z0 = b.minZ - r, z1 = b.maxZ + r;
    if (pos.x > x0 && pos.x < x1 && pos.z > z0 && pos.z < z1) {
      const dx0 = pos.x - x0, dx1 = x1 - pos.x, dz0 = pos.z - z0, dz1 = z1 - pos.z, m = Math.min(dx0, dx1, dz0, dz1);
      if (m === dx0) pos.x = x0; else if (m === dx1) pos.x = x1; else if (m === dz0) pos.z = z0; else pos.z = z1;
    }
  }
  for (const t of world.trees) {
    const dx = pos.x - t.x, dz = pos.z - t.z, rr = r * 0.6 + t.r, d2 = dx * dx + dz * dz;
    if (d2 < rr * rr && d2 > 1e-6 && pos.y < groundAt(t.x, t.z) + 3) { const d = Math.sqrt(d2); pos.x = t.x + dx / d * rr; pos.z = t.z + dz / d * rr; }
  }
  const d = Math.hypot(pos.x, pos.z); if (d > 330) { pos.x *= 330 / d; pos.z *= 330 / d; }
}
let lastBox = null; /* the collider the latest castWorld ray stopped on, or null for terrain / nothing */
function castWorld(o, d, max) {
  let best = max; lastBox = null;
  for (const b of world.boxes) {
    let t0 = 0, t1 = best, ok = true;
    for (let a = 0; a < 3; a++) {
      const oo = a === 0 ? o.x : a === 1 ? o.y : o.z, dd = a === 0 ? d.x : a === 1 ? d.y : d.z, mn = a === 0 ? b.minX : a === 1 ? b.minY : b.minZ, mx = a === 0 ? b.maxX : a === 1 ? b.maxY : b.maxZ;
      if (Math.abs(dd) < 1e-7) { if (oo < mn || oo > mx) { ok = false; break; } }
      else { let a0 = (mn - oo) / dd, a1 = (mx - oo) / dd; if (a0 > a1) { const s = a0; a0 = a1; a1 = s; } if (a0 > t0) t0 = a0; if (a1 < t1) t1 = a1; if (t0 > t1) { ok = false; break; } }
    }
    if (ok) { best = t0; lastBox = b; }
  }
  const step = 2.5;
  for (let t = step; t < best; t += step) {
    if (o.y + d.y * t < groundAt(o.x + d.x * t, o.z + d.z * t)) {
      let lo = t - step, hi = t;
      for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (o.y + d.y * m < groundAt(o.x + d.x * m, o.z + d.z * m)) hi = m; else lo = m; }
      best = lo; lastBox = null; break;
    }
  }
  return best;
}
const chest = (e, out) => out.copy(e.pos).setY(e.pos.y + (e.isPlayer ? 1.6 : 1.7));
function castBots(o, d, max) {
  let best = max, hit = null;
  for (const b of bots) {
    if (!b.alive || mate(b)) continue;
    chest(b, v4).sub(o); const tc = v4.dot(d); if (tc < 0) continue;
    const d2 = v4.lengthSq() - tc * tc, r = 1.25; if (d2 > r * r) continue;
    const t = tc - Math.sqrt(r * r - d2); if (t < best) { best = t; hit = b; }
  }
  return { bot: hit, t: best };
}
/* a spot on the far side of the nearest solid object, seen from the threat */
function coverFrom(b, e) {
  let best = null, bd = 34;
  for (const bx of world.boxes) { const hw = (bx.maxX - bx.minX) / 2, hd = (bx.maxZ - bx.minZ) / 2; if (hw < 0.5 || hd < 0.5) continue; const cx = bx.minX + hw, cz = bx.minZ + hd, d = Math.hypot(cx - b.pos.x, cz - b.pos.z); if (d < bd) { bd = d; best = { cx, cz, r: Math.max(hw, hd) + 1.7 }; } }
  for (const t of world.trees) { if (t.r < 0.45) continue; const d = Math.hypot(t.x - b.pos.x, t.z - b.pos.z) + 5; /* a wall beats a trunk */ if (d < bd) { bd = d; best = { cx: t.x, cz: t.z, r: t.r + 1.6 }; } }
  if (!best) return null; const ax = best.cx - e.pos.x, az = best.cz - e.pos.z, al = Math.hypot(ax, az) || 1; return { x: best.cx + ax / al * best.r, z: best.cz + az / al * best.r };
}
function los(a, b) { chest(a, v1); chest(b, v2); const dist = v1.distanceTo(v2); v2.sub(v1).divideScalar(dist); return castWorld(v1, v2, dist) >= dist - 0.01; }

/* ---------- HUD ---------- */
const hud = { alive: $('#hAlive'), kills: $('#hKills'), storm: $('#hStorm'), hp: $('#bHp'), sh: $('#bSh'), tHp: $('#tHp'), tSh: $('#tSh'), boost: $('#bBoost'), surge: $('#bSurge'), mSurge: $('#mSurge'), rockets: $('#hRockets'), feed: $('#feed'), banner: $('#banner'), ret: $('#ret'), lock: $('#lock'), hurt: $('#hurt'), stormfx: $('#stormfx'), prompt: $('#prompt'), mindbar: $('#mindbar'), keys: $('#keys'), duel: $('#duel'), duelName: $('#duelName'), duelHp: $('#duelHp'), streak: $('#hStreak'), streakN: $('#hStreakN'), streakBar: $('#hStreakBar') };
const mini = $('#mini'), mctx = mini.getContext('2d'), MK = Math.min(2, Math.max(1, window.devicePixelRatio || 1)), miniBase = drawMinimapBase(Math.round(170 * MK)); mini.width = mini.height = Math.round(170 * MK);
let hurtA = 0, hitT = 0; const css = (c) => '#' + c.toString(16).padStart(6, '0'), CRATE_CSS = { rocket: '#ff8a2a', shield: '#1ec8ff', heal: '#5cff7a' };
function banner(text, small = '') { hud.banner.innerHTML = `${text}${small ? `<small>${small}</small>` : ''}`; hud.banner.classList.remove('show'); void hud.banner.offsetWidth; hud.banner.classList.add('show'); }
function feed(a, b, mine) { const li = document.createElement('li'); li.innerHTML = `${mine ? `<b>${a}</b>` : a} <em>▸</em> ${b}`; hud.feed.prepend(li); while (hud.feed.children.length > 4) hud.feed.lastChild.remove(); setTimeout(() => li.remove(), 5000); }
function prompt(html) { if (html) { hud.prompt.innerHTML = html; hud.prompt.hidden = false; } else hud.prompt.hidden = true; }
const aliveCount = () => bots.reduce((n, b) => n + (b.alive ? 1 : 0), 0) + (P.alive ? 1 : 0);
const setT = (el, v) => { v = String(v); if (el._t !== v) { el._t = v; el.textContent = v; } }, setX = (el, v) => { v = Math.round(clamp(v, 0, 1) * 500) / 500; if (el._x !== v) { el._x = v; el.style.transform = `scaleX(${v})`; } }, setO = (el, v) => { v = Math.round(v * 100) / 100; if (el._o !== v) { el._o = v; el.style.opacity = v; } };
let miniN = 0; const dirEl = document.getElementById('dir');
function updateHUD(dt = 0.016) {
  setT(hud.alive, aliveCount()); setT(hud.kills, P.kills); setT(hud.rockets, P.rockets);
  setX(hud.hp, P.hp / 100); setX(hud.sh, P.shield / 100); setT(hud.tHp, Math.ceil(Math.max(0, P.hp))); setT(hud.tSh, Math.ceil(P.shield)); setX(hud.boost, P.energy); setX(hud.surge, P.surge); hud.hp.parentNode.classList.toggle('low', P.hp < 30);
  hud.mSurge.classList.toggle('full', P.surge >= 1);
  const z = G.zone;
  if (z.done) { setT(hud.storm, 'FINAL CIRCLE'); hud.storm.classList.add('go-now'); }
  else if (z.shrinking) { setT(hud.storm, 'STORM IS MOVING'); hud.storm.classList.add('go-now'); }
  else { const s = Math.max(0, Math.ceil(PHASES[z.phase].wait - z.timer)); setT(hud.storm, `STORM CLOSES IN ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); hud.storm.classList.toggle('go-now', s <= 5); }
  hurtA = Math.max(0, hurtA - dt * 1.8); setO(hud.hurt, Math.max(hurtA, P.alive && P.hp < 30 && G.state === 'play' ? 0.34 + Math.sin(G.t * 5) * 0.12 : 0));
  if (dirA > 0) { dirA = Math.max(0, dirA - dt * 1.08); const de = dirEl; de.style.opacity = Math.min(1, dirA * 1.6); de.style.transform = `rotate(${(P.yaw - dirAng).toFixed(3)}rad)`; }
  const out = Math.hypot(P.pos.x - z.x, P.pos.z - z.z) > z.r; setO(hud.stormfx, out && P.alive ? 1 : 0);
  if (hitT > 0) { hitT -= dt; if (hitT <= 0) hud.ret.classList.remove('hit'); }
  if (G.mode === 'touch') for (const b of tEl.root.querySelectorAll('.t-btns button')) { const a = b.dataset.t; b.classList.toggle('off', (a === 'rocket' && P.rockets <= 0) || (a === 'surge' && P.surge < 1) || ((a === 'boost' || a === 'jump') && P.energy < 0.05)); b.classList.toggle('hot', a === 'surge' && P.surge >= 1); }
  for (const b of hud.mindbar.children) { const a = b.dataset.act; b.classList.toggle('off', (a === 'rocket' && P.rockets <= 0) || (a === 'surge' && P.surge < 1) || (a === 'boost' && P.energy < 0.1)); b.classList.toggle('hot', a === 'surge' && P.surge >= 1); }
  /* minimap */
  if ((miniN = (miniN + 1) % 2)) return;
  const S = 170, m = (v) => (v / MAP_R * 0.5 + 0.5) * S;
  mctx.setTransform(MK, 0, 0, MK, 0, 0); mctx.drawImage(miniBase, 0, 0, S, S);
  mctx.fillStyle = 'rgba(150,40,255,.45)'; mctx.beginPath(); mctx.rect(0, 0, S, S); mctx.arc(m(z.x), m(z.z), Math.max(0.5, z.r / MAP_R * 0.5 * S), 0, 6.3, true); mctx.fill('evenodd');
  mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5; mctx.beginPath(); mctx.arc(m(z.x), m(z.z), Math.max(0.5, z.r / MAP_R * 0.5 * S), 0, 6.3); mctx.stroke();
  if (!z.done) { mctx.strokeStyle = '#1ef2ff'; mctx.setLineDash([4, 4]); mctx.beginPath(); mctx.arc(m(z.tx), m(z.tz), Math.max(0.5, z.tr / MAP_R * 0.5 * S), 0, 6.3); mctx.stroke(); mctx.setLineDash([]); }
  for (const c of crates) if (c.alive) { mctx.fillStyle = CRATE_CSS[c.type]; mctx.fillRect(m(c.pos.x) - 1.5, m(c.pos.z) - 1.5, 3, 3); }
  for (const r of mates()) { mctx.save(); mctx.translate(m(r.pos.x), m(r.pos.z)); mctx.rotate(Math.PI - r.yaw); mctx.fillStyle = css(r.def.color); mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5; mctx.beginPath(); mctx.moveTo(0, -8); mctx.lineTo(6, 6); mctx.lineTo(0, 3); mctx.lineTo(-6, 6); mctx.closePath(); mctx.stroke(); mctx.fill(); mctx.restore(); }
  mctx.save(); mctx.translate(m(P.pos.x), m(P.pos.z)); mctx.rotate(Math.PI - P.yaw); mctx.fillStyle = '#fff'; mctx.strokeStyle = '#000'; mctx.lineWidth = 1; mctx.beginPath(); mctx.moveTo(0, -7); mctx.lineTo(5, 5); mctx.lineTo(0, 2); mctx.lineTo(-5, 5); mctx.closePath(); mctx.fill(); mctx.stroke(); mctx.restore();
  /* named places: a dot each, and the name of the one you are in along the bottom edge */
  let here = null; for (const o of SITES) { const d = Math.hypot(P.pos.x - o.x, P.pos.z - o.z); if (d < o.r + 8) here = o; }
  if (here !== G.here) { G.here = here; G.hereT = 2.5; } G.hereT = (G.hereT || 0) - dt * 2;
  if (here) { mctx.fillStyle = G.hereT > 0 ? 'rgba(255,210,58,.92)' : 'rgba(8,6,20,.8)'; mctx.fillRect(0, S - 20, S, 20); mctx.fillStyle = G.hereT > 0 ? '#12062e' : '#fff'; mctx.font = '700 11px "JetBrains Mono", monospace'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle'; mctx.fillText(here.name, S / 2, S - 9.5); }
}

/* ---------- input ---------- */
const keys = {}; let locked = false, wasLocked = false, fireHeld = false, mx = innerWidth / 2, my = innerHeight * 0.4;
/* ---------- bindings ----------
   Neuralink works as mouse emulation plus key presses: the cursor aims, imagined clicks are the mouse buttons,
   and every other imagined gesture is mapped by the user to a key or controller button. So every action here is
   rebindable to any key, mouse button or gamepad button, and Neuralink mode turns movement into single taps. */
const ACTIONS = [['fire', 'Fire'], ['aim', 'Aim (zoom)'], ['fwd', 'Roll forward'], ['back', 'Reverse / stop'], ['left', 'Turn left'], ['right', 'Turn right'], ['boost', 'Rocket boost'], ['jump', 'Jump / hover'], ['rocket', 'Launch rocket'], ['surge', 'Neural Surge'], ['pause', 'Pause']];
const DEF_BINDS = { fire: ['Mouse0', 'Pad7'], aim: ['Mouse2', 'Pad6'], fwd: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], boost: ['ShiftLeft', 'Pad10'], jump: ['Space', 'Pad0'], rocket: ['KeyF', 'Pad5'], surge: ['KeyE', 'Pad3'], pause: ['KeyP', 'Pad9'] };
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };
const BIND = {}; { const saved = store.get('dmr.binds') || {}; for (const [k] of ACTIONS) BIND[k] = Array.isArray(saved[k]) ? saved[k].filter((c) => typeof c === 'string') : DEF_BINDS[k].slice(); }
let SENS = clamp(+store.get('dmr.sens') || 1, 0.3, 2.5), capture = null, swallowClick = false;
const LINK_TURN = 1.7, turnK = () => (G.mode === 'link' ? LINK_TURN : 1); /* Neuralink: a small sideways cursor move turns further */
const latch = { f: 0, boost: false, fire: false, jump: false, hop: false, flyT: 0, air: 0, said: '' };
/* thought HUD (Neuralink mode): shows viewers what is being done by cursor and click alone */
const TH = { x: 0, y: 0, trail: [], n: 0, k: 0, l: 0, r: 0, sayT: 0, el: null, cv: null };
function think(text) { const e = document.getElementById('thSay'); if (!e) return; e.textContent = text; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); TH.sayT = 2.2; }
function thinkInput(code) {
  if (G.mode !== 'link' || !inMatch()) return;
  const isMouse = code.startsWith('Mouse'); if (code.startsWith('Pad')) return;
  if (isMouse) { TH.n++; if (code === 'Mouse0') TH.l = 1; else TH.r = 1; } else TH.k++;
  const pre = isMouse ? 'CLICK → ' : 'KEY → ';
  if (flyCode(code) && G.state === 'play') think(pre + latch.said); else if (rollCode(code)) think(pre + (latch.f === 1 ? 'ROLL FORWARD' : 'STOP')); else if (bound('fire', code)) think(pre + (holdFire() ? (latch.fire ? 'OPEN FIRE' : 'CEASE FIRE') : 'FIRE'));
  else if (bound('rocket', code)) think(pre + 'ROCKET'); else if (bound('surge', code)) think(pre + 'NEURAL SURGE'); else if (bound('boost', code)) think(pre + 'BOOST'); else if (bound('jump', code)) think(pre + 'JUMP'); else if (bound('back', code)) think(pre + 'REVERSE');
}
function updateThink(dt) {
  const el = TH.el || (TH.el = document.getElementById('think')); if (!el) return;
  const on = G.mode === 'link' && (G.state === 'play' || G.state === 'drop'); if (el.hidden === on) el.hidden = !on; if (!on) return;
  TH.x *= Math.max(0, 1 - dt * 1.6); TH.y *= Math.max(0, 1 - dt * 1.6); TH.trail.push(TH.x, TH.y); if (TH.trail.length > 90) TH.trail.splice(0, 2);
  TH.l = Math.max(0, TH.l - dt * 4); TH.r = Math.max(0, TH.r - dt * 4); TH.sayT -= dt;
  if (TH.sayT <= 0 && TH.sayT > -9) { TH.sayT = -10; const e = document.getElementById('thSay'); e.textContent = G.lock ? 'TRACKING TARGET' : 'CURSOR = AIM'; }
  document.getElementById('thL').style.setProperty('--on', TH.l.toFixed(2)); document.getElementById('thR').style.setProperty('--on', TH.r.toFixed(2));
  document.getElementById('thN').textContent = TH.n; document.getElementById('thK').textContent = TH.k;
  const cv = TH.cv || (TH.cv = document.getElementById('thinkCv')), c = cv.getContext('2d'), W = cv.width, H = cv.height, cx = W / 2, cy = H / 2;
  c.clearRect(0, 0, W, H); c.strokeStyle = 'rgba(30,242,255,.16)'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx, 6); c.lineTo(cx, H - 6); c.moveTo(6, cy); c.lineTo(W - 6, cy); c.stroke(); c.beginPath(); c.arc(cx, cy, 30, 0, 6.3); c.stroke();
  const n = TH.trail.length / 2; c.lineCap = 'round';
  for (let i = 1; i < n; i++) { const a = i / n; c.strokeStyle = `rgba(${G.lock ? '255,210,58' : '30,242,255'},${a * 0.9})`; c.lineWidth = 1 + a * 2.5; c.beginPath(); c.moveTo(cx + TH.trail[i * 2 - 2], cy + TH.trail[i * 2 - 1]); c.lineTo(cx + TH.trail[i * 2], cy + TH.trail[i * 2 + 1]); c.stroke(); }
  c.fillStyle = G.lock ? '#ffd23a' : '#fff'; c.shadowColor = G.lock ? '#ffd23a' : '#1ef2ff'; c.shadowBlur = 12; c.beginPath(); c.arc(cx + TH.x, cy + TH.y, 4.5 + (TH.l + TH.r) * 4, 0, 6.3); c.fill(); c.shadowBlur = 0;
}
document.addEventListener('mousemove', (e) => { TH.x = clamp(TH.x + e.movementX * 0.22, -100, 100); TH.y = clamp(TH.y + e.movementY * 0.22, -46, 46); });
let HOLDFIRE = !!store.get('dmr.holdfire'); /* one click starts firing, the next one stops */
const holdFire = () => HOLDFIRE || G.mode === 'link'; /* Neuralink mode always latches: nothing has to be held */
/* Neuralink mode: the middle (wheel) click rolls the chair, and the right click (whatever is bound to Aim) flies instead of zooming */
const isLink = () => G.mode === 'link', rollCode = (code) => bound('fwd', code) || (code === 'Mouse1' && !ACTIONS.some(([k]) => bound(k, code)));
const flyCode = (code) => bound('aim', code) || bound('jump', code);
const actLabel = (k, label) => !isLink() ? label : k === 'aim' ? (P.skin ? 'Jump' : 'Jump, again = fly') : k === 'fwd' ? 'Roll forward / stop' : label;
const down = (act) => BIND[act].some((c) => keys[c]), bound = (act, code) => BIND[act].includes(code);
const adsOn = () => G.state === 'play' && G.mode === 'kb' && down('aim');
const codeName = (c) => !c ? '—' : c === 'Mouse0' ? 'LMB' : c === 'Mouse2' ? 'RMB' : c === 'Mouse1' ? 'MMB' : c.startsWith('Mouse') ? 'M' + (+c.slice(5) + 1) : c.startsWith('Pad') ? 'PAD ' + c.slice(3) : c.replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'R Shift').replace('ControlLeft', 'Ctrl').replace('AltLeft', 'Alt').replace('ArrowUp', '↑').replace('ArrowDown', '↓').replace('ArrowLeft', '←').replace('ArrowRight', '→');
/* Neuralink mode: what the three clicks do comes first, the keys (if somebody maps gestures to them) stand small below */
const clickHelp = () => [['fire on / off', bound('fire', 'Mouse0') ? 'LEFT CLICK' : codeName(BIND.fire[0])], ['roll on / off', rollCode('Mouse1') ? 'WHEEL CLICK' : codeName(BIND.fwd[0])], ['jump', flyCode('Mouse2') ? 'RIGHT CLICK' : codeName(BIND.jump[0])], ...(P.skin ? [] : [['fly · land', flyCode('Mouse2') ? 'RIGHT CLICK AGAIN' : codeName(BIND.jump[0])]]), ['menu · rocket · surge · leave', 'LOOK UP + LEFT CLICK']].map(([a, b]) => `<div>${a}<b>${b}</b></div>`).join('');
const keyHelp = () => isLink() ? '<div class="keys__click">' + clickHelp() + '</div><div class="keys__less">keys, if you use them: ' + ACTIONS.filter(([k]) => !['fire', 'aim'].includes(k)).map(([k, label]) => [label.toLowerCase(), BIND[k].find((c) => !/^(Pad|Mouse)/.test(c))]).filter(([, c]) => c).map(([l, c]) => l + ' ' + codeName(c)).join(' · ') + '</div>' : ACTIONS.map(([k, label]) => `<div>${actLabel(k, label).toLowerCase()}<b>${isLink() && k === 'fwd' && rollCode('Mouse1') ? 'MMB' : codeName(BIND[k].find((c) => !c.startsWith('Pad')) || BIND[k][0])}</b></div>`).join('');
function renderBinds() {
  const list = document.getElementById('bindList'); if (!list) return;
  list.innerHTML = ACTIONS.map(([k, label]) => `<button type="button" class="bind${capture === k ? ' is-wait' : ''}" data-a="${k}"><span>${actLabel(k, label)}</span><b>${capture === k ? 'press…' : BIND[k].map(codeName).join(' / ') || '—'}</b></button>`).join('');
  if (hud.keys && G.mode !== 'mind' && G.mode !== 'touch') hud.keys.innerHTML = keyHelp();
}
function assign(code) { /* one input drives one action: take it away from whatever had it */
  for (const [k] of ACTIONS) BIND[k] = BIND[k].filter((c) => c !== code);
  BIND[capture] = [code]; capture = null; store.set('dmr.binds', BIND); renderBinds();
}
function press(code) {
  if (capture) { assign(code); return; }
  keys[code] = true;
  if (G.state === 'intro' && (bound('jump', code) || code === 'Enter')) doDrop();
  if (code === 'Mouse0' && UP.on && inMatch()) { linkMenu(); return; } /* this click opens the menu, it does not fire */
  if (inMatch()) {
    if (bound('surge', code)) doSurge(); if (bound('rocket', code)) doRocket();
    if (holdFire() && G.state === 'play' && bound('fire', code)) latch.fire = !latch.fire;
    if (G.mode === 'link') { /* one tap starts rolling, the next one stops: no key has to be held */
      if (rollCode(code)) latch.f = latch.f === 1 ? 0 : 1; /* a click latches: how long it is held does not matter */
      if (bound('back', code)) latch.f = latch.f === 1 ? 0 : latch.f === -1 ? 0 : -1;
      if (bound('boost', code)) latch.boost = !latch.boost;
      if (flyCode(code) && G.state === 'play') { /* one click jumps, another one in the air or up to a second after touching down takes off and keeps flying, and a click while flying lands: no fast double click */
        const now = performance.now();
        if (latch.jump) { latch.jump = false; latch.flyT = 0; latch.said = 'LAND'; }
        else if (!P.skin && P.energy > 0.05 && (latch.air > 0.2 || (latch.flyT && now - latch.flyT < FLY_WAIT))) { latch.jump = true; latch.flyT = 0; latch.said = 'FLY'; }
        else { latch.hop = true; latch.flyT = now; latch.said = 'JUMP'; }
      }
    }
    thinkInput(code);
  }
  if (bound('pause', code)) { if (G.state === 'paused') resume(); else if (inMatch()) pause(); }
}
const FLY_WAIT = 2000; /* ms after the first jump click (a jump lasts about 850) in which the next one still means fly */
/* ----- Neuralink mode: a menu for single clicks. Looking all the way up for a moment shows LEFT CLICK = MENU, and that click frees the cursor.
   It never comes up while the chair fires or a rival is under the crosshair, so a click in a fight stays a click in a fight. ----- */
const UP = { t: 0, on: false, yaw: 0, pitch: 0, low: 0, calm: 0, el: document.getElementById('upHint'), openT: 0, rocket: false, surge: false, boost: false, wait: 0 };
const upIs = (v) => { if (UP.on === v) return; UP.on = v; if (UP.el) UP.el.hidden = !v; if (v) tone('sine', 660, 990, 0.12, 0.05); };
function updateUp(dt) {
  if (!isLink()) { upIs(false); return; }
  if (UP.wait > 0) { UP.wait -= dt; const fire = UP.rocket && (G.lock || UP.wait <= 0); if (UP.surge && UP.wait < UP_WAIT - 0.4) { UP.surge = false; doSurge(); think('NEURAL SURGE'); } if (fire) { UP.rocket = false; doRocket(); think('ROCKET'); } if (!UP.rocket && !UP.surge) UP.wait = 0; }
  const high = locked ? P.pitch > 0.88 : my < innerHeight * 0.06;
  UP.calm = P.pitch - UP.low < dt * 0.25 ? UP.calm + dt : 0;
  if (P.pitch < (locked ? 0.45 : 0.1) && UP.calm > 0.04) { UP.yaw = P.yaw; UP.pitch = P.pitch; } UP.low = P.pitch; /* where they looked before looking up: the view goes back there */
  UP.t = high && !latch.fire && !G.lock && !G.lockC ? UP.t + dt : 0; upIs(UP.t > 0.4);
}
const UP_WAIT = 3;
function linkMenu() {
  UP.t = 0; upIs(false); UP.openT = performance.now(); P.yaw = UP.yaw; P.pitch = clamp(UP.pitch, -0.5, 0.3); latch.f = 0; latch.boost = latch.fire = latch.jump = latch.hop = false; latch.flyT = 0; UP.wait = 0; UP.rocket = UP.surge = UP.boost = false; think('MENU'); pause();
}
function linkMenuDraw() {
  const on = isLink(), t = (id, a, b, off, sel) => { const e = document.getElementById(id); if (!e) return; const h = `<b>${a}</b><small>${b}</small>`; if (e._h !== h) { e._h = h; e.innerHTML = h; } e.disabled = off; e.setAttribute('aria-pressed', !!sel); };
  const play = G.prev === 'play';
  t('lkRocket', 'ROCKET', UP.rocket ? 'armed, flies at the next lock' : P.rockets > 0 ? P.rockets + ' left' : 'none left', !play || P.rockets <= 0, UP.rocket);
  t('lkSurge', 'SURGE', UP.surge ? 'armed, goes off when you are back' : P.surge >= 1 ? 'ready' : Math.floor(P.surge * 100) + ' % charged', !play || P.surge < 1, UP.surge);
  t('lkBoost', 'BOOST', UP.boost ? 'armed, rolls off when you are back' : Math.round(P.energy * 100) + ' % energy', !play || P.energy < 0.1, UP.boost);
  if (UP.sure && performance.now() - UP.sure > 5000) UP.sure = 0;
  t('lkLeave', UP.sure ? 'SURE? LEAVE' : 'LEAVE MATCH', UP.sure ? 'click once more' : NET.on ? 'back to the room' : 'back to the menu', false, UP.sure);
  const l = document.getElementById('lkNote'); if (l) l.hidden = !(on && NET.inMatch);
}
function release(code) { keys[code] = false; }
const pad = { lx: 0, ly: 0, prev: [] };
function pollPad(dt) {
  const gp = navigator.getGamepads ? Array.from(navigator.getGamepads()).find((p) => p && p.connected) : null;
  if (!gp) { pad.lx = pad.ly = 0; return; }
  gp.buttons.forEach((bt, i) => { const d = bt.pressed || bt.value > 0.5; if (d !== !!pad.prev[i]) { pad.prev[i] = d; if (d) press('Pad' + i); else release('Pad' + i); } });
  const dz = (v) => Math.abs(v) < 0.18 ? 0 : v; pad.lx = dz(gp.axes[0] || 0); pad.ly = dz(gp.axes[1] || 0);
  const rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
  if (inMatch() && (rx || ry)) { const k = SENS * (adsOn() ? 0.5 : 1); P.yaw -= rx * 2.8 * dt * k * turnK(); P.pitch = clamp(P.pitch - ry * 1.8 * dt * k, -1.15, 0.9); }
}
addEventListener('keydown', (e) => {
  if (capture) { e.preventDefault(); if (e.code === 'Escape') { capture = null; renderBinds(); } else if (!e.repeat) assign(e.code); return; }
  if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
  if (e.repeat) return;
  if (inMatch() && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault();
  press(e.code);
  if (e.code === 'Escape' && !locked) { if (G.state === 'paused') resume(); else if (inMatch()) pause(); }
  if (e.code === 'KeyM') toggleSound();
});
addEventListener('keyup', (e) => release(e.code));
addEventListener('mousedown', (e) => { if (capture) { e.preventDefault(); e.stopPropagation(); swallowClick = true; assign('Mouse' + e.button); } else if (e.target === canvas) { if (e.button === 1) e.preventDefault(); /* no browser auto-scroll on the wheel click */ press('Mouse' + e.button); } }, true);
addEventListener('click', (e) => { if (swallowClick) { swallowClick = false; e.preventDefault(); e.stopPropagation(); } }, true);
addEventListener('mouseup', (e) => release('Mouse' + e.button));
addEventListener('blur', () => { for (const k in keys) keys[k] = false; fireHeld = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden && inMatch()) pause(); });
addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; });
document.addEventListener('mousemove', (e) => { if (locked && inMatch()) { const k = SENS * (adsOn() ? 0.5 : 1); P.yaw -= e.movementX * 0.0023 * k * turnK(); P.pitch = clamp(P.pitch - e.movementY * 0.0021 * k, -1.15, 0.9); } });
canvas.addEventListener('pointerdown', (e) => {
  mx = e.clientX; my = e.clientY; audioInit();
  if (G.state === 'intro') { doDrop(); return; }
  if (!inMatch()) return;
  if (G.mode !== 'mind' && !locked && !isTouch && !(UP.on && e.button === 0)) grabPointer();
  if (G.mode === 'mind') fireHeld = true;
  if (G.mode === 'touch') touchDown(e);
});
addEventListener('pointerup', () => { fireHeld = false; });
addEventListener('pointercancel', () => { fireHeld = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
function grabPointer(again = true) { try { const p = canvas.requestPointerLock && canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { if (again) setTimeout(() => { if (inMatch() && !locked) grabPointer(false); }, 1400); }); } catch (e) { /* cursor fallback is used */ } } /* right after Esc a browser says no for about a second: ask once more */
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (locked && G.state === 'paused') { document.exitPointerLock(); return; }
  if (locked) wasLocked = true; else if (wasLocked && inMatch()) pause();
});
const inMatch = () => G.state === 'intro' || G.state === 'drop' || G.state === 'play';
const cursorLook = () => G.mode === 'mind' || (G.mode !== 'touch' && !locked);

/* ----- phone controls: stick on the left half, drag to aim on the right half, buttons under the right thumb ----- */
const TJ = { id: null, ox: 0, oy: 0, x: 0, y: 0, look: null, lx: 0, ly: 0, boost: false, jump: false }, TJ_R = 58;
const tEl = { root: $('#touch'), stick: $('#tStick'), knob: $('#tKnob') };
function stickDraw() { if (!tEl.stick) return; const on = TJ.id !== null; tEl.stick.classList.toggle('on', on); if (on) { tEl.stick.style.left = TJ.ox + 'px'; tEl.stick.style.top = TJ.oy + 'px'; tEl.stick.style.bottom = 'auto'; } else { tEl.stick.style.left = ''; tEl.stick.style.top = ''; tEl.stick.style.bottom = ''; } tEl.knob.style.transform = `translate(${TJ.x * TJ_R}px,${TJ.y * TJ_R}px)`; }
function touchDown(e) {
  if (e.clientX < innerWidth * 0.45 && TJ.id === null) { TJ.id = e.pointerId; TJ.ox = clamp(e.clientX, TJ_R + 14, innerWidth * 0.45); TJ.oy = clamp(e.clientY, TJ_R + 14, innerHeight - TJ_R - 14); TJ.x = TJ.y = 0; stickDraw(); }
  else if (TJ.look === null) { TJ.look = e.pointerId; TJ.lx = e.clientX; TJ.ly = e.clientY; }
}
function touchMove(e) {
  if (e.pointerId === TJ.id) { let dx = (e.clientX - TJ.ox) / TJ_R, dy = (e.clientY - TJ.oy) / TJ_R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } TJ.x = dx; TJ.y = dy; stickDraw(); }
  else if (e.pointerId === TJ.look) { const dx = e.clientX - TJ.lx, dy = e.clientY - TJ.ly; TJ.lx = e.clientX; TJ.ly = e.clientY; if (inMatch()) { P.yaw -= dx * 0.0062 * SENS; P.pitch = clamp(P.pitch - dy * 0.0048 * SENS, -1.0, 0.7); } }
}
function touchUp(e) { if (e.pointerId === TJ.id) { TJ.id = null; TJ.x = TJ.y = 0; stickDraw(); } else if (e.pointerId === TJ.look) TJ.look = null; }
function touchReset() { TJ.id = null; TJ.look = null; TJ.x = TJ.y = 0; TJ.boost = TJ.jump = false; stickDraw(); if (tEl.root) for (const b of tEl.root.querySelectorAll('button')) b.classList.remove('down'); }
if (tEl.root) {
  addEventListener('pointermove', (e) => { if (G.mode === 'touch') touchMove(e); });
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, (e) => { if (G.mode === 'touch') touchUp(e); });
  for (const b of tEl.root.querySelectorAll('button')) {
    const a = b.dataset.t, hold = a === 'boost' || a === 'jump';
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); audioInit(); if (G.state === 'intro') { doDrop(); return; } if (hold) { TJ[a] = true; b.classList.add('down'); try { b.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } if (a === 'boost' && P.energy > 0.1) SFX.rocket(); } else act(a); });
    if (hold) for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { TJ[a] = false; b.classList.remove('down'); });
  }
}
/* the chair fires by itself while the crosshair sits on a rival it can see */
function touchLock() {
  const r = aimRay(), tS = castWorld(r.origin, r.direction, 150), c = castBots(r.origin, r.direction, tS);
  if (c.bot && c.t > 4) return c.bot;
  let best = null, ba = 0.07 * DF.assist;
  for (const b of bots) { if (!b.alive || !b.mesh.visible || mate(b)) continue; chest(b, v4); v4.sub(r.origin); const t = v4.dot(r.direction); if (t < 5 || t > 120) continue; const off = Math.sqrt(Math.max(0, v4.lengthSq() - t * t)) / t; if (off < ba && los(P, b)) { ba = off; best = b; } }
  return best;
}

/* dwell buttons (thought mode): hovering triggers, no click needed */
const dwell = { el: null, t: 0, fired: false };
for (const b of hud.mindbar.children) {
  b.addEventListener('pointerenter', () => { dwell.el = b; dwell.t = 0; dwell.fired = false; });
  b.addEventListener('pointerleave', () => { if (dwell.el === b) dwell.el = null; b.style.setProperty('--dw', 0); });
  b.addEventListener('pointerdown', (e) => { e.stopPropagation(); audioInit(); act(b.dataset.act); dwell.fired = true; });
}
function act(a) { if (a === 'boost') { if (P.energy > 0.1) { if (P.boostT <= 0) SFX.rocket(); P.boostT = 3; } } else if (a === 'rocket') doRocket(); else if (a === 'surge') doSurge(); else if (a === 'pause') pause(); }
function updateDwell(dt) {
  if (!dwell.el || G.state === 'paused') return;
  const a = dwell.el.dataset.act, need = a === 'pause' ? 0.9 : 0.42;
  if (dwell.fired) { if (a === 'boost') P.boostT = Math.max(P.boostT, 1.2); return; }
  dwell.t += dt; dwell.el.style.setProperty('--dw', Math.min(1, dwell.t / need));
  if (dwell.t >= need) { dwell.fired = true; act(a); if (a === 'rocket') { dwell.t = -0.5; dwell.fired = false; } }
}

/* ---------- match setup ---------- */
function landSpot(rMin, rMax) {
  for (let i = 0; i < 60; i++) { const a = rnd01() * 6.283, r = rand(rMin, rMax), x = Math.cos(a) * r, z = Math.sin(a) * r, h = heightAt(x, z); if (h > 2.2 && h < 30) { v1.set(x, h, z); pushOut(v1, 1.4); return v1.clone(); } }
  return new THREE.Vector3(rand(-40, 40), TOWN_Y, rand(-40, 40));
}
function siteSpot(o) { for (let i = 0; i < 30; i++) { v1.set(o.x + rand(-20, 20), 0, o.z + rand(-20, 20)); v1.y = heightAt(v1.x, v1.z); const x0 = v1.x, z0 = v1.z; pushOut(v1, 1.4); if (v1.y > 2.2 && Math.abs(v1.x - x0) + Math.abs(v1.z - z0) < 0.01) return v1.clone(); } return landSpot(50, 190); }
function clearMatch() {
  corpses.length = 0; for (const b of bots) scene.remove(b.mesh); for (const c of crates) scene.remove(c.mesh); for (const s of shards) scene.remove(s.mesh); for (const r of rings) scene.remove(r.mesh); for (const r of rockets) scene.remove(r.mesh);
  bots = []; crates = []; shards = []; rings = []; rockets = []; hud.feed.innerHTML = '';
}
/* ---------- gun effects: muzzle light, bullet marks, flying brass and splinters ---------- */
const mzLight = isTouch ? null : new THREE.PointLight(0xffc27a, 0, 18, 2); if (mzLight) scene.add(mzLight); let mzFade = 480;
function blastLight(p) { if (!mzLight) return; mzLight.position.copy(p); mzLight.position.y += 2; mzLight.distance = 46; mzLight.color.set(0xffa050); mzLight.intensity = 1500; mzFade = 3600; setTimeout(() => { mzFade = 480; mzLight.color.set(0xffc27a); }, 420); }
const holeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(0,0,0,.95)'); gr.addColorStop(0.28, 'rgba(12,10,8,.85)'); gr.addColorStop(0.6, 'rgba(30,24,18,.35)'); gr.addColorStop(1, 'rgba(30,24,18,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const decals = [], bits = []; let decalI = 0, bitI = 0, fxDirty = true; const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const nDec = isTouch ? 16 : 44, nBit = isTouch ? 14 : 48;
for (let i = 0; i < nDec; i++) decals.push({ m: new THREE.Object3D(), s: 1, t: 0, box: null }); for (let i = 0; i < nBit; i++) bits.push({ m: new THREE.Object3D(), t: 0, v: new THREE.Vector3(), spin: 0, rest: false });
const decIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: holeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), nDec), bitIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), nBit); { const w0 = new THREE.Color(1, 1, 1); for (let i = 0; i < nBit; i++) bitIM.setColorAt(i, w0); }
for (const im of [decIM, bitIM]) { im.frustumCulled = false; im.visible = false; scene.add(im); }
const UPZ = new THREE.Vector3(0, 0, 1), bitC = new THREE.Color();
function decal(pos, n, box, size) { const d = decals[decalI]; decalI = (decalI + 1) % decals.length; d.t = 14; d.box = box || null; d.m.position.copy(pos).addScaledVector(n, 0.04); d.m.quaternion.setFromUnitVectors(UPZ, n); d.m.rotateZ(Math.random() * 6.28); d.s = size || rand(0.38, 0.6); d.m.scale.setScalar(d.s); }
function bit(pos, vx, vy, vz, sx, sy, sz, color, life) { const b = bits[bitI]; bitI = (bitI + 1) % bits.length; b.t = life; b.rest = false; b.spin = rand(6, 16); b.v.set(vx, vy, vz); b.m.position.copy(pos); b.m.scale.set(sx, sy, sz); bitIM.setColorAt(bits.indexOf(b), bitC.set(color)); bitIM.instanceColor.needsUpdate = true; b.m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6)); }
function updateFxBits(dt) {
  if (mzLight && mzLight.intensity > 0) mzLight.intensity = Math.max(0, mzLight.intensity - dt * mzFade);
  let nd = 0, nb = 0; for (const d of decals) if (d.t > 0) { nd++; d.t -= dt; if (d.t < 2) d.m.scale.setScalar(d.s * Math.max(0.001, d.t / 2)); } for (const b of bits) if (b.t > 0) nb++;
  for (const b of bits) { if (b.t <= 0) continue; b.t -= dt; if (b.t <= 0 || b.rest) continue;
    b.v.y -= 22 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += b.spin * dt; b.m.rotation.z += b.spin * 0.7 * dt;
    const g = world.surf(b.m.position.x, b.m.position.z) + b.m.scale.y * 0.5; if (b.m.position.y < g) { b.m.position.y = g; if (Math.abs(b.v.y) < 2.5) b.rest = true; else { b.v.y *= -0.35; b.v.x *= 0.5; b.v.z *= 0.5; } } }
  if (nd || nb || fxDirty) { fxDirty = nd + nb > 0; for (const [list, im, n] of [[decals, decIM, nd], [bits, bitIM, nb]]) { im.visible = n > 0; if (!n) continue; list.forEach((q, i) => { if (q.t > 0) { q.m.updateMatrix(); im.setMatrixAt(i, q.m.matrix); } else im.setMatrixAt(i, ZERO); }); im.instanceMatrix.needsUpdate = true; } }
}
/* a shot that ends on the world: sparks or dust, a mark where it landed, and damage to breakable cover */
function impact(pos, box) {
  if (box) { const e = [[pos.x - box.minX, -1, 0, 0], [box.maxX - pos.x, 1, 0, 0], [pos.z - box.minZ, 0, 0, -1], [box.maxZ - pos.z, 0, 0, 1], [box.maxY - pos.y, 0, 1, 0]]; let m = e[0]; for (const q of e) if (Math.abs(q[0]) < Math.abs(m[0])) m = q; v5.set(m[1], m[2], m[3]); }
  else v5.set(world.surf(pos.x - 0.5, pos.z) - world.surf(pos.x + 0.5, pos.z), 1, world.surf(pos.x, pos.z - 0.5) - world.surf(pos.x, pos.z + 0.5)).normalize();
  if (box) { fx.burst(pos, 0xffd9a0, 7, 7, 0.28, 10); fx.flash(pos, 0xffd9a0, 0.7, 0.06); fx.smoke(pos, 0x8a8478, 2, 0.8, 0.7, 0.55, 0.4, 0.8, 0.2); } else { fx.burst(pos, 0xb8a47c, 5, 4, 0.4, 9); fx.smoke(pos, 0x8f7a55, 3, 1, 0.8, 0.7, 0.5, 1.4, 0.3); }
  if (!(box && box.prop && box.prop.hp <= 15)) decal(pos, v5, box);
  if (box && box.prop) hurtProp(box.prop, 15, pos);
}
function hurtProp(p, dmg, at) {
  if (!p.alive) return; p.hp -= dmg;
  if (at && p.kind !== 2) for (let i = 0; i < 2; i++) bit(at, rand(-3, 3), rand(2, 5), rand(-3, 3), 0.12, 0.05, 0.2, 0x8a6a45, 1.6);
  if (p.hp <= 0) destroyProp(p);
}
function destroyProp(p) {
  if (!netQuiet) netEv(['pr', world.props.indexOf(p)]);
  p.alive = false; if (p.mesh) p.mesh.visible = false; const i = world.boxes.indexOf(p.box); if (i >= 0) world.boxes.splice(i, 1);
  for (const d of decals) if (d.box === p.box) d.t = 0;
  const c = new THREE.Vector3(p.x, p.y + p.h * 0.5, p.z);
  if (p.kind === 2) { for (let k = 0; k < 6; k++) bit(c, rand(-8, 8), rand(5, 12), rand(-8, 8), 0.3, 0.08, 0.4, 0x8a2a18, 2.4); explode(c, true); return; }
  const col = p.kind === 1 ? 0x6f7a52 : 0x8a6a45; for (let k = 0; k < (p.kind === 1 ? 14 : 9); k++) bit(c, rand(-6, 6), rand(3, 9), rand(-6, 6), rand(0.2, 0.5), rand(0.06, 0.14), rand(0.3, 0.7), k % 3 ? col : 0x3a3024, 2.6);
  fx.burst(c, 0xc9b48a, 14, 8, 0.6, 12); fx.smoke(c, 0x8a7a5c, 9, 3, 1.1, 1.3, 0.55, 1.6, 1.2); const d = c.distanceTo(P.pos); if (d < 90) { noise(0.3, 0.3 * (1 - d / 90), 1500, 160); tone('square', 140, 60, 0.12, 0.12 * (1 - d / 90)); }
}
/* a coin hangs high enough that its glow ring never cuts into the slope under it */
function coinY(x, z) { let h = world.surf(x, z); for (let i = 0; i < 8; i++) h = Math.max(h, world.surf(x + Math.cos(i * 0.785) * 2.1, z + Math.sin(i * 0.785) * 2.1)); return h + 2.75; }
function addShard(pos) { pos.y = coinY(pos.x, pos.z); const m = makeShard(); m.position.copy(pos); scene.add(m); shards.push({ mesh: m, pos: m.position, alive: true, y0: pos.y }); }
function newMatch() { /* online, everyone builds the same match from the host's seed */
  /* a generator of its own: three.js also calls Math.random for every object it makes, which used to shift the layout from player to player */
  if (NET.inMatch) RNG = seeded(NET.seed);
  try { newMatch0(); } finally { RNG = null; }
}
function newMatch0() {
  G.play = NET.inMatch ? NET.play : 'ffa'; G.team = G.play === 'team'; G.watch = G.seat = null; watchBar(); PHASES = G.play === 'duel' ? PH_DUEL : PH_ALL; const duel = G.play === 'duel', R0 = duel ? 78 : 270;
  clearMatch(); if (world.resetProps) world.resetProps(); /* before anything is placed: spots depend on what stands where */
  const nRemote = [...remotes.values()].filter((r) => r.in).length;
  /* TOTAL rollers on the island: every human, then bots up to the total */
  (NET.inMatch && !NET.fill ? [] : BOT_NAMES.slice(0, Math.max(0, TOTAL - 1 - (NET.inMatch ? nRemote : 0)))).forEach((name, i) => {
    const def = RIVALS[i % RIVALS.length], mesh = makeRival(def), pos = landSpot(20, 185);
    mesh.position.copy(pos); scene.add(mesh);
    bots.push({ idx: i, name, def, mesh, pos: mesh.position, yaw: rnd01() * 6.28, hp: DF.hp, maxHp: DF.hp, alive: true, goal: pos.clone(), goalT: 0, enemy: null, think: rnd01() * 0.5, fireCd: 1 + rnd01(), strafe: rnd01() < 0.5 ? 1 : -1, strafeT: 0, barT: 0, ph: rnd01() * 6, acc: rand(0.75, 1.15) });
  });
  aiBots = bots.slice();
  if (NET.inMatch) for (const r of remotes.values()) if (r.in) { r.alive = true; r.hp = 100; r.seen = false; r.fl = 9; r.barT = 0; r.mesh.visible = true; r.pos.copy(shipS.pos); scene.add(r.mesh); bots.push(r); nameTag(r); }
  const types = ['rocket', 'shield', 'heal', 'shield', 'rocket'];
  for (let i = 0; i < 26; i++) { const pos = duel && i < 14 ? landSpot(6, 60) : i < 4 ? landSpot(8, 40) : i < 14 ? siteSpot(SITES[1 + (i % (SITES.length - 1))]) : landSpot(50, 195), m = makeCrate(types[i % types.length]); m.position.copy(pos).setY(Math.max(world.surf(pos.x, pos.z), world.surf(pos.x + 0.9, pos.z), world.surf(pos.x - 0.9, pos.z), world.surf(pos.x, pos.z + 0.9), world.surf(pos.x, pos.z - 0.9)) + 1); scene.add(m); crates.push({ mesh: m, pos: m.position, type: types[i % types.length], alive: true }); }
  for (let i = 0; i < 14; i++) { addShard(duel && i < 6 ? landSpot(8, 60) : landSpot(10, 190)); }
  Object.assign(G.zone, { x: 0, z: 0, r: R0, fx: 0, fz: 0, fr: R0, phase: 0, timer: 0, shrinking: false, done: false });
  pickNextZone();
  Object.assign(P, { hp: 100, shield: 0, energy: 1, surge: 0, rockets: 2, kills: 0, grounded: false, fireCd: 0, boostT: 0, alive: true, rocketCd: 0 }); P.vel.set(0, 0, 0);
  const zo = rand(-70, 70), ang = rand(-0.25, 0.25);
  shipS.dir.set(Math.cos(ang), 0, Math.sin(ang)); shipS.pos.set(-300, 150, zo);
  G.time = 0; G.live = false; G.lock = null; G.won = false; G.introT = 0; G.tip = 0;
  G.total = aliveCount(); fx.clear(); for (const d of decals) d.t = 0; for (const q of bits) q.t = 0; fxDirty = true; mood = 0; world.setMood(0); hurtA = 0; dirA = 0;
  musicDuel(false); TH.n = 0; TH.k = 0; TH.trail.length = 0; TH.x = TH.y = 0; think('CURSOR = AIM');
  G.lockC = null; G.lockT = 0; G.lockCd = 0; G.duel = null; G.beat = 0; G.beatN = 0; P.streak = 0; P.streakT = 0; P.best = 0; P.rapidT = 0; hud.duel.hidden = true; hud.streak.hidden = true;
  HU.aimPitch = 0; HU.setMode('aim'); P.gone = false;
  if (duel) return duelDrop(ang);
  G.state = 'intro';
  prompt(G.mode === 'mind' ? 'CLICK TO DROP<small>or just wait · the ship drops you over the island</small>' : G.mode === 'touch' ? 'TAP TO DROP' : 'PRESS SPACE OR CLICK TO DROP');
}
/* 1v1: no ship. The two come down on opposite sides of a small circle, facing each other, and are down within a few seconds */
function duelDrop(ang) {
  const ids = [NET.id, ...[...remotes.values()].filter((r) => r.in).map((r) => r.id)].sort((a, b) => a - b), a = ang * 12 + ids.indexOf(NET.id) * Math.PI;
  P.pos.set(Math.sin(a) * 62, 0, Math.cos(a) * 62); P.pos.y = Math.max(TOWN_Y + 46, heightAt(P.pos.x, P.pos.z) + 30); P.yaw = a + Math.PI; P.pitch = -0.4; P.vel.set(0, 2, 0); P.board = P.skin ? 1 : 0; hero.rotation.set(0, P.yaw, 0);
  G.state = 'drop'; G.introT = 9; camPos.copy(P.pos).add(v1.set(Math.sin(a) * 10, 5, Math.cos(a) * 10)); banner('1V1', 'NO BOTS · SMALL CIRCLE · LAST ONE ROLLING WINS'); prompt('GET READY<small>your rival comes down on the other side of the circle</small>'); SFX.rocket();
}
function pickNextZone() {
  const z = G.zone, ph = PHASES[z.phase]; z.tr = ph.r;
  const a = rnd01() * 6.283, d = rnd01() * Math.max(0, z.r - ph.r) * 0.55; let tx = z.x + Math.cos(a) * d, tz = z.z + Math.sin(a) * d;
  const dd = Math.hypot(tx, tz); if (dd > 110) { tx *= 110 / dd; tz *= 110 / dd; }
  z.tx = tx; z.tz = tz;
}
function doDrop() {
  if (G.state !== 'intro' || G.introT < 0.8) return;
  P.board = P.skin ? 1 : 0;
  G.state = 'drop'; P.pos.copy(shipS.pos).add(v1.set(0, -3, 0)); P.yaw = Math.atan2(shipS.dir.x, shipS.dir.z); P.pitch = -0.5;
  P.vel.copy(shipS.dir).multiplyScalar(26).setY(3); P.grounded = false;
  /* neon rings: a path from the ship down to the town */
  const S = P.pos, T = v2.set(rand(-25, 25), TOWN_Y + 16, rand(-25, 25)), side = v3.set(-(T.z - S.z), 0, T.x - S.x).normalize();
  let prev = S.clone();
  for (let i = 1; i <= 6; i++) {
    const f = i / 7, p = new THREE.Vector3().lerpVectors(S, T, f).addScaledVector(side, Math.sin(f * Math.PI * 2) * 20); p.y = lerp(S.y - 6, T.y, Math.pow(f, 0.85));
    const m = makeRing(i % 2 ? 0x1ef2ff : 0xff2bd6); m.position.copy(p); m.lookAt(prev); scene.add(m); rings.push({ mesh: m, pos: p, alive: true }); prev = p;
  }
  prompt(G.mode === 'touch' ? 'STICK LEFT / RIGHT TO STEER · PUSH UP TO DIVE<small>fly through the rings</small>' : G.mode === 'mind' ? 'STEER WITH YOUR CURSOR<small>fly through the rings · cursor low = dive</small>' : 'STEER WITH THE MOUSE · HOLD SPACE TO DIVE<small>fly through the rings</small>');
  SFX.rocket(); banner('DROP IN', `${P.name.toUpperCase()} HAS LEFT THE SHIP`);
}

/* ---------- combat ---------- */
function dmgNumber(b, dmg, kill) {
  chest(b, v4); v4.y += 1.1; v4.project(camera); if (v4.z > 1) return;
  const el = document.createElement('i'); el.className = 'dmg' + (kill ? ' dmg--kill' : dmg >= 30 ? ' dmg--big' : ''); el.textContent = Math.round(dmg);
  el.style.left = ((v4.x * 0.5 + 0.5) * innerWidth + rand(-14, 14)) + 'px'; el.style.top = ((-v4.y * 0.5 + 0.5) * innerHeight) + 'px'; ui.hud.appendChild(el); setTimeout(() => el.remove(), 750);
}
function hurtBot(b, dmg, by) {
  if (!b.alive || (mate(b) && by && (by === P || by.remote))) return; if (by === P) dmgNumber(b, dmg, !puppet(b) && b.hp - dmg <= 0);
  if (puppet(b)) { /* online: whoever owns the target decides what the hit does */ netEv(['h', keyOf(b), Math.round(dmg), by ? keyOf(by) : 0]); b.barT = 3; b.mesh.userData.hit(); if (!b.remote) b.hp = Math.max(1, b.hp - dmg); return; }
  b.hp -= dmg; b.barT = 3; if (dmg >= 8) b.mesh.userData.hit(); if (by && by !== b) { b.enemy = by; b.think = 0.6; }
  if (by === P) { /* every hit shoves them back and breaks their aim for a moment */ const src = b.blastFrom || P.pos, kx = b.pos.x - src.x, kz = b.pos.z - src.z, kl = Math.hypot(kx, kz) || 1, k = b.blastFrom ? 9 : 2.4; b.kx = (b.kx || 0) + kx / kl * k; b.kz = (b.kz || 0) + kz / kl * k; b.stun = Math.max(b.stun || 0, b.blastFrom ? 0.5 : 0.18); b.hitFrom = src === P.pos ? null : src; if (dmg < 8) b.mesh.userData.hit(); }
  if (b.hp <= 0) killBot(b, by);
}
function killBot(b, by) {
  b.alive = false; b.mesh.userData.die(); chest(b, v1);
  if (NET.inMatch && NET.host && !b.remote) netEv(['d', keyOf(b), by ? keyOf(by) : 0]);
  if (b.remote) b.mesh.visible = false; else { const src = b.blastFrom || (by && by.pos) || null, blast = !!b.blastFrom; let nx = 0, nz = 0; if (src) { nx = b.pos.x - src.x; nz = b.pos.z - src.z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; }
    corpses.push({ mesh: b.mesh, t: 7, vx: nx * (blast ? 9 : 3.6), vz: nz * (blast ? 9 : 3.6), vy: blast ? 9 : 0, air: blast, spin: blast ? rand(-7, 7) : 0 }); b.mesh.visible = true; }
  fx.burst(v1, b.def.color, 12, 8, 0.6, 8); fx.burst(v1, 0xffffff, 4, 5, 0.4, 4); fx.wave(b.pos, b.def.color, 7, 0.6); fx.pillar(b.pos, b.def.color, by === P ? 30 : 18, by === P ? 1.3 : 0.8, by === P ? 1.3 : 0.9);
  const mine = by === P;
  feed(by ? by.name : 'THE STORM', b.name, mine);
  if (mine) {
    P.kills++; P.surge = Math.min(1, P.surge + 0.25); SFX.kill();
    P.streak = P.streakT > 0 ? P.streak + 1 : 1; P.streakT = STREAK_T; P.best = Math.max(P.best, P.streak);
    const st = STREAKS[Math.min(P.streak, STREAKS.length - 1)];
    if (st) { st.give(); banner(st.title, `${st.bonus} · ${b.name} DOWN`); for (let i = 0; i < Math.min(P.streak, 5); i++) tone('square', 520 + i * 130, 520 + i * 130, 0.09, 0.05, i * 0.07); G.shake = Math.max(G.shake, 0.3); }
    else banner(`ELIMINATED ${b.name}`, `${rivalsLeft()} RIVALS LEFT`);
  }
  else { const d = b.pos.distanceTo(P.pos); if (d < 120) tone('square', 300, 120, 0.2, 0.05 * (1 - d / 120)); }
  if (Math.random() < 0.5) { addShard(v2.copy(b.pos)); }
  if (mate(b) && P.alive) banner('TEAMMATE DOWN', `${b.name} IS OUT`);
  if (P.alive && inMatch()) { const left = rivalsLeft(); if (left === 0) win(); else if (left === 1 && G.state === 'play') startDuel(); }
}
/* elimination streaks: each kill inside the window raises the streak and pays out more */
const STREAK_T = 20, STREAKS = [null, null,
  { title: 'DOUBLE ROLL', bonus: 'RAPID FIRE 8s', give() { P.rapidT = 8; } },
  { title: 'TRIPLE THREAT', bonus: 'RAPID FIRE +1 ROCKET', give() { P.rapidT = 10; P.rockets++; } },
  { title: 'RAMPAGE', bonus: '+40 SHIELD', give() { P.rapidT = 10; P.shield = Math.min(100, P.shield + 40); } },
  { title: 'UNSTOPPABLE', bonus: 'NEURAL SURGE READY', give() { P.rapidT = 12; P.surge = 1; P.rockets++; } }];
/* the last rival becomes a named boss: tougher, hunts you down, gets a health bar and a heartbeat */
function startDuel() {
  const b = bots.find((o) => o.alive && !mate(o)); if (!b || G.duel) return; G.duel = b;
  if (!puppet(b)) { b.maxHp = Math.round(DF.hp * 1.6); b.hp = b.maxHp; b.acc *= 1.15; b.coverCd = 0; b.enemy = null; b.think = 0; }
  hud.duelName.textContent = b.name; $('#duelKind').textContent = G.play === 'duel' ? '1V1' : 'FINAL DUEL'; if (G.play === 'duel') banner('1V1', `YOU AGAINST ${b.name}`); else banner('FINAL DUEL', `${b.name} IS THE LAST ONE STANDING`);
  tone('sawtooth', 110, 55, 0.9, 0.12); tone('sawtooth', 165, 82, 0.9, 0.08, 0.05); G.shake = Math.max(G.shake, 0.4); G.beat = 1; musicDuel(true);
}
function updateDuel(dt) {
  P.streakT -= dt; P.rapidT -= dt; if (P.streakT <= 0) P.streak = 0;
  const b = G.duel; if (!b || !b.alive || G.state !== 'play') return;
  G.beat -= dt; if (G.beat <= 0) { /* heartbeat that quickens as either fighter gets low */
    const low = Math.min(b.hp / b.maxHp, P.hp / 100); G.beat = 0.34 + 0.36 * clamp(low, 0, 1); G.beatN++;
    tone('sine', 78, 42, 0.16, 0.2); tone('sine', 62, 38, 0.14, 0.13, 0.13); if (G.beatN % 4 === 0) tone('triangle', 196, 185, 0.5, 0.035); if (G.beatN % 8 === 4) tone('triangle', 233, 220, 0.5, 0.035);
  }
}
function hurtPlayer(dmg, from) {
  if (from && from !== P && mate(from)) return; /* no damage inside the team */
  if (!P.alive || (G.state !== 'play' && !(NET.inMatch && G.state === 'paused' && G.prev === 'play'))) return;
  const s = Math.min(P.shield, dmg); P.shield -= s; P.hp -= dmg - s; hurtA = Math.min(0.9, hurtA + 0.35 + dmg * 0.02); G.shake = Math.max(G.shake, 0.25); SFX.hurt(); P.hurtT = 0;
  if (from && from.pos) { dirAng = Math.atan2(from.pos.x - P.pos.x, from.pos.z - P.pos.z); dirA = 1; }
  if (P.hp <= 0) lose(from);
}
function aimRay() {
  if (cursorLook()) ndc.set(mx / innerWidth * 2 - 1, -(my / innerHeight * 2 - 1)); else ndc.set(0, 0);
  ray.setFromCamera(ndc, camera); return ray.ray;
}
let dirA = 0, dirAng = 0;
function hitMark() { hud.ret.classList.add('hit'); hitT = 0.09; SFX.hit(); }
function fireBlaster(lockBot) {
  P.hand ^= 1; if (alt) { alt.userData.muzzle.getWorldPosition(v1); alt.userData.shoot(); } else { HU.kick[P.hand] = 1; const mz = HU.muzzles[P.hand]; mz.getWorldPosition(v1); mz.userData.flash.material.opacity = 1; }
  let hit = null, wHit = null; const end = v2;
  if (mzLight && mzFade < 1000) { mzLight.position.copy(v1); mzLight.distance = 18; mzLight.intensity = 36; } fx.flash(v1, P.chair === 'billy' ? 0xff8a5c : P.hand ? 0xff7be6 : 0x7df6ff, 0.75, 0.07);
  if (!isTouch) { const s = P.hand ? 1 : -1, cy = Math.cos(P.yaw), sy = Math.sin(P.yaw); bit(v1, cy * s * rand(2, 3.4) - sy * 1.2, rand(2.6, 4.2), -sy * s * rand(2, 3.4) - cy * 1.2, 0.045, 0.045, 0.13, 0xd9a441, 1.5); }
  if (lockBot) { chest(lockBot, end); if (Math.random() < (lockBot.dodgeT > 0 ? 0.5 : 0.85)) hit = lockBot; else end.add(v3.set(rand(-2.5, 2.5), rand(-1, 2.5), rand(-2.5, 2.5))); }
  else { const r = aimRay(), tS = castWorld(r.origin, r.direction, 420), wb = lastBox, c = castBots(r.origin, r.direction, tS); if (c.bot && c.t > 4) { hit = c.bot; end.copy(r.origin).addScaledVector(r.direction, c.t); } else { const as = assistBot(r, tS); if (as) { hit = as; chest(as, end); } else { end.copy(r.origin).addScaledVector(r.direction, tS); if (tS < 419) wHit = { box: wb }; } } }
  if (lockBot) { v3.copy(end).sub(v1).normalize(); spook(v1, v3, lockBot); } else { const r = aimRay(); spook(r.origin, r.direction); }
  const col = P.chair === 'billy' ? (P.hand ? 0xff7a5c : 0xffc08a) : P.hand ? 0xff7be6 : 0x7df6ff; fx.tracer(v1, end, col); SFX.shot(); netEv(['sh', r1(v1.x), r1(v1.y), r1(v1.z), r1(end.x), r1(end.y), r1(end.z), col]);
  if (hit) { fx.burst(end, hit.def.color, 7, 6, 0.3, 6); hitMark(); hurtBot(hit, G.mode === 'mind' ? 13 : 15, P); } else if (wHit) impact(end, wHit.box); else fx.burst(end, 0xffffff, 3, 4, 0.22, 6);
}
/* rivals that see a shot coming at them or whistling past throw themselves sideways */
function spook(o, d, only) {
  for (const b of bots) {
    if (!b.alive || mate(b) || (only && b !== only) || (b.dodgeCd || 0) > 0) continue;
    chest(b, v4).sub(o); const t = v4.dot(d); if (t < 0 || t > 110) continue;
    const off = Math.sqrt(Math.max(0, v4.lengthSq() - t * t)); if (off > 4) continue;
    b.barT = Math.max(b.barT, 1.5); if (!b.enemy) { b.enemy = P; b.think = 0.5; }
    if (Math.random() > DF.dodge) { b.dodgeCd = 0.5; continue; }
    const side = d.x * v4.z - d.z * v4.x; /* which side of the shot line they are on: jump further that way */
    b.dodgeT = rand(0.4, 0.75); b.dodgeCd = b.dodgeT + rand(0.5, 1.3) / DF.agile; b.dodgeX = d.z * (side > 0 ? -1 : 1); b.dodgeZ = -d.x * (side > 0 ? -1 : 1);
    if (Math.abs(side) < 0.4) { const sg = Math.random() < 0.5 ? 1 : -1; b.dodgeX = d.z * sg; b.dodgeZ = -d.x * sg; }
  }
}
function assistBot(r, maxT) {
  let best = null, ba = (G.mode === 'kb' ? 0.02 : 0.034) * DF.assist;
  for (const b of bots) { if (!b.alive || !b.mesh.visible || b.dodgeT > 0 || mate(b)) continue; chest(b, v4); v4.sub(r.origin); const t = v4.dot(r.direction); if (t < 5 || t > Math.min(maxT, 140)) continue; const off = Math.sqrt(Math.max(0, v4.lengthSq() - t * t)) / t; if (off < ba) { ba = off; best = b; } }
  return best;
}
function nearestBot(maxD) { let best = null, bd = maxD; for (const b of bots) { if (!b.alive || mate(b)) continue; const d = b.pos.distanceTo(P.pos); if (d < bd) { bd = d; best = b; } } return best; }
function doRocket() {
  if (G.state !== 'play' || P.rockets <= 0 || P.rocketCd > 0) return;
  P.rockets--; P.rocketCd = 0.7;
  const o = v1.copy(P.pos).setY(P.pos.y + 2.3), target = v2;
  const t = G.lock || (G.mode === 'mind' ? nearestBot(95) : null);
  if (t) chest(t, target); else { const r = aimRay(), tS = castWorld(r.origin, r.direction, 300), c = castBots(r.origin, r.direction, tS); target.copy(r.origin).addScaledVector(r.direction, c.bot && c.t > 4 ? c.t : tS); }
  const m = makeRocket(); m.position.copy(o); m.lookAt(target); scene.add(m);
  rockets.push({ mesh: m, pos: m.position, vel: target.clone().sub(o).normalize().multiplyScalar(70), life: 4 });
  SFX.rocket(); G.shake = Math.max(G.shake, 0.2); { const q = rockets[rockets.length - 1]; netEv(['rk', r1(o.x), r1(o.y), r1(o.z), r1(q.vel.x), r1(q.vel.y), r1(q.vel.z)]); }
}
function explode(pos, fromProp) {
  /* flash, fireball, sparks, a ring of light, then smoke that hangs around and a scorch mark */
  fx.flash(pos, 0xfff0c8, 9, 0.13); fx.flash(pos, 0xff7a1e, 6, 0.3); fx.burst(pos, 0xff8a2a, 30, 9, 0.5, -2, 0.3, 2.1); fx.burst(pos, 0xffc24a, 18, 5, 0.36, -2, 0.3, 2.6); fx.burst(pos, 0xffd08a, 40, 24, 0.95, 18, 0.5, 0.42); fx.burst(pos, 0xff2bd6, 14, 16, 0.8, 12, 0.4, 0.5);
  fx.smoke(pos, 0x2c2830, isTouch ? 7 : 15, 4.5, 1.9, 2.5, 0.72, 3, 2.6); fx.wave(v5.copy(pos).setY(Math.max(world.surf(pos.x, pos.z), pos.y - 2.5)), 0xffb04a, 12, 0.5); blastLight(pos);
  { const g = world.surf(pos.x, pos.z); if (pos.y - g < 3.2) { const e = 0.6; decal(new THREE.Vector3(pos.x, g + 0.02, pos.z), new THREE.Vector3(world.surf(pos.x - e, pos.z) - world.surf(pos.x + e, pos.z), 2 * e, world.surf(pos.x, pos.z - e) - world.surf(pos.x, pos.z + e)).normalize(), null, 5.2); } }
  const dP = pos.distanceTo(P.pos); SFX.boom(clamp(1.2 - dP / 90, 0.15, 1)); G.shake = Math.max(G.shake, clamp(1 - dP / 40, 0, 0.8));
  if (netQuiet) return; /* someone else's blast: picture and sound only */
  if (!fromProp) netEv(['bm', r1(pos.x), r1(pos.y), r1(pos.z)]);
  for (const b of bots) { if (!b.alive || mate(b)) continue; const d = chest(b, v4).distanceTo(pos); if (d < 9) { hitMark(); b.blastFrom = pos; hurtBot(b, 110 * (1 - d / 10), P); b.blastFrom = null; } }
  for (const p of world.props) if (p.alive && Math.hypot(p.x - pos.x, p.z - pos.z, p.y + p.h * 0.5 - pos.y) < 7.5) hurtProp(p, 90);
  for (let k = 0; k < 5; k++) bit(pos, rand(-9, 9), rand(6, 13), rand(-9, 9), 0.25, 0.1, 0.35, 0x2a2622, 2.2);
  if (dP < 5) hurtPlayer(22 * (1 - dP / 6), P);
}
function doSurge() {
  if (G.state !== 'play' || P.surge < 1) return;
  P.surge = 0; P.energy = 1; P.shield = Math.min(100, P.shield + 25);
  const o = P.pos.clone().setY(P.pos.y + 2.4);
  const list = bots.filter((b) => b.alive && !mate(b) && b.pos.distanceTo(P.pos) < 75).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos)).slice(0, 4);
  fx.wave(P.pos, 0x1ef2ff, 26, 0.7); fx.wave(P.pos, 0xff2bd6, 16, 0.5); fx.burst(o, 0x9ff8ff, 60, 16, 0.6, 0);
  for (const b of list) { chest(b, v2); fx.bolt(o, v2); fx.burst(v2, 0x9ff8ff, 24, 9, 0.5, 4); hurtBot(b, 75, P); }
  netEv(['sg', r1(P.pos.x), r1(P.pos.y), r1(P.pos.z)]);
  SFX.surge(); G.shake = 0.5; banner('NEURAL SURGE', list.length ? `${list.length} TARGETS HIT BY THOUGHT` : 'NO TARGETS IN RANGE');
}
/* Neuralink mode: rest the reticle on a rival for half a second and it locks on. The view then follows them
   gently, shots go to the locked rival, and a deliberate pull away breaks it. */
function linkLock(dt) {
  const r = aimRay(); let cur = G.lock; G.lockCd -= dt;
  const offOf = (b) => { chest(b, v4).sub(r.origin); const t = v4.dot(r.direction); return t < 4 || t > 110 ? 9 : Math.sqrt(Math.max(0, v4.lengthSq() - t * t)) / t; };
  if (cur && (!cur.alive || offOf(cur) > 0.17 || !los(P, cur))) { think(cur.alive ? 'LOCK RELEASED' : 'TARGET DOWN'); cur = null; G.lockC = null; G.lockT = 0; G.lockCd = 0.45; }
  if (!cur && G.lockCd <= 0) {
    let best = null, bo = 0.05; for (const b of bots) { if (!b.alive || !b.mesh.visible || mate(b)) continue; const o = offOf(b); if (o < bo) { bo = o; best = b; } }
    if (best && best === G.lockC) { G.lockT += dt; if (G.lockT >= 0.5 && los(P, best)) { cur = best; think('TARGET LOCKED'); tone('sine', 880, 1500, 0.09, 0.07); tone('sine', 1500, 1500, 0.07, 0.05, 0.09); } } else { G.lockC = best; G.lockT = 0; }
  }
  const show = cur || (G.lockT > 0.08 ? G.lockC : null);
  if (show) { chest(show, v1).project(camera); show._sx = (v1.x * 0.5 + 0.5) * innerWidth; show._sy = (-v1.y * 0.5 + 0.5) * innerHeight; if (cur && locked) { const k = Math.min(1, dt * 5); P.yaw -= v1.x * 0.62 * k; P.pitch = clamp(P.pitch + v1.y * 0.36 * k, -1.15, 0.9); } }
  G.lockShow = cur ? null : show;
  return cur;
}
function findLock() {
  const w = innerWidth, h = innerHeight; let best = null, bs = 1e9;
  for (const b of bots) {
    if (!b.alive || mate(b)) continue; const d = b.pos.distanceTo(P.pos); if (d > 95) continue;
    chest(b, v1).project(camera); if (v1.z > 1) continue;
    const px = (v1.x * 0.5 + 0.5) * w, py = (-v1.y * 0.5 + 0.5) * h, dist = Math.hypot(px - mx, py - my), R = Math.min(175, 46 + 1150 / d) * (b === G.lock ? 1.45 : 1);
    if (dist < R && dist < bs) { bs = dist; best = b; b._sx = px; b._sy = py; }
  }
  if (best && !los(P, best)) best = null;
  return best;
}

/* ---------- player ---------- */
function updateLook(dt, dropping) {
  if (G.mode === 'touch') { if (dropping) { P.yaw -= TJ.x * 1.7 * dt; P.pitch += (-0.5 - P.pitch) * Math.min(1, dt * 4); } return; }
  if (!cursorLook() || G.state === 'paused') return;
  const nx = mx / innerWidth * 2 - 1, ny = my / innerHeight * 2 - 1, rest = ny > 0.56 && !dropping, ax = Math.abs(nx);
  if (ax > 0.13 && !rest) P.yaw -= Math.sign(nx) * Math.pow((ax - 0.13) / 0.87, 1.3) * 2.5 * dt;
  const tp = dropping ? -0.5 - clamp(ny, -1, 1) * 0.25 : clamp(-0.1 - ny * 0.24, -0.5, 0.3);
  P.pitch += (tp - P.pitch) * Math.min(1, dt * 4);
}
function updatePlayer(dt) {
  updateLook(dt, false);
  const mind = G.mode === 'mind', ny = my / innerHeight * 2 - 1, rest = mind && ny > 0.56;
  let f = 0, s = 0, boost = false, jump = false;
  if (mind) { f = rest ? 0 : clamp(0.5 + (0.56 - ny) * 0.55, 0.5, 1); boost = P.boostT > 0; }
  else {
    const link = G.mode === 'link'; if (link && latch.boost && P.energy <= 0.02) latch.boost = false;
    if (link && latch.jump && P.energy <= 0.02 && !P.grounded) { latch.jump = false; think('OUT OF ENERGY → LANDING'); }
    f = link ? latch.f : (down('fwd') ? 1 : 0) - (down('back') ? 1 : 0); s = (down('right') ? 1 : 0) - (down('left') ? 1 : 0); boost = link ? latch.boost : down('boost'); jump = link ? latch.jump : down('jump');
    if (pad.lx || pad.ly) { f = clamp(f - pad.ly, -1, 1); s = clamp(s + pad.lx, -1, 1); }
    if (G.mode === 'touch') { /* stick up / down drives, left / right turns the chair */ const dz0 = 0.2, ax = Math.abs(TJ.x), ay = Math.abs(TJ.y); f = ay > dz0 ? -Math.sign(TJ.y) * Math.min(1, (ay - dz0) / 0.55) : 0; s = ax > dz0 ? Math.sign(TJ.x) * (ax - dz0) / (1 - dz0) : 0; boost = TJ.boost; jump = TJ.jump; if (boost && f <= 0) f = 1; }
  }
  P.boostT = Math.max(0, P.boostT - dt);
  /* catch your breath: health creeps back to half after a few quiet seconds */
  P.hurtT = (P.hurtT || 0) + dt; if (P.hurtT > DF.regenWait && P.hp < DF.regen) P.hp = Math.min(DF.regen, P.hp + dt * 5);
  /* a wheelchair cannot slide sideways: A/D turn the chair, it only drives along its own heading */
  if (s) P.yaw -= s * (f < 0 ? -1 : 1) * (2.3 - Math.min(1, P.vel.length() / 24) * 0.7) * dt;
  const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
  let dx = sy * f, dz = cy * f; const dl = Math.hypot(dx, dz); if (dl > 1) { dx /= dl; dz /= dl; }
  boost = boost && P.energy > 0.02 && dl > 0.1; P.boosting = boost;
  let speed = f < 0 ? 6.5 : boost ? 24 : 13; if (heightAt(P.pos.x, P.pos.z) < 0.2) speed *= 0.6;
  /* weight: the chair spools up, coasts when you let go, and grips less while boosting, so it drifts through turns */
  const k = Math.min(1, dt * (!P.grounded ? 1.8 : dl < 0.1 ? 2.6 : boost ? 4.2 : 6.5));
  P.vel.x += (dx * speed - P.vel.x) * k; P.vel.z += (dz * speed - P.vel.z) * k;
  if (P.grounded) { /* tyres grip: bleed off sideways slip quickly */ const lat = -P.vel.x * cy + P.vel.z * sy, gk = Math.min(1, dt * (boost ? 3.5 : 9)); P.vel.x += cy * lat * gk; P.vel.z -= sy * lat * gk; }
  if (P.grounded) { /* slopes pull the chair downhill */ const sx = (heightAt(P.pos.x + 1, P.pos.z) - heightAt(P.pos.x - 1, P.pos.z)) * 0.5, sz = (heightAt(P.pos.x, P.pos.z + 1) - heightAt(P.pos.x, P.pos.z - 1)) * 0.5; if (Math.abs(sx) + Math.abs(sz) < 3) { P.vel.x -= sx * 7 * dt; P.vel.z -= sz * 7 * dt; } }
  if (boost) P.energy = Math.max(0, P.energy - dt * 0.26); else P.energy = Math.min(1, P.energy + dt * (P.grounded ? 0.2 : 0.06));
  const hop = latch.hop; latch.hop = false;
  if ((jump || hop) && P.grounded) { P.vel.y = 11.5; P.grounded = false; SFX.pad(); }
  else if (jump && !P.grounded && P.energy > 0.02 && !P.skin) { P.vel.y += 34 * dt; P.energy = Math.max(0, P.energy - dt * (G.mode === 'link' ? 0.11 : 0.3)); /* latched flight lasts about nine seconds */
    if (G.mode === 'link') { /* climb steadily, then hold at roof height instead of shooting off into the sky */ const hgt = P.pos.y - world.surf(P.pos.x, P.pos.z), cap = hgt > 11 ? Math.max(-3, (14 - hgt) * 2) : 9; P.vel.y = Math.min(P.vel.y, cap + 27 * dt); } }
  P.vel.y -= 27 * dt; P.vel.y = Math.max(P.vel.y, -45); latch.air = P.grounded ? 0 : latch.air + dt;
  const wasG = P.grounded;
  P.pos.addScaledVector(P.vel, dt); pushOut(P.pos, 1.0);
  const g = floorAt(P.pos.x, P.pos.z, P.pos.y);
  if (P.pos.y <= g || (wasG && P.vel.y <= 0 && P.pos.y - g < 0.7)) { if (!wasG && P.vel.y < -4) HU.susV = Math.max(-6, P.vel.y * 0.16); if (!wasG && P.vel.y < -14) { SFX.land(); fx.burst(P.pos, 0xd8d2c0, 16, 6, 0.4, 6); G.shake = Math.max(G.shake, 0.2); } P.pos.y = g; P.vel.y = Math.max(0, P.vel.y); P.grounded = true; } else P.grounded = false;
  if (P.grounded) for (const p of world.pads) if (p.cd <= 0 && Math.abs(P.pos.x - p.x) < 2.6 && Math.abs(P.pos.z - p.z) < 2.6) { p.cd = 1; P.vel.y = 19; P.vel.x *= 1.4; P.vel.z *= 1.4; P.grounded = false; P.energy = 1; SFX.pad(); fx.wave(P.pos, 0x1ef2ff, 6, 0.4); }
  /* fire */
  P.fireCd -= dt; P.rocketCd -= dt;
  const touch = G.mode === 'touch';
  G.lock = mind ? findLock() : touch ? touchLock() : G.mode === 'link' ? linkLock(dt) : null;
  const want = mind ? (!!G.lock || (fireHeld && !rest)) : touch ? !!G.lock : holdFire() ? latch.fire : down('fire');
  if (want && P.fireCd <= 0) { P.fireCd = (mind ? 0.17 : 0.13) * (P.rapidT > 0 ? 0.6 : 1); fireBlaster(G.lock); }
  if (P.grounded && !isTouch && P.vel.lengthSq() > 90 && P.pos.y > 2 && Math.random() < dt * (boost ? 34 : 13) && !onRoad(P.pos.x, P.pos.z, 0.5)) { v2.copy(P.pos).addScaledVector(v1.set(-sy, 0, -cy), 0.9); v2.y += 0.15; fx.smoke(v2, 0x8c8a5c, 1, 0.8, 0.9, 0.8, 0.34, 0.9, 1); }
  if (boost && !P.skin && Math.random() < 0.7) { v1.set(-sy, 0.1, -cy); v2.copy(P.pos).addScaledVector(v1, 1.6).setY(P.pos.y + 0.8); fx.jet(v2, v1, Math.random() < 0.5 ? 0xffa53a : 0xff2bd6, 2, 9, 0.35); }
}
function updateDrop(dt) {
  updateLook(dt, true);
  const ny = my / innerHeight * 2 - 1, dive = down('jump') || down('boost') || (G.mode === 'touch' ? TJ.y < -0.4 || TJ.jump || TJ.boost : cursorLook() && ny > 0.3);
  const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), k = Math.min(1, dt * 2.2), glide = G.play === 'duel' ? 11 : 28;
  P.vel.x += (sy * glide - P.vel.x) * k; P.vel.z += (cy * glide - P.vel.z) * k; P.vel.y += ((dive ? -42 : -17) - P.vel.y) * Math.min(1, dt * 1.6);
  P.pos.addScaledVector(P.vel, dt); pushOut(P.pos, 1.0);
  if (!P.skin) { v1.set(-sy, 0.5, -cy); v2.copy(P.pos).addScaledVector(v1, 1.4).setY(P.pos.y + 0.6); fx.jet(v2, v1, Math.random() < 0.5 ? 0xffa53a : 0x1ef2ff, 2, 10, 0.4); }
  else if (P.board === 1) { v1.set(0, -1, 0); v2.copy(P.pos).setY(P.pos.y - 0.4); fx.jet(v2, v1, Math.random() < 0.5 ? 0x1ef2ff : 0xff2bd6, 2, 8, 0.35); }
  for (const r of rings) if (r.alive && r.pos.distanceTo(v3.copy(P.pos).setY(P.pos.y + 1.2)) < 6.3) { r.alive = false; scene.remove(r.mesh); P.surge = Math.min(1, P.surge + 0.17); P.shield = Math.min(100, P.shield + 9); fx.wave(r.pos, 0x1ef2ff, 9, 0.5); fx.burst(r.pos, 0xff2bd6, 40, 12, 0.6, 0); SFX.ring(); banner('RING BONUS', '+SHIELD  +NEURAL SURGE'); }
  const g = floorAt(P.pos.x, P.pos.z, P.pos.y);
  if (P.board === 1 && P.pos.y - g < BOARD_H) { P.board = 2; boardT = 0; P.vel.y = 9; if (board) fx.wave(board.position, 0x1ef2ff, 5, 0.4); } /* jump off: the board flies on by itself */
  if (P.pos.y <= g) {
    P.pos.y = g; P.vel.y = 0; P.grounded = true; G.state = 'play'; G.live = true; G.tip = 9;
    for (const r of rings) scene.remove(r.mesh); rings = [];
    fx.wave(P.pos, 0xffffff, 9, 0.5); fx.burst(P.pos, 0xd8d2c0, 50, 10, 0.7, 8); SFX.land(); G.shake = 0.6;
    if (G.play === 'duel') startDuel(); else banner('ROLL OUT', G.team ? `${rivalsLeft()} RIVALS · ONE TEAM · LAST TEAM ROLLING WINS` : `${rivalsLeft()} RIVALS · LAST ONE ROLLING WINS`);
    prompt(G.mode === 'touch' ? 'LEFT THUMB = DRIVE · RIGHT THUMB = AIM<small>the chair fires by itself when the crosshair is on a rival</small>' : G.mode === 'mind' ? 'DRAG LEFT / RIGHT = TURN · UP = ROLL · BOTTOM = REST<small>point at a rival to fire · tap the buttons to boost, launch, surge</small>' : G.mode === 'link' ? (P.skin ? 'WHEEL CLICK = RUN · LEFT CLICK = FIRE · RIGHT CLICK = JUMP<small>run and fire stay on until the next click</small>' : 'LEFT CLICK = FIRE · WHEEL = ROLL · RIGHT = JUMP<small>right click again = fly, and again = land · roll and fire stay on until the next click<br>look all the way up, then LEFT CLICK = menu, rocket, surge, leave</small>') : '');
  }
}

/* ---------- bots ---------- */
const corpses = [];
/* roughly on screen? The view direction is measured along the ground, so looking steeply down no longer hides everyone */
const inView = (cx, cz, cd) => { if (cd < 28) return true; if (cd > 320) return false; const h = Math.hypot(camDir.x, camDir.z); return h < 0.6 || (cx * camDir.x + cz * camDir.z) / cd > 0.3 * h; };
function updateBots(dt) {
  for (let i = corpses.length - 1; i >= 0; i--) { const c = corpses[i]; c.t -= dt; c.mesh.userData.tick(dt); const m = c.mesh.position;
    if (c.t > 1.1) { m.x += c.vx * dt; m.z += c.vz * dt; const g = world.surf(m.x, m.z);
      if (c.air) { c.vy -= 24 * dt; m.y += c.vy * dt; c.mesh.rotation.x += c.spin * dt; if (m.y <= g) { m.y = g; c.air = false; c.mesh.rotation.x = 0; c.vx *= 0.35; c.vz *= 0.35; fx.burst(m, 0xb8a47c, 10, 4, 0.4, 8); } }
      else { m.y = g; const k = Math.exp(-4.5 * dt); c.vx *= k; c.vz *= k; } }
    else m.y -= dt * 1.7; /* then the body sinks away */
    if (c.t <= 0) { scene.remove(c.mesh); corpses.splice(i, 1); } }
  const z = G.zone, fight = G.live && (G.state === 'play' || NET.inMatch);
  for (const b of bots) {
    if (!b.alive) continue;
    if (puppet(b)) { netPuppet(b, dt); continue; }
    const dz = Math.hypot(b.pos.x - z.x, b.pos.z - z.z), out = dz > z.r - 8;
    b.think -= dt;
    if (b.think <= 0) {
      b.think = 0.45 + Math.random() * 0.2; let best = null, bd = DF.sight;
      if (fight) {
        /* they only notice what is roughly in front of them, unless it is very close or they were just shot */
        const fxv = Math.sin(b.yaw), fzv = Math.cos(b.yaw), sees = (o, d) => d < 13 || b.barT > 0 || ((o.pos.x - b.pos.x) * fxv + (o.pos.z - b.pos.z) * fzv) / (d || 1) > -0.15;
        if (P.alive) { const d = b.pos.distanceTo(P.pos); if (d * DF.focus < bd && sees(P, d) && los(b, P)) { bd = d * DF.focus; best = P; } }
        for (const o of bots) { if (o === b || !o.alive || (o.remote && (o.fl & 8))) continue; const d = b.pos.distanceTo(o.pos); if (d < bd && sees(o, d) && los(b, o)) { bd = d; best = o; } }
      }
      if (best && best !== b.lastEnemy) { b.fireCd = Math.max(b.fireCd, rand(0.5, 1.2) * DF.react); b.burst = 0; if (b.mode !== 'cover') { b.mode = 'stand'; b.modeT = rand(1.2, 2.8); } }   // reaction time
      b.lastEnemy = best; b.enemy = best;
    }
    if (b.enemy && !b.enemy.alive) b.enemy = null;
    if (G.duel === b && !b.enemy && P.alive && !(b.mode === 'cover' && b.modeT > 0)) { b.mode = 'roam'; b.modeT = 1; b.run = true; b.goal.set(P.pos.x, 0, P.pos.z); }
    /* behaviour: wander at a walk, stop and watch, stand and trade shots, sidestep, or fall back behind cover when hurt */
    b.modeT = (b.modeT ?? rand(0, 5)) - dt; b.coverCd = (b.coverCd || 0) - dt; b.dodgeCd = (b.dodgeCd || 0) - dt; b.dodgeT = (b.dodgeT || 0) - dt;
    const dodging = b.dodgeT > 0 && !out, hiding = b.mode === 'cover' && b.modeT > 0;
    if (hiding && b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + DF.heal * dt); /* catching their breath behind cover */
    let gx = b.pos.x, gz = b.pos.z, sp = 0, lookYaw = null;
    if (out) { gx = z.x; gz = z.z; sp = 9; b.mode = 'roam'; b.modeT = 0; }
    else if (dodging) { gx = b.pos.x + b.dodgeX * 8; gz = b.pos.z + b.dodgeZ * 8; sp = 10.5; }
    else if (b.mode === 'cover' && b.modeT > 0) { gx = b.cover.x; gz = b.cover.z; sp = 8.5; if (b.enemy) lookYaw = Math.atan2(b.enemy.pos.x - b.pos.x, b.enemy.pos.z - b.pos.z); }
    else if (b.enemy) {
      const ex = b.enemy.pos.x - b.pos.x, ez = b.enemy.pos.z - b.pos.z, d = Math.hypot(ex, ez) || 1, nx = ex / d, nz = ez / d;
      if (b.hp < DF.coverHp * b.maxHp / 100 && b.coverCd <= 0) { b.coverCd = DF.coverCd; const c = coverFrom(b, b.enemy); if (c) { b.mode = 'cover'; b.cover = c; b.modeT = rand(4, 7); } }
      if (b.mode !== 'stand' && b.mode !== 'move' && !(b.mode === 'cover' && b.modeT > 0)) { b.mode = 'stand'; b.modeT = rand(1.2, 2.8); }
      if (b.modeT <= 0) { if (b.mode === 'stand') { b.mode = 'move'; b.modeT = rand(0.8, 1.7) * DF.agile; b.strafe = Math.random() < 0.5 ? 1 : -1; } else { b.mode = 'stand'; b.modeT = rand(1.6, 3.6) / DF.agile; } }
      if (b.mode === 'move') { const toward = d > 30 ? 1 : d < 10 ? -1 : 0; gx = b.pos.x + nx * toward * 8 - nz * b.strafe * 6; gz = b.pos.z + nz * toward * 8 + nx * b.strafe * 6; sp = 5.5 * DF.agile; }
      else if (d > 42) { gx = b.pos.x + nx * 8; gz = b.pos.z + nz * 8; sp = 6; }
    } else {
      if (b.mode !== 'roam' && b.mode !== 'hold') b.modeT = 0;
      if (b.modeT <= 0) {
        if (Math.random() < 0.45) { b.mode = 'hold'; b.sneak = Math.random() < 0.45; b.modeT = rand(3, 9); b.scan = b.yaw; b.scanT = 0; }
        else { b.mode = 'roam'; b.modeT = rand(6, 13); b.run = Math.random() < 0.25; const a2 = Math.random() * 6.283, r2 = rand(15, 60); b.goal.set(b.pos.x + Math.cos(a2) * r2, 0, b.pos.z + Math.sin(a2) * r2); const gd = Math.hypot(b.goal.x - z.x, b.goal.z - z.z), lim = Math.max(4, z.r * 0.85); if (gd > lim) { b.goal.x = z.x + (b.goal.x - z.x) / gd * lim; b.goal.z = z.z + (b.goal.z - z.z) / gd * lim; } }
      }
      if (b.mode === 'roam') { gx = b.goal.x; gz = b.goal.z; sp = b.run ? 7 : 3.4; if (Math.hypot(gx - b.pos.x, gz - b.pos.z) < 2) b.modeT = 0; }
      else { b.scanT -= dt; if (b.scanT <= 0) { b.scanT = rand(1.5, 3.5); b.scan = b.yaw + rand(-1.3, 1.3); } lookYaw = b.scan; }
    }
    if ((b.stun = (b.stun || 0) - dt) > 0) { sp = 0; b.fireCd = Math.max(b.fireCd, 0.2); }
    const mxv = gx - b.pos.x, mzv = gz - b.pos.z, ml = Math.hypot(mxv, mzv);
    /* they speed up, slow down and turn like a body with weight, not instantly */
    const want = ml > 0.5 ? Math.min(sp, ml * 3) : 0; b.spd = b.spd || 0; b.spd += clamp(want - b.spd, -16 * dt, (dodging ? 60 : 9) * dt);
    if (ml > 0.5 && sp > 0) b.mvYaw = angLerp(b.mvYaw ?? Math.atan2(mxv, mzv), Math.atan2(mxv, mzv), dodging ? 1 : Math.min(1, dt * 6));
    if (b.spd > 0.05) {
      const ox = b.pos.x, oz = b.pos.z; b.pos.x += Math.sin(b.mvYaw) * b.spd * dt; b.pos.z += Math.cos(b.mvYaw) * b.spd * dt; pushOut(b.pos, 1.1);
      if (heightAt(b.pos.x, b.pos.z) < 0.4 && !out) { b.pos.x = ox; b.pos.z = oz; b.modeT = 0; b.strafe *= -1; b.spd = 0; }
    }
    if (b.kx || b.kz) { b.pos.x += b.kx * dt; b.pos.z += b.kz * dt; pushOut(b.pos, 1.1); const kd = Math.exp(-7 * dt); b.kx *= kd; b.kz *= kd; if (Math.abs(b.kx) + Math.abs(b.kz) < 0.05) b.kx = b.kz = 0; }
    { /* stand on the drawn terrain: the highest point under the feet, eased so facets do not make them hop */
      const r = 0.35, gy = Math.max(world.surf(b.pos.x, b.pos.z), world.surf(b.pos.x + r, b.pos.z), world.surf(b.pos.x - r, b.pos.z), world.surf(b.pos.x, b.pos.z + r), world.surf(b.pos.x, b.pos.z - r));
      b.pos.y = b.pos.y < gy ? gy : Math.max(gy, b.pos.y - 12 * dt); }
    const moving = b.spd > 0.6, crouch = (b.mode === 'cover' && b.modeT > 0 && ml < 1.5) || (b.mode === 'hold' && b.sneak), face = b.enemy && b.mode !== 'cover' ? Math.atan2(b.enemy.pos.x - b.pos.x, b.enemy.pos.z - b.pos.z) : moving ? b.mvYaw : lookYaw ?? b.yaw;
    b.yaw = angLerp(b.yaw, face, Math.min(1, dt * (b.enemy ? 7 : 3))); b.mesh.rotation.y = b.yaw; { /* rivals behind the camera or far away are neither animated nor drawn */ const cx = b.pos.x - camera.position.x, cz = b.pos.z - camera.position.z, cd = Math.hypot(cx, cz), vis = inView(cx, cz, cd); b.mesh.visible = vis; if (vis) b.mesh.userData.tick(dt, b.spd, crouch); b.crouch = crouch; }
    /* shoot */
    b.fireCd -= dt;
    if (fight && b.enemy && b.fireCd <= 0 && !(b.mode === 'cover' && b.modeT > 0)) {
      /* short bursts with a pause between them, not a constant stream */
      const e = b.enemy, d = b.pos.distanceTo(e.pos); if (!(b.burst > 0)) b.burst = 2 + Math.floor(Math.random() * 3); b.burst--; b.fireCd = b.burst > 0 ? rand(0.2, 0.32) : rand(1.4, 2.8) * DF.pause;
      if (d < 56) {
        let ch = clamp(0.6 - d / 90, 0.1, 0.5) * b.acc; if (e.isPlayer) { ch *= 0.72 * DF.acc; if (P.vel.lengthSq() > 250) ch *= 0.6; if (!P.grounded) ch *= 0.7; } else if (e.remote) { ch *= 0.72 * DF.acc; if (e.spd > 15.8) ch *= 0.6; if (e.fl & 4) ch *= 0.7; }
        b.mesh.userData.shoot(); b.mesh.userData.muzzle.getWorldPosition(v1); chest(e, v2); const hit = Math.random() < ch * (crouch ? 1.15 : dodging ? 0.4 : moving ? 0.7 : 1);
        if (!hit) v2.add(v3.set(rand(-2.6, 2.6), rand(-0.6, 2.8), rand(-2.6, 2.6)));
        fx.tracer(v1, v2, b.def.color); netEv(['sh', r1(v1.x), r1(v1.y), r1(v1.z), r1(v2.x), r1(v2.y), r1(v2.z), b.def.color, 'b' + b.idx]);
        const dp = b.pos.distanceTo(P.pos); if (dp < 80) SFX.botShot(1 - dp / 80);
        if (hit) { if (e.isPlayer) hurtPlayer(DF.dmg, b); else { fx.burst(v2, b.def.color, 4, 5, 0.25, 6); hurtBot(e, e.remote ? DF.dmg : 3, b); } }
      }
    }
    if (dz > z.r) { b.hp -= PHASES[Math.min(z.phase, PHASES.length - 1)].dps * dt; if (b.hp <= 0) { killBot(b, null); continue; } }
    const [bg, fg] = b.mesh.userData.bar; b.barT -= dt; bg.visible = fg.visible = b.barT > 0; if (b.barT > 0) fg.scale.x = 1.8 * clamp(b.hp / b.maxHp, 0, 1);
  }
}

/* ---------- storm, pickups, rockets ---------- */
function updateZone(dt) {
  const z = G.zone;
  if (!z.done) {
    z.timer += dt; const ph = PHASES[z.phase];
    if (!z.shrinking && z.timer >= ph.wait) { z.shrinking = true; z.timer = 0; z.fx = z.x; z.fz = z.z; z.fr = z.r; if (G.state === 'play') banner('THE STORM IS MOVING', 'GET INSIDE THE CIRCLE'); tone('sawtooth', 160, 90, 0.8, 0.12); }
    if (z.shrinking) {
      const f = Math.min(1, z.timer / ph.shrink); z.x = lerp(z.fx, z.tx, f); z.z = lerp(z.fz, z.tz, f); z.r = lerp(z.fr, z.tr, f);
      if (f >= 1) { z.shrinking = false; z.timer = 0; z.phase++; if (z.phase >= PHASES.length) { z.done = true; z.phase = PHASES.length - 1; } else pickNextZone(); }
    }
  }
  world.storm.position.set(z.x, 70, z.z); world.storm.scale.set(Math.max(0.5, z.r), 1, Math.max(0.5, z.r));
  if (P.alive && G.state === 'play' && Math.hypot(P.pos.x - z.x, P.pos.z - z.z) > z.r) { P._st = (P._st || 0) + dt; if (P._st > 0.5) { P._st = 0; hurtPlayer(PHASES[z.phase].dps * 0.5, null); } }
}
function updatePickups(dt) {
  const t = G.t;
  for (const c of crates) {
    if (!c.alive) continue; c.mesh.rotation.y = t * 0.8; c.mesh.userData.body.visible = c.pos.distanceToSquared(camera.position) < 19600;
    if (G.state === 'play' && Math.abs(c.pos.x - P.pos.x) < 2.3 && Math.abs(c.pos.z - P.pos.z) < 2.3 && Math.abs(c.pos.y - P.pos.y) < 3.5) {
      c.alive = false; scene.remove(c.mesh); SFX.pick(); netEv(['c', crates.indexOf(c)]); fx.burst(c.pos, c.mesh.userData.color, 34, 9, 0.6, 6); fx.wave(v1.copy(c.pos).setY(c.pos.y - 0.9), c.mesh.userData.color, 5, 0.45);
      if (c.type === 'rocket') { P.rockets += 2; banner('+2 ROCKETS'); } else if (c.type === 'shield') { P.shield = Math.min(100, P.shield + 50); banner('+50 SHIELD'); } else { P.hp = Math.min(100, P.hp + 50); banner('+50 HEALTH'); }
    }
  }
  for (const s of shards) {
    if (!s.alive) continue; s.mesh.visible = s.pos.distanceToSquared(camera.position) < 25600; s.mesh.rotation.y = t * 1.6; s.mesh.position.y = s.y0 + Math.sin(t * 2 + s.y0) * 0.3;
    if (G.state === 'play' && s.pos.distanceTo(v1.copy(P.pos).setY(P.pos.y + 1.4)) < 2.8) { s.alive = false; scene.remove(s.mesh); P.surge = Math.min(1, P.surge + 0.34); SFX.coin(); fx.burst(s.pos, 0xffc93a, 40, 10, 0.6, 0); banner('$DMR COIN', P.surge >= 1 ? 'SURGE READY' : '+SURGE CHARGE'); }
  }
  for (const r of rings) if (r.alive) r.mesh.rotateZ(dt * 0.8);
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i], sp = r.vel.length(), d = v1.copy(r.vel).divideScalar(sp), step = sp * dt; r.life -= dt;
    const tS = castWorld(r.pos, d, step + 0.5), c = r.fake ? { bot: null, t: 1e9 } : castBots(r.pos, d, step + 1.2);
    v2.copy(d).multiplyScalar(-1); fx.jet(r.pos, v2, 0xffa53a, 2, 8, 0.3, 0.7); fx.smoke(r.pos, 0xb8b0b8, 1, 0.4, 1.1, 0.7, 0.42, 0.5, 0.15);
    if (tS < step + 0.5 || c.bot || r.life <= 0) { r.pos.addScaledVector(d, Math.min(tS, c.t, step)); if (!r.fake) explode(r.pos); scene.remove(r.mesh); rockets.splice(i, 1); }
    else r.pos.addScaledVector(d, step);
  }
}

/* ---------- camera + hero visuals ---------- */
const camPos = new THREE.Vector3(0, 30, -30), camDir = new THREE.Vector3();
function updateCamera(dt) {
  const t = G.t;
  if (G.state === 'menu') { const a = 0.4 + Math.sin(t * 0.15) * 0.75; camPos.set(Math.sin(a) * 7.2, TOWN_Y + 3.0, 10 + Math.cos(a) * 7.2); camera.position.copy(camPos); camera.lookAt(0, TOWN_Y + 2.0, 10); camera.getWorldDirection(camDir); return; }
  if (G.state === 'intro') {
    /* chase view from behind and above, so the island you are about to drop on fills the screen */
    v1.copy(shipS.pos).addScaledVector(shipS.dir, -34).add(v2.set(-shipS.dir.z * 13, 15, shipS.dir.x * 13)); camPos.lerp(v1, Math.min(1, dt * 3)); if (G.introT < 0.1) camPos.copy(v1);
    camera.position.copy(camPos); camera.lookAt(shipS.pos.x + shipS.dir.x * 70, shipS.pos.y - 62, shipS.pos.z + shipS.dir.z * 70); camera.getWorldDirection(camDir); return;
  }
  if (G.watch) { const w = G.watch, sy = Math.sin(w.yaw), cy = Math.cos(w.yaw); v1.set(w.pos.x - sy * 8.5, w.pos.y + 4.4, w.pos.z - cy * 8.5); v2.copy(w.pos).setY(w.pos.y + 2.2); v3.copy(v1).sub(v2); const L = v3.length(); v3.divideScalar(L); const c = castWorld(v2, v3, L); if (c < L) v1.copy(v2).addScaledVector(v3, Math.max(1.5, c - 0.4)); v1.y = Math.max(v1.y, groundAt(v1.x, v1.z) + 0.6);
    if (camPos.distanceToSquared(v1) > 3600) camPos.copy(v1); else camPos.lerp(v1, Math.min(1, dt * 5)); camera.position.copy(camPos); camera.lookAt(w.pos.x + sy * 6, w.pos.y + 1.8, w.pos.z + cy * 6); camera.getWorldDirection(camDir); if (Math.abs(camera.fov - 68) > 0.2) { camera.fov = 68; camera.updateProjectionMatrix(); } return; }
  if (G.state === 'over') { const O = G.seat ? G.seat.pos : P.pos, a = t * 0.35, R = G.won ? 8.5 : 13; v1.set(O.x + Math.sin(a) * R, O.y + (G.won ? 3 : 7), O.z + Math.cos(a) * R); camPos.lerp(v1, Math.min(1, dt * 2)); camera.position.copy(camPos); camera.lookAt(O.x, O.y + 1.8, O.z); camera.getWorldDirection(camDir); return; }
  const cp = Math.cos(P.pitch); camDir.set(Math.sin(P.yaw) * cp, Math.sin(P.pitch), Math.cos(P.yaw) * cp);
  const pivot = v1.copy(P.pos).setY(P.pos.y + 2.5), dist = G.state === 'drop' ? 10 : 7.2;
  v2.set(-Math.cos(P.yaw), 0, Math.sin(P.yaw));                 // screen-right
  v3.copy(pivot).addScaledVector(camDir, -dist).addScaledVector(v2, 1.25).setY(pivot.y - camDir.y * dist + 0.7);
  v4.copy(v3).sub(pivot); const L = v4.length(); v4.divideScalar(L); const tC = castWorld(pivot, v4, L);
  if (tC < L) v3.copy(pivot).addScaledVector(v4, Math.max(1.2, tC - 0.4));
  /* keep the camera out of tree trunks and rocks */
  for (const tr of world.trees) { const ox = v3.x - tr.x, oz = v3.z - tr.z, rr2 = tr.r + 1.0, d2 = ox * ox + oz * oz; if (d2 < rr2 * rr2 && d2 > 1e-4) { const d = Math.sqrt(d2); v3.x = tr.x + ox / d * rr2; v3.z = tr.z + oz / d * rr2; } }
  const gy = groundAt(v3.x, v3.z) + 0.6; if (v3.y < gy) v3.y = gy;
  camPos.lerp(v3, Math.min(1, dt * 18)); camera.position.copy(camPos);
  if (G.shake > 0) { camera.position.x += (Math.random() - 0.5) * G.shake; camera.position.y += (Math.random() - 0.5) * G.shake; G.shake = Math.max(0, G.shake - dt * 1.8); }
  v4.copy(camera.position).addScaledVector(camDir, 60); camera.lookAt(v4);
  const ads = adsOn(), tf = ads ? 38 : (P.boostT > 0 || P.boosting) && P.vel.lengthSq() > 200 ? 80 : G.state === 'drop' ? 78 : 68;
  if (Math.abs(camera.fov - tf) > 0.2) { camera.fov += (tf - camera.fov) * Math.min(1, dt * (ads || camera.fov < 60 ? 12 : 4)); camera.updateProjectionMatrix(); }
}
function updateHero(dt) {
  if (G.state === 'intro') { hero.position.copy(shipS.pos).add(v1.set(0, 0.55, 0)).addScaledVector(shipS.dir, 4.5); hero.rotation.set(0, Math.atan2(shipS.dir.x, shipS.dir.z), 0); P.pos.copy(hero.position); }
  else if (G.state !== 'menu') {
    hero.position.copy(P.pos); hero.rotation.y = angLerp(hero.rotation.y, P.yaw, Math.min(1, dt * 14));
    { /* the chair banks into turns and squats under acceleration */ let dy = P.yaw - (HU.lastYaw ?? P.yaw); dy = Math.atan2(Math.sin(dy), Math.cos(dy)); HU.lastYaw = P.yaw; const rate = dt > 0 ? dy / dt : 0, sp = Math.min(1, P.vel.length() / 22); HU.bank = lerp(HU.bank || 0, P.grounded ? clamp(-rate * 0.05 * (0.35 + sp), -0.14, 0.14) : 0, Math.min(1, dt * 7)); }
    { /* suspension spring and pitch under acceleration */ HU.susV = (HU.susV || 0) + (-(HU.susY || 0) * 120 - (HU.susV || 0) * 11) * dt; HU.susY = clamp((HU.susY || 0) + HU.susV * dt, -0.4, 0.25); hero.position.y += HU.susY;
      const fs = P.vel.x * Math.sin(P.yaw) + P.vel.z * Math.cos(P.yaw), ac = dt > 0 ? (fs - (HU.lastFs ?? fs)) / dt : 0; HU.lastFs = fs; HU.squat = lerp(HU.squat || 0, clamp(-ac * 0.006, -0.13, 0.1), Math.min(1, dt * 6)); }
    let tPitch = 0, tRoll = 0;
    if (P.grounded) { /* sit the four wheels on the ground: pitch and roll follow the slope under the chair */
      const sy = Math.sin(hero.rotation.y), cy = Math.cos(hero.rotation.y), X = P.pos.x, Z = P.pos.z, FB = 0.95, LR = 0.62, gf = (x, z) => floorAt(x, z, P.pos.y + 1.2);
      const hF = gf(X + sy * FB, Z + cy * FB), hB = gf(X - sy * FB, Z - cy * FB), hL = gf(X + cy * LR, Z - sy * LR), hR = gf(X - cy * LR, Z + sy * LR);
      tPitch = clamp(Math.atan2(hB - hF, FB * 2), -0.6, 0.6); tRoll = clamp(Math.atan2(hL - hR, LR * 2), -0.5, 0.5);
      hero.position.y += Math.max(0, (hF + hB + hL + hR) * 0.25 - P.pos.y) + Math.abs(Math.sin(tPitch)) * 0.12 + Math.abs(Math.sin(tRoll)) * 0.1;
    }
    HU.tRoll = lerp(HU.tRoll || 0, tRoll, Math.min(1, dt * 10)); hero.rotation.z = (HU.bank || 0) + HU.tRoll;
    const drop = G.state === 'drop'; hero.rotation.x = lerp(hero.rotation.x, drop ? 0.5 : P.grounded ? HU.squat + tPitch : clamp(-P.vel.y * 0.012, -0.25, 0.25), Math.min(1, dt * 5));
  } else { hero.position.set(0, TOWN_Y, 10); hero.rotation.set(0, Math.sin(G.t * 0.4) * 0.5 + 0.4, 0); }
  const fwd = P.vel.x * Math.sin(P.yaw) + P.vel.z * Math.cos(P.yaw);
  if (P.grounded) for (const w of HU.wheels) w.rotation.x += fwd * dt / 0.46;
  const boosting = G.state === 'drop' || ((P.boostT > 0 || P.boosting) && P.energy > 0.02 && G.state === 'play') || (!P.grounded && down('jump'));
  const fl = G.state === 'menu' ? 0.25 : boosting ? 1.5 : Math.abs(fwd) > 2 ? 0.45 : 0.15;
  for (const f of HU.flames) { f.scale.z += (fl * (0.8 + Math.random() * 0.4) - f.scale.z) * 0.4; f.visible = f.scale.z > 0.06; }
  for (const m of HU.muzzles) { const fm = m.userData.flash.material; if (fm.opacity > 0) fm.opacity = Math.max(0, fm.opacity - dt * 14); }
  if (G.state === 'play') { const ap = cursorLook() ? Math.asin(clamp(aimRay().direction.y, -1, 1)) : P.pitch; HU.aimPitch = lerp(HU.aimPitch, clamp(ap, -0.6, 0.9), Math.min(1, dt * 12)); }
  else HU.aimPitch = lerp(HU.aimPitch, 0, Math.min(1, dt * 4));
  HU.setMode(G.state === 'over' && G.won ? 'cheer' : 'aim');
  HU.headYaw = G.state === 'menu' ? Math.sin(G.t * 0.7) * 0.3 : 0;
  HU.tick(dt);
  hero.visible = !P.gone && !P.skin;
  if (P.board && !board) { board = makeBoard(0x1ef2ff); scene.add(board); }
  if (board) {
    if (P.board === 1 && G.state === 'drop') { board.visible = true; board.scale.setScalar(1); board.position.copy(P.pos); board.rotation.y = P.yaw; board.rotation.x = 0.12; }
    else if (P.board === 2 && boardT < 1.1) { boardT += dt; board.visible = true; board.position.x += Math.sin(board.rotation.y) * 22 * dt; board.position.z += Math.cos(board.rotation.y) * 22 * dt; board.position.y += 9 * dt; board.scale.setScalar(Math.max(0.01, 1 - boardT / 1.1)); }
    else { board.visible = false; if (G.state !== 'drop') P.board = 0; }
    board.userData.glow.scale.y = 0.8 + Math.random() * 0.4;
  }
  if (alt) { alt.visible = !P.gone; alt.position.copy(hero.position); if (G.state === 'drop' || G.state === 'play' || G.state === 'paused' || G.state === 'over') alt.position.y = P.grounded ? Math.max(P.pos.y, footY(P.pos.x, P.pos.z)) : P.pos.y; alt.rotation.y = hero.rotation.y; alt.userData.tick(dt, G.state === 'play' ? Math.hypot(P.vel.x, P.vel.z) : 0, false); }

}
function updateShip(dt) {
  if (G.state === 'menu') { shipS.a += dt * 0.08; shipS.pos.set(Math.cos(shipS.a) * 130, 95, Math.sin(shipS.a) * 130); ship.position.copy(shipS.pos); ship.rotation.y = -shipS.a; return; }
  shipS.pos.addScaledVector(shipS.dir, 30 * dt); shipS.pos.y = 150 + Math.sin(G.t * 0.8) * 0.8; ship.position.copy(shipS.pos); ship.rotation.y = Math.atan2(shipS.dir.x, shipS.dir.z);
  if (G.state === 'intro') { G.introT += dt; if (Math.hypot(shipS.pos.x, shipS.pos.z) < 165 && G.introT > 3.2 && shipS.pos.dot(shipS.dir) > -170 && (G.mode === 'mind' ? G.introT > 6 : shipS.pos.dot(shipS.dir) > 20)) { G.introT = 9; doDrop(); } }
}
function updateReticle() {
  const el = hud.ret;
  if (cursorLook() && G.state !== 'intro') el.style.transform = `translate(${mx}px,${my}px)`; else el.style.transform = `translate(${innerWidth / 2}px,${innerHeight / 2}px)`;
  el.classList.toggle('locked', !!G.lock);
  const lk = G.lock && G.lock.alive ? G.lock : G.state === 'play' && G.mode === 'link' ? G.lockShow : null;
  if (lk) { hud.lock.hidden = false; hud.lock.classList.toggle('acq', lk !== G.lock); hud.lock.style.transform = `translate(${lk._sx}px,${lk._sy}px)`; } else hud.lock.hidden = true;
  /* final duel bar, streak chip */
  if (G.duel && G.duel.alive && G.state === 'play') { hud.duel.hidden = false; hud.duelHp.style.transform = `scaleX(${clamp(G.duel.hp / G.duel.maxHp, 0, 1)})`; } else hud.duel.hidden = true;
  if (P.streak >= 2 && P.streakT > 0 && G.state === 'play') { hud.streak.hidden = false; hud.streakN.textContent = 'x' + P.streak; hud.streakBar.style.transform = `scaleX(${clamp(P.streakT / STREAK_T, 0, 1)})`; hud.streak.classList.toggle('rapid', P.rapidT > 0); } else hud.streak.hidden = true;
}

/* ---------- flow ---------- */
const ui = { menu: $('#menu'), pause: $('#pause'), end: $('#end'), hud: $('#hud'), play: $('#btnPlay'), note: $('#loadNote') };
/* difficulty: how well rivals see, react and shoot, and how forgiving the game is to you */
const DIFFS = {
  easy:   { acc: 0.55, dmg: 5,  react: 1.7, pause: 1.5, sight: 32, regen: 80, regenWait: 4, assist: 1.6, dodge: 0.2, coverHp: 35, coverCd: 16, hp: 100, heal: 0, focus: 1.1, agile: 0.8 },
  normal: { acc: 1,    dmg: 8,  react: 1,   pause: 1,   sight: 42, regen: 50, regenWait: 6, assist: 1, dodge: 0.55, coverHp: 55, coverCd: 11, hp: 100, heal: 3, focus: 0.9, agile: 1 },
  hard:   { acc: 1.6,  dmg: 13, react: 0.4, pause: 0.5, sight: 60, regen: 25, regenWait: 9, assist: 0.6, dodge: 0.92, coverHp: 80, coverCd: 6, hp: 130, heal: 7, focus: 0.6, agile: 1.35 },
};
let DF = DIFFS.normal;
function setDiff(d) { if (!DIFFS[d]) d = 'normal'; G.diff = d; DF = DIFFS[d]; for (const b of document.querySelectorAll('.diff')) b.setAttribute('aria-checked', b.dataset.diff === d); }
function setMode(m) { G.mode = m; renderBinds(); for (const b of document.querySelectorAll('.mode')) b.setAttribute('aria-checked', b.dataset.mode === m); document.body.classList.toggle('mind', m === 'mind'); hud.mindbar.hidden = m !== 'mind'; if (tEl.root) tEl.root.hidden = m !== 'touch'; document.body.classList.toggle('touchmode', m === 'touch'); document.body.classList.toggle('linkmode', m === 'link'); hud.keys.innerHTML = m !== 'mind' && m !== 'touch' ? keyHelp() : ''; if (ui.note && !isTouch && !playBtn.disabled) ui.note.textContent = MODE_NOTE[m] || ''; for (const e of document.querySelectorAll('.skins')) e.hidden = m !== 'kb'; for (const e of document.querySelectorAll('.skins__note')) e.hidden = m === 'kb' || m === 'link'; for (const e of document.querySelectorAll('.chairs')) e.hidden = m !== 'link'; applySkin(); }
const MODE_NOTE = { link: 'Neuralink mode: wheel click rolls forward, left click opens fire, right click jumps, and another right click flies. Click again to stop. Look all the way up and left click for the menu. Nothing has to be held.', kb: 'Hold the keys to move. Everything can be remapped under Controls.' };
function start(fromNet) {
  if (NET.on && fromNet !== true) return toRoom(); /* in a room the host starts the match for everyone */
  audioInit(); ui.menu.hidden = true; ui.end.hidden = true; $('#pasteBox').hidden = true; $('#btnShare').textContent = 'Share on X'; ui.pause.hidden = true; ui.hud.hidden = false; document.body.classList.add('playing');
  setMode(G.mode); latch.f = 0; latch.boost = false; latch.fire = false; latch.jump = false; latch.hop = false; capture = null; touchReset(); newMatch(); if (G.mode !== 'mind' && !isTouch) grabPointer();
  if (isTouch) goLandscape();
}
/* phones: go full screen and turn the picture sideways where the browser allows it (Android); elsewhere a hint asks to rotate */
function goLandscape() { try { const el = document.documentElement, p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen ? el.webkitRequestFullscreen() : null; const lock = () => { try { const q = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (q && q.catch) q.catch(() => {}); } catch (e) { /* not supported */ } }; if (p && p.then) p.then(lock, lock); else lock(); } catch (e) { /* not supported */ } }
if (isTouch) setInterval(() => { if ((G.state === 'drop' || G.state === 'play') && innerHeight > innerWidth * 1.05) pause(); }, 600);
function pause() { if (!inMatch()) return; $('#btnRestart').hidden = NET.on || isLink(); $('#btnExit').hidden = isLink(); $('#pauseT').textContent = isLink() && NET.inMatch ? 'MENU' : 'PAUSED'; $('#btnResume').textContent = isLink() ? 'BACK TO THE GAME' : 'RESUME'; UP.sure = 0; UP.openT = performance.now(); G.prev = G.state; G.state = 'paused'; ui.pause.hidden = false; linkMenuDraw(); fireHeld = false; latch.fire = false; if (isLink()) { latch.f = 0; latch.boost = latch.jump = latch.hop = false; UP.rocket = UP.surge = UP.boost = false; UP.wait = 0; } touchReset(); if (document.pointerLockElement) document.exitPointerLock(); document.body.classList.remove('playing'); }
function resume() { if (G.state !== 'paused') return; G.state = G.prev; ui.pause.hidden = true; document.body.classList.add('playing'); wasLocked = false; if (G.mode !== 'mind' && !isTouch) grabPointer(); }
let endN = 0;
function endScreen(won, place) {
  G.state = 'over'; G.won = won; G.lock = null; ui.pause.hidden = true; $('#btnAgain').textContent = NET.on ? 'BACK TO ROOM' : 'ROLL AGAIN'; musicDuel(false); prompt(''); wasLocked = false; if (document.pointerLockElement) document.exitPointerLock(); document.body.classList.remove('playing');
  ui.end.classList.toggle('lose', !won); $('#endKicker').textContent = won ? 'MOVED BY THOUGHT' : 'ELIMINATED'; $('#endTitle').textContent = won ? (G.team ? '#1 LAST TEAM ROLLN' : G.play === 'duel' ? '1V1 WON' : '#1 LAST MAN ROLLN') : 'THE CHAIR ROLLS AGAIN';
  $('#eplace').textContent = `#${place}`; $('#ekills').textContent = P.kills; $('#etime').textContent = `${Math.floor(G.time / 60)}:${String(Math.floor(G.time % 60)).padStart(2, '0')}`;
  drawCard(won, place);
  const n = endN = (endN || 0) + 1; setTimeout(() => { if (G.state === 'over' && n === endN) ui.end.hidden = false; }, won ? 2600 : 1500);
}
/* result card: a picture of the match that can be saved or posted */
const SITE = 'deadmanrolln.fun/play', DIFF_NAME = { easy: 'ROOKIE', normal: 'ROLLER', hard: 'LEGEND' }, MODE_NAME = { link: 'NEURALINK MODE', kb: 'KEYBOARD + MOUSE', mind: 'CURSOR ONLY', touch: 'MOBILE' };
const cardLogo = new Image(); cardLogo.src = 'assets/logo-512.png'; let cardInfo = null;
function drawCard(won, place) {
  const cv = $('#card'), c = cv.getContext('2d'), W = cv.width, H = cv.height, time = $('#etime').textContent;
  cardInfo = { won, place, kills: P.kills, time, best: P.best, diff: DIFF_NAME[G.diff] || 'ROLLER' };
  const bg = c.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#12062e'); bg.addColorStop(0.55, '#05030d'); bg.addColorStop(1, '#2a0738'); c.fillStyle = bg; c.fillRect(0, 0, W, H);
  c.save(); c.globalAlpha = 0.16; c.strokeStyle = '#1ef2ff'; c.lineWidth = 1; for (let i = -6; i <= 18; i++) { c.beginPath(); c.moveTo(W / 2 + (i - 6) * 40, H * 0.62); c.lineTo(W / 2 + (i - 6) * 260, H); c.stroke(); } for (let j = 0; j < 7; j++) { const y = H * 0.62 + Math.pow(j / 6, 1.8) * H * 0.38; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); } c.restore();
  const gl = c.createRadialGradient(240, 300, 20, 240, 300, 330); gl.addColorStop(0, 'rgba(255,43,214,.5)'); gl.addColorStop(1, 'rgba(255,43,214,0)'); c.fillStyle = gl; c.fillRect(0, 0, 600, H);
  if (cardLogo.complete && cardLogo.naturalWidth) { c.save(); c.beginPath(); c.arc(240, 300, 150, 0, 6.3); c.clip(); c.drawImage(cardLogo, 90, 150, 300, 300); c.restore(); }
  c.strokeStyle = '#ffd23a'; c.lineWidth = 8; c.beginPath(); c.arc(240, 300, 154, 0, 6.3); c.stroke();
  const F = (w, px, fam) => `${w} ${px}px ${fam === 'm' ? "'JetBrains Mono', monospace" : "'Unbounded', system-ui, sans-serif"}`;
  c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  c.font = F(700, 22, 'm'); c.fillStyle = '#1ef2ff'; c.fillText(won ? 'M O V E D   B Y   T H O U G H T' : 'L A S T   M A N   R O L L N', 450, 120);
  const title = won ? [G.team ? '#1 LAST TEAM' : '#1 LAST MAN', 'ROLLN'] : [`PLACED #${place}`, `OF ${G.total || TOTAL} ROLLERS`];
  c.font = F(900, won ? (G.team ? 68 : 78) : 80, 'd'); c.fillStyle = '#ff2bd6'; c.fillText(title[0], 454, 214); c.fillStyle = '#fff'; c.fillText(title[0], 450, 210);
  c.font = F(900, won ? 78 : 44, 'd'); c.fillStyle = won ? '#ff2bd6' : '#0000'; c.fillText(title[1], 454, won ? 300 : 270); c.fillStyle = won ? '#ffd23a' : '#cfc9ea'; c.fillText(title[1], 450, won ? 296 : 268);
  const stats = [[String(P.kills), 'ELIMS'], [time, 'SURVIVED'], ['x' + Math.max(P.best, P.kills ? 1 : 0), 'BEST STREAK']];
  stats.forEach(([v, l], i) => { const x = 450 + i * 240; c.font = F(900, 64, 'd'); c.fillStyle = '#1ef2ff'; c.fillText(v, x, 420); c.font = F(500, 18, 'm'); c.fillStyle = '#a59fc6'; c.fillText(l, x, 452); });
  c.font = F(700, 20, 'm'); const tags = [cardInfo.diff + ' DIFFICULTY', MODE_NAME[G.mode] || '']; let tx = 450;
  for (const t of tags) { if (!t) continue; const tw = c.measureText(t).width + 32; c.strokeStyle = t.includes('NEURALINK') ? '#ffd23a' : '#ffffff55'; c.lineWidth = 2; c.beginPath(); c.roundRect ? c.roundRect(tx, 492, tw, 44, 22) : c.rect(tx, 492, tw, 44); c.stroke(); c.fillStyle = t.includes('NEURALINK') ? '#ffd23a' : '#e6e2f8'; c.fillText(t, tx + 16, 521); tx += tw + 14; }
  c.fillStyle = '#ffd23a'; c.fillRect(0, H - 64, W, 64); c.fillStyle = '#12062e'; c.font = F(900, 26, 'd'); c.fillText('$DMR', 40, H - 23); c.textAlign = 'right'; c.font = F(700, 22, 'm'); c.fillText('PLAY IT: ' + SITE.toUpperCase(), W - 40, H - 24);
}
const cardBlob = () => new Promise((res) => $('#card').toBlob(res, 'image/png'));
const shareText = () => { const i = cardInfo || { won: false, place: 0, kills: 0, diff: 'ROLLER' }; return `${i.won ? (G.team ? 'We just won' : 'I just won') : `I placed #${i.place} in`} Last Man Rolln ${i.won ? '🏆' : ''} with ${i.kills} elim${i.kills === 1 ? '' : 's'} on ${i.diff}${G.mode === 'link' ? ', in Neuralink mode' : ''}. Can you beat it? $DMR`.replace(/  +/g, ' '); };
async function saveCard() { const b = await cardBlob(); if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'last-man-rolln.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
async function shareCard() {
  const box = $('#pasteBox'), b = await cardBlob(), file = b && typeof File === 'function' ? new File([b], 'last-man-rolln.png', { type: 'image/png' }) : null;
  if (file && isTouch && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], text: shareText() + ' https://' + SITE }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  /* X cannot take a picture through a link: the card goes on the clipboard, and the next step tells the player to paste it */
  let copied = true; try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); } catch (e) { copied = false; saveCard(); }
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  $('#pasteTitle').textContent = copied ? '✓ CARD COPIED' : '✓ CARD SAVED';
  $('#pasteHow').innerHTML = copied ? (G.mode === 'link' ? 'When the post opens, paste the card into the tweet.' : `When the post opens, click into it and press <kbd>${mac ? '⌘' : 'Ctrl'}</kbd><i>+</i><kbd>V</kbd> to paste the card.`) : 'When the post opens, attach <b>last-man-rolln.png</b> from your downloads.';
  $('#btnOpenX').href = 'https://x.com/intent/post?text=' + encodeURIComponent(shareText()) + '&url=' + encodeURIComponent('https://' + SITE);
  box.hidden = false; $('#btnShare').textContent = copied ? 'Copy card again' : 'Share on X'; box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
$('#btnShare').addEventListener('click', shareCard); $('#btnSave').addEventListener('click', saveCard);
function win() { if (G.state === 'over' && !G.watch) return; if (G.watch) { G.seat = G.watch; G.watch = null; watchBar(); } SFX.win(); if (G.team) banner('#1 LAST TEAM ROLLN', ['YOU', ...[...remotes.values()].filter((r) => r.in).map((r) => r.name)].join(' + ')); else banner(G.play === 'duel' ? '1V1 WON' : '#1 LAST MAN ROLLN', 'NOTHING STOPS THE ROLL'); endScreen(true, 1); }
/* one team: a player who is out watches a teammate until the team has won or nobody is left */
function watchBar() { const el = $('#watch'); el.hidden = !G.watch; document.body.classList.toggle('watching', !!G.watch); if (!G.watch) return; $('#watchName').textContent = G.watch.name; $('#btnWatchNext').hidden = mates().length < 2; }
function watchNext() { const L = mates(); if (!L.length) return; G.watch = L[(L.indexOf(G.watch) + 1) % L.length]; watchBar(); }
function updateTeam() {
  if (!G.team || !NET.inMatch && !G.watch) return;
  if (P.alive ? G.live && G.state !== 'over' && G.state !== 'menu' : !!G.watch) { if (rivalsLeft() === 0) return win(); }
  if (G.watch && (remotes.get(G.watch.id) !== G.watch || !G.watch.alive)) { if (mates().length) watchNext(); else { G.seat = G.watch; G.watch = null; watchBar(); endScreen(false, rivalsLeft() + 1); } }
}
function lose(from) {
  if (G.state === 'over') return; P.alive = false; const place = (G.team ? rivalsLeft() : aliveCount()) + 1; P.gone = true; chest(P, v1);
  fx.burst(v1, 0x1ef2ff, 70, 13, 1, 9); fx.burst(v1, 0xff2bd6, 50, 10, 1, 9); fx.wave(P.pos, 0xff2bd6, 9, 0.6); SFX.lose(); feed(from && from.name ? from.name : 'THE STORM', P.name, false); netEv(['d', NET.id, from && from !== P ? keyOf(from) : 0]); netFlush();
  if (mates().length) { G.state = 'over'; G.won = false; G.lock = null; ui.pause.hidden = true; prompt(''); wasLocked = false; if (document.pointerLockElement) document.exitPointerLock(); document.body.classList.remove('playing'); watchNext(); banner('YOU ARE OUT', 'YOUR TEAM IS STILL ROLLING'); return; }
  endScreen(false, place);
}
function toggleSound() { soundOn = !soundOn; $('#btnSound').textContent = `Sound: ${soundOn ? 'on' : 'off'}`; }
if (isTouch) for (const sm of document.querySelectorAll('#mindbar small')) if (sm.textContent === 'hover') sm.textContent = 'tap';
for (const b of document.querySelectorAll('.mode')) b.addEventListener('click', () => { setMode(b.dataset.mode); store.set('dmr.mode', b.dataset.mode); });
for (const b of document.querySelectorAll('.diff')) b.addEventListener('click', () => { setDiff(b.dataset.diff); store.set('dmr.diff', b.dataset.diff); });
setDiff(store.get('dmr.diff') || 'normal');
{ /* controls panel */
  const list = document.getElementById('bindList'), sens = document.getElementById('sens');
  if (isTouch) { document.querySelector('.modes').hidden = true; document.getElementById('binds').hidden = true; }
  list.addEventListener('click', (e) => { const bt = e.target.closest('.bind'); if (!bt) return; capture = capture === bt.dataset.a ? null : bt.dataset.a; renderBinds(); });
  document.getElementById('bindReset').addEventListener('click', () => { for (const [k] of ACTIONS) BIND[k] = DEF_BINDS[k].slice(); capture = null; SENS = 1; sens.value = 1; HOLDFIRE = false; latch.fire = false; document.getElementById('holdFire').checked = false; store.set('dmr.holdfire', false); store.set('dmr.binds', BIND); store.set('dmr.sens', 1); renderBinds(); });
  const hf = document.getElementById('holdFire'); hf.checked = HOLDFIRE; hf.addEventListener('change', () => { HOLDFIRE = hf.checked; latch.fire = false; store.set('dmr.holdfire', HOLDFIRE); });
  sens.value = SENS; sens.addEventListener('input', () => { SENS = +sens.value; store.set('dmr.sens', SENS); });
  if (!isTouch) { const m = store.get('dmr.mode'); if (m === 'link' || m === 'kb') G.mode = m; if (asBilly) G.mode = 'link'; }
  renderBinds();
}
ui.play.addEventListener('click', () => start()); $('#btnAgain').addEventListener('click', () => start()); $('#btnResume').addEventListener('click', () => { if (isLink() && performance.now() - UP.openT < 600) return; const { rocket, surge, boost } = UP; resume(); if (!isLink() || G.state !== 'play') return; if (rocket || surge) { UP.rocket = rocket; UP.surge = surge; UP.wait = UP_WAIT; } if (boost) { latch.boost = true; latch.f = 1; } });
/* the click menu: one click arms, the next one takes it back; a click right after the opening one does nothing */
for (const [id, k] of [['#lkRocket', 'rocket'], ['#lkSurge', 'surge'], ['#lkBoost', 'boost']]) $(id).addEventListener('click', () => { if (performance.now() - UP.openT < 600) return; UP[k] = !UP[k]; linkMenuDraw(); });
$('#lkLeave').addEventListener('click', () => { const now = performance.now(); if (now - UP.openT < 600) return; if (!UP.sure) { UP.sure = now; linkMenuDraw(); return; } if (now - UP.sure < 450) return; UP.sure = 0; if (NET.on) { toRoom(); if (G.state === 'paused') { G.state = 'over'; G.won = false; } return; } ui.pause.hidden = true; ui.hud.hidden = true; ui.menu.hidden = false; netCleanup(); });
$('#btnWatchNext').addEventListener('click', watchNext); $('#btnWatchRoom').addEventListener('click', () => toRoom());
$('#btnRestart').addEventListener('click', () => start()); $('#btnSound').addEventListener('click', toggleSound); $('#btnMusic').addEventListener('click', toggleMusic); $('#btnMusicMenu').addEventListener('click', toggleMusic); musicLabel();
setMode(G.mode); if (isTouch) ui.note.textContent = 'Turn your phone sideways. Left thumb drives, right thumb aims, and the chair fires by itself.';

/* ---------- online play ----------
   Every player simulates their own chair and reports it ten times a second. Whoever shoots decides whether the shot
   landed and tells the target, who takes the damage. The host also runs the computer rivals and the storm for everyone. */
const R_COL = [0x1ef2ff, 0xff2bd6, 0xffd23a, 0x7dff8a, 0xff8a3a, 0xb98cff, 0xff5a7a, 0x6ab7ff, 0xe8ff5a, 0xffffff];
const colOf = (p) => p.chair === 'billy' && !(p.skin | 0) ? 0xff6a50 : R_COL[p.id % R_COL.length];
function nameTag(r) {
  const team = G.team; /* a teammate's name sits on a green plate and shows through walls */
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
  if (team) { g.fillStyle = 'rgba(8,46,26,.86)'; g.strokeStyle = '#7dff8a'; g.lineWidth = 6; g.beginPath(); g.roundRect(6, 6, 500, 84, 30); g.fill(); g.stroke(); }
  g.font = '800 54px Unbounded, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 10; g.strokeStyle = 'rgba(6,4,16,.9)'; g.strokeText(r.name, 256, 50, 460); g.fillStyle = css(r.def.color); g.fillText(r.name, 256, 50, 460);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (r.tag) { r.tag.material.map.dispose(); r.tag.material.map = t; } else {
  r.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true })); r.tag.scale.set(4.2, 0.79, 1); r.tag.position.y = 4.15; r.mesh.add(r.tag); }
  r.tag.material.depthTest = !team; r.tag.renderOrder = team ? 11 : 0; r.tag.visible = true; r.tag.material.needsUpdate = true; r.tag.scale.set(4.2, 0.79, 1); r.tag.position.y = 4.15;
}
function makeRemote(id, name, skin = 0, chair = 'zach') {
  const g = new THREE.Group(), color = colOf({ id, skin, chair });
  const bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x0a0a12, depthTest: false, transparent: true, opacity: 0.75 })); bg.scale.set(1.9, 0.2, 1); bg.position.y = 3.6;
  const fg = new THREE.Sprite(new THREE.SpriteMaterial({ color, depthTest: false })); fg.center.set(0, 0.5); fg.scale.set(1.8, 0.12, 1); fg.position.set(-0.9, 3.6, 0);
  bg.renderOrder = 9; fg.renderOrder = 10; bg.visible = fg.visible = false; g.add(bg, fg);
  const r = { remote: true, id, name, def: { color }, mesh: g, pos: g.position, yaw: 0, pitch: 0, hp: 100, maxHp: 100, alive: false, in: false, skin, chair, body: null, barT: 0, spd: 0, hand: 0, n: new THREE.Vector3(), nv: new THREE.Vector3(), nyaw: 0, nt: 0, fl: 9, hero: null, seen: false, tag: null };
  g.userData = { bar: [bg, fg], muzzle: g, hit() {}, die() {}, shoot() {}, tick() {} };
  nameTag(r);
  if (skin) { const body = makeRival(RIVALS[skin - 1]); body.userData.human = true; if (body.userData.glow) body.userData.glow.visible = false; g.add(body); r.body = body; g.userData.hit = () => body.userData.hit(); }
  else loadHero(chair).then((h) => { h.rotation.order = 'YXZ'; g.add(h); r.hero = h; });
  return r;
}
function netPuppet(b, dt) {
  if (b.remote) {
    const age = Math.min(0.3, (performance.now() - b.nt) / 1000); v4.copy(b.n).addScaledVector(b.nv, age);
    if (!b.seen || b.pos.distanceToSquared(v4) > 900) { b.pos.copy(v4); b.yaw = b.nyaw; b.seen = b.nt > 0; } else b.pos.lerp(v4, Math.min(1, dt * 14));
    b.yaw = angLerp(b.yaw, b.nyaw, Math.min(1, dt * 12)); b.spd = Math.hypot(b.nv.x, b.nv.z);
    const h = b.hero; if (h) { const U = h.userData, sy = Math.sin(b.yaw), cy = Math.cos(b.yaw), fwd = b.nv.x * sy + b.nv.z * cy;
      h.rotation.y = b.yaw; h.rotation.x = lerp(h.rotation.x, b.fl & 8 ? 0.5 : 0, Math.min(1, dt * 5)); U.aimPitch = lerp(U.aimPitch, clamp(b.pitch, -0.6, 0.9), Math.min(1, dt * 12));
      if (!(b.fl & 4)) for (const w of U.wheels) w.rotation.x += fwd * dt / 0.46;
      const fl = b.fl & 2 ? 1.5 : Math.abs(fwd) > 2 ? 0.45 : 0.15; for (const f of U.flames) { f.scale.z += (fl * (0.8 + Math.random() * 0.4) - f.scale.z) * 0.4; f.visible = f.scale.z > 0.06; }
      for (const m of U.muzzles) { const fm = m.userData.flash.material; if (fm.opacity > 0) fm.opacity = Math.max(0, fm.opacity - dt * 14); } }
    if (b.body) { b.body.rotation.y = b.yaw; b.body.position.y = b.fl & 12 ? 0 : Math.max(0, footY(b.pos.x, b.pos.z) - b.pos.y);
      const ride = (b.fl & 10) === 10 && b.pos.y - world.surf(b.pos.x, b.pos.z) > BOARD_H; if (ride && !b.board) { b.board = makeBoard(0xff2bd6); b.mesh.add(b.board); }
      if (b.board) { b.board.visible = ride; b.board.rotation.y = b.yaw; b.board.userData.glow.scale.y = 0.8 + Math.random() * 0.4; } }
  } else {
    if (b.nx !== undefined) { const dx = b.nx - b.pos.x, dz = b.nz - b.pos.z; if (dx * dx + dz * dz > 400) { b.pos.x = b.nx; b.pos.z = b.nz; } else { const k = Math.min(1, dt * 10); b.pos.x += dx * k; b.pos.z += dz * k; } b.yaw = angLerp(b.yaw, b.nyaw, Math.min(1, dt * 10)); }
    const q = 0.35, gy = Math.max(world.surf(b.pos.x, b.pos.z), world.surf(b.pos.x + q, b.pos.z), world.surf(b.pos.x - q, b.pos.z), world.surf(b.pos.x, b.pos.z + q), world.surf(b.pos.x, b.pos.z - q));
    b.pos.y = b.pos.y < gy ? gy : Math.max(gy, b.pos.y - 12 * dt); b.mesh.rotation.y = b.yaw;
  }
  const cx = b.pos.x - camera.position.x, cz = b.pos.z - camera.position.z, cd = Math.hypot(cx, cz), vis = inView(cx, cz, cd);
  if (mate(b)) { b.barT = 1; const k = clamp(cd / 24, 0.42, 8); b.tag.visible = b !== G.watch; b.tag.scale.set(4.2 * k, 0.79 * k, 1); b.tag.position.y = 3.8 + 0.4 * k; } /* readable from far away */
  b.mesh.visible = vis; if (vis) { if (b.remote) { if (b.hero) b.hero.userData.tick(dt); else if (b.body) b.body.userData.tick(dt, b.fl & 8 ? 0 : b.spd, false); } else b.mesh.userData.tick(dt, b.spd || 0, !!b.crouch); }
  const [bg, fg] = b.mesh.userData.bar; b.barT -= dt; bg.visible = fg.visible = b.barT > 0; if (b.barT > 0) { fg.scale.x = Math.max(0.02, 1.8 * clamp(b.hp / b.maxHp, 0, 1)); if (b.remote) { fg.position.x = 0; fg.center.x = 0.9 / fg.scale.x; } } /* a player's bar fills from the left whichever way you look at it */
}
let netT = 0, netN = 0, netEndT = 0, netSeen = 0;
function netFlush() {
  if (!NET.inMatch) return;
  const riding = G.state === 'intro', f = (P.alive ? 1 : 0) | (P.boosting || G.state === 'drop' ? 2 : 0) | (P.grounded && !riding ? 0 : 4) | (riding || G.state === 'drop' ? 8 : 0), vx = riding ? shipS.dir.x * 30 : P.vel.x, vy = riding ? 0 : P.vel.y, vz = riding ? shipS.dir.z * 30 : P.vel.z;
  const m = { t: 's', p: [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z), r1(vx), r1(vy), r1(vz), r2(P.yaw), r2(P.pitch), f, Math.round(Math.max(0, P.hp) + P.shield)] };
  if (netQ.length) m.e = netQ.splice(0);
  if (NET.host) {
    m.b = []; for (const b of aiBots) m.b.push(r1(b.pos.x), r1(b.pos.z), r2(b.yaw), Math.round(b.hp), r1(b.spd || 0), (b.alive ? 1 : 0) | (b.crouch ? 2 : 0));
    if (netN++ % 5 === 0) { const z = G.zone; m.z = [r1(z.x), r1(z.z), r1(z.r), r1(z.fx), r1(z.fz), r1(z.fr), r1(z.tx), r1(z.tz), r1(z.tr), z.phase, r2(z.timer), z.shrinking ? 1 : 0, z.done ? 1 : 0]; }
  }
  netSend(m);
}
function netTick(dt) {
  if (!G.live && G.time > 12) G.live = true;
  netT -= dt; if (netT <= 0) { netT = P.alive || NET.host || netQ.length ? 0.1 : 0.5; netFlush(); }
  netSeen = performance.now(); netHost();
}
function netHost() {
  if (NET.host) { /* the match is over when one roller is left, or no human is */
    let humans = P.alive ? 1 : 0; for (const r of remotes.values()) if (r.in && r.alive) humans++;
    const now = performance.now(); if (humans === 0 || (G.team ? rivalsLeft() === 0 : aliveCount() <= 1)) { if (!netEndT) netEndT = now + 6000; else if (now > netEndT) { netEndT = now + 30000; netSend({ t: 'end' }); } } else netEndT = 0;
  }
}
setInterval(() => { if (NET.inMatch && performance.now() - netSeen > 400) { netFlush(); netHost(); } }, 500); /* a hidden tab stops drawing: still report and answer hits */
function netEvent(e, from) {
  const k = e[0];
  if (k === 'sh') { v1.set(e[1], e[2], e[3]); v2.set(e[4], e[5], e[6]); fx.tracer(v1, v2, e[7]); const d = v1.distanceTo(P.pos); if (d < 90) SFX.botShot(1 - d / 90);
    const sh = entOf(e[8] || from); if (sh && sh.remote) { if (sh.body) sh.body.userData.shoot(); else if (sh.hero) { const U = sh.hero.userData; sh.hand ^= 1; U.kick[sh.hand] = 1; U.muzzles[sh.hand].userData.flash.material.opacity = 1; } } else if (sh && sh !== P) sh.mesh.userData.shoot(); }
  else if (k === 'h') { const by = entOf(e[3]); if (e[1] === NET.id) hurtPlayer(e[2], by); else { const b = entOf(e[1]); if (b && b.alive) { if (NET.host && !b.remote) hurtBot(b, e[2], by); else { b.barT = 3; b.mesh.userData.hit(); } } } }
  else if (k === 'd') { const who = entOf(e[1]); if (who && who !== P && who.alive) killBot(who, entOf(e[2])); }
  else if (k === 'c') { const c = crates[e[1]]; if (c && c.alive) { c.alive = false; scene.remove(c.mesh); } }
  else if (k === 'pr') { const p = world.props[e[1]]; if (p && p.alive) { netQuiet = true; try { destroyProp(p); } finally { netQuiet = false; } } }
  else if (k === 'rk') { const m = makeRocket(); m.position.set(e[1], e[2], e[3]); const vel = new THREE.Vector3(e[4], e[5], e[6]); m.lookAt(v1.copy(m.position).add(vel)); scene.add(m); rockets.push({ mesh: m, pos: m.position, vel, life: 4, fake: true }); }
  else if (k === 'bm') { netQuiet = true; try { explode(v1.set(e[1], e[2], e[3]).clone()); } finally { netQuiet = false; } }
  else if (k === 'sg') { v1.set(e[1], e[2], e[3]); fx.wave(v1, 0x1ef2ff, 26, 0.7); fx.wave(v1, 0xff2bd6, 16, 0.5); }
}
NET.cb.state = (m) => {
  if (!NET.inMatch) return; const r = remotes.get(m.i), p = m.p;
  if (r && p) { r.n.set(p[0], p[1], p[2]); r.nv.set(p[3], p[4], p[5]); r.nyaw = p[6]; r.pitch = p[7]; r.fl = p[8]; r.hp = p[9]; r.nt = performance.now(); }
  if (m.i === NET.hostId && !NET.host) {
    if (m.b) for (let i = 0; i < aiBots.length; i++) { const b = aiBots[i], o = i * 6; if (m.b[o] === undefined) break; b.nx = m.b[o]; b.nz = m.b[o + 1]; b.nyaw = m.b[o + 2]; if (b.alive) b.hp = m.b[o + 3]; b.spd = m.b[o + 4]; b.crouch = !!(m.b[o + 5] & 2); if (b.alive && !(m.b[o + 5] & 1)) { if ((b.gone = (b.gone || 0) + 1) > 6) killBot(b, null); } else b.gone = 0; }
    if (m.z) { const z = G.zone, a = m.z; z.x = a[0]; z.z = a[1]; z.r = a[2]; z.fx = a[3]; z.fz = a[4]; z.fr = a[5]; z.tx = a[6]; z.tz = a[7]; z.tr = a[8]; z.phase = a[9]; z.timer = a[10]; z.shrinking = !!a[11]; z.done = !!a[12]; }
  }
  if (m.e) for (const e of m.e) { try { netEvent(e, m.i); } catch (err) { console.error('net event', e, err); } }
};
/* room menu */
const owin = $('#onlineWin');
function onlineWin(show) { if (!show && NET.on) return; owin.hidden = !show; if (show) listRooms(); }
$('#btnOnline').addEventListener('click', () => onlineWin(true)); $('#onlineX').addEventListener('click', () => onlineWin(false));
owin.addEventListener('pointerdown', (e) => { if (e.target === owin) onlineWin(false); });
addEventListener('keydown', (e) => { if (e.code === 'Escape' && !owin.hidden && G.state === 'menu') onlineWin(false); });
/* head-and-shoulders pictures for the character buttons, drawn once from the real models */
async function skinPics() {
  const S = 220, r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(S, S); r.outputColorSpace = THREE.SRGBColorSpace;
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 60), sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(2.5, 4, 5); sc.add(new THREE.HemisphereLight(0xffffff, 0x4a3a6a, 2.4), sun);
  const figs = [await loadHero(), makeRival(RIVALS[0]), makeRival(RIVALS[1]), makeRival(RIVALS[2]), await loadHero('billy')], hp = new THREE.Vector3();
  figs.forEach((f, i) => {
    const chair = !!f.userData.who; sc.add(f); if (!chair) { for (const s of f.userData.bar) s.visible = false; f.userData.tick(0.4, 0, false); } else f.userData.tick(0.4);
    f.updateMatrixWorld(true); f.getObjectByName('Head').getWorldPosition(hp); const k = chair ? 1 : 1.45;
    cam.position.set(hp.x + 0.9 * k, hp.y + 0.12 * k, hp.z + (chair ? 2.5 : 2.05) * k); cam.lookAt(hp.x, hp.y - 0.17 * k, hp.z); r.render(sc, cam);
    const img = new Image(); img.alt = ''; img.src = r.domElement.toDataURL('image/png'); for (const e of document.querySelectorAll(chair ? '[data-chair="' + f.userData.who + '"] .skin__pic' + (i ? '' : ', .skin[data-skin="0"] .skin__pic') : '.skin[data-skin="' + i + '"] .skin__pic')) e.replaceChildren(img.cloneNode()); sc.remove(f);
  });
  r.dispose(); r.forceContextLoss();
}
skinPics().catch(() => {});
const rm = { open: $('#roomsOpen'), openList: $('#roomsList'), openNote: $('#roomsNote'), nick: $('#nick'), off: $('#roomOff'), on: $('#roomOn'), id: $('#roomId'), count: $('#roomCount'), list: $('#roomList'), msg: $('#roomMsg'), wait: $('#roomWait'), go: $('#btnStartRoom'), fill: $('#roomFill'), fillRow: $('#roomFillRow'), plays: $('#roomPlays'), play: '', billy: $('#btnCopyBilly'), code: $('#roomCode'), copy: $('#btnCopy') };
const MODE_TAG = { link: 'NEURALINK', kb: 'KEYBOARD', touch: 'MOBILE', mind: 'CURSOR' }, qs = new URLSearchParams(location.search);
const sayHello = () => { if (NET.on) netSend({ t: 'hello', name: P.name, mode: G.mode, skin: mySkin(), chair: myChair() }); };
/* what the match will be: the host's own choice, or one team as soon as Zach and Billy are both here */
const PLAY_NOTE = { duel: 'Two people, no bots, a small circle. About three minutes.', ffa: 'Everyone against everyone. The last one rolling wins.', team: 'All people play together against the bots. No damage between you.' };
function roomPlay() { const L = [...NET.players.values()], link = (c) => L.some((p) => p.mode === 'link' && p.chair === c); return rm.play && (rm.play !== 'duel' || L.length === 2) ? rm.play : link('zach') && link('billy') ? 'team' : 'ffa'; }
function setName(n, keep) { P.name = cleanName(n) || randomName(); rm.nick.value = P.name; if (keep !== false) store.set('dmr.name', P.name); sayHello(); }
function renderRoom(msg) {
  const inRoom = NET.on; rm.off.hidden = inRoom; rm.on.hidden = !inRoom; ui.play.hidden = inRoom; rm.open.hidden = inRoom; $('#btnOnline').hidden = inRoom; $('#onlineX').hidden = inRoom; if (inRoom) owin.hidden = false; if (!inRoom && !owin.hidden) listRooms(); if (msg !== undefined) rm.msg.textContent = msg;
  if (!inRoom) return;
  rm.id.textContent = NET.code; rm.count.textContent = `${NET.players.size}/${MAX_PLAYERS}`; rm.list.textContent = '';
  for (const p of NET.players.values()) { const li = document.createElement('li'), b = document.createElement('b'), sp = document.createElement('span'); b.textContent = p.name + (p.id === NET.id ? ' (you)' : ''); b.style.color = p.id === NET.id ? '#fff' : css(colOf(p)); sp.textContent = MODE_TAG[p.mode] || ''; li.append(b, sp); if (p.id === NET.hostId) { const i = document.createElement('i'); i.textContent = 'HOST'; li.append(i); } rm.list.append(li); }
  const n = NET.players.size, busy = NET.phase === 'match', play = roomPlay(), can = play === 'team' || n >= 2 || rm.fill.checked;
  rm.plays.hidden = !NET.host || busy; for (const b of rm.plays.querySelectorAll('.play')) { b.setAttribute('aria-checked', b.dataset.play === play); b.disabled = b.dataset.play === 'duel' && n !== 2; } $('#roomPlayNote').textContent = PLAY_NOTE[play]; rm.billy.hidden = G.mode !== 'link' || myChair() === 'billy';
  rm.go.hidden = !NET.host || busy; rm.go.disabled = !can; rm.fillRow.hidden = !NET.host || busy || play !== 'ffa';
  rm.wait.textContent = busy ? (NET.inMatch ? 'Match in progress.' : 'Match in progress · you are in for the next round.') : NET.host ? (can ? 'You are the host. Start when everyone is in.' : 'Invite a friend or turn the bots on to start.') : 'Waiting for the host to start the match…';
}
/* the open rooms anyone can walk into */
let roomsBusy = false;
async function listRooms() { if (owin.hidden) return;
  if (roomsBusy || NET.on || ui.menu.hidden || document.hidden) return; roomsBusy = true; const d = await openRooms(); roomsBusy = false; if (NET.on) return;
  rm.openList.textContent = ''; if (!d) { rm.openNote.textContent = 'Could not load the room list.'; return; }
  rm.openNote.textContent = d.rooms.length ? `${d.rooms.length} of ${d.max} rooms open` : 'No open rooms right now. Create one and it shows up here for everyone.';
  for (const r of d.rooms) { const li = document.createElement('li'), b = document.createElement('b'), sp = document.createElement('span'), em = document.createElement('em'), bt = document.createElement('button'), full = r.n >= MAX_PLAYERS;
    b.textContent = cleanCode(r.code); sp.textContent = cleanName(r.host) ? cleanName(r.host) + "'s room" : 'Open room'; em.textContent = `${r.n}/${MAX_PLAYERS} · ${r.phase === 'match' ? 'IN MATCH' : 'IN LOBBY'}`; em.className = r.phase === 'match' ? 'busy' : '';
    bt.type = 'button'; bt.className = 'alt'; bt.textContent = full ? 'FULL' : 'JOIN'; bt.disabled = full; bt.addEventListener('click', () => joinRoom(r.code)); li.append(b, sp, em, bt); rm.openList.append(li); }
}
setInterval(listRooms, 5000);
function netCleanup() { if (G.state === 'menu') return; clearMatch(); G.state = 'menu'; P.gone = false; P.alive = true; musicDuel(false); prompt(''); }
/* walking out of a live match counts as being eliminated, so nobody is left hunting a player who is not there */
function forfeit() { if (!NET.inMatch || !P.alive || G.state === 'over' || G.state === 'menu') return; P.alive = false; P.gone = true; netEv(['d', NET.id, 0]); netFlush(); }
function toRoom() { forfeit(); G.watch = null; watchBar(); ui.end.hidden = true; ui.pause.hidden = true; ui.hud.hidden = true; ui.menu.hidden = false; document.body.classList.remove('playing'); if (document.pointerLockElement) document.exitPointerLock(); if (!NET.inMatch) netCleanup(); renderRoom(); }
function dropRemotes() { for (const r of remotes.values()) scene.remove(r.mesh); bots = bots.filter((b) => !b.remote); remotes.clear(); }
function joinRoom(code) { code = cleanCode(code); if (code.length < 4) { renderRoom('Type the 4-letter room code first.'); return; } audioInit(); setName(rm.nick.value, !heroNm); renderRoom('Connecting…'); netJoin(code, P.name, G.mode, P.skinSel || 0, myChair()); }
NET.cb.welcome = (m) => { applySkin(); if (m.name && m.name !== P.name) { P.name = m.name; rm.nick.value = m.name; } try { history.replaceState(null, '', '?room=' + NET.code + (asBilly && P.chairSel === 'billy' ? '&as=billy' : '')); } catch (e) { /* file:// */ } rm.msg.textContent = ''; };
/* a host who plays the chair hero gets his name by default; it can still be typed over */
let heroNm = ''; const isHeroNm = (n) => n === CHAIRS.zach || n === CHAIRS.billy;
function heroName() { if (NET.inMatch) return; const want = G.mode === 'link' ? CHAIRS[myChair()] : NET.on && NET.host && mySkin() === 0 ? CHAIRS.zach : ''; /* Neuralink mode is always one of the two, in a room or not */ if (want === heroNm) return; heroNm = want; if (want) { if (!isHeroNm(P.name)) P.prevName = P.name; setName(want, false); } else if (isHeroNm(P.name) && P.prevName) setName(P.prevName, false); }
function heroTaken() { const h = NET.players.get(NET.hostId); return NET.on && !NET.host && !NET.inMatch && !!h && (h.skin | 0) === 0 && h.chair !== 'billy'; }
function lockHero(lock) { for (const b0 of document.querySelectorAll('.skin[data-skin="0"]')) { b0.disabled = lock; b0.querySelector('small').textContent = lock ? 'taken by the host' : 'rocket chair · rolls, jumps and flies'; } }
NET.cb.room = () => { heroName(); { const lock = heroTaken(); if (lock && G.mode === 'kb' && P.skinSel === 0) pickSkin(1); lockHero(lock); } for (const p of NET.players.values()) { if (p.id === NET.id) continue; const r = remotes.get(p.id); const ch = p.chair === 'billy' ? 'billy' : 'zach'; if (!r) remotes.set(p.id, makeRemote(p.id, p.name, p.skin | 0, ch)); else if ((r.skin !== (p.skin | 0) || r.chair !== ch) && !NET.inMatch) { scene.remove(r.mesh); remotes.set(p.id, makeRemote(p.id, p.name, p.skin | 0, ch)); } else if (r.name !== p.name) { r.name = p.name; nameTag(r); } } renderRoom(); };
NET.cb.left = (id) => { const r = remotes.get(id); if (!r) return; if (NET.inMatch && r.in && r.alive) killBot(r, null); scene.remove(r.mesh); bots = bots.filter((b) => b !== r); remotes.delete(id); };
NET.cb.out = (id) => { if (!NET.inMatch) return; if (id === NET.id) { if (P.alive && G.state !== 'over' && G.state !== 'menu') { banner('AWAY TOO LONG', 'YOU ARE OUT OF THIS MATCH'); lose(null); } return; } const r = remotes.get(id); if (r && r.in && r.alive) killBot(r, null); };
NET.cb.start = (m) => { setDiff(m.diff); for (const r of remotes.values()) { const p = NET.players.get(r.id); r.in = !!(p && p.in); } netEndT = 0; netN = 0; netT = 0; netQ.length = 0; start(true); };
NET.cb.end = () => { if (!ui.menu.hidden) netCleanup(); else if (G.state !== 'over' || G.watch) { toRoom(); } };
NET.cb.closed = (why) => { rm.play = ''; dropRemotes(); heroName(); lockHero(false); if (!inMatch()) applySkin(); try { history.replaceState(null, '', location.pathname); } catch (e) { /* file:// */ } renderRoom(why === 'busy' ? 'All 5 rooms are in use right now. Try again in a few minutes.' : why === 'full' ? 'That room is full (10 players).' : why === 'lost' ? 'Disconnected from the room.' : why === 'failed' ? 'Could not reach the room server. Try again.' : ''); if (G.state !== 'menu' && inMatch()) banner('DISCONNECTED', 'THE MATCH GOES ON AGAINST THE BOTS'); };
setName(qs.get('name') || store.get('dmr.name') || '', !qs.get('name'));
rm.nick.addEventListener('change', () => setName(rm.nick.value)); $('#nickRnd').addEventListener('click', () => setName(randomName()));
$('#btnCreate').addEventListener('click', () => joinRoom(newCode())); $('#btnJoin').addEventListener('click', () => joinRoom(rm.code.value));
rm.code.addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom(rm.code.value); }); rm.code.addEventListener('input', () => { rm.code.value = cleanCode(rm.code.value); });
$('#btnLeave').addEventListener('click', () => { netLeave(); netCleanup(); });
rm.fill.addEventListener('change', () => renderRoom());
rm.go.addEventListener('click', () => { if (NET.host) netSend({ t: 'start', seed: Math.floor(Math.random() * 2147483647) + 1, fill: rm.fill.checked, play: roomPlay(), diff: G.diff }); });
for (const b of rm.plays.querySelectorAll('.play')) b.addEventListener('click', () => { rm.play = b.dataset.play; renderRoom(); });
for (const [bt, more, label] of [[rm.copy, '', 'COPY INVITE LINK'], [rm.billy, '&as=billy', "COPY BILLY'S LINK"]]) bt.addEventListener('click', async () => { const link = `${location.origin}${location.pathname}?room=${NET.code}${more}`; try { await navigator.clipboard.writeText(link); bt.textContent = 'LINK COPIED'; } catch (e) { window.prompt('Invite link', link); } setTimeout(() => { bt.textContent = label; }, 1800); });
for (const b of document.querySelectorAll('.mode')) b.addEventListener('click', () => { if (G.mode === 'kb' && P.skinSel === 0 && heroTaken()) pickSkin(1); else sayHello(); heroName(); });
function pickSkin(n, quiet) { P.skinSel = [0, 1, 2, 3].includes(n) ? n : 0; if (P.skinSel === 0 && heroTaken()) P.skinSel = 1; store.set('dmr.skin', P.skinSel); for (const b of document.querySelectorAll('.skin[data-skin]')) b.setAttribute('aria-checked', +b.dataset.skin === P.skinSel); applySkin(); if (!quiet) sayHello(); heroName(); }
function pickChair(c) { P.chairSel = c === 'billy' ? 'billy' : 'zach'; try { localStorage.setItem('dmr.chair', P.chairSel); } catch (e) { /* private mode */ } for (const b of document.querySelectorAll('.chair')) b.setAttribute('aria-checked', b.dataset.chair === P.chairSel); applyChair(); heroName(); sayHello(); renderRoom(); }
for (const b of document.querySelectorAll('.chair')) b.addEventListener('click', () => pickChair(b.dataset.chair));
for (const b of document.querySelectorAll('.skin[data-skin]')) b.addEventListener('click', () => pickSkin(+b.dataset.skin));
for (const b of document.querySelectorAll('.chair')) b.setAttribute('aria-checked', b.dataset.chair === P.chairSel);
pickSkin(+store.get('dmr.skin') || 0); heroName();
renderRoom(''); if (cleanCode(qs.get('room')).length >= 4) { rm.code.value = cleanCode(qs.get('room')); joinRoom(rm.code.value); } else if (qs.get('online') === '1') onlineWin(true);

/* ---------- main loop ---------- */
let last = performance.now(), confT = 0, mood = 0.6, shN = 0; world.setMood(mood);
/* shadows are redrawn every second frame, centred a little ahead of the player where they are looked at */
if (!isTouch) renderer.shadowMap.autoUpdate = false;
function updateLight(dt) {
  const z = G.zone, k = G.state === 'menu' ? 0.6 : clamp((z.phase + (z.shrinking ? z.timer / PHASES[z.phase].shrink : 0) - 0.35) / 3, 0, 1); /* afternoon at the drop, neon dusk in the last circles */
  mood += clamp(k - mood, -dt * 0.4, dt * 0.05); world.setMood(mood);
  if (!isTouch && (shN = (shN + 1) % 2) === 0) { const h = Math.hypot(camDir.x, camDir.z) || 1, a = G.state === 'menu' || G.state === 'intro' ? 0 : 24; world.aimSun(hero.position.x + camDir.x / h * a, hero.position.y, hero.position.z + camDir.z / h * a); renderer.shadowMap.needsUpdate = true; }
}
let qAvg = 0.016, qT = 0, qLevel = isTouch ? 2 : 0, composerKeep = null;
function setQ(n) { qLevel = n; if (n === 1) { if (composer) composer.passes[1].enabled = false; } else if (n === 2) composer = null; else if (n === 3) { renderer.setPixelRatio(1); resize(); } else { renderer.shadowMap.enabled = false; world.sun.castShadow = false; } }
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
  /* adaptive quality: if the machine cannot hold ~40 fps in a match, shed the glow, then the finishing pass, then resolution, then shadows.
     Only match frames count: the slow first frames while everything loads used to switch the effects off for good on fast machines too */
  if (window.__hold || !inMatch() || raw > 0.5) { qAvg = 0.016; qT = -2; }
  else { qAvg += (raw - qAvg) * 0.05; if ((qT += raw) > 3) { qT = 0; if (qAvg > 0.026 && qLevel < 4) { setQ(qLevel + 1); qAvg = 0.016; } } }
  tick(dt);
}
function tick(dt) {
  updateMusic();
  if (G.state !== 'paused' || NET.inMatch) { /* an online match does not stop for one player's pause */
    G.t += dt; world.update(G.t, dt, camera.position, camDir, hero.position); updateShip(dt);
    if (inMatch()) G.time += dt; if (inMatch() || (NET.inMatch && G.state !== 'menu')) updateZone(dt);
    if (NET.inMatch) netTick(dt);
    if (G.state === 'drop') updateDrop(dt); else if (G.state === 'play' || (G.state === 'paused' && G.prev === 'play' && isLink() && P.alive)) updatePlayer(dt); /* behind the click menu an online chair coasts and lands */
    if (G.state !== 'menu') { updateBots(dt); updatePickups(dt); updateTeam(); }
    pollPad(dt); updateAmbient(dt); updateFxBits(dt); updateThink(dt); if (world.cull) world.cull(camera.position); if (G.state === 'play') updateUp(dt); else upIs(false); if (G.state === 'play') { updateDwell(dt); updateDuel(dt); if (G.tip > 0) { G.tip -= dt; if (G.tip <= 0) prompt(''); } }
    if (G.state === 'over' && G.won) { confT -= dt; if (confT <= 0) { confT = 0.12; const O = G.seat ? G.seat.pos : P.pos; v1.set(O.x + rand(-7, 7), O.y + rand(5, 9), O.z + rand(-7, 7)); fx.burst(v1, [0xffd23a, 0xff2bd6, 0x1ef2ff, 0xffffff][Math.floor(Math.random() * 4)], 14, 5, 1.6, 6, 0); } }
    updateHero(dt); updateCamera(dt); updateLight(dt); fx.update(dt, camera.position);
    if (G.state !== 'menu') { updateHUD(dt); updateReticle(); }
  }
  if (G.state === 'paused' && isLink()) linkMenuDraw();
  if (composer) composer.render(); else renderer.render(scene, camera);
}
requestAnimationFrame(frame);

/* test / debug hook (no gameplay effect) */
window.__dmr = { UP, get locked() { return locked; }, get HU() { return HU; }, mates, rivalsLeft, hurtPlayer, castBots, get composer() { return composer || composerKeep; }, NET, remotes, get aiBots() { return aiBots; }, netFlush, press, release, latch, BIND, renderer, scene, camera, world, post: (v) => { if (v === false) { composerKeep = composer || composerKeep; composer = null; } else if (composerKeep) composer = composerKeep; }, G, P, get bots() { return bots; }, start, setMode, doDrop, doRocket, doSurge, win, lose: () => lose(null), tick, keys, fire: (v) => { fireHeld = v; }, fireAt: fireBlaster, get crates() { return crates; }, cursor: (x, y) => { mx = x; my = y; }, hurtBot, setDiff, startDuel, shareText, drawCard, mus, TH, fireAt2: fireBlaster, impact, hurtProp, TJ, touchDown, touchMove, touchUp, corpses, decals, bits, render: () => renderer.render(scene, camera) };
