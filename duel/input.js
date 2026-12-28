/* MIND VS HANDS: input. Three ways to play, one result (readInput):
     hands  keyboard and mouse
     link   Neuralink: a cursor and three single clicks, left, middle and right. Nothing is ever held, scrolled or double clicked.
            Every click has a switch on the screen that changes what it does.
     touch  phone, landscape
   This file only turns what the player does into wishes. It never moves the player: main.js and nav.js do. */

const TAU = Math.PI * 2, BASE_FOV = 62, KEY = 'duel.ctl';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k;
const smooth01 = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
/* Many phones (Samsung for one) claim to have a fine pointer too, so that answer is not trusted. The first real touch or mouse move settles it: see feel() */
export const isPhone = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (/Macintosh/.test(navigator.userAgent || '') && navigator.maxTouchPoints > 1));
export let isTouch = isPhone || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
const mark = () => { if (typeof document === 'undefined') return; const c = document.documentElement.classList; c.toggle('touch', isTouch); c.toggle('phone', isTouch && Math.min(screen.width, screen.height) < 600); }; mark();
function feel(e) { const t = e.pointerType === 'touch'; if (t === isTouch || (!t && (e.pointerType !== 'mouse' || performance.now() - lastTouch < 1500 || (e.type === 'pointermove' && !e.movementX && !e.movementY)))) return; isTouch = t; mark(); setMode(t ? 'touch' : input.kind, input.kind); hooks.onTouch(t); }

/* ------------------------------------------------------------------ settings */
export const CLICKS = ['Left click', 'Middle click', 'Right click']; /* in mouse order: 0 = m0, 1 = m1, 2 = m2 */
/* everything a click or a wheel slot can do. n = full name, s = short name on the wheel */
export const ACTIONS = {
  fire: { n: 'Shoot', s: 'FIRE' }, scope: { n: 'Scope in and out', s: 'SCOPE' }, move: { n: 'Move there', s: 'MOVE' }, jump: { n: 'Jump, again for the jets', s: 'JUMP' }, trick: { n: 'Open the wheel, trick in the air', s: 'TRICK' },
  swap: { n: 'Next gun', s: 'SWAP GUN' }, reload: { n: 'Reload', s: 'RELOAD' }, duck: { n: 'Duck', s: 'DUCK' }, strafe: { n: 'Strafe, or drift on the move', s: 'STRAFE' }, grapple: { n: 'Grapple', s: 'GRAPPLE' },
  t360: { n: 'Spin 360', s: '360' }, t540: { n: 'Spin 540', s: '540' }, t720: { n: 'Spin 720', s: '720' }, backflip: { n: 'Backflip', s: 'BACKFLIP' }, barrel: { n: 'Barrel roll', s: 'BARREL ROLL' }, behind: { n: 'Shot behind the back', s: 'BEHIND' },
  drift: { n: 'Drift', s: 'DRIFT' }, zoom: { n: 'Scope zoom', s: 'ZOOM' }, dash: { n: 'Dash', s: 'DASH' }, turn: { n: 'Turn around', s: 'TURN 180' }, stop: { n: 'Stop the chair', s: 'STOP' }, gun1: { n: 'Longhorn sniper', s: 'LONGHORN' }, gun2: { n: 'DMR rifle', s: 'DMR' }, gun3: { n: 'Rattler pistol', s: 'RATTLER' },
  look: { n: 'Change look style', s: 'LOOK' }, inspect: { n: 'Inspect the gun', s: 'INSPECT' }, taunt: { n: 'Taunt', s: 'TAUNT' }, score: { n: 'Score board', s: 'SCORE' }, menu: { n: 'Menu', s: 'MENU' }, none: { n: 'Nothing', s: '' },
  /* only on the wheel page of the full look, where no cursor can reach the switches */ sw0: { n: 'Switch the left click', s: 'LEFT' }, sw1: { n: 'Switch the middle click', s: 'MIDDLE' }, sw2: { n: 'Switch the right click', s: 'RIGHT' },
};
export const pickable = (k) => !!ACTIONS[k] && k !== 'none' && !/^sw\d$/.test(k);
/* the same in the fewest plain words, for the switches */
export const plain = (k) => ({ scope: 'Scope', trick: 'Wheel', jump: 'Jump', strafe: 'Strafe', behind: 'Behind the back' }[k] || ACTIONS[k].n);
export const TRICKS = { t360: { id: '360', yaw: TAU, time: .62 }, t540: { id: '540', yaw: TAU * 1.5, time: .8, jet: 1 }, t720: { id: '720', yaw: TAU * 2, time: .98, jet: 1 }, backflip: { id: 'backflip', yaw: 0, time: .85, jet: 1 }, barrel: { id: 'barrel', yaw: 0, time: .8 }, behind: { id: 'behind', yaw: 0, time: .7 } };
export const KEYS = { fwd: 'Forward', back: 'Back', left: 'Left', right: 'Right', jump: 'Jump, double jump', crouch: 'Crouch and slide', sprint: 'Sprint, steady aim', reload: 'Reload', grapple: 'Grapple', dash: 'Dash', gun1: 'Longhorn', gun2: 'DMR', gun3: 'Rattler', inspect: 'Inspect', taunt: 'Taunt', score: 'Score board' };
const DEFAULTS = {
  pref: '', /* link */ look: 'cursor', sens: 1, smooth: .4, dead: .12, scopeSens: .7, assist: .85, tune: 2, autoStrafe: true, autoReload: true, steady: true, dwell: false, dwellT: .8, magnet: true, invert: false, trick: 't720',
  /* what the left, middle and right click do: the first one at the start of a match, then what their switch goes through */
  cl: [['fire', 'reload', 'swap', 'score'], ['move', 'trick', 'jump', 'stop'], ['scope', 'trick', 'jump', 'duck']],
  /* pages of five. Touch players only have the first two */ wheel: ['swap', 'reload', 'duck', 'strafe', 'grapple', 't360', 't720', 'backflip', 'barrel', 'menu', 't540', 'behind', 'turn', 'dash', 'look', 'gun1', 'gun2', 'gun3', 'inspect', 'taunt'],
  /* hands */ mSens: 1, mScope: 1, mInvert: false, holdScope: true, holdCrouch: true, mReload: true,
  keys: { fwd: 'kKeyW', back: 'kKeyS', left: 'kKeyA', right: 'kKeyD', jump: 'kSpace', crouch: 'kKeyC', sprint: 'kShiftLeft', reload: 'kKeyR', grapple: 'kKeyE', dash: 'kKeyX', gun1: 'kDigit1', gun2: 'kDigit2', gun3: 'kDigit3', inspect: 'kKeyF', taunt: 'kKeyT', score: 'kTab' },
  /* touch */ tSens: 1, tScope: .7, tAssist: .5,
  /* picture and sound, used by main.js */ fov: 62, tier: 'auto', vol: .8, volUi: .6, volWorld: .8, minimap: false, shake: true, name: '', nameB: 'Billy', /* Billy's own name, so that the two never mix */
};
const RANGE = { sens: [.2, 4], smooth: [0, 1], dead: [0, .4], scopeSens: [.2, 3], assist: [0, 1], dwellT: [.4, 2], mSens: [.1, 5], mScope: [.2, 2], tSens: [.3, 3], tScope: [.2, 1.5], tAssist: [0, 1], fov: [50, 80], vol: [0, 1], volUi: [0, 1], volWorld: [0, 1] };
const fresh = () => JSON.parse(JSON.stringify(DEFAULTS));
export const ctl = fresh();
/* somebody has to shoot and somebody has to open the wheel */
export const missing = (cl) => (!cl.some((l) => l.includes('fire')) ? 'fire' : !cl.some((l) => l.includes('trick')) ? 'trick' : '');
const cleanClicks = (v) => { if (!Array.isArray(v)) return fresh().cl; const c = fresh().cl.map((d, i) => { const l = Array.isArray(v[i]) ? [...new Set(v[i].filter(pickable))].slice(0, 4) : []; return l.length > 1 ? l : d; }); return missing(c) ? fresh().cl : c; };
/* a save from the time of the five fingers: the three clicks start fresh, the wheel keeps its two pages and gets the new ones,
   and the cursor becomes visible, because the switches need one. Everything else stays */
