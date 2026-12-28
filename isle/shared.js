/* Rolln Island — the map as data. Imported by the page AND by the room server, so both agree on it.
   Units are metres. x = east, z = south (towards the camera), sea level = 0. */
export const HALF_X = 120, Z0 = -95, Z1 = 105, GROUND = 0.7, MAX_PLAYERS = 60;
export const POND = { x: -56, z: -5, r: 6.5 };
export const POOL = { x: -28, z: 10, w: 20, d: 11 };
export const PLAZA = { x: 0, z: 4, r: 9 };
export const FLOOR = { x: 30, z: 15, w: 13, d: 10 };
export const BAR = { x: 9, z: 24 };
export const FIRE = { x: 44, z: 25 };
export const ISLET = { x: 67, z: 58, r: 14 };
export const COURT = { x: -53, z: 21, w: 15, d: 8 };
export const BALL0 = { x: -53, z: 19 };
export const DOCK = { x: 98, z: -4 };
/* the tournament deck in the bay */
export const CUP = { x: -68, z: 62 };
export const DECKS = [ /* wooden walkways above the water: x0, z0, x1, z1 */
  [-35.6, 34, -32.4, 66], [-43, 62, -25, 66], [80, -5.6, 113, -2.4], [-67, 27, -63.4, 54], [-85, 50, -51, 74],
];
export const BRIDGE = { x0: 50, z0: 34, x1: 61, z1: 50, w: 2.2 };

export const inland = (x, z) => { /* metres from the shoreline, positive on land */
  const e = Math.hypot(x / 88, (z + 6) / 50), wob = 2.4 * Math.sin(x * 0.071 + 1.3) + 1.7 * Math.sin(z * 0.12 + x * 0.045) + 1.1 * Math.sin(x * 0.19 - z * 0.07);
  const a = (1 - e) * 50 + wob, b = ISLET.r - Math.hypot(x - ISLET.x, z - ISLET.z) + 1.2 * Math.sin(Math.atan2(z - ISLET.z, x - ISLET.x) * 3 + 1);
  return Math.max(a, b);
};
export const height = (x, z) => {
  const d = inland(x, z); let h = d > 0 ? GROUND * (1 - Math.exp(-d * 0.13)) : Math.max(-4, d * 0.13 - d * d * 0.004);
  const p = Math.hypot(x - POND.x, z - POND.z) - POND.r - Math.sin(Math.atan2(z - POND.z, x - POND.x) * 3) * 0.8; if (p < 2) h = Math.min(h, -0.35 + (p + 2) * 0.27);
  return h;
};
export const onDeck = (x, z, m = 0) => DECKS.some((d) => x > d[0] - m && x < d[2] + m && z > d[1] - m && z < d[3] + m);
export const onBridge = (x, z, m = 0) => { const B = BRIDGE, dx = B.x1 - B.x0, dz = B.z1 - B.z0, L = Math.hypot(dx, dz), t = ((x - B.x0) * dx + (z - B.z0) * dz) / L, s = ((x - B.x0) * dz - (z - B.z0) * dx) / L; return t > -m && t < L + m && Math.abs(s) < B.w / 2 + m ? t / L : -1; };
export const inPool = (x, z, m = 0) => Math.abs(x - POOL.x) < POOL.w / 2 + m && Math.abs(z - POOL.z) < POOL.d / 2 + m;
/* where feet (or wheels) are */
export const floorY = (x, z) => { if (onDeck(x, z)) return 0.85; const b = onBridge(x, z); if (b >= 0) return 0.75 + Math.sin(Math.min(1, Math.max(0, b)) * Math.PI) * 0.9; if (inPool(x, z)) return -0.25; if (Math.abs(x - FLOOR.x) < FLOOR.w / 2 && Math.abs(z - FLOOR.z) < FLOOR.d / 2) return GROUND + 0.12; return height(x, z); };

