/* Rolln Texas — everything drawn over the picture: maps, messages, bubbles, panels */
import * as THREE from 'three';
import { camera } from './gfx.js';
export const $ = (id) => document.getElementById(id), el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; };
export const btn = (c, s, fn) => { const b = el('button', c, s); b.type = 'button'; b.onclick = fn; return b; };
export const money = (n) => '$' + Math.round(n).toLocaleString('en-US'), show = (id, v) => { const e = $(id); if (e.hidden === v) e.hidden = !v; }, put = (id, s) => { const e = $(id); if (e.textContent !== String(s)) e.textContent = s; };

let tT = 0; export function toast(s, ms = 3200) { $('toast').textContent = s; $('toast').classList.add('on'); clearTimeout(tT); tT = setTimeout(() => $('toast').classList.remove('on'), ms); }
export function gain(s, c = '') { const e = el('div', 'gain ' + c, s), b = $('gains'); b.append(e); while (b.children.length > 5) b.firstChild.remove(); setTimeout(() => e.remove(), 1900); }
let bT = 0; export function banner(a, b = '', c = '', ms = 3600) { const e = $('banner'); e.className = 'banner ' + c; e.hidden = false; e.children[0].textContent = a; e.children[1].textContent = b; void e.offsetWidth; e.classList.add('on'); clearTimeout(bT); bT = setTimeout(() => { e.classList.remove('on'); e.hidden = true; }, ms); }

/* people talking: one line after the other */
const lines = []; let lt = 0; export const say = (who, text, sec) => lines.push([who, text, sec || 1.5 + text.length * .048]); export const hush = () => { lines.length = 0; lt = 0; show('sub', false); };
export function tickLines(dt) { if (lt > 0) { lt -= dt; if (lt > 0) return; lines.shift(); if (!lines.length) show('sub', false); } if (lines.length && lt <= 0) { const [w, t, s] = lines[0]; put('subW', w); put('subT', t); show('sub', true); lt = s; } }

/* bubbles over heads and labels over places */
const bubs = [], v3 = new THREE.Vector3(); export const project = (x, y, z) => { v3.set(x, y, z).project(camera); return v3.z > 1 ? null : [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight]; };
export function bubble(p, text) { if (bubs.length > 4 || !$('menu').hidden || !$('garage').hidden) return; const e = el('div', 'bub', text); $('tags').append(e); bubs.push({ p, e, t: 2.4 }); }
export const noBubs = () => { for (const b of bubs.splice(0)) b.e.remove(); };
export function tickBubs(dt) { for (let i = bubs.length - 1; i >= 0; i--) { const b = bubs[i]; b.t -= dt; const q = project(b.p.x, (b.p.y || 0) + 2.32, b.p.z); if (b.t <= 0 || !q) { b.e.remove(); bubs.splice(i, 1); continue; } b.e.style.transform = `translate(${q[0]}px,${q[1]}px) translate(-50%,-100%)`; } }

/* the maps live in map.js */
export * from './map.js';