export const isOld = (o) => !!o && typeof o === 'object' && !o.cl && ('fi' in o || 'fa' in o);
function migrate(o) { const n = { ...o, look: 'cursor' }, w = o.wheel; delete n.fi; delete n.fa; delete n.wheel; if (Array.isArray(w) && w.length === 10) { const a = w.map((q, i) => (pickable(q) ? q : DEFAULTS.wheel[i])); n.wheel = [...a, ...DEFAULTS.wheel.filter((q) => !a.includes(q)), ...DEFAULTS.wheel].slice(0, 20); } return n; }
/* takes only values that make sense, so an old or broken save can never break the controls */
export function applyCtl(o) {
  if (!o || typeof o !== 'object') return ctl; if (isOld(o)) o = migrate(o); if (!(o.tune >= 2)) o = { ...o, tune: 2, assist: o.assist === 0 ? 0 : Math.max(.85, +o.assist || 0) }; /* the aim help became stronger: older saves get it once */
  for (const k in DEFAULTS) {
    const v = o[k], d = DEFAULTS[k]; if (v === undefined || v === null) continue;
    if (k === 'cl') ctl.cl = cleanClicks(v); else if (k === 'keys') { for (const q in d) if (/^[km]\w+$/.test(v[q])) ctl.keys[q] = v[q]; } else if (Array.isArray(d)) { if (Array.isArray(v) && v.length === d.length) ctl[k] = v.map((q, i) => (pickable(q) ? q : d[i])); } else if (RANGE[k]) { if (Number.isFinite(v)) ctl[k] = clamp(v, ...RANGE[k]); } else if (typeof v === typeof d) ctl[k] = v;
  }
  if (!TRICKS[ctl.trick]) ctl.trick = 't720'; if (ctl.look !== 'full') ctl.look = 'cursor'; return ctl;
}
export function saveCtl() { try { localStorage.setItem(KEY, JSON.stringify(ctl)); } catch { /* private window */ } hooks.onSettings(ctl); }
export function resetCtl(keys) { const d = fresh(); for (const k of keys || Object.keys(d)) ctl[k] = d[k]; saveCtl(); }
export const range = (k) => RANGE[k];
(() => { let o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch { /* private window, broken text or not a browser */ } applyCtl(o); if (o && (isOld(o) || !(o.tune >= 2))) try { localStorage.setItem(KEY, JSON.stringify(ctl)); } catch { /* full or private */ } })();