/* ---- things to do. kind, x, z = where the player stands or sits, f = facing (radians, 0 = south) ---- */
const P = Math.PI, S = [];
const add = (kind, x, z, f = 0, o = {}) => S.push({ id: S.length, kind, x, z, f, ...o });
for (const [x, z, f] of [[-32.7, 44, P / 2], [-32.7, 49, P / 2], [-32.7, 54, P / 2], [-35.3, 46.5, -P / 2], [-35.3, 51.5, -P / 2], [-35.3, 56.5, -P / 2], [-41, 65.6, 0], [-37.5, 65.6, 0], [-34, 65.6, 0], [-30.5, 65.6, 0], [-27, 65.6, 0], [-42.6, 64, -P / 2]]) add('fish', x, z, f);
for (const [x, z] of [[-24, 31.5], [-15, 33], [17, 34.5], [25, 34]]) { add('lounge', x - 1.35, z, 0); add('lounge', x + 1.35, z, 0); }
for (const x of [-36, -32, -28, -24, -20]) add('lounge', x, 1.7, 0);
for (const x of [-36, -31, -25, -20]) add('lounge', x, 19.3, P);
for (let i = 0; i < 7; i++) { const a = -0.95 + i * 0.32 - 0.02; add('bar', BAR.x + Math.sin(a) * 4.15, BAR.z + Math.cos(a) * 4.15, a + P); }
for (let i = 0; i < 8; i++) add('sand', -9 + i * 3.1, 38.4 + (i % 2) * 1.6 - Math.abs(i - 3.5) * 0.15, P);
for (let i = 0; i < 8; i++) { const a = i / 8 * P * 2 + 0.2; add('fire', FIRE.x + Math.sin(a) * 3.1, FIRE.z + Math.cos(a) * 3.1, a + P); }
add('dj', 27.4, 9.4, P); add('works', 32.6, 9.4, P);
add('pigs', 63.4, 56, 0.8); add('boat', 102, -3, 0); add('boat', 106, -3, 0); add('boat', 110, -3, 0);
add('ticker', 0.5, -1.5, P); add('hammock', -45, 31.6, P / 2 + 0.35); add('hammock', 34, 30.8, P / 2 - 0.2);
add('cup', CUP.x - 1.5, CUP.z + 1, P + 0.62); /* new ones go last: castles and seats are remembered by number */
export const SPOTS = S;
export const SEATED = new Set(['lounge', 'bar', 'fire', 'hammock', 'fish']);
export const CHESTS = [[-70, 6], [-62, 26], [-44, 28], [-6, 29], [30, 29], [52, 20], [66, 6], [72, -16], [58, -34], [36, -44], [10, -50], [-14, -50], [-40, -38], [-62, -24], [74, 62], [60, 63], [-10, 14], [18, -8], [-68, -14], [48, 8]];

export const DRINKS = [
  { id: 'switcha', name: 'Switcha', txt: 'Bahamian lemonade. Speed boost.', c: '#ffe45c', fx: 'fast' },
  { id: 'skyjuice', name: 'Sky Juice', txt: 'Coconut water. You float a little.', c: '#dff6ff', fx: 'float' },
  { id: 'goombay', name: 'Goombay Smash', txt: 'Pineapple and orange. Rainbow trail.', c: '#ffa53c', fx: 'trail' },
  { id: 'mama', name: 'Bahama Mama', txt: 'Cherry and coconut. Bigger for a while.', c: '#ff4d6d', fx: 'big' },
  { id: 'blue', name: 'Blue Hole', txt: 'Blue raspberry. You glow in the dark.', c: '#28c8ff', fx: 'glow' },
];
export const FISH = [ /* w = chance weight, kg range, shells */
  { id: 'boot', name: 'Old Flip-Flop', w: 9, kg: [0.2, 0.4], s: 1, c: '#c96f3b' },
  { id: 'snapper', name: 'Yellowtail Snapper', w: 26, kg: [0.6, 2.4], s: 3, c: '#ffd447' },
  { id: 'bonefish', name: 'Bonefish', w: 20, kg: [1, 5], s: 4, c: '#c9d9e2' },
  { id: 'grouper', name: 'Nassau Grouper', w: 15, kg: [3, 11], s: 6, c: '#b0704a' },
  { id: 'lobster', name: 'Spiny Lobster', w: 11, kg: [0.8, 4], s: 8, c: '#ff6a3d' },
  { id: 'mahi', name: 'Mahi-Mahi', w: 9, kg: [6, 18], s: 10, c: '#3fe07c' },
  { id: 'barracuda', name: 'Barracuda', w: 6, kg: [5, 22], s: 12, c: '#9fb4c8' },
  { id: 'marlin', name: 'Blue Marlin', w: 3, kg: [70, 320], s: 30, c: '#3b6cff' },
  { id: 'gold', name: 'Golden Marlin', w: 0.7, kg: [180, 420], s: 100, c: '#ffc21a', rare: 1 },
];
export const TRACKS = ['Steelpan Sunset', 'Junkanoo Rush', 'Midnight Tide'];
export const PHRASES = ['Hello!', 'Welcome to the island!', 'Let\'s go fishing', 'Meet me at the bar', 'Dance floor!', 'Build a castle with me', 'Love this place', 'Thank you!', 'See you later'];
export const CASTLE_STEPS = 6, CASTLE_LIFE = 600000, DAY_MS = 720000;

