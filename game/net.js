/* DMR: Last Man Rolln — online rooms: the socket to the room server and the list of who is in the room.
   The room server only relays; the game itself (game.js) decides what the messages mean. */
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
export const SERVER = LOCAL ? `ws://${location.hostname}:8787` : 'wss://dmr-rooms.dmr-rooms.workers.dev';
export const MAX_PLAYERS = 10;
export const openRooms = async () => { try { const r = await fetch(SERVER.replace(/^ws/, 'http') + '/rooms', { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
export const NET = { on: false, id: 0, hostId: 0, code: '', phase: 'lobby', inMatch: false, seed: 1, fill: true, play: 'ffa', players: new Map(), ws: null, cb: {}, get host() { return this.on && this.id === this.hostId; } };

const BAD = ['fuck', 'shit', 'nigg', 'fag', 'cunt', 'bitch', 'rape', 'hitler', 'nazi', 'kike', 'retard', 'whore', 'slut', 'dick', 'cock', 'pussy'];
const NA = ['Neon', 'Turbo', 'Rocket', 'Diamond', 'Moon', 'Laser', 'Chrome', 'Hyper', 'Lucky', 'Shadow', 'Golden', 'Atomic', 'Cosmic', 'Savage', 'Silent', 'Wild'];
const NB = ['Roller', 'Wheels', 'Rider', 'Ape', 'Whale', 'Degen', 'Chad', 'Sniper', 'Pilot', 'Hodler', 'Blaster', 'Drifter', 'Ghost', 'Bull', 'Maxi', 'Legend'];
export const randomName = () => NA[Math.floor(Math.random() * NA.length)] + NB[Math.floor(Math.random() * NB.length)] + Math.floor(10 + Math.random() * 90);
export function cleanName(s) { const n = String(s || '').replace(/[^A-Za-z0-9_ .\-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16), l = n.toLowerCase().replace(/[^a-z]/g, ''); return n && !BAD.some((b) => l.includes(b)) ? n : ''; }
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
export const newCode = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)]; return s; };
/* small seeded generator: every player builds the same match from the seed the host sends */
export const seeded = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const call = (k, ...a) => { const f = NET.cb[k]; if (f) try { f(...a); } catch (e) { console.error('net', k, e); } };
export const send = (o) => { const w = NET.ws; if (w && w.readyState === 1) w.send(JSON.stringify(o)); };
export function leave() { const w = NET.ws; NET.ws = null; if (w) try { w.close(); } catch (e) { /* already closed */ } const was = NET.on || NET.inMatch; NET.on = false; NET.inMatch = false; NET.id = 0; NET.hostId = 0; NET.code = ''; NET.phase = 'lobby'; NET.players.clear(); if (was) call('closed', ''); }
export function join(code, name, mode, skin = 0, chair = 'zach') {
  leave(); let refused = '';
  const ws = new WebSocket(`${SERVER}/room/${code}`); NET.ws = ws; NET.code = code; call('status', 'connecting');
  ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', name, mode, skin, chair }));
  ws.onmessage = (e) => {
    if (NET.ws !== ws) return; let m; try { m = JSON.parse(e.data); } catch (err) { return; }
    switch (m.t) {
      case 's': call('state', m); break;
      case 'welcome': NET.on = true; NET.id = m.id; NET.hostId = m.host; NET.phase = m.phase; NET.players.clear(); for (const p of m.players) NET.players.set(p.id, p); if (document.hidden) send({ t: 'afk', v: true }); call('welcome', m); call('room'); break;
      case 'join': NET.players.set(m.id, { id: m.id, name: m.name, mode: m.mode, skin: m.skin | 0, chair: m.chair === 'billy' ? 'billy' : 'zach', in: m.in }); call('room'); break;
      case 'leave': NET.players.delete(m.id); call('left', m.id); call('room'); break;
      case 'out': call('out', m.id); break;
      case 'host': NET.hostId = m.id; call('room'); break;
      case 'start': NET.phase = 'match'; NET.seed = m.seed; NET.fill = m.fill; NET.play = ['duel', 'team'].includes(m.play) ? m.play : 'ffa'; NET.players.clear(); for (const p of m.players) NET.players.set(p.id, p); NET.inMatch = true; call('start', m); call('room'); break;
      case 'end': NET.phase = 'lobby'; NET.inMatch = false; for (const p of NET.players.values()) p.in = false; call('end'); call('room'); break;
      case 'full': case 'busy': refused = m.t; break;
    }
  };
  ws.onclose = () => { if (NET.ws !== ws) return; NET.ws = null; const was = NET.on; NET.on = false; NET.inMatch = false; NET.players.clear(); NET.id = 0; NET.hostId = 0; call('closed', refused || (was ? 'lost' : 'failed')); };
}
addEventListener('visibilitychange', () => { if (NET.on) send({ t: 'afk', v: document.hidden }); });
