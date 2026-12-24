# Rolln Texas - building surfaces, computed from scratch: colour (x2 multiplier) and normal + roughness, stacked in two strips
# blender --background --python surf.py -- <outdir>
import bpy, sys, numpy as np
out = sys.argv[sys.argv.index('--') + 1]; S = 512; rs = np.random.RandomState(7)
Y, X = np.mgrid[0:S, 0:S] / S
def fbm(p, lo=1, hi=200, sx=1, sy=1, seed=None):
    r = np.random.RandomState(seed) if seed is not None else rs
    f = np.fft.fft2(r.randn(S, S)); k = np.fft.fftfreq(S) * S; ky, kx = np.meshgrid(k, k, indexing='ij'); q = np.hypot(kx * sx, ky * sy); q0 = np.hypot(kx, ky)
    a = np.where((q >= lo) & (q <= hi) & (q0 > 0), 1 / np.maximum(q, 1) ** p, 0); n = np.real(np.fft.ifft2(f * a)); return (n - n.mean()) / n.std()
def cells(n, jit=.9, seed=1, m=None):
    m = m or n; r = np.random.RandomState(seed); px = r.rand(m, n) * jit + (1 - jit) / 2; py = r.rand(m, n) * jit + (1 - jit) / 2; v = r.rand(m, n); gx, gy = X * n, Y * m; ix, iy = gx.astype(int), gy.astype(int); d1 = np.full((S, S), 9.); d2 = d1.copy(); idv = np.zeros((S, S))
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            jx, jy = (ix + a) % n, (iy + b) % m; d = np.hypot(ix + a + px[jy, jx] - gx, iy + b + py[jy, jx] - gy); c = d < d1; d2 = np.where(c, d1, np.minimum(d2, d)); idv = np.where(c, v[jy, jx], idv); d1 = np.where(c, d, d1)
    return d1, d2, idv
st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def blur(h, r): k = np.fft.fftfreq(S) * S; ky, kx = np.meshgrid(k, k, indexing='ij'); return np.real(np.fft.ifft2(np.fft.fft2(h) * np.exp(-2 * (np.pi * r / S) ** 2 * (kx * kx + ky * ky))))
def grid(nx, ny, off=.5):
    row = np.floor(Y * ny); u = X * nx + off * (row % 2); c = np.floor(u) % nx; return u % 1, (Y * ny) % 1, c, row
