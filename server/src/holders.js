/* How many $DMR a wallet holds. The coin account of a wallet has a fixed address that can be worked out without asking anybody,
   so a hundred wallets fit in one call and any public Solana node can answer it.
   Optional secret RPC_URL: a private node (for example a free Helius key), asked first. */
export const MINT = '63hc4n3M1wjJCie9Ri1t78971Ky51uH3MBkr1dYBpump';
const TOKEN22 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', ATA = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function un58(s) { const out = [0]; for (const ch of s) { let c = B58.indexOf(ch); if (c < 0) return null; for (let i = 0; i < out.length; i++) { c += out[i] * 58; out[i] = c & 255; c >>= 8; } while (c) { out.push(c & 255); c >>= 8; } } let z = 0; while (z < s.length && s[z] === '1') z++; while (out.length && out[out.length - 1] === 0) out.pop(); for (; z; z--) out.push(0); return new Uint8Array(out.reverse()); }
export function to58(b) { let n = 0n, s = ''; for (const v of b) n = n * 256n + BigInt(v); while (n) { s = B58[Number(n % 58n)] + s; n /= 58n; } for (const v of b) { if (v) break; s = '1' + s; } return s; }
/* is this a point on the ed25519 curve? Addresses made by a program are the ones that are not */
const Q = 2n ** 255n - 19n, mod = (a) => ((a % Q) + Q) % Q, pow = (b, e) => { let r = 1n; b = mod(b); while (e) { if (e & 1n) r = r * b % Q; b = b * b % Q; e >>= 1n; } return r; }, DD = mod(-121665n * pow(121666n, Q - 2n));
export const onCurve = (b) => { let y = 0n; for (let i = 31; i >= 0; i--) y = y * 256n + BigInt(i === 31 ? b[i] & 127 : b[i]); if (y >= Q) return false; const y2 = y * y % Q, x2 = mod((y2 - 1n) * pow(DD * y2 + 1n, Q - 2n)); return x2 === 0n || pow(x2, (Q - 1n) / 2n) === 1n; };
export async function ata(owner, mint = MINT) {
  const parts = [un58(owner), un58(TOKEN22), un58(mint)], tail = [un58(ATA), new TextEncoder().encode('ProgramDerivedAddress')];
  for (let bump = 255; bump >= 0; bump--) { const all = [...parts, new Uint8Array([bump]), ...tail], buf = new Uint8Array(all.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of all) { buf.set(p, o); o += p.length; } const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf)); if (!onCurve(h)) return to58(h); } return null;
}
/* the last two often refuse calls that come from Cloudflare, so they are only the reserve (see /cup/check) */
const NODES = ['https://solana.api.pocket.network', 'https://solana-mainnet.gateway.tatum.io', 'https://api.mainnet.solana.com', 'https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'];
async function ask(env, method, params) {
  for (const u of [...(env.RPC_URL ? [env.RPC_URL] : []), ...NODES, NODES[0]]) try { const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(6000) }), j = await r.json(); if (j && j.result) return j.result; } catch (e) { /* next node */ } return null;
}
/* can each node be reached from here? Asked about the $DMR trading pool, which always holds more than enough */
const POOL = '84ur2ZfNvubS6cw8WzRGFfiUQLioYw7c81NuR7ctfsh7';
export async function nodeCheck(env) {
  const at = await ata(POOL), one = async (u) => { try { const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getMultipleAccounts', params: [[at], { encoding: 'jsonParsed', commitment: 'confirmed' }] }), signal: AbortSignal.timeout(6000) }), j = await r.json(); return +j?.result?.value?.[0]?.data?.parsed?.info?.tokenAmount?.amount / 1e6 >= 1e6 ? 'ok' : 'failed ' + r.status; } catch (e) { return 'no answer'; } };
  return { private: env.RPC_URL ? await one(env.RPC_URL) : 'none', public: await Promise.all(NODES.map(one)) };
}
/* whole coins per wallet, or null when no node answered: "could not check" is never the same as "has none" */
export async function balances(env, wallets, need = 0) {
  const out = new Map(); for (let i = 0; i < wallets.length; i += 100) { const w = wallets.slice(i, i + 100), at = await Promise.all(w.map((q) => ata(q))), r = await ask(env, 'getMultipleAccounts', [at, { encoding: 'jsonParsed', commitment: 'confirmed' }]); if (!r || !Array.isArray(r.value)) { w.forEach((q) => out.set(q, null)); continue; } w.forEach((q, k) => { const d = r.value[k]?.data?.parsed?.info; out.set(q, d && d.mint === MINT && d.owner === q ? +d.tokenAmount.amount / 1e6 : 0); }); }
  /* rare: coins kept in a second account of the same wallet. Only looked up for wallets that seem to have too few */
  let n = 0; for (const [q, v] of out) if (v !== null && v < need && n++ < 25) { const r = await ask(env, 'getTokenAccountsByOwner', [q, { mint: MINT }, { encoding: 'jsonParsed', commitment: 'confirmed' }]); if (r && Array.isArray(r.value)) out.set(q, Math.max(v, r.value.reduce((a, t) => a + (+t.account?.data?.parsed?.info?.tokenAmount?.amount || 0) / 1e6, 0))); } return out;
}