export const inputName = (c) => (!c ? 'Not set' : { m0: 'Left click', m1: 'Middle click', m2: 'Right click', m3: 'Mouse button 4', m4: 'Mouse button 5' }[c] || { Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', AltLeft: 'Left Alt' }[c.slice(1)] || c.slice(1).replace(/^(Key|Digit)/, '').replace(/^Arrow/, 'Arrow ').replace(/^Numpad/, 'Num '));

/* ------------------------------------------------------------------ state other files may read */
export const input = { mode: isTouch ? 'touch' : 'hands', kind: 'hands', playing: false, locked: false, soft: false, scoped: false, ducked: false, strafing: false, score: false };
export const cur = { x: 0, y: 0, fx: 0, fy: 0, vx: 0, vy: 0, inside: true, ui: null };
export const clicked = { i: -1, n: 0, t: 0, count: [0, 0, 0] }; /* last click: 0 left, 1 middle, 2 right, running count, performance.now(), how often each one came */
export const switched = { i: -1, n: 0 }; /* last switch that was used */
export const strip = { on: false, l: 0, t: 0, r: 0, b: 0, x: [0, 0, 0], at: -1 }; /* where hud.js drew the three switches. at: the one under or beside the cursor */
export const wheel = { on: false, page: 0, pages: 2, free: false, i: -1, dx: 0, dy: 0, cx: 0, cy: 0, k: 1, t: 0, dwell: 0, items: [] }; /* i: 0..4 choice, 5 = the middle, 6 = far outside, closes. free: follows the visible cursor */
export const spin = { on: false, id: '', yaw: 0, time: 1, t: 0, done: 0, dir: 1 };
export const learn = { on: null }; /* function(code): the next click or key goes there */
export const stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
const hooks = { onPause() {}, onClicked() {}, onWheel() {}, onSettings() {}, onScore() {}, onSound() {}, onLock() {}, onMode() {}, onAny() {}, onTouch() {} };
const view = { fov: BASE_FOV, aspect: 16 / 9, ammo: -1, speed: 0 };
let probe = null, nav = null, canvas = null, moved = [0, 0], shift = null, latchDrift = 0, latchTurn = 0, strafeT = 0, strafeD = 1, lastSide = 1, tapGo = null, pend = null, lastTouch = -1e9, wantLock = false, lockFails = 0, online = false, watching = false, reloadAsk = 0, jetIn = 0;
const held = new Set(), order = [], edge = new Set();

/* main.js: tell the input what it looks at. fov = current camera fov, ammo = rounds in the gun, speed = m/s */
export const setView = (o) => { Object.assign(view, o); };
/* main.js, every frame in link mode: what is under the aim. {x,y,z,kind,dist,label?} or null
   kind: floor | roof | ledge | up | drop | cover | player | self | blocked | none */
export const setProbe = (p) => { probe = p; };
/* main.js: is the chair driving itself? {on:true,label?} or null */
export const setNav = (n) => { nav = n; };
export const setScope = (on) => { if (input.scoped !== !!on) scopeTo(!!on); };

/* One Euro filter (Casiez 2012): steady when the cursor rests, quick when it moves */
class Euro {
  constructor() { this.x = null; this.d = 0; } reset(v = null) { this.x = v; this.d = 0; }
  go(v, dt, min, beta) { if (this.x === null) { this.x = v; return v; } const a = (c) => { const r = TAU * c * dt; return r / (r + 1); }; this.d += ((v - this.x) / dt - this.d) * a(1); this.x += (v - this.x) * a(min + beta * Math.abs(this.d)); return this.x; }
}
const ex = new Euro(), ey = new Euro(), lx = new Euro(), ly = new Euro(), raw = [0, 0], anchor = [0, 0], last = [0, 0], delta = [0, 0];
const cutoff = () => lerp(9, .8, ctl.smooth);
export const pxPerScreen = () => (typeof innerHeight === 'number' ? innerHeight : 720);

/* ------------------------------------------------------------------ actions */
const inAir = () => !!R.body && R.body.ground === false;
function scopeTo(on) {
  if (input.mode === 'link' && ctl.look === 'cursor' && input.playing) { /* the picture swings so that the aim stays on the same spot */ const [h, p] = cursorAngle(); shift = on ? { h: -h, p, t: 0 } : { h, p: -p, t: 0 }; }
  input.scoped = on;
}
/* how far the cursor is away from the middle of the view, as yaw and pitch */
function cursorAngle() { const p = R.body?.pitch || 0, t = Math.tan(BASE_FOV_RAD() / 2), x = (cur.fx / innerWidth * 2 - 1) * t * view.aspect, y = (1 - cur.fy / innerHeight * 2) * t, f = Math.cos(p) - y * Math.sin(p); return [Math.atan2(x, f), Math.atan2(Math.sin(p) + y * Math.cos(p), Math.hypot(x, f)) - p]; }
const BASE_FOV_RAD = () => ctl.fov * Math.PI / 180;
/* from the ground the jump comes by itself, the long tricks also light the jets to have the time for them */
function startTrick(id) { if (spin.on || pend) return; const low = !inAir(); pend = { id, t: 0, jet: low && TRICKS[id].jet }; if (low) { input.ducked = false; edge.add('jump'); } }
function beginSpin(id) { const q = TRICKS[id]; Object.assign(spin, { on: true, id: q.id, yaw: q.yaw, time: q.time, t: 0, done: 0, dir: lastSide }); edge.add('trick'); }
export function act(id) {
  if (!id || id === 'none') return; if (TRICKS[id]) { ctl.trick = id; return startTrick(id); }
  switch (id) {
    case 'scope': scopeTo(!input.scoped); break;
    case 'duck': input.ducked = !input.ducked; break;
    case 'strafe': if (view.speed > 2.5) { latchDrift = .9; } else { input.strafing = !input.strafing; strafeT = 0; } break;
    case 'drift': latchDrift = .9; break;
    case 'turn': latchTurn = Math.PI; break;
    case 'stop': input.strafing = false; go.stop = true; edge.add('go'); break;
    case 'move': askMove(); break;
    case 'trick': if (inAir()) startTrick(ctl.trick); else openWheel(); break;
    case 'jump': input.ducked = false; edge.add('jump'); break;
    case 'look': setLook(ctl.look === 'full' ? 'cursor' : 'full'); break;
    case 'menu': hooks.onPause('menu'); break;
    case 'score': input.score = !input.score; hooks.onScore(input.score); break;
    case 'sw0': case 'sw1': case 'sw2': switchClick(+id[2]); break;
    default: edge.add(id);
  }
}
const go = { x: 0, y: 0, z: 0, has: false, stop: false, kind: '', sx: 0, sy: 0, strafe: true };

/* ---- the three clicks and their switches */
const pos = [0, 0, 0], full = () => input.mode === 'link' && ctl.look === 'full';
export const doing = (i) => ctl.cl[i][pos[i] % ctl.cl[i].length];
const wheelAt = (skip) => CLICKS.some((_, i) => i !== skip && doing(i) === 'trick');
/* what the switch would bring next. In the full look one click always keeps the wheel: the switches are in there */
export function nextOf(i) { const l = ctl.cl[i], a = pos[i] % l.length; for (let k = 1; k < l.length; k++) { const n = (a + k) % l.length; if (!full() || l[n] === 'trick' || wheelAt(i)) return n; } return a; }
function keepWheel() { if (!full() || wheelAt(-1)) return; for (const i of [1, 2, 0]) { const n = ctl.cl[i].indexOf('trick'); if (n >= 0) { pos[i] = n; return; } } }
export function resetClicks() { pos.fill(0); keepWheel(); }
export function switchClick(i) { const n = nextOf(i); if (n === pos[i] % ctl.cl[i].length) return; pos[i] = n; switched.i = i; switched.n++; hooks.onSound('pick'); goBack(); }
/* the switch that a click at this place means, or -1. A near miss is still the switch and never a shot */
export function switchAt(x, y) { if (!strip.on || input.locked || input.mode !== 'link') return -1; const m = input.scoped ? 14 : 28; if (y < strip.t - m || x < strip.l - m || x > strip.r + m) return -1; let b = 0; for (let i = 1; i < 3; i++) if (Math.abs(x - strip.x[i]) < Math.abs(x - strip.x[b])) b = i; return b; }
/* the way down to a switch may turn the view a little. Using the switch brings the aim back to where it was before that way */
const trail = []; let calm = 0, slowFor = 0, used = false, home = null, trailT = 0, parked = null;
function goBack() {
  used = true; if (trail.length < 2) return; let k = trail.length - 1, rest = 0; const end = trail[k].t;
  while (k > 0) { const a = trail[k - 1], b = trail[k]; if (end - a.t > 2.5 || a.y > b.y + 5) break; const v = Math.hypot(b.x - a.x, b.y - a.y) / Math.max(.001, b.t - a.t); rest = v < 40 ? rest + b.t - a.t : 0; if (rest > .15 && end - a.t > rest + .03) break; k--; }
  home = { h: trail[k].h, p: trail[k].p, t: 0 }; trail.length = 0;
}
/* cursor look, every frame: may the cursor turn the view right now? Not over the switches, not on the quick way to them and not on the way back */
function mayTurn(dt) {
  /* the cursor still rests where it pressed Start or Continue: the view waits until it has moved */ if (parked) { if (Math.hypot(cur.x - parked[0], cur.y - parked[1]) < 40) { strip.at = switchAt(cur.x, cur.y); return false; } parked = null; calm = 1.6; slowFor = 0; }
  strip.at = wheel.on ? -1 : switchAt(cur.x, cur.y); trailT += dt; const v = Math.hypot(cur.vx, cur.vy); if (strip.at >= 0) { if (!input.scoped || used) calm = 1.6; slowFor = 0; return false; }
  if (spin.on || latchTurn > 0 || wheel.on || !R.body) trail.length = 0; else { trail.push({ t: trailT, x: cur.x, y: cur.y, h: R.body.h, p: R.body.pitch }); if (trail.length > 400) trail.splice(0, 100); }
  if (calm > 0) { calm -= dt; slowFor = v < 60 ? slowFor + dt : 0; if (slowFor > .2 || (!input.scoped && Math.abs(cur.fx - innerWidth / 2) < innerHeight * .1 && Math.abs(cur.fy - innerHeight / 2) < innerHeight * .12)) calm = 0; if (calm > 0) return false; } used = false;
  return input.scoped || !(strip.on && cur.vy > 90 && cur.fy > innerHeight * .45 && cur.fx > strip.l - 60 && cur.fx < strip.r + 60);
}
const floorY = () => (strip.on ? strip.t - 28 : innerHeight); /* the lowest place for looking down */
function askMove(sx, sy) {
  input.strafing = false; if (probe?.kind !== 'cover') input.ducked = false; go.stop = probe?.kind === 'self' && sx === undefined; go.has = !!probe && Number.isFinite(probe.x) && sx === undefined; go.kind = sx === undefined ? probe?.kind || '' : '';
  if (go.has) { go.x = probe.x; go.y = probe.y; go.z = probe.z; } const a = aimPoint(); go.sx = sx ?? a[0]; go.sy = sy ?? a[1]; go.strafe = ctl.autoStrafe; edge.add('go');
}
const aimPoint = () => (input.mode === 'link' && ctl.look === 'cursor' && !input.scoped ? [cur.fx / innerWidth * 2 - 1, 1 - cur.fy / innerHeight * 2] : [0, 0]);
/* the short line that says what the MOVE click will do right now */
const WORDS = { floor: 'ROLL THERE', roof: 'JUMP UP THERE', ledge: 'GRAPPLE', up: 'JET UP', drop: 'DROP DOWN', cover: 'TAKE COVER', player: 'CIRCLE', self: 'STOP HERE', blocked: 'NO WAY THERE' };
export function intent() {
  if (input.mode !== 'link' && !(input.mode === 'touch' && input.kind === 'link')) return ''; if (wheel.on) return ''; if (inAir()) { return spin.on ? '' : `TRICK: ${ACTIONS[ctl.trick].s}`; }
  if (probe && (probe.label || WORDS[probe.kind])) return (probe.label || WORDS[probe.kind]) + (probe.dist > 2 && probe.kind !== 'blocked' ? `  ${Math.round(probe.dist)} m` : ''); return nav?.on ? nav.label || 'ON THE WAY' : '';
}

/* ------------------------------------------------------------------ the wheel: five choices, picked by direction. The game goes on. */
/* two slots follow the moment: strafing makes no sense while rolling, a hook makes no sense while scoped */
const slot = (id) => (id === 'strafe' && view.speed > 2.5 ? 'drift' : id === 'grapple' && input.scoped ? 'zoom' : id);
/* the full look has one page more: the three switches */
const pages = () => { const p = []; for (let i = 0; i < (input.mode === 'link' ? ctl.wheel.length : 10); i += 5) p.push(ctl.wheel.slice(i, i + 5)); if (full()) p.splice(1, 0, ['sw0', 'sw1', 'sw2', 'move', 'menu']); return p; };
const fill = () => { const p = pages(); wheel.pages = p.length; wheel.items = p[wheel.page].map(slot); wheel.i = -1; wheel.dx = wheel.dy = 0; wheel.dwell = 0; wheel.t = 0; };
export function openWheel(page = 0) {
  const k = clamp(innerHeight / 720, .72, 1.3), m = 215 * k, free = input.mode === 'link' && ctl.look === 'cursor', low = free && strip.on ? innerHeight - strip.t : 0; wheel.on = true; wheel.free = free; wheel.page = page; wheel.k = k;
  wheel.cx = free ? clamp(cur.fx, Math.min(m, innerWidth / 2), Math.max(innerWidth - m, innerWidth / 2)) : innerWidth / 2; wheel.cy = free ? clamp(cur.fy, Math.min(m, (innerHeight - low) / 2), Math.max(innerHeight - low - m, (innerHeight - low) / 2)) : innerHeight / 2; fill(); hooks.onWheel(); hooks.onSound('open');
}
export function closeWheel() { if (!wheel.on) return; wheel.on = false; hooks.onWheel(); }
/* middle: next page, on the last one closed */
export function pickWheel(i = wheel.i) {
  if (!wheel.on) return; if (i < 0 || i > 4) { if (i !== 6 && wheel.page < wheel.pages - 1) { wheel.page++; fill(); hooks.onWheel(); hooks.onSound('open'); } else closeWheel(); return; }
  const id = wheel.items[i]; closeWheel(); hooks.onSound('pick'); act(id);
}
function moveWheel(dx, dy, dt) {
  wheel.t += dt; wheel.dx += dx; wheel.dy += dy; if (wheel.free) { wheel.dx = cur.fx - wheel.cx; wheel.dy = cur.fy - wheel.cy; } const R0 = 46 * wheel.k, far = 150 * wheel.k, d = Math.hypot(wheel.dx, wheel.dy), out = wheel.free && d > 250 * wheel.k; if (d > far) { wheel.dx *= far / d; wheel.dy *= far / d; }
  /* a little stickiness: a shaking cursor does not flicker between two choices */
  let i = 5; if (d > R0) { const a = Math.atan2(wheel.dx, -wheel.dy), n = ((Math.round(a / TAU * 5) % 5) + 5) % 5; i = n; if (wheel.i >= 0 && wheel.i < 5 && n !== wheel.i) { let o = Math.abs(a - wheel.i / 5 * TAU) % TAU; if (o > Math.PI) o = TAU - o; if (o < TAU / 10 + .12) i = wheel.i; } } else if (wheel.i >= 0 && wheel.i < 5 && d > R0 * .8) i = wheel.i; if (out) i = 6;
  if (i !== wheel.i) { wheel.i = i; wheel.dwell = 0; if (i < 5) hooks.onSound('tick'); } else if (ctl.dwell && i < 5) { wheel.dwell += dt; if (wheel.dwell > ctl.dwellT) pickWheel(); } if (wheel.t > 7) closeWheel();
}

/* ------------------------------------------------------------------ one read per frame */
const R = { mx: 0, mz: 0, jump: false, crouch: false, sprint: false, dash: false, grapple: false, grappleHeld: false, fire: false, fireHeld: false, scope: false, steady: false, reload: false, zoom: false, swap: null, trick: null, drift: false, inspect: false, taunt: false, dh: 0, dp: 0, spinH: 0, spin: 0, go: null, aim: { x: 0, y: 0 }, body: null, manual: false };
const zoom = () => Math.tan(view.fov * Math.PI / 360) / Math.tan(BASE_FOV_RAD() / 2);
export function readInput(dt, body) {
  dt = clamp(dt, .0005, .1); R.body = body || null; const link = input.mode === 'link', touch = input.mode === 'touch', cursorLook = link && ctl.look === 'cursor'; R.dh = R.dp = R.mx = R.mz = R.spinH = 0; R.manual = false; R.aim.x = R.aim.y = 0; cur.ui = cur.ui?.isConnected ? cur.ui : null;
  /* cursor, cleaned */
  const ox = cur.fx, oy = cur.fy, c = cutoff() * (input.scoped ? 1.7 : 1.2); cur.fx = ex.go(cur.x, dt, c, .012); cur.fy = ey.go(cur.y, dt, c, .012); cur.vx = (cur.fx - ox) / dt; cur.vy = (cur.fy - oy) / dt;
  let dx = moved[0], dy = moved[1]; moved[0] = moved[1] = 0;
  if (!input.playing) { edge.clear(); return clearR(); }
  if (link) { [dx, dy] = clean(dx, dy, dt, c); if (wheel.on) { moveWheel(dx, dy, dt); dx = dy = 0; } }
  /* looking */
  const z = input.scoped ? zoom() : 1;
  if (cursorLook) {
    const turn = mayTurn(dt); if (shift) { const o = smooth01(shift.t / .14); shift.t += dt; const n = smooth01(shift.t / .14); R.dh += shift.h * (n - o); R.dp += shift.p * (n - o); if (shift.t >= .14) shift = null; }
    if (home && !spin.on && R.body) { const a = home.h - R.body.h, h = Math.atan2(Math.sin(a), Math.cos(a)), p = home.p - R.body.pitch, k = 1 - Math.exp(-dt * 26); home.t += dt; if (home.t > .5 || Math.hypot(h, p) < 2e-4) home = null; else { R.dh += h * k; R.dp += p * k; } }
    if (!input.scoped) { if (!wheel.on && cur.inside && !cur.ui && turn) rateLook(dt); const a = aimPoint(); R.aim.x = a[0]; R.aim.y = a[1]; } else if (turn) { const k = .0052 * ctl.sens * ctl.scopeSens * z; R.dh -= dx * k; R.dp -= dy * k * (ctl.invert ? -1 : 1); if (cur.inside && !wheel.on) edgeLook(dt, z); }
  } else if (link) { const k = (input.scoped ? .0052 : .004) * ctl.sens * (input.scoped ? ctl.scopeSens * z : 1); R.dh -= dx * k; R.dp -= dy * k * (ctl.invert ? -1 : 1); } else if (touch) { const k = .0052 * ctl.tSens * (input.scoped ? ctl.tScope * z : 1); R.dh -= dx * k; R.dp -= dy * k; } else { const k = .0022 * ctl.mSens * (input.scoped ? ctl.mScope * z : 1); R.dh -= dx * k; R.dp -= dy * k * (ctl.mInvert ? -1 : 1); }
  if (Math.abs(R.dh) > .0004) lastSide = R.dh > 0 ? 1 : -1;
  /* moving */
  const k = ctl.keys, on = (a) => held.has(a);
  if (!link) { if (touch) { R.mx = stick.x; R.mz = stick.y; } else { R.mx = side(k.left, k.right); R.mz = side(k.back, k.fwd); const l = Math.hypot(R.mx, R.mz); if (l > 1) { R.mx /= l; R.mz /= l; } } R.manual = !!(R.mx || R.mz); }
  if (input.strafing) { strafeT -= dt; if (strafeT <= 0) { strafeD = -strafeD; strafeT = .55 + Math.random() * .55; } R.mx = strafeD; }
  R.jump = edge.has('jump'); R.fire = edge.has('fire'); R.fireHeld = on('#fire'); R.grapple = edge.has('grapple'); R.grappleHeld = on(k.grapple) || on('#grapple'); R.inspect = edge.has('inspect'); R.taunt = edge.has('taunt'); R.dash = edge.has('dash'); R.zoom = edge.has('zoom');
  R.reload = edge.has('reload'); if (view.ammo === 0 && (link ? ctl.autoReload : touch || ctl.mReload)) { reloadAsk -= dt; if (reloadAsk <= 0) { R.reload = true; reloadAsk = .5; } } else reloadAsk = .35;
  R.swap = edge.has('gun1') ? 0 : edge.has('gun2') ? 1 : edge.has('gun3') ? 2 : edge.has('swap') ? 'next' : edge.has('prev') ? 'prev' : null;
  R.scope = input.scoped; latchDrift = Math.max(0, latchDrift - dt); R.drift = latchDrift > 0; R.crouch = input.ducked || R.drift || (!link && !touch && ctl.holdCrouch && (on(k.crouch) || on('kControlLeft')));
  R.sprint = link ? !input.scoped : touch ? stick.y > .9 && !input.scoped : on(k.sprint) && !input.scoped; R.steady = input.scoped && (link || touch ? ctl.steady : on(k.sprint));
  R.go = edge.has('go') ? go : null;
  /* tricks: the jump comes first, the trick starts in the air */
  if (pend) { pend.t += dt; if (inAir()) { const id = pend.id; jetIn = pend.jet ? .24 : 0; pend = null; beginSpin(id); } else if (pend.t > .5) pend = null; }
  if (jetIn > 0 && (jetIn -= dt) <= 0 && inAir()) R.jump = true;
  if (spin.on) { spin.t += dt * (inAir() || spin.t < .1 ? 1 : 2.2); const u = clamp(spin.t / spin.time, 0, 1), f = smooth01(Math.pow(u, .82)); R.spinH = spin.dir * spin.yaw * (f - spin.done); spin.done = f; R.spin = u; if (u >= 1) spin.on = false; } else R.spin = 0;
  if (latchTurn > 0) { const s = Math.min(latchTurn, dt * 9 * clamp(latchTurn / .8, .25, 1)); latchTurn = latchTurn < .001 ? 0 : latchTurn - s; R.spinH += lastSide * s; }
  R.trick = edge.has('trick') ? spin.id : null; edge.clear(); return R;
}
const clearR = () => { for (const k of ['jump', 'crouch', 'sprint', 'dash', 'grapple', 'grappleHeld', 'fire', 'fireHeld', 'steady', 'reload', 'zoom', 'drift', 'inspect', 'taunt']) R[k] = false; R.swap = R.trick = R.go = null; R.spin = 0; R.scope = input.scoped; return R; };
/* the later one of two opposite keys wins, so quick strafing never stalls */
const side = (neg, pos) => { const a = held.has(neg), b = held.has(pos); return a && b ? (order.lastIndexOf(pos) > order.lastIndexOf(neg) ? 1 : -1) : b ? 1 : a ? -1 : 0; };
/* full look: filter the travelled way, then a tiny rest zone. No motion is lost and a shaking signal stands still */
function clean(dx, dy, dt, c) {
  raw[0] += dx; raw[1] += dy; const fx = lx.go(raw[0], dt, c, .014), fy = ly.go(raw[1], dt, c, .014), r = ctl.dead * 12, ax = fx - anchor[0], ay = fy - anchor[1], d = Math.hypot(ax, ay);
  if (d > r) { const k = (d - r) / d; anchor[0] += ax * k; anchor[1] += ay * k; } delta[0] = anchor[0] - last[0]; delta[1] = anchor[1] - last[1]; last[0] = anchor[0]; last[1] = anchor[1];
  if (Math.abs(raw[0]) + Math.abs(raw[1]) > 1e5) { raw[0] = raw[1] = anchor[0] = anchor[1] = last[0] = last[1] = 0; lx.reset(); ly.reset(); } return delta;
}
/* cursor look: the further from the middle, the faster it turns. In the rest zone the view stands still and only the gun follows */
function rateLook(dt) {
  const H = innerHeight / 2, W = Math.min(innerWidth / 2, H * 1.7), x = (cur.fx - innerWidth / 2) / W, y = cur.fy > H ? (cur.fy - H) / (floorY() - H) : (cur.fy - H) / H, dz = .1 + ctl.dead * 1.1, f = (v, z) => { const l = Math.abs(v); return l < z ? 0 : Math.sign(v) * Math.pow(clamp((l - z) / (1 - z), 0, 1), 1.4); };
  R.dh -= f(x, dz) * 4.2 * ctl.sens * dt; R.dp -= f(y, dz + .1) * 2.1 * ctl.sens * dt * (ctl.invert ? -1 : 1);
}
/* scoped cursor look: the view follows the cursor one to one; at the border it keeps turning */
function edgeLook(dt, z) { z = Math.sqrt(z); const m = .16, x = cur.fx / innerWidth, y = cur.fy > innerHeight / 2 ? Math.min(1, cur.fy / floorY()) : cur.fy / innerHeight, f = (v) => (v < m ? (v - m) / m : v > 1 - m ? (v - 1 + m) / m : 0); R.dh -= f(x) * 2.1 * z * ctl.sens * dt; R.dp -= f(y) * 1.4 * z * ctl.sens * dt * (ctl.invert ? -1 : 1); }

/* ------------------------------------------------------------------ aim assist, like on a console: open, adjustable, never a lock-on
   view = {h, p, eye:[x,y,z], fov, dh, dp, spinH}   (dh, dp, spinH straight from readInput)
   targets = [{p:[x,y,z] chest, r: half width in m, vis: true when nothing is in between}]
   returns {dh, dp, w}: what to really add to the view. w = 0..1 how strong it works (for the crosshair).
   It slows the aim near a target and leans to it while the player is moving the aim. For the Neuralink it is stronger: near a target in plain sight
   the aim also settles on it by itself, softly, and moving away always wins. Its strength is a slider, and everybody sees that it is on. */
const A = { dh: 0, dp: 0, w: 0 };
export const assistStrength = () => (input.mode === 'link' ? ctl.assist : input.mode === 'touch' ? ctl.tAssist : 0);
export function assist(v, targets, dt) {
  let dh = v.dh || 0, dp = v.dp || 0, vh = v.h, vp = v.p; const mind = input.mode === 'link'; if (mind && ctl.look === 'cursor' && !input.scoped && input.playing) { /* the gun points at the cursor, not at the middle */ const [a, b] = cursorAngle(); vh -= a; vp += b; } const sp = v.spinH || 0, k = assistStrength(), m = Math.hypot(dh, dp); A.w = 0;
  if (k > 0 && (mind || m > 1e-6) && targets) {
    const f = (v.fov || BASE_FOV) / BASE_FOV; let best = null, bw = 0, bx = 0, by = 0, br = 0;
    for (const t of targets) {
      if (!t || t.vis === false) continue; const x = t.p[0] - v.eye[0], y = t.p[1] - v.eye[1], z = t.p[2] - v.eye[2], fl = Math.hypot(x, z), dist = Math.hypot(fl, y); if (dist < 1.5 || dist > 260) continue;
      let a = Math.atan2(x, z) - vh; a = Math.atan2(Math.sin(a), Math.cos(a)); const b = Math.atan2(y, fl) - vp, r = Math.atan((t.r || .45) / dist), cone = mind ? r * 2.6 + .15 * Math.max(.28, f) : r * 1.4 + .055 * Math.max(.18, f), ang = Math.hypot(a * Math.cos(v.p), b), w = 1 - smooth01((ang - r * .5) / cone); if (w > bw) { bw = w; best = t; bx = a; by = b; br = r; }
    }
    if (best && bw > .01) {
      const ang = Math.hypot(bx, by), toward = ang > 1e-5 ? (dh * bx + dp * by) / (m * ang) : 1, w = bw * k; A.w = w; const slow = 1 - (toward < -.2 ? .22 : mind ? .58 : .46) * w; dh *= slow; dp *= slow;
      if (toward > -.35 && ang > br * .85) { /* the lean: at most a share of the player's own movement, and never past the target */ const pull = Math.min(m * .42 * w * (.65 + .35 * toward), .75 * f * dt, ang * .3); dh += bx / ang * pull; dp += by / ang * pull; }
      if (mind && !wheel.on && strip.at < 0 && !spin.on && !home && (m < 1e-6 || toward > -.35) && ang > br * .3) { const pull = Math.min(ang * (1 - Math.exp(-dt * 11 * w)), 1.9 * Math.max(.35, f) * dt); dh += bx / ang * pull; dp += by / ang * pull; }
    }
  }
  A.dh = dh + sp; A.dp = dp; return A;
}
/* Neuralink without the scope: the arm holds the gun steadier, up to 80% less spread */
export const steadyHip = (scopeK) => (input.mode === 'link' && scopeK < .85 ? 1 - .8 * ctl.assist : 1);
/* shown in the lobby and on the score board */
export const assistLabel = (kind = input.kind, mode = input.mode) => { const k = mode === 'link' ? ctl.assist : mode === 'touch' ? ctl.tAssist : 0, n = mode === 'link' ? 'Neuralink' : mode === 'touch' ? 'Touch' : 'Mouse and keyboard'; return mode === 'hands' ? n : `${n} · aim assist ${k > 0 ? 'on ' + Math.round(k * 100) + '%' : 'off'}`; };

/* ------------------------------------------------------------------ state changes */
const needLock = () => !watching && (input.mode === 'hands' || (input.mode === 'link' && ctl.look === 'full'));
export function setMode(mode, kind = mode === 'link' ? 'link' : mode === 'hands' ? 'hands' : input.kind) { input.mode = mode; input.kind = kind; keepWheel(); clearInput(); hooks.onMode(mode, kind); if (input.playing) needLock() ? lock() : unlock(); }
export function setLook(l) { ctl.look = l; keepWheel(); input.scoped = false; saveCtl(); if (input.playing) needLock() ? lock() : unlock(); hooks.onMode(input.mode, input.kind); }
export function clearInput() { held.clear(); order.length = 0; edge.clear(); moved[0] = moved[1] = 0; stick.x = stick.y = 0; stick.id = null; input.scoped = input.ducked = input.strafing = false; shift = pend = null; latchDrift = latchTurn = jetIn = 0; spin.on = false; trail.length = 0; home = null; calm = 0; used = false; closeWheel(); }
/* call this after a new life: keeps the aim, forgets everything else */
export const resetLife = clearInput;
/* on = the player controls the body. online: leaving the page asks first. watch: only looking on, the cursor stays free for the menu button. Call it from a click, the browser wants that for the mouse */
export function setPlaying(on, o = {}) { if (o.online !== undefined) online = o.online; watching = !!o.watch; if (input.playing === on) { if (on && needLock() && !input.locked) lock(); return; } input.playing = on; clearInput(); parked = on ? [cur.x, cur.y] : null; ex.reset(cur.x); ey.reset(cur.y); if (on) { guardHistory(); if (needLock()) lock(); } else unlock(); }
export async function lock() {
  wantLock = true; if (!canvas || document.pointerLockElement === canvas) return; if (!canvas.requestPointerLock) return softLock();
  try { await (input.mode === 'hands' ? canvas.requestPointerLock({ unadjustedMovement: true }) : canvas.requestPointerLock()); lockFails = 0; } catch { try { await canvas.requestPointerLock(); lockFails = 0; } catch (e) { input.lockError = `${e.name}: ${e.message}`; if (!wantLock) return; if (++lockFails > 2) return softLock(); hooks.onLock(false); /* Chrome refuses for about a second after Esc: ask again by ourselves */ clearTimeout(lockAgain); lockAgain = setTimeout(() => { if (wantLock && input.playing && !input.locked) lock(); }, 1400); } }
}
/* free mouse for now, but every few seconds a click asks for the real capture again */
let lockAgain = 0, softTry = 0; function harden() { const n = performance.now(); if (!input.soft || n - softTry < 4000) return; softTry = n; Promise.resolve(canvas.requestPointerLock?.()).catch(() => {}); }
/* a browser without mouse capture: still playable, the mouse just is not captured */
function softLock() { input.soft = input.locked = true; hooks.onLock(true); }
export function unlock() { wantLock = false; if (input.soft) { input.soft = input.locked = false; } if (typeof document !== 'undefined' && document.pointerLockElement) document.exitPointerLock(); }
let guarded = false; function guardHistory() { if (guarded) return; guarded = true; try { history.pushState({ duel: 1 }, ''); } catch { /* not allowed here */ } }

/* ------------------------------------------------------------------ devices */
const UI = 'button,a,input,select,textarea,[data-ui]';
/* a click that lands just beside a button still counts */
export function nearButton(x, y, max = 28) {
  let b = null, m = max; for (const q of document.querySelectorAll('button:not(:disabled),a[href],input')) { const r = q.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) continue; const nx = clamp(x, r.left + 1, r.right - 1), ny = clamp(y, r.top + 1, r.bottom - 1), d = Math.hypot(x - nx, y - ny); if (d >= m) continue; const t = document.elementFromPoint(nx, ny); if (!t || !(t === q || q.contains(t))) continue; m = d; b = q; } return b;
}
function hold(code) { if (held.has(code)) return false; held.add(code); order.push(code); if (order.length > 24) order.splice(0, 12); return true; }
const lift = (code) => { held.delete(code); };
function flash(i) { clicked.i = i; clicked.n++; clicked.count[i]++; clicked.t = performance.now(); hooks.onClicked(i, doing(i)); }
/* one click in link mode: left, middle or right (1, 2, 3 on a keyboard do the same). true = used. The same click twice within a blink is one click; the time comes from the event, so a slow picture never eats a real one */
const lastAt = [-1e9, -1e9, -1e9];
function linkClick(code, e) {
  const i = /^m[0-2]$/.test(code) ? +code[1] : /^kDigit[1-3]$/.test(code) && !e.target?.matches?.('input') ? +code[6] - 1 : -1; if (i < 0) return false; const n = e.timeStamp || performance.now(), plain = code === 'm0', ui = e.target?.closest?.(UI); if (n - lastAt[i] < 240) return true; lastAt[i] = n; flash(i);
  if (input.playing && !input.locked && !wheel.on && !watching) { const q = switchAt(cur.x, cur.y); if (q >= 0) { switchClick(q); return true; } }
  if (!input.playing || (cur.ui && !input.locked && !wheel.on)) { /* menus: every click presses the button under or beside the cursor */ if (plain && ui) return false; const b = nearButton(cur.x, cur.y, ctl.magnet ? 28 : 1); if (b) { b.focus?.({ preventScroll: true }); b.click(); return true; } return false; }
  if (needLock() && !input.locked) { lock(); return true; } if (watching) return true; if (wheel.on) { pickWheel(); return true; } act(doing(i)); return true;
}
function handsDown(code) {
  if (!input.playing) return false; const k = ctl.keys; if (!hold(code)) return true;
  if (code === 'm0') { hold('#fire'); edge.add('fire'); return true; } if (code === 'm2') { scopeTo(ctl.holdScope ? true : !input.scoped); return true; }
  for (const a in k) if (k[a] === code) { if (a === 'crouch') { if (!ctl.holdCrouch) input.ducked = !input.ducked; } else if (a === 'score') { input.score = true; hooks.onScore(true); } else if (!['fwd', 'back', 'left', 'right', 'sprint'].includes(a)) edge.add(a); return true; }
  if (code === 'kKeyQ' || code === 'm4') { edge.add('grapple'); return true; } if (code === 'm3') { edge.add('dash'); return true; } return code === 'kControlLeft';
}
function handsUp(code) { lift(code); if (code === 'm0') lift('#fire'); if (code === 'm2' && ctl.holdScope && input.mode === 'hands' && input.scoped) scopeTo(false); if (code === ctl.keys.score && input.mode === 'hands') { input.score = false; hooks.onScore(false); } }

export function initInput(cv, h = {}) {
  canvas = cv; Object.assign(hooks, h); cur.x = cur.fx = innerWidth / 2; cur.y = cur.fy = innerHeight / 2; const fromTouch = () => performance.now() - lastTouch < 900;
  /* ---- mouse. mousedown, not pointerdown: that one stays silent for a second button pressed at the same time */
  addEventListener('mousemove', (e) => { if (fromTouch()) return; cur.x = e.clientX; cur.y = e.clientY; cur.inside = true; let dx = e.movementX || 0, dy = e.movementY || 0; if (Math.abs(dx) > 600 || Math.abs(dy) > 600) return; /* known browser glitch: one giant jump */ if (input.playing && (input.locked || (input.mode === 'link' && ctl.look === 'cursor'))) { moved[0] += dx; moved[1] += dy; } cur.ui = input.locked && !input.soft ? null : e.target?.closest?.(UI) || null; });
  document.addEventListener('mouseleave', () => { cur.inside = false; }); document.addEventListener('mouseenter', () => { cur.inside = true; });
  addEventListener('mousedown', (e) => {
    if (fromTouch()) return; const code = 'm' + e.button; if (e.button) e.preventDefault(); cur.x = e.clientX || cur.x; cur.y = e.clientY || cur.y; hooks.onAny(); harden();
    if (learn.on) { if (e.target.closest?.('[data-skip]')) return; e.preventDefault(); e.stopPropagation(); eat = performance.now(); const f = learn.on; return void f(code); }
    if (input.mode === 'link') { if (linkClick(code, e)) { e.preventDefault(); if (code === 'm0') eat = performance.now(); } return; }
    if (input.mode !== 'hands') return; if (input.playing && needLock() && !input.locked && !e.target.closest?.(UI)) return void lock(); if (handsDown(code)) e.preventDefault();
  }, true);
  /* a click that already did its work must not press something a second time */
  let eat = -1e9; addEventListener('click', (e) => { if (e.isTrusted && performance.now() - eat < 350 && e.detail) { eat = -1e9; e.preventDefault(); e.stopPropagation(); } }, true);
  addEventListener('mouseup', (e) => { if (e.button) e.preventDefault(); handsUp('m' + e.button); }, true);
  for (const n of ['auxclick', 'contextmenu', 'dragstart']) addEventListener(n, (e) => e.preventDefault(), true);
  /* back and forward navigate on mouseup, which is stopped above. Never cancel pointerdown: that would swallow the mousedown of these buttons */
  addEventListener('popstate', () => { if (input.playing || online) { guarded = false; guardHistory(); } });
  addEventListener('beforeunload', (e) => { if (online && input.playing) { e.preventDefault(); e.returnValue = ''; } });
  addEventListener('wheel', (e) => { if (!input.playing) return; e.preventDefault(); const n = performance.now(); if (Math.abs(e.deltaY) < 4 || n - wheelT < 160) return; wheelT = n; edge.add(input.scoped ? 'zoom' : e.deltaY > 0 ? 'swap' : 'prev'); }, { passive: false }); let wheelT = 0;
  /* ---- keys */
  addEventListener('keydown', (e) => {
    const c = 'k' + e.code, field = e.target.matches?.('input,textarea,select'); if (learn.on && e.code !== 'Escape') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) { const f = learn.on; f(c); } return; } if (field) return;
    if (input.playing && !e.metaKey && !(e.code.startsWith('F') && e.code.length > 1)) e.preventDefault(); if (e.repeat) return;
    if (e.code === 'Escape') { if (wheel.on) return closeWheel(); if (input.playing) hooks.onPause('menu'); return; } hooks.onAny();
    if (input.mode === 'link') { if (linkClick(c, e)) e.preventDefault(); } else if (input.mode === 'hands') { if (input.playing && !input.locked) { lock(); } if (handsDown(c)) e.preventDefault(); }
  }, true);
  addEventListener('keyup', (e) => { handsUp('k' + e.code); if (e.key === 'Meta') held.clear(); }, true);
  /* ---- losing the window: nothing stays pressed */
  addEventListener('blur', () => { held.clear(); if (input.mode === 'hands') { input.scoped = false; } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { held.clear(); if (input.playing) hooks.onPause('hidden'); } });
  document.addEventListener('pointerlockchange', () => { const on = document.pointerLockElement === canvas; if (on && !wantLock) return void document.exitPointerLock(); input.locked = on; input.soft = false; if (!on) held.clear(); hooks.onLock(on); if (!on && wantLock && input.playing) hooks.onPause('lock'); });
  bindTouch(fromTouch); requestAnimationFrame(uiLoop);
}
/* ---- touch: left thumb moves, right thumb looks, buttons carry data-act. A thumb on FIRE can still turn the view */
const fingers = new Map();
function bindTouch() {
  addEventListener('pointerdown', feel, true); addEventListener('pointermove', feel, true);
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return; lastTouch = performance.now(); if (input.mode !== 'touch' || !input.playing) return; const b = e.target.closest?.('[data-act]'); if (!b && e.target.closest?.(UI)) return; e.preventDefault();
    const a = b?.dataset.act; if (b) { b.classList.add('down'); touchAct(a, true); } else if (wheel.on) return closeWheel(); else if (e.clientX < innerWidth * .42 && stick.id === null) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0; return; }
    fingers.set(e.pointerId, { a, b, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() });
  }, { passive: false });
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch') return; lastTouch = performance.now(); if (e.pointerId === stick.id) { const r = 54; let x = (e.clientX - stick.ox) / r, y = (stick.oy - e.clientY) / r; const l = Math.hypot(x, y); if (l > 1) { /* the stick follows a thumb that wandered off */ stick.ox += (x - x / l) * r; stick.oy -= (y - y / l) * r; x /= l; y /= l; } const d = Math.min(1, l), g = d < .14 ? 0 : (d - .14) / .86 / (l > 1 ? 1 : d); stick.x = x * g; stick.y = y * g; return; }
    const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; if (!f.a || f.a === 'fire') { moved[0] += dx; moved[1] += dy; }
  });
  const up = (e) => { if (e.pointerType !== 'touch') return; lastTouch = performance.now(); if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; return; } const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (f.b) { f.b.classList.remove('down'); touchAct(f.a, false); } else if (e.type === 'pointerup' && input.kind === 'link' && performance.now() - f.t < 260 && Math.hypot(f.x - f.x0, f.y - f.y0) < 12) askMove(f.x / innerWidth * 2 - 1, 1 - f.y / innerHeight * 2); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up); for (const n of ['gesturestart', 'touchmove']) document.addEventListener(n, (e) => { if (input.playing) e.preventDefault(); }, { passive: false });
}
function touchAct(a, down) { if (a === 'fire' || a === 'grapple') { if (down) hold('#' + a); else lift('#' + a); } if (!down) return; if (/^w[0-5]$/.test(a)) return pickWheel(+a[1]); if (a === 'trick' && wheel.on) return closeWheel(); act(a); }

/* ---- resting on a button presses it (optional), and the button that a near miss would press is marked */
let dwellEl = null, dwellT = 0, nearEl = null, uiLast = 0;
function uiLoop(n) {
  requestAnimationFrame(uiLoop); const dt = Math.min(.05, (n - uiLast) / 1000 || 0); uiLast = n; const active = input.mode === 'link' && !learn.on && cur.inside && !(input.playing && (input.locked || wheel.on)); const b = active ? nearButton(cur.x, cur.y, ctl.magnet ? 28 : 1) : null;
  if (b !== nearEl) { nearEl?.classList.remove('near'); nearEl = b; nearEl?.classList.add('near'); } const d = ctl.dwell && b && !b.matches('input') ? b : null; if (d !== dwellEl) { dwellEl?.style.removeProperty('--dw'); dwellEl = d; dwellT = 0; } if (!d || dwellT < 0) return;
  dwellT += dt; d.style.setProperty('--dw', Math.min(1, dwellT / ctl.dwellT)); if (dwellT >= ctl.dwellT) { dwellT = -1; d.style.removeProperty('--dw'); d.click(); }
}