def edge(u, v, wu, wv, su, sv): return st(wu, wu + su, np.minimum(u, 1 - u)) * st(wv, wv + sv, np.minimum(v, 1 - v))
rnd = lambda c, r, s: (np.sin(c * 127.1 + r * 311.7 + s * 74.7) * 43758.5453) % 1
L = []
def add(h, a, rough, k):  # height (metres-ish), albedo multiplier rgb or grey, roughness
    ao = np.clip(1 + (h - blur(h, 5)) * k * .045, .45, 1.15); a = np.repeat(a[..., None], 3, 2) if a.ndim == 2 else a; a = a * ao[..., None]; a = a / a.mean()
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; n = np.stack([-gx, -gy, np.ones_like(h)], 2); n /= np.linalg.norm(n, axis=2, keepdims=True); L.append((np.clip(a * .5, 0, 1), np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip(rough, 0, 1)], 2)))
g3 = lambda r, g, b: np.stack([r, g, b], 2)
# 0 asphalt: stones in tar, wear, fine cracks, 3 m
d1, d2, v = cells(150, .95, 3); st1 = st(.55, .2, d1); e1, e2, w = cells(64, .95, 4); big = st(.45, .25, e1) * (w > .72); f = fbm(1.4, 1, 60); fine = fbm(.3, 40, 250); warp = fbm(2, 1, 12, seed=9) * .03; h = st1 * (.4 + v * .6) * .5 + big * .5 + fine * .12
c1, c2, _ = cells(4, .95, 21); crack = 0 * h; cr = np.abs(fbm(1.7, 1, 90, seed=31)); m = st(.2, 1.2, fbm(1.6, 1, 6, seed=5)); crack = st(.035, .0, cr) * m; h2 = h - crack * 1.4
add(h2, (.84 + st1 * v * .5 + big * w * .35 + f * .06 + fine * .06) * (1 - crack * .55), .86 - st1 * .1 + f * .03, 1.7)
# 1 pavement: slabs 1.5 m, brushed concrete, stains, chewing gum
u, vv, c, r = grid(2, 2, 0); e = edge(u, vv, .004, .004, .012, .012); f = fbm(1.5, 1, 90); br = fbm(.6, 3, 250, .12, 1.); p1, _, pv = cells(46, .9, 12); pit = st(.2, .08, p1) * (pv > .72); g1, _, gv = cells(18, .9, 13); gum = st(.13, .1, g1) * (gv > .86); h = e * 1.6 + fbm(.8, 6, 250) * .12 + br * .07 - pit * .5; hair = st(.03, 0, np.abs(fbm(1.8, 1, 70, seed=44))) * st(.5, 1.4, fbm(1.6, 1, 5, seed=45)); add(h - hair, (1 + (rnd(c, r, 1) - .5) * .14 + f * .06 + br * .03) * (.45 + .55 * e) * (1 - gum * .35) * (1 - pit * .3) * (1 - hair * .4), .82 + f * .04, 1.3)
# 2 brick, 1 m x 1 m: 4.5 bricks wide would not tile, so 4 x 12 courses
u, vv, c, r = grid(4, 12); ed = fbm(.9, 8, 200) * .012; e = edge(u + 0, vv, .022, .07, .02, .07); e = st(.25, .75, e + ed * 6); t = rnd(c, r, 2); t2 = rnd(c, r, 5); f = fbm(1.1, 2, 250); sp = fbm(.5, 20, 250); h = e * (1.5 + t * .4) + e * sp * .14 + (1 - e) * f * .1; k = .72 + t * .5; dark = (t2 > .86) * .42; mort = 1.42 + f * .08
base = k * (1 - dark) * (1 + sp * .06 + f * .05); add(h, g3(np.where(e > .5, base * 1.04, mort), np.where(e > .5, base * (.93 + t2 * .08), mort * 1.12), np.where(e > .5, base * (.9 + t2 * .1), mort * 1.18)), .84 + sp * .03 - e * .04, 2.1)
# 3 stucco, 2 m
f = fbm(1.5, 1, 50); s = fbm(1.0, 14, 200); tr = fbm(1.2, 4, 120, .45, 1); hair = st(.028, 0, np.abs(fbm(1.9, 1, 60, seed=51))) * st(.7, 1.5, fbm(1.6, 1, 5, seed=52)); h = s * .3 + tr * .22 - hair * .8; add(h, (1 + f * .045 + s * .025) * (1 - hair * .3), .88 + s * .02, 1.25)
# 4 cut stone, 2 m: 3 x 5 blocks
u, vv, c, r = grid(3, 5); e = edge(u, vv, .008, .016, .012, .025); t = rnd(c, r, 7); f = fbm(1.2, 2, 250); vein = fbm(1.4, 2, 120, .5, 1.5); p1, _, pv = cells(60, .95, 71); pit = st(.24, .1, p1) * (pv > .6); h = e * 1.6 + f * .14 - pit * .45; add(h, (.88 + t * .2 + f * .05 + vein * .035) * (.5 + .5 * e) * (1 - pit * .22), .76 + f * .04, 1.7)
# 5 boards, upright, 1.6 m: 8 boards
n = 8; q = X * n; c = np.floor(q); u = q % 1; t = rnd(c, 0, 3); e = st(.02, .06, np.minimum(u, 1 - u)); sh = (Y + t) % 1; ring = np.sin((u * 5 + fbm(1.6, 1, 60, 1, 5) * .55 + t * 9) * 6.28); gr = fbm(.7, 6, 250, .2, 5); kn1, _, kv = cells(5, .8, 81, 4); knot = st(.13, .03, kn1) * (kv > .6); h = e * 1.4 + gr * .16 + ring * .05 - knot * .3; add(h, (.82 + t * .4 + gr * .09 + ring * .05) * (.35 + .65 * e) * (1 - knot * .5), .72 + gr * .05, 1.6)
# 6 dry ground, 4 m
d1, d2, v = cells(26, .95, 91); s1, _, sv = cells(70, .95, 92); peb = st(.42, .18, d1) * (v > .68); peb2 = st(.42, .2, s1) * (sv > .5); f = fbm(1.5, 1, 120); s = fbm(.8, 10, 250); h = f * .3 + s * .2 + peb * 1.1 + peb2 * .5; col = 1 + f * .1 + s * .07 + peb * (v - .6) * .7 + peb2 * (sv - .6) * .5; add(h, g3(col * 1.02, col, col * .97), .93 - peb * .1, 1.5)
# 7 grass, 3 m: combed blades
acc = np.zeros((S, S)); hh = np.zeros((S, S)); rr = np.random.RandomState(5)
for i in range(9000):
    x, y, a, l, b = rr.rand() * S, rr.rand() * S, rr.rand() * 6.28, 8 + rr.rand() * 16, rr.rand(); k = np.arange(int(l)); cu = (rr.rand() - .5) * .08; xs = (x + np.cos(a + k * cu) * k).astype(int) % S; ys = (y + np.sin(a + k * cu) * k).astype(int) % S; z = b + k / l * .6; m = z > hh[ys, xs]; hh[ys[m], xs[m]] = z[m]; acc[ys[m], xs[m]] = (.55 + b * .5 + k[m] / l * .45)
f = fbm(1.5, 1, 40); acc = np.where(acc > 0, acc, .4); warm = np.clip(fbm(1.3, 1, 200, seed=61) * .12, -.25, .3); add(hh * 1.1, g3(acc * (1 + f * .08 + warm), acc * (1 + f * .05), acc * (.92 - warm * .5)), .92 + 0 * h, 1.3)
# 8 flat roof: gravel, 3 m
d1, d2, v = cells(52, .95, 95); s1, _, sv = cells(110, .95, 96); g = st(.55, .1, d1); g2 = st(.5, .2, s1); f = fbm(1.6, 1, 30); h = np.maximum(g * 1.2, g2 * .5); add(h, (.5 + g * (.35 + v * .5) + g2 * sv * .2) * (1 + f * .1), .9 + 0 * h, 1.5)
# 9 shingles, 2.4 m
u, vv, c, r = grid(9, 10, .5); t = rnd(c, r, 9); s = fbm(.4, 30, 250); e = st(.01, .05, np.minimum(u, 1 - u)); f = fbm(1.5, 1, 40); h = (1 - vv) * 1.3 * e + s * .14; add(h, (.74 + t * .5 + s * .1 + f * .05) * (.55 + .45 * e) * (.55 + .45 * st(0, .16, 1 - vv + .02)), .9 + 0 * h, 1.7)
for nm, j in (('col', 0), ('nrm', 1)):
    A = np.concatenate([l[j] for l in L], 0).astype(np.float32); H = A.shape[0]; im = bpy.data.images.new(nm, S, H, alpha=False); im.colorspace_settings.name = 'Non-Color'; px = np.ones((H, S, 4), np.float32); px[..., :3] = A[::-1]; im.pixels.foreach_set(px.ravel()); im.file_format = 'WEBP'; im.filepath_raw = f'{out}/{nm}.webp'; im.save(quality=86)
print('layers', len(L))