/* ---- looks. Every value is an index or a colour from these lists, so the server can check them ---- */
export const LOOKS = {
  who: ['My own', 'Billy'], /* Billy is a finished character in a power chair; the own look is kept for later */
  sex: ['Boy', 'Girl'],
  skin: ['#ffdcc2', '#f3bf98', '#d99a6c', '#b0713f', '#80492a', '#54301d'],
  hairC: ['#2a1c14', '#5b3a22', '#9a6234', '#e0b45c', '#c4482b', '#8d8f98', '#f2f2f2', '#ff5fb0', '#3bbdf5'],
  color: ['#ffffff', '#20242e', '#6f7a88', '#1f6fe0', '#22b8e6', '#17b890', '#7bcf3a', '#ffd23f', '#ff8c2b', '#f2433f', '#ff6fae', '#8c55e8', '#7a4a2b', '#e9d8b4'],
  hair: ['None', 'Short', 'Curly', 'Long', 'Bun', 'Mohawk'],
  beard: ['None', 'Stubble', 'Full', 'Moustache'],
  hat: ['None', 'Cap', 'Cap backwards', 'Straw hat', 'Bucket hat', 'Santa hat', 'Flower crown', 'Captain'],
  eyes: ['None', 'Sunglasses', 'Aviator', 'Round', 'Star', 'Ski goggles'],
  top: ['T-shirt', 'Hawaiian shirt', 'Tank top', 'Hoodie', 'Open shirt', 'Swim top', 'No shirt', '$DMR shirt'],
  legs: ['Shorts', 'Long trousers', 'Swim shorts', 'Skirt'],
  feet: ['Barefoot', 'Flip-flops', 'Sneakers'],
};
export const LOOK_KEYS = { who: 'who', sex: 'sex', skin: 'skin', hairC: 'hairC', hair: 'hair', beard: 'beard', hat: 'hat', hatC: 'color', eyes: 'eyes', eyesC: 'color', top: 'top', topC: 'color', legs: 'legs', legsC: 'color', feet: 'feet', feetC: 'color' };
export const ZACH_LOOK = { sex: 0, skin: 1, hairC: 1, hair: 1, beard: 2, hat: 1, hatC: 2, eyes: 1, eyesC: 1, top: 7, topC: 3, legs: 0, legsC: 1, feet: 2, feetC: 1 };
export const BILLY_LOOK = { who: 1, sex: 0, skin: 0, hairC: 1, hair: 1, beard: 2, hat: 0, hatC: 0, eyes: 0, eyesC: 0, top: 0, topC: 0, legs: 1, legsC: 1, feet: 2, feetC: 1 };
export const cleanLook = (l, base) => { const o = {}; for (const k in LOOK_KEYS) { const n = LOOKS[LOOK_KEYS[k]].length, v = l && Number.isInteger(l[k]) ? l[k] : base ? base[k] : 0; o[k] = v >= 0 && v < n ? v : 0; } if (o.sex && o.top === 6) o.top = 5; return o; };
export const randomLook = () => { const o = {}; for (const k in LOOK_KEYS) o[k] = Math.floor(Math.random() * LOOKS[LOOK_KEYS[k]].length); o.who = 0; if (Math.random() < 0.6) o.beard = 0; if (o.top === 6) o.top = 1; if (o.sex) { o.beard = 0; if (o.hair < 2) o.hair = 3; } else { if (o.top === 5) o.top = 0; if (o.legs === 3) o.legs = 0; } return o; };
