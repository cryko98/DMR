# Rolln Texas - every vehicle and prop, modelled in code.
# blender --background --python models.py -- <out.glb> [preview.png]
# Front of a vehicle is -Y here, which becomes +Z in three.js. Material names are read by texas/mat.js.
import bpy, bmesh, math, sys, random
from mathutils import Vector, Matrix
argv = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
COL = {'paint': (0.8, 0.8, 0.8), 'glass': (0.02, 0.03, 0.045), 'dark': (0.02, 0.02, 0.024), 'rubber': (0.012, 0.012, 0.014), 'chrome': (0.75, 0.77, 0.8), 'head': (1, 0.95, 0.8), 'tail': (0.8, 0.02, 0.02), 'amber': (1, 0.4, 0.02),
       'blue': (0.05, 0.15, 1), 'red': (1, 0.03, 0.03), 'white': (0.8, 0.8, 0.78), 'steel': (0.3, 0.32, 0.35), 'rust': (0.28, 0.09, 0.04), 'wood': (0.2, 0.1, 0.05), 'hide': (0.32, 0.13, 0.06), 'cream': (0.72, 0.62, 0.46), 'horn': (0.75, 0.68, 0.52),
       'green': (0.07, 0.2, 0.06), 'green2': (0.12, 0.27, 0.09), 'yellow': (0.9, 0.55, 0.02), 'neon': (1, 0.1, 0.55), 'neon2': (0.1, 0.85, 1), 'boot': (0.38, 0.12, 0.05), 'boot2': (0.75, 0.55, 0.3),
       # vehicles only; the colour of a glassX is not a colour but the cabin behind it: front seat (y+2)/5, rear seat (y+2)/5 (0 = none), belt line z/3
       'lens': (0.86, 0.9, 0.95), 'drl': (0.95, 0.97, 1), 'tred': (0.2, 0.006, 0.008), 'tled': (1, 0.03, 0.02), 'tin': (0.45, 0.02, 0.02), 'rev': (0.7, 0.7, 0.72), 'sig': (0.75, 0.22, 0.01), 'refl': (0.5, 0.01, 0.01), 'red2': (0.55, 0.02, 0.02), 'seal': (0.012, 0.012, 0.014), 'gap': (0.006, 0.006, 0.007), 'under': (0.008, 0.008, 0.009), 'liner': (0.03, 0.03, 0.033),
       'mirror': (0.6, 0.65, 0.7), 'plate': (0.5, 0.51, 0.52), 'ink': (0.03, 0.05, 0.16), 'stripe': (0.75, 0.75, 0.74), 'rim': (0.82, 0.83, 0.85), 'rimin': (0.1, 0.1, 0.11), 'rimlo': (0.25, 0.26, 0.28), 'disc': (0.42, 0.42, 0.43),
       'glassS': (0.37, 0.55, 0.325), 'glassM': (0.47, 0, 0.32), 'glassP': (0.34, 0.5, 0.405), 'glassU': (0.35, 0.55, 0.375), 'glassB': (0.01, 0.99, 0.61)}
MAT = {}
def mat(n):
    if n not in MAT:
        m = bpy.data.materials.new(n); m.diffuse_color = (*COL[n], 1); m.use_nodes = True
        b = m.node_tree.nodes.get('Principled BSDF'); b.inputs['Base Color'].default_value = (*COL[n], 1); b.inputs['Roughness'].default_value = 0.15 if n in ('paint', 'chrome', 'mirror', 'lens') or n[:5] == 'glass' else 0.6
        b.inputs['Metallic'].default_value = 0.9 if n == 'chrome' else 0
        if n in ('head', 'tail', 'drl', 'tled', 'neon', 'neon2', 'red', 'blue'): b.inputs['Emission Color'].default_value = (*COL[n], 1); b.inputs['Emission Strength'].default_value = 1.2
        MAT[n] = m
    return MAT[n]

class Part:
    """one object put together from many pieces"""
    def __init__(s, name): s.name = name; s.obs = []
    def mesh(s, bm, m, smooth=40):
        me = bpy.data.meshes.new(s.name); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(s.name, me); bpy.context.collection.objects.link(o)
        for q in ([m] if isinstance(m, str) else m): me.materials.append(mat(q))
        for p in me.polygons: p.use_smooth = bool(smooth)
        if smooth: me.set_sharp_from_angle(angle=math.radians(smooth))
        s.obs.append(o); return o
    def box(s, x, y, z, w, l, h, m, bev=0.02, rx=0, ry=0, rz=0, taper=1.0):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            k = taper if v.co.z > 0 else 1; v.co = Vector((v.co.x * w * k, v.co.y * l * k, v.co.z * h))
        b = min(bev, w * .45, l * .45, h * .45)
        if b > 0.004: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=2, profile=0.6, affect='EDGES')
        bm.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X')); return s.mesh(bm, m, 35)
    def cyl(s, x, y, z, r, h, m, axis='Z', n=20, r2=None, bev=0.0, rx=0, ry=0):
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
        if bev: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-5], offset=bev, segments=2, affect='EDGES')
        R = {'Z': Matrix(), 'X': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'Y': Matrix.Rotation(math.pi / 2, 4, 'X')}[axis]
        bm.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(ry, 4, 'Y') @ R); return s.mesh(bm, m, 40)
    def ball(s, x, y, z, r, m, sx=1, sy=1, sz=1, n=14):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=max(6, n * 2 // 3), radius=r); bm.transform(Matrix.Translation((x, y, z)) @ Matrix.Diagonal((sx, sy, sz, 1))); return s.mesh(bm, m, 80)
    def beam(s, a, b, r, m, n=8, r2=None):
        a, b = Vector(a), Vector(b); d = b - a; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
        bm.transform(Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()); return s.mesh(bm, m, 50)
    def tube(s, pts, rad, m, n=10):
        """a pipe through points; rad is one radius or one per point"""
        bm = bmesh.new(); pts = [Vector(p) for p in pts]; rings = []
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); q = t.to_track_quat('Z', 'Y'); r = rad[i] if isinstance(rad, (list, tuple)) else rad
            rings.append([bm.verts.new(p + q @ Vector((math.cos(k / n * math.tau) * r, math.sin(k / n * math.tau) * r, 0))) for k in range(n)])
        for a, b in zip(rings, rings[1:]):
            for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1]); return s.mesh(bm, m, 60)
    def join(s):
        bpy.ops.object.select_all(action='DESELECT')
        for o in s.obs: o.select_set(True)
        bpy.context.view_layer.objects.active = s.obs[0]
        if len(s.obs) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; o.name = s.name; o.data.name = s.name; return o

def lerp(a, b, t): return a + (b - a) * t
def loft(part, stations, ring, face_mat, mats, sm=38):
    bm = bmesh.new(); rows = [[bm.verts.new(p) for p in ring(y)] for y in stations]; n = len(rows[0])
    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        for k in range(n - 1):
            vs = [a[k], a[k + 1], b[k + 1], b[k]]; u = []
            for v in vs:
                if all((v.co - w.co).length > 1e-5 for w in u): u.append(v)
            if len(u) > 2: f = bm.faces.new(u); f.material_index = face_mat(i, k, (stations[i] + stations[i + 1]) / 2)
    for r in (rows[0], rows[-1]):
        try: f = bm.faces.new(r); f.material_index = 0
        except ValueError: pass
    return part.mesh(bm, mats, sm)

# ---------- vehicles ----------
# A body is a lofted shell with real wheel openings. Everything that sits on it (glass, lamps, grilles, shut lines, plates) is cast onto the shell from one side,
# so it follows the shape. The far version comes from the same numbers with fewer steps and only the parts that can be seen from 40 m.
from mathutils.bvhtree import BVHTree
def soft(pts, y):
    """smooth curve through (y, value) points that never overshoots"""
    if y <= pts[0][0]: return pts[0][1]
    if y >= pts[-1][0]: return pts[-1][1]
    n = len(pts); d = [(pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]) for i in range(n - 1)]; m = [d[0]] + [0 if d[i - 1] * d[i] <= 0 else 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]) for i in range(1, n - 1)] + [d[-1]]
    for i in range(n - 1):
        (a, va), (b, vb) = pts[i], pts[i + 1]
        if y <= b: h = b - a; t = (y - a) / h; return (1 + 2 * t) * (1 - t) ** 2 * va + t * (1 - t) ** 2 * h * m[i] + t * t * (3 - 2 * t) * vb + t * t * (t - 1) * h * m[i + 1]
def resample(pts, step):
    out = [pts[0]]
    for a, b in zip(pts, pts[1:]):
        n = max(1, math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / step - .01)); out += [(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)) for i in range(1, n + 1)]
    return out
VIEW = {'F': (lambda a, b: (a, -9, b), (0, 1, 0)), 'R': (lambda a, b: (-a, 9, b), (0, -1, 0)), 'T': (lambda a, b: (a, b, 9), (0, 0, -1)), 'S': (lambda a, b: (9, a, b), (-1, 0, 0)), 'Z': (lambda a, b: (-9, a, b), (1, 0, 0))}
class Skin:
    """draws on a shell"""
    def __init__(s, part, objs, lo=False):
        s.p, s.lo = part, lo; bm = bmesh.new()
        for o in objs: bm.from_mesh(o.data)
        bm.verts.index_update(); s.v = [v.co.copy() for v in bm.verts]; s.f = [[v.index for v in f.verts] for f in bm.faces]; bm.free(); s.t = BVHTree.FromPolygons(s.v, s.f)
    def hit(s, view, a, b, off):
        f, d = VIEW[view]; o, d = Vector(f(a, b)), Vector(d); q, n, _, _ = s.t.ray_cast(o, d)
        if q is None: q, n, _, _ = s.t.find_nearest(o + d * 8)
        if n.dot(d) > 0: n = -n
        n = (n - d * .35).normalized(); return q + n * off
    def grid(s, view, rows, off, m, bulge=0):
        """rows of (a, b) points, all of the same length"""
        # every piece lies on top of the ones drawn before it
        if off < .03: off = .0035 if not s.lo else .02
        bm = bmesh.new(); R, C = len(rows), len(rows[0]); d = Vector(VIEW[view][1])
        # a flat piece may dip into a round shell between its corners: lift it until it stays outside
        lift = [[0] * C for _ in range(R)]; pos = [[s.hit(view, *rows[j][i], off) for i in range(C)] for j in range(R)]
        for _ in range(2):
            add = [[0] * C for _ in range(R)]
            for j in range(R - 1):
                for i in range(C - 1):
                    cs = ((j, i, 0, 0), (j, i + 1, 1, 0), (j + 1, i, 0, 1), (j + 1, i + 1, 1, 1)); need = 0
                    for u, w in ((.5, .5), (.5, 0), (.5, 1), (0, .5), (1, .5), (.25, .5), (.75, .5), (.25, 0), (.75, 1), (.25, 1), (.75, 0)):
                        ch = Vector((0, 0, 0)); a = b = 0
                        for jj, ii, p_, q_ in cs: k = (u if p_ else 1 - u) * (w if q_ else 1 - w); ch += (pos[jj][ii] - d * lift[jj][ii]) * k; a += rows[jj][ii][0] * k; b += rows[jj][ii][1] * k
                        need = max(need, (s.hit(view, a, b, off) - ch).dot(-d) * (.9 if not s.lo else .7))
                    if need > .0006:
                        for jj, ii, _, _ in cs: add[jj][ii] = max(add[jj][ii], min(need, .06))
            for j in range(R):
                for i in range(C): lift[j][i] += add[j][i]
        v = [[bm.verts.new(pos[j][i] - d * lift[j][i] + (s.hit(view, *rows[j][i], 1) - s.hit(view, *rows[j][i], 0)) * (bulge * math.sin(math.pi * i / max(1, C - 1)) * math.sin(math.pi * j / max(1, R - 1)))) for i in range(C)] for j in range(R)]
        for j in range(R - 1):
            for i in range(C - 1):
                q = [v[j][i], v[j][i + 1], v[j + 1][i + 1], v[j + 1][i]]; f = bm.faces.new(q); f.normal_update()
                if f.normal.dot(d) > 0: f.normal_flip()
        k0 = len(s.v); bm.verts.index_update(); s.v += [q.co.copy() for q in bm.verts]; s.f += [[q.index + k0 for q in f.verts] for f in bm.faces]; s.t = BVHTree.FromPolygons(s.v, s.f)
        me = bpy.data.meshes.new('g'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('g', me); bpy.context.collection.objects.link(o); me.materials.append(mat(m))
        for p in me.polygons: p.use_smooth = True
        s.p.obs.append(o)
    def both(s, view, rows, off, m, bulge=0):
        s.grid(view, rows, off, m, bulge)
        if view == 'S': s.grid('Z', rows, off, m, bulge)
        else: s.grid(view, [[(-a, b) for a, b in r] for r in rows], off, m, bulge)
    def patch(s, view, top, bot, off, m, nu=1, nv=1, pair=True, bulge=0):
        """between two lines with the same number of points"""
        if s.lo: nu, nv = 1, 1
        def fine(l): return [(lerp(a[0], b[0], i / nu), lerp(a[1], b[1], i / nu)) for a, b in zip(l, l[1:]) for i in range(nu)] + [l[-1]]
        A, B = fine(top), fine(bot); (s.both if pair else s.grid)(view, [[(lerp(a[0], b[0], j / nv), lerp(a[1], b[1], j / nv)) for a, b in zip(A, B)] for j in range(nv + 1)], off, m, bulge)
    def quad(s, view, a0, a1, b0, b1, off, m, nu=1, nv=1, pair=True): s.patch(view, [(a0, b1), (a1, b1)], [(a0, b0), (a1, b0)], off, m, nu, nv, pair)
    def line(s, view, pts, w, off, m, step=.14, pair=True, loop=False, near=True):
        if s.lo and near: return
        if loop: pts = pts + [pts[0]]
        pts = resample(pts, 9 if s.lo else step); n = len(pts); L, R = [], []
        for i, (x, y) in enumerate(pts):
            a = pts[i - 1] if i else (pts[-2] if loop else pts[0]); b = pts[i + 1] if i < n - 1 else (pts[1] if loop else pts[-1]); d1 = Vector((x - a[0], y - a[1])); d2 = Vector((b[0] - x, b[1] - y)); d1 = d1.normalized() if d1.length > 1e-6 else d2.normalized(); d2 = d2.normalized() if d2.length > 1e-6 else d1
            t = (d1 + d2); t = t.normalized() if t.length > 1e-3 else d1; k = w / 2 / max(.5, t.dot(d1)); L.append((x - t.y * k, y + t.x * k)); R.append((x + t.y * k, y - t.x * k))
        (s.both if pair else s.grid)(view, [L, R], off, m)
    def disc(s, view, a, b, r, off, m, n=16, r0=0, pair=True, bulge=0):
        if s.lo and r0: return
        if s.lo: n = 5
        c = [(math.cos(i / n * math.tau), math.sin(i / n * math.tau)) for i in range(n + 1)]; (s.both if pair else s.grid)(view, [[(a + x * r, b + y * r) for x, y in c], [(a + x * max(r0, .002), b + y * max(r0, .002)) for x, y in c]], off, m)
    def plate(s, view, b, off=.012, txt=(1, 2, 0, 3, 1, 2), a=0):
        """a number plate: frame, white field, coloured head line, six dark strokes"""
        w, h = .305, .155
        if s.lo: s.quad(view, a - w / 2, a + w / 2, b - h / 2, b + h / 2, off, 'plate', pair=False); return
        s.quad(view, a - w / 2 - .016, a + w / 2 + .016, b - h / 2 - .016, b + h / 2 + .016, off, 'dark', 2, 1, False); s.quad(view, a - w / 2, a + w / 2, b - h / 2, b + h / 2, off + .003, 'plate', 2, 1, False); s.quad(view, a - .075, a + .075, b + .046, b + .064, off + .006, 'ink', 1, 1, False)
        for i, k in enumerate(txt):
            x = a - .112 + i * .038 + (.034 if i > 2 else 0); y0, y1 = b - .052, b + .03; q = lambda x0, x1, z0, z1: s.quad(view, x0, x1, z0, z1, off + .006, 'ink', 1, 1, False); q(x, x + .008, y0, y1)
            if k != 2: q(x + .008, x + .024, y1 - .009, y1)
            if k: q(x + .008, x + .024, (y0 + y1) / 2 - .004, (y0 + y1) / 2 + .005)
            if k != 1: q(x + .008, x + .024, y0, y0 + .009)
            if k in (0, 3): q(x + .018, x + .026, y0, y1)

def bx(p, x, y, z, w, l, h, m, bev=.012, rx=0, ry=0, rz=0, tw=1.0, tl=1.0):
    """a box with one small chamfer; the top may be narrower"""
    if p.name.endswith('_lo'): bev = 0
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: k, q = (tw, tl) if v.co.z > 0 else (1, 1); v.co = Vector((v.co.x * w * k, v.co.y * l * q, v.co.z * h))
    b = min(bev, w * .4, l * .4, h * .4)
    if b > .003: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=1, affect='EDGES')
    bm.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X')); return p.mesh(bm, m, 50)
def sheet(p, faces, m, toward, smooth=0):
    """loose faces that must look towards a point"""
    bm = bmesh.new(); t = Vector(toward)
    for f in faces:
        q = bm.faces.new([bm.verts.new(v) for v in f]); q.normal_update()
        if q.normal.dot(t - q.calc_center_median()) < 0: q.normal_flip()
    me = bpy.data.meshes.new('s'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('s', me); bpy.context.collection.objects.link(o); me.materials.append(mat(m)); p.obs.append(o)

FRAC = (.9, .6, .3, 0)
class Car:
    def __init__(s, name, L, W, wheels, wr, clear, top, side, plan, sweep, prof, lo=False, flare=.02, arch=.075, crown=.03, dome=None, hole=None, nose=.09, up=.1):
        s.p = Part(name + ('_lo' if lo else '')); s.L, s.W, s.h, s.lo, s.top, s.clear, s.wheels, s.wr = L, W, L / 2, lo, top, clear, wheels, wr; s.plan, s.R = plan, wr + arch; h = s.h; R = s.R; st = set()
        dz = max(0, wr - clear); edge = R
        n = 5 if lo else 26
        if lo: st |= {-h + nose, h - nose, 0}
        else: st |= {round(-h + nose + (L - 2 * nose) * i / n, 3) for i in range(n + 1)}
        for wy in wheels:
            m = 5 if lo else 14; st |= {round(wy + math.cos(i / m * math.pi) * (R - .001), 4) for i in range(m + 1)} | {round(wy - R - .001, 4), round(wy + R + .001, 4)}
            if not lo: st |= {round(wy - R - .05, 3), round(wy + R + .05, 3)}
        q = (.0, .75, 1) if lo else (.0, .4, .7, .9, 1); st |= {round(sg * (h - nose + nose * k), 4) for sg in (-1, 1) for k in q}; st = sorted(st); st = [a for i, a in enumerate(st) if i == 0 or a - st[i - 1] > (.0015 if any(abs(abs(a - w) - R) < .002 for w in wheels) else .012) or abs(a) == h]
        U = [u for u, _ in side]
        if lo: U = [U[0], U[len(U) // 2], U[-1]]
        fr = (.6, 0) if lo else FRAC
        def ins(y): k = max(0, (abs(y) - (h - nose)) / nose); return nose * (1 - math.sqrt(max(0, 1 - k * k)))
        def bot(y):
            b = clear + up * max(0, (abs(y) - h * .82) / (h * .18)) ** 2
            for wy in wheels:
                d = abs(y - wy)
                if d < R: b = max(b, wr + math.sqrt(max(0, R * R - d * d)))
            return b
        s.bot = bot; front, rear = wheels[0] - R - .02, wheels[1] + R + .02
        def warp(x, y, z):
            f = y < 0; a = abs(front) if f else rear; e = max(0, (abs(y) - a) / (h - a)); k = sweep[0 if f else 1] * min(1.1, abs(x) / (W / 2)) ** 2.2 + soft(prof[0 if f else 1], z); return (x, y + (1 if f else -1) * e * k, z)
        def wx(y, z):
            t = soft(top, y); u = (z - clear) / (t - clear); x = W / 2 * (1 - plan * (abs(y) / h) ** 3) * soft(side, u)
            for wy in wheels: d = math.hypot(y - wy, z - wr); x += flare * math.exp(-((max(d, R) - R) / .07) ** 2)
            return x
        s.wx = wx; rows = []
        for y in st:
            i = ins(y); t = soft(top, y) - i * .7; b = bot(y) + i * .5; half = []
            if not lo: x = wx(y, b) - i; half.append((x - .05, b + .012)); half.append((x, b)); b0 = b + .018
            else: half.append((wx(y, b) - i, b)); b0 = b + .02
            for j, u in enumerate(U[0 if not lo else 1:]): z = max(b0 + j * .004, lerp(clear, t, u)); half.append((wx(y, z) - i, z))
            xe = half[-1][0]
            for f in fr: x = xe * f; half.append((x, t + crown * (1 - f * f) * (1 - i / nose * .6) + (dome(x, y) if dome else 0)))
            rows.append([Vector(warp(x, y, z)) for x, z in half] + [Vector(warp(-x, y, z)) for x, z in reversed(half[:-1])])
        bm = bmesh.new(); V = [[bm.verts.new(c) for c in r] for r in rows]; n = len(rows[0]); nf = len(fr)
        def face(vs):
            u = []
            for v in vs:
                if all((v.co - w.co).length > 1e-5 for w in u): u.append(v)
            if len(u) > 2:
                try: bm.faces.new(u)
                except ValueError: pass
        for i in range(len(st) - 1):
            y = (st[i] + st[i + 1]) / 2
            for k in range(n - 1):
                x = abs((rows[i][k].x + rows[i][k + 1].x) / 2)
                if hole and hole[0] < y < hole[1] and k >= n // 2 - nf + 1 and k < n // 2 + nf - 1: continue
                face((V[i][k], V[i][k + 1], V[i + 1][k + 1], V[i + 1][k]))
        # the two end faces, as a grid, so that they bend with the nose
        for i in (0, -1):
            r = V[i]; ns = (n - 1) // 2 - nf + 1; cols = [1, *fr] + [-f for f in reversed(fr[:-1])] + [-1]; prev = None; first = 1 if not lo else 0; y = st[i]
            for j in range(first, ns):
                last = j == ns - 1
                if last: cur = r[ns - 1:n - ns + 1]
                else:
                    a, b_ = r[j], r[n - 1 - j]; x0 = a.co.x; z0 = a.co.z; cur = [a if c == 1 else b_ if c == -1 else bm.verts.new(warp(x0 * c, y, z0)) for c in cols]
                if prev: [face((prev[c], prev[c + 1], cur[c + 1], cur[c])) for c in range(len(cols) - 1)]
                prev = cur
        s.shell = s.p.mesh(bm, 'paint', 25); s.skin = Skin(s.p, [s.shell], lo); s.st = st
        # wheel wells and floor
        for wy in wheels:
            for sg in (-1, 1):
                xo, xi = W / 2 * .965, W / 2 - .34
                if lo: xi = W / 2 - .06; m = 6
                else: m = 9
                arc = [(wy + math.cos(math.pi * i / m) * R * 1.004, wr + math.sin(math.pi * i / m) * R * 1.004) for i in range(m + 1)]; arc = [(arc[0][0], clear)] + arc + [(arc[-1][0], clear)]
                if not lo: sheet(s.p, [[(sg * xo, *a), (sg * xo, *b), (sg * xi, *b), (sg * xi, *a)] for a, b in zip(arc, arc[1:])], 'under', (sg * W / 2 * .8, wy, wr))
                sheet(s.p, [[(sg * xi, wy, wr), (sg * xi, *a), (sg * xi, *b)] for a, b in zip(arc, arc[1:])], 'under', (sg * 9, wy, wr))
        if lo: s.p.obs.append(bx(s.p, 0, 0, clear + .03, W * .8, L * .86, .06, 'under', 0)) if False else bx(s.p, 0, 0, clear + .03, W * .8, L * .86, .06, 'under', 0)
        else: bx(s.p, 0, 0, clear + .02, W * .84, L * .9, .09, 'under', .01)
        if lo:
            o = s.p; tx = TRACK[name]
            for wy in wheels:
                for sg in (-1, 1):
                    x = sg * (tx + wr * .31); n = 9; c = [(wy + math.cos(i / n * math.tau) * wr, wr + math.sin(i / n * math.tau) * wr) for i in range(n)]; sheet(o, [[(x, *q) for q in c]], 'rubber', (sg * 9, wy, wr)); sheet(o, [[(x + sg * .012, wy + (q[0] - wy) * .66, wr + (q[1] - wr) * .66) for q in c]], 'rimlo', (sg * 9, wy, wr))
                    sheet(o, [[(x, *a), (x, *b), (x - sg * .2, *b), (x - sg * .2, *a)] for a, b in list(zip(c, c[1:] + c[:1]))[4:9]], 'rubber', (x, wy, wr - 5) if False else (x, wy, -9))
    def cabin(s, roof, bw, lean, bow=(.16, .12), gl='glass', q=(0, .35, .7, .86, .95, 1)):
        """the shell over the belt line; roof is absolute height"""
        y0, y1 = roof[0][0], roof[-1][0]; n = 7 if s.lo else 22; ym = (y0 + y1) / 2; hm = max(z for _, z in roof); st = [y0 + (y1 - y0) * i / n for i in range(n + 1)]; Q = (0, .86, 1) if s.lo else q; F = (.5, 0) if s.lo else (.66, .33, 0)
        s.roof, s.y0, s.y1 = roof, y0, y1
        def ring(y):
            z0 = soft(s.top, y) - .015; g = max(.004, soft(roof, y) - z0); k = g / (hm - z0); w = min(s.wx(y, z0 - .03), s.W / 2) * bw; half = []
            for f in Q: r = lean * f * k + (max(0, f - .8) / .2) ** 2 * .1; half.append((w * (1 - r), z0 + g * f - (.03 * k if f == 1 else 0)))
            xe, ze = half[-1]
            for f in F: half.append((xe * f, ze + .03 * k * (1 - f * f) + 0))
            c = []
            for x, z in half:
                e = (ym - y) / (ym - y0) if y < ym else (y - ym) / (y1 - ym); c.append((x, y + (bow[0] if y < ym else -bow[1]) * (x / w) ** 2 * e ** 1.5, z))
            return c + [(-x, yy, z) for x, yy, z in reversed(c[:-1])]
        s.cab = loft(s.p, st, ring, lambda i, k, y: 0, ['paint'], 40); s.gs = Skin(s.p, [s.cab], s.lo); s.gl = gl
    def screen(s, view, xb, zb, xt, zt, crown=.02, wip=True):
        g = s.gs; T_ = [(-xt, zt), (-xt * .5, zt + crown), (0, zt + crown * 1.3), (xt * .5, zt + crown), (xt, zt)]; B_ = [(-xb, zb), (-xb * .5, zb), (0, zb), (xb * .5, zb), (xb, zb)]
        if s.lo: T_, B_ = [T_[0], T_[2], T_[4]], [B_[0], B_[2], B_[4]]
        g.patch(view, T_, B_, .006, s.gl, 1, 3 if not s.lo else 1, False); g.line(view, T_ + B_[::-1], .035, .006, 'seal', .3, False, True)
        if view == 'F' and wip and not s.lo:
            for a in (-xb * .86, -xb * .02): g.line('F', [(a, zb + .015), (a + xb * .72, zb + .06)], .016, .02, 'dark', .2, False); g.line('F', [(a + xb * .02, zb - .005), (a + xb * .4, zb + .038)], .012, .025, 'dark', .2, False)
        if view == 'R' and not s.lo:
            for i in range(4): z = lerp(zb, zt, .25 + i * .17); x = lerp(xb, xt, .25 + i * .17) * .9; g.line('R', [(-x, z), (0, z + crown * .6), (x, z)], .005, .0085, 'dark', 9, False)
    def windows(s, yfb, yft, yrt, yrb, posts=(), inset=.085, rise=.035, trim='seal', n=9, quarter=None):
        """the side glass as one dark band with door posts, a rubber frame and a trim line"""
        g = s.gs; n = 4 if s.lo else n; top = [lerp(yft, yrt, i / n) for i in range(n + 1)]; bot = [lerp(yfb, yrb, i / n) for i in range(n + 1)]; T_ = [(y, soft(s.roof, y) - inset) for y in top]; B_ = [(y, soft(s.top, y) + rise) for y in bot]
        T_ = [(y, max(z, soft(s.top, y) + rise + .012)) for y, z in T_]; g.patch('S', T_, B_, .006, s.gl, 1, 1 if s.lo else 3)
        if s.lo: return [g.patch('S', [(a - .03, soft(s.roof, a) - inset), (a + .03, soft(s.roof, a) - inset)], [(b - .03, soft(s.top, b) + rise), (b + .03, soft(s.top, b) + rise)], .012, 'dark') for a, b in posts]
        loop = T_ + B_[::-1]; g.line('S', loop, .03, .008, 'seal', .5, loop=True); g.line('S', loop if trim != 'low' else B_, .011, .0115, 'chrome' if trim in ('chrome', 'low') else 'dark', .5, loop=trim != 'low')
        for a, b in posts: g.patch('S', [(a - .028, soft(s.roof, a) - inset), (a + .028, soft(s.roof, a) - inset)], [(b - .034, soft(s.top, b) + rise), (b + .034, soft(s.top, b) + rise)], .010, 'seal', 1, 3)
    def gap(s, view, pts, w=.011, step=.13, pair=True, loop=False): s.skin.line(view, pts, w, .0035, 'gap', step, pair, loop)
    def door(s, ya, yb, handle=.12, sill=.09, ta=0, tb=0, hm='paint'):
        """shut line of one door from the belt down, with its handle near the rear edge; ya or yb None = shared with the next door"""
        zs = s.clear + sill; t = lambda y: soft(s.top, y) - .03; arch = lambda y, z: any(math.hypot(y - w, z - s.wr) < s.R + .04 for w in s.wheels)
        def run(y, slant):
            P_ = [(y + slant * (1 - k), lerp(zs, t(y), k)) for k in [i / 9 for i in range(10)]]; out = []
            for a, z in P_:
                for w in s.wheels:
                    d = math.hypot(a - w, z - s.wr)
                    if d < s.R + .055: a = w + math.copysign(math.sqrt(max(0, (s.R + .055) ** 2 - (z - s.wr) ** 2)), a - w)
                out.append((a, z))
            return out
        A = run(ya, ta) if ya is not None else None; B = run(yb, tb)
        if A: s.gap('S', A)
        s.gap('S', B); lo_ = [((A[0] if A else (ta, zs))), B[0]]; s.gap('S', lo_, step=.3)
        y = yb - handle; z = t(y) - .105
        if s.lo: return
        s.skin.disc('S', y - .02, z, .034, .004, 'gap', 10)
        for sg in (-1, 1): x = sg * (s.skin.hit('S', y - .02, z, 0).x + .02); bx(s.p, x, y - .02, z + .004, .016, .19, .026, hm, .006)
    def mirror(s, y, m='paint', w=.2, h=.13, z=.1):
        x0 = s.wx(y, soft(s.top, y) - .06) * .93; zt = soft(s.top, y)
        for sg in (-1, 1):
            if s.lo: bx(s.p, sg * (x0 + .15), y, zt + z, w, .09, h, 'paint' if m == 'paint' else 'dark', 0); continue
            bx(s.p, sg * (x0 + .035), y + .01, zt + z * .45, .13, .05, .035, 'dark', .01, ry=-sg * .3); bx(s.p, sg * (x0 + .15), y, zt + z + .02, w, .11, h, m, .03, rz=sg * .16, tw=.92); bx(s.p, sg * (x0 + .152), y + .052, zt + z + .02, w * .70, .012, h * .66, 'mirror', 0, rz=sg * .16); bx(s.p, sg * (x0 + .16), y - .055, zt + z - .005, w * .7, .012, .012, 'sig', 0, rz=sg * .16)
    def pipe(s, x, z, r=.036, m='chrome', y=None):
        if s.lo: return
        for sg in (-1, 1): Y = (y or s.h) - .05; s.p.cyl(sg * x, Y, z, r, .16, m, 'Y', 12); s.p.cyl(sg * x, Y + .004, z, r * .78, .16, 'under', 'Y', 12)
    def done(s): return s.p.join()
TRACK = {'sedan': .79, 'muscle': .84, 'pickup': .87, 'suv': .86, 'bus': 1.02}

def sedan_(lo=False):
    c = Car('sedan', 4.75, 1.86, (-1.45, 1.42), .33, .2, [(-2.38, .70), (-2.1, .80), (-1.6, .885), (-1.0, .945), (0, .975), (1.3, 1.005), (2.0, 1.03), (2.38, 1.02)], [(0, .955), (.1, .98), (.2, .972), (.36, .975), (.56, .99), (.72, 1.0), (.765, .98), (.9, .96), (.98, .925)], .05, (.24, .17), ([(.2, .07), (.34, 0), (.5, .0), (.6, .03), (.72, .1)], [(.2, .08), (.42, 0), (.62, .015), (.8, .04), (.9, .0), (1.03, .01)]), lo, dome=lambda x, y: .012 * math.exp(-((abs(x) - .42) / .1) ** 2) * (1 if y < -1 else 0))
    k = c.skin; c.cabin([(-1.22, .94), (-.95, 1.09), (-.62, 1.265), (-.3, 1.395), (.05, 1.46), (.45, 1.475), (.9, 1.435), (1.4, 1.27), (1.98, 1.03)], .93, .2, gl='glassS')
    c.screen('F', .72, .985, .55, 1.385); c.screen('R', .62, 1.09, .52, 1.37); c.windows(-.72, -.22, 1.16, 1.42, ((.2, .2),), trim='chrome')
    # face: slim swept lamps, a thin upper slot between them, a wide open mouth
    k.patch('F', [(0, .675), (.42, .672)], [(0, .63), (.42, .618)], .004, 'under', 3); k.line('F', [(-.42, .625), (0, .632), (.42, .625)], .012, .008, 'chrome', pair=False)
    k.patch('F', [(.40, .69), (.62, .70), (.85, .735)], [(.44, .60), (.64, .60), (.85, .655)], .005, 'seal', 3, 3)
    for x in (.53, .67): k.disc('F', x, .645, .036, .012, 'lens', 12); k.disc('F', x, .645, .045, .009, 'chrome', 12, .034)
    k.line('F', [(.43, .678), (.62, .688), (.85, .724)], .014, .012, 'drl', .12, near=False); k.patch('F', [(.75, .69), (.84, .705)], [(.75, .65), (.84, .67)], .01, 'sig', 2)
    k.patch('F', [(0, .53), (.5, .53), (.60, .50)], [(0, .335), (.42, .335), (.50, .36)], .005, 'under', 3, 2)
    for i in range(5): z = .365 + i * .036; k.line('F', [(-.5 + abs(.5 - i * .02) * .06, z), (0, z), (.5 - .03, z)], .009, .009, 'dark', .16, False)
    k.line('F', [(-.60, .50), (-.5, .535), (0, .537), (.5, .535), (.60, .50)], .014, .011, 'chrome', .16, False)
    k.patch('F', [(.66, .53), (.80, .55)], [(.63, .36), (.78, .40)], .005, 'under', 2, 2); k.disc('F', .715, .43, .034, .012, 'lens', 10); k.line('F', [(.67, .515), (.79, .535)], .01, .01, 'drl', .1)
    k.line('F', [(-.7, .30), (0, .285), (.7, .30)], .035, .006, 'dark', .16, False); k.plate('F', .46, .02)
    c.gap('T', [(-.74, -1.18), (-.72, -1.7), (-.62, -2.12), (-.3, -2.24), (0, -2.26)]); k.line('T', [(-.7, -1.13), (0, -1.24), (.7, -1.13)], .07, .004, 'under', .16, False)
    # tail: one thin lamp across the car
    k.patch('R', [(0, .885), (.45, .89), (.86, .90)], [(0, .84), (.45, .81), (.86, .78)], .005, 'tred', 3, 2); k.line('R', [(-.84, .862), (-.4, .862), (0, .866), (.4, .862), (.84, .862)], .018, .011, 'tled', .14, False, near=False); k.line('R', [(.5, .826), (.83, .806)], .016, .011, 'tled', .12); k.patch('R', [(.5, .85), (.62, .85)], [(.5, .832), (.62, .828)], .0125, 'rev', 1)
    k.line('R', [(.44, .905), (.44, .80), (.88, .765)], .008, .01, 'gap', .12); k.plate('R', .69, .014); c.gap('R', [(-.60, 1.0), (-.6, .60), (0, .585), (.6, .60), (.6, 1.0)], pair=False); c.gap('R', [(-.88, .56), (0, .54), (.88, .56)], pair=False)
    k.patch('R', [(0, .42), (.72, .42)], [(0, .27), (.62, .27)], .005, 'dark', 4, 2); k.quad('R', .7, .84, .45, .475, .006, 'refl', 2); c.pipe(.55, .31, y=2.33); bx(c.p, 0, 2.19, 1.055, 1.44, .16, .018, 'paint', .006, rx=.1)
    c.door(-.80, .22, ta=.05); c.door(None, 1.12, .12, ta=.22, tb=-.02); c.mirror(-.66)
    k.line('S', [(-1.0, .235), (0, .23), (.95, .235)], .045, .006, 'dark', .3); k.patch('S', [(-2.02, .60), (-1.93, .605)], [(-2.0, .575), (-1.93, .58)], .006, 'sig'); k.patch('S', [(-1.0, .70), (-.9, .69)], [(-1.0, .685), (-.92, .675)], .006, 'chrome')
    if not lo: k.line('Z', [(1.5, .88), (1.64, .88), (1.64, .78), (1.5, .78)], .008, .004, 'gap', .3, False, True); bx(c.p, 0, 1.12, 1.40, .035, .17, .06, 'dark', .015, rx=-.22, tw=.3, tl=.5)
    return c.done()

def muscle_(lo=False):
    dome = lambda x, y: .038 * math.exp(-(x / .33) ** 6) * max(0, min(1, (-y - .7) / .3)) * max(0, min(1, (y + 2.3) / .5))
    c = Car('muscle', 4.85, 1.98, (-1.5, 1.45), .36, .19, [(-2.42, .76), (-2.2, .84), (-1.5, .91), (-.7, .95), (.5, .955), (1.2, 1.0), (1.8, 1.045), (2.42, 1.03)], [(0, .95), (.08, .985), (.2, .965), (.4, .955), (.6, .965), (.78, 1.0), (.83, .978), (.92, .952), (.98, .90)], .04, (.14, .1), ([(.2, .0), (.32, .0), (.45, .04), (.56, .05), (.7, .02), (.78, .04)], [(.2, .1), (.45, 0), (.66, .02), (.8, .05), (.98, .0), (1.05, .02)]), lo, flare=.035, dome=dome, nose=.08)
    k = c.skin; c.cabin([(-.68, .945), (-.38, 1.1), (-.1, 1.225), (.2, 1.315), (.5, 1.35), (.85, 1.335), (1.3, 1.235), (1.7, 1.115), (2.02, 1.035)], .89, .22, bow=(.15, .1), gl='glassM')
    c.screen('F', .74, .985, .58, 1.265); c.screen('R', .56, 1.10, .5, 1.265); c.windows(-.2, .18, .98, 1.22, (), trim='seal', inset=.075); c.gs.patch('S', [(1.3, 1.145), (1.5, 1.095)], [(1.36, 1.07), (1.58, 1.075)], .006, 'seal', 1)
    # face: one dark mask from side to side, four round lamps
    k.patch('F', [(0, .725), (.5, .72), (.88, .705)], [(0, .55), (.5, .55), (.85, .575)], .005, 'under', 3, 3); k.line('F', [(-.88, .708), (-.5, .728), (0, .733), (.5, .728), (.88, .708), (.86, .572), (.5, .543), (0, .543), (-.5, .543), (-.86, .572)], .016, .011, 'chrome', .16, False, True)
    for x, r in ((.755, .056), (.60, .056)): k.disc('F', x, .64, r, .012, 'lens', 14); k.disc('F', x, .64, r + .013, .010, 'drl', 14, r)
    if not lo:
        for i in range(4): z = .575 + i * .042; k.line('F', [(-.5, z), (0, z), (.5, z)], .008, .009, 'dark', .16, False)
        for i in range(-6, 7): k.line('F', [(i * .075, .555), (i * .075, .72)], .006, .009, 'dark', .2, False)
        k.line('F', [(-.06, .61), (0, .67), (.06, .61)], .016, .016, 'chrome', .2, False)
    k.patch('F', [(0, .45), (.62, .45)], [(0, .30), (.52, .30)], .005, 'under', 4, 2); k.patch('F', [(.68, .46), (.86, .48)], [(.66, .34), (.82, .36)], .005, 'under', 2, 2); k.patch('F', [(.70, .445), (.84, .46)], [(.70, .42), (.83, .435)], .01, 'sig', 2)
    for z in (.35, .40): k.line('F', [(-.55, z), (0, z), (.55, z)], .01, .009, 'dark', .2, False)
    bx(c.p, 0, -2.33, .235, 1.62, .26, .03, 'dark', .01); k.plate('F', .50, .02)
    c.gap('T', [(-.78, -.72), (-.78, -1.6), (-.72, -2.2), (-.4, -2.3), (0, -2.31)]); k.line('T', [(-.7, -.60), (0, -.71), (.7, -.60)], .07, .004, 'under', .16, False)
    bx(c.p, 0, -1.28, 1.0, .52, .62, .075, 'paint', .025, tw=.82, tl=.8, rx=.05); k.disc('T', .6, -1.95, .02, .005, 'chrome', 8)
    if not lo: bx(c.p, 0, -1.56, .995, .42, .05, .045, 'under', 0); [bx(c.p, sg * .58, -1.3, .985, .13, .3, .012, 'under', .004) for sg in (-1, 1)]
    for sg in (-1, 1):
        if lo: k.quad('T', .10, .24, -2.2, -.8, .006, 'stripe', pair=sg > 0) if sg > 0 else None
        else: k.patch('T', [(sg * .10, -2.26), (sg * .10, -1.66)], [(sg * .24, -2.25), (sg * .24, -1.66)], .005, 'stripe', 5, 1, False); k.patch('T', [(sg * .10, 2.04), (sg * .10, 2.36)], [(sg * .24, 2.04), (sg * .24, 2.35)], .005, 'stripe', 2, 1, False); c.gs.patch('T', [(sg * .10, .24), (sg * .10, .93)], [(sg * .24, .24), (sg * .24, .93)], .006, 'stripe', 4, 1, False)
    # tail: dark panel, three upright bars on each side
    k.patch('R', [(0, .94), (.88, .92)], [(0, .75), (.86, .76)], .005, 'under', 5, 2)
    for i in range(3): x = .5 + i * .125; k.patch('R', [(x, .918), (x + .095, .912)], [(x, .772), (x + .095, .778)], .009, 'tred', 1, 2); k.patch('R', [(x + .018, .90), (x + .077, .895)], [(x + .018, .79), (x + .077, .795)], .013, 'tled')
    k.disc('R', 0, .845, .05, .011, 'chrome', 14, .035, False); k.plate('R', .60, .014); c.gap('R', [(-.62, 1.02), (-.62, .955), (0, .96), (.62, .955), (.62, 1.02)], pair=False); c.gap('R', [(-.9, .70), (0, .69), (.9, .70)], pair=False)
    k.patch('R', [(0, .40), (.78, .40)], [(0, .26), (.7, .26)], .005, 'dark', 4, 2); k.quad('R', .7, .84, .47, .495, .006, 'refl', 2); k.quad('R', -.06, .06, .33, .355, .008, 'rev', 1, 1, False); c.pipe(.60, .32, .042, y=2.38)
    bx(c.p, 0, 2.24, 1.12, 1.62, .24, .03, 'paint', .01, rx=-.06); [bx(c.p, sg * .62, 2.24, 1.07, .035, .16, .1, 'dark', .008) for sg in (-1, 1)]
    c.door(-.62, .98, .16, ta=.06, tb=-.02); c.mirror(-.18, h=.12)
    k.line('S', [(-1.03, .225), (0, .215), (.98, .225)], .05, .006, 'dark', .3); k.patch('S', [(-1.0, .63), (-.82, .66)], [(-1.0, .50), (-.88, .50)], .006, 'under', 1, 1); k.line('S', [(-1.0, .57), (-.86, .585)], .012, .01, 'chrome'); k.patch('S', [(1.92, .72), (2.02, .725)], [(1.92, .695), (2.02, .70)], .006, 'refl'); k.patch('S', [(-2.12, .66), (-2.03, .665)], [(-2.12, .635), (-2.03, .64)], .006, 'sig')
    if not lo: k.disc('Z', 1.62, .92, .06, .005, 'chrome', 14, .052, False); k.disc('Z', 1.62, .92, .052, .005, 'dark', 14, 0, False)
    return c.done()

def pickup_(lo=False):
    c = Car('pickup', 5.7, 2.06, (-1.85, 1.75), .43, .40, [(-2.85, 1.09), (-2.55, 1.16), (-1.3, 1.205), (0, 1.21), (.62, 1.21), (2.85, 1.23)], [(0, .945), (.08, .97), (.2, .975), (.42, .97), (.56, .985), (.74, 1.0), (.78, .981), (.92, .962), (.99, .935)], .035, (.12, .04), ([(.4, .06), (.55, 0), (.72, .03), (.9, .03), (1.05, .05), (1.12, .09)], [(.4, .1), (.55, .06), (.72, .045), (1.2, .04)]), lo, flare=.03, arch=.10, hole=(.70, 2.74), nose=.07, up=.08, dome=lambda x, y: (.022 * math.exp(-(x / .5) ** 8) if y < -1.1 else 0))
    k = c.skin; c.cabin([(-1.22, 1.2), (-.98, 1.38), (-.72, 1.56), (-.48, 1.69), (-.2, 1.765), (.2, 1.785), (.50, 1.765), (.60, 1.70), (.645, 1.45), (.66, 1.21)], .935, .15, bow=(.15, .02), gl='glassP')
    c.screen('F', .80, 1.255, .64, 1.68); c.screen('R', .62, 1.30, .56, 1.62); c.windows(-.80, -.40, .47, .52, ((-.05, -.05),), trim='low', inset=.09)
    if not lo: [k.p and c.gs.line('R', [(x, 1.29), (x * .94, 1.63)], .014, .011, 'dark', .4, False) for x in (-.2, .2)]
    # open bed
    a, b, z0, z1, xi = .70, 2.74, .80, 1.225, .80
    sheet(c.p, [[(-xi, a, z0), (xi, a, z0), (xi, b, z0), (-xi, b, z0)]] + [[(sg * xi, a, z0), (sg * xi, b, z0), (sg * xi, b, z1), (sg * xi, a, z1)] for sg in (-1, 1)] + [[(-xi, y, z0), (xi, y, z0), (xi, y, z1), (-xi, y, z1)] for y in (a, b)], 'liner', (0, 1.7, 5))
    for sg in (-1, 1): bx(c.p, sg * .87, 1.72, 1.235, .17, 2.12, .035, 'dark', .01 if not lo else 0)
    bx(c.p, 0, 2.755, 1.235, 1.62, .09, .035, 'dark', .01 if not lo else 0)
    if not lo:
        for i in range(8): bx(c.p, -.7 + i * .2, 1.72, z0 + .008, .07, 1.98, .016, 'liner', 0)
        c.p.tube([(-.74, .80, 1.24), (-.70, .82, 1.66), (-.62, .82, 1.74), (.62, .82, 1.74), (.70, .82, 1.66), (.74, .80, 1.24)], .032, 'dark', 8); bx(c.p, 0, .80, 1.785, .9, .07, .05, 'dark', .012); [bx(c.p, -.33 + i * .22, .765, 1.785, .16, .012, .032, 'mirror', 0) for i in range(4)]
        bx(c.p, 0, .99, 1.09, 1.52, .44, .46, 'dark', .03); bx(c.p, 0, .99, 1.325, 1.5, .42, .03, 'steel', .01); [bx(c.p, sg * .5, 1.215, 1.24, .1, .015, .05, 'chrome', .004) for sg in (-1, 1)]
        c.p.cyl(-.35, 1.9, z0 + .19, .36, .22, 'rubber', 'Z', 16, bev=.05); c.p.cyl(-.35, 1.9, z0 + .20, .22, .22, 'steel', 'Z', 12); bx(c.p, .42, 1.85, .95, .5, .55, .30, 'boot2', .02); bx(c.p, .42, 1.85, 1.10, .52, .1, .012, 'wood', 0)
    else: bx(c.p, 0, .99, 1.12, 1.5, .44, .4, 'dark', 0)
    # face: a tall framed grille, upright lamps at the corners, a bright steel bumper
    k.patch('F', [(0, 1.07), (.60, 1.07)], [(0, .745), (.56, .745)], .006, 'under', 4, 3); k.line('F', [(-.62, 1.085), (0, 1.09), (.62, 1.085), (.585, .735), (0, .73), (-.585, .735)], .045, .014, 'chrome', .2, False, True, False)
    for z, w in ((.985, .02), (.905, .042), (.825, .02)): k.line('F', [(-.585, z), (0, z), (.585, z)], w, .013, 'chrome', .25, False, near=w < .04)
    if not lo:
        for i in range(-9, 10): k.line('F', [(i * .06, .755), (i * .06, 1.06)], .008, .009, 'dark', .3, False)
        k.quad('F', -.11, .11, .872, .938, .019, 'dark', 2, 1, False); k.quad('F', -.085, .085, .892, .918, .022, 'chrome', 2, 1, False)
    k.patch('F', [(.66, 1.08), (.93, 1.06)], [(.63, .76), (.91, .78)], .006, 'seal', 3, 3)
    for z in (.985, .86): k.patch('F', [(.70, z + .045), (.83, z + .042)], [(.70, z - .045), (.83, z - .042)], .012, 'lens', 1, 1); k.line('F', [(.69, z + .055), (.84, z + .052), (.84, z - .052), (.69, z - .055)], .01, .013, 'chrome', .3, loop=True)
    k.line('F', [(.67, 1.06), (.90, 1.045), (.89, .79), (.655, .775)], .017, .013, 'drl', .14, near=False); k.patch('F', [(.865, 1.02), (.885, 1.02)], [(.865, .82), (.88, .82)], .012, 'sig', 1, 2)
    k.patch('F', [(0, .70), (.55, .70), (.91, .69)], [(0, .52), (.55, .52), (.89, .55)], .035, 'chrome', 3, 1); k.patch('F', [(0, .72), (.55, .72), (.91, .712)], [(0, .70), (.55, .70), (.91, .69)], .02, 'dark', 3, 1); k.patch('F', [(0, .52), (.55, .52), (.89, .55)], [(0, .49), (.55, .49), (.88, .53)], .012, 'chrome', 3, 1); k.quad('F', .0, .34, .55, .60, .012, 'under', 2); k.patch('F', [(.62, .655), (.80, .652)], [(.62, .565), (.80, .575)], .012, 'under', 2); k.disc('F', .71, .612, .035, .012, 'lens', 10); k.plate('F', .62, .02)
    k.patch('F', [(0, .49), (.88, .53)], [(0, .43), (.82, .47)], .006, 'dark', 4)
    if not lo: [c.p.tube([(sg * .46, -2.80, .53), (sg * .46, -2.93, .52), (sg * .46, -2.93, .46), (sg * .46, -2.80, .45)], .016, 'red2', 6) for sg in (-1, 1)]
    c.gap('T', [(-.84, -1.2), (-.84, -2.2), (-.80, -2.58), (-.6, -2.66), (0, -2.69)]); k.line('T', [(-.78, -1.12), (0, -1.25), (.78, -1.12)], .07, .004, 'under', .2, False)
    # tail: upright lamps, a pressed tailgate, step bumper
    k.patch('R', [(.80, 1.165), (.93, 1.16)], [(.80, .80), (.94, .80)], .006, 'tred', 2, 3); k.line('R', [(.825, 1.135), (.905, 1.135), (.905, 1.02), (.825, 1.02)], .02, .012, 'tled', .2, loop=True, near=False); k.line('R', [(.825, .90), (.91, .90), (.91, .83), (.825, .83)], .014, .012, 'tled', .2, loop=True); k.quad('R', .83, .90, .935, .985, .012, 'rev', 1); k.quad('R', .845, .885, 1.045, 1.11, .012, 'tin', 1)
    c.gap('R', [(-.775, 1.2), (-.775, .76), (0, .755), (.775, .76), (.775, 1.2)], pair=False, w=.016); k.patch('R', [(0, 1.09), (.60, 1.09)], [(0, .93), (.60, .93)], .008, 'paint', 3); k.line('R', [(-.60, 1.09), (.60, 1.09), (.60, .93), (-.60, .93)], .008, .010, 'gap', .3, False, True); k.quad('R', -.15, .15, 1.125, 1.175, .008, 'dark', 2, 1, False)
    bx(c.p, 0, 2.83, .60, 1.86, .15, .17, 'chrome', .025 if not lo else 0); bx(c.p, 0, 2.84, .69, 1.2, .12, .012, 'dark', 0)
    if not lo: bx(c.p, 0, 2.908, .60, .40, .01, .19, 'dark', .004); sk = Skin(c.p, [c.p.obs[-1]]); sk.plate('R', .60, .004); bx(c.p, 0, 2.86, .47, .09, .12, .08, 'dark', .01); k.quad('R', .3, .42, .5, .52, .01, 'refl')
    else: bx(c.p, 0, 2.91, .60, .32, .01, .15, 'plate', 0)
    c.pipe(.62, .42, .04, y=2.86)
    c.door(-.92, -.03, .13, .12, ta=.0, hm='chrome'); c.door(None, .60, .13, .12, ta=-.03, hm='chrome'); c.gap('S', [(.675, .50), (.675, 1.2)], .024); c.mirror(-.72, 'dark', .23, .2, .13)
    for sg in (-1, 1): bx(c.p, sg * .99, -.15, .40, .15, 1.95, .05, 'dark' if not lo else 'under', .018 if not lo else 0)
    k.line('S', [(-1.30, .47), (0, .465), (1.2, .47)], .07, .006, 'dark', .4); k.patch('S', [(-2.45, .98), (-2.35, .98)], [(-2.45, .95), (-2.35, .95)], .006, 'sig')
    k.line('S', [(-1.22, 1.03), (-.98, 1.03)], .026, .007, 'chrome', .3)
    for w in c.wheels: k.line('S', [(w + math.cos(t * math.pi / 14) * (c.R + .035), c.wr + math.sin(t * math.pi / 14) * (c.R + .035)) for t in range(0, 15)], .062, .012, 'dark', 1)
    if not lo: k.line('Z', [(1.05, 1.1), (1.2, 1.1), (1.2, .97), (1.05, .97)], .008, .004, 'gap', .3, False, True); c.p.beam((.88, -1.32, 1.2), (.9, -1.22, 1.72), .006, 'dark', 5)
    return c.done()

def suv_(lo=False):
    c = Car('suv', 5.0, 2.02, (-1.55, 1.55), .39, .30, [(-2.5, .97), (-2.25, 1.05), (-1.2, 1.115), (0, 1.13), (2.1, 1.15), (2.5, 1.13)], [(0, .95), (.08, .975), (.18, .97), (.34, .965), (.56, .98), (.76, 1.0), (.80, .98), (.92, .962), (.985, .93)], .04, (.17, .12), ([(.3, .08), (.46, .0), (.62, .015), (.85, .03), (.95, .07), (1.0, .1)], [(.3, .1), (.5, 0), (.66, .03), (.9, .04), (1.15, .06)]), lo, flare=.026, arch=.085, nose=.085)
    k = c.skin; c.cabin([(-1.28, 1.11), (-1.0, 1.31), (-.72, 1.49), (-.45, 1.63), (-.1, 1.715), (.5, 1.745), (1.5, 1.72), (2.02, 1.665), (2.2, 1.56), (2.32, 1.36), (2.40, 1.13)], .935, .15, bow=(.16, .08), gl='glassU')
    c.screen('F', .78, 1.165, .62, 1.62); c.screen('R', .68, 1.24, .60, 1.55, wip=False); c.windows(-.84, -.42, 2.0, 2.12, ((.02, .02), (1.06, 1.06), (1.84, 1.84)), trim='low', inset=.10, n=11)
    # face: body-colour bars across a wide grille, split lamps
    k.patch('F', [(0, .925), (.44, .92)], [(0, .675), (.40, .685)], .006, 'under', 4, 3)
    for z, w in ((.88, .03), (.80, .03), (.72, .03)): k.line('F', [(-.44, z), (0, z + .004), (.44, z)], w, .016, 'steel' if not lo else 'dark', .22, False, near=False); k.line('F', [(-.44, z + .017), (0, z + .021), (.44, z + .017)], .006, .02, 'chrome', .22, False)
    k.line('F', [(-.46, .94), (0, .945), (.46, .94), (.42, .67), (0, .66), (-.42, .67)], .02, .012, 'chrome', .2, False, True); k.disc('F', 0, .80, .05, .022, 'dark', 14, 0, False); k.disc('F', 0, .80, .05, .025, 'chrome', 14, .038, False)
    k.patch('F', [(.48, .945), (.92, .955)], [(.48, .875), (.91, .885)], .006, 'seal', 4, 2); k.line('F', [(.49, .926), (.90, .937)], .02, .012, 'drl', .12, near=False); k.line('F', [(.70, .895), (.90, .905)], .012, .012, 'sig', .12)
    k.patch('F', [(.55, .83), (.86, .835)], [(.53, .69), (.84, .70)], .006, 'seal', 3, 2)
    for x in (.63, .76): k.patch('F', [(x - .045, .81), (x + .045, .812)], [(x - .045, .725), (x + .045, .727)], .013, 'lens', 1, 1); k.line('F', [(x - .054, .82), (x + .054, .822), (x + .054, .716), (x - .054, .714)], .01, .011, 'chrome', .3, loop=True)
    k.patch('F', [(0, .60), (.88, .62)], [(0, .43), (.80, .47)], .005, 'dark', 6, 2); k.patch('F', [(0, .565), (.42, .565)], [(0, .485), (.38, .485)], .009, 'under', 3); k.disc('F', .66, .54, .036, .013, 'lens', 10); k.disc('F', .66, .54, .048, .010, 'under', 10); k.patch('F', [(0, .455), (.36, .455)], [(0, .40), (.30, .40)], .014, 'steel', 3); k.plate('F', .60, .02)
    c.gap('T', [(-.80, -1.24), (-.80, -1.9), (-.74, -2.28), (-.4, -2.36), (0, -2.38)]); k.line('T', [(-.76, -1.18), (0, -1.31), (.76, -1.18)], .07, .004, 'under', .2, False); [k.line('T', [(.34, -1.3), (.42, -2.25)], .012, .004, 'gap', .3) for _ in (0,)]
    # tail
    k.patch('R', [(.60, 1.09), (.87, 1.085)], [(.62, .90), (.89, .84)], .006, 'tred', 3, 3); k.line('R', [(.63, 1.068), (.845, 1.062), (.86, .87)], .02, .012, 'tled', .14, near=False); k.line('R', [(.655, 1.02), (.80, 1.014), (.81, .93)], .014, .012, 'tled', .14); k.quad('R', .67, .76, .925, .96, .012, 'rev', 1); k.line('R', [(-.58, 1.075), (0, 1.08), (.58, 1.075)], .03, .009, 'chrome', .25, False)
    c.gap('R', [(-.77, .82), (-.60, .70), (0, .695), (.60, .70), (.77, .82)], pair=False, w=.013); k.plate('R', .93, .014); k.patch('R', [(0, .55), (.80, .56)], [(0, .37), (.72, .40)], .005, 'dark', 5, 2); k.patch('R', [(0, .44), (.36, .44)], [(0, .37), (.32, .37)], .010, 'steel', 3); k.quad('R', .68, .84, .60, .63, .006, 'refl', 2); c.pipe(.58, .40, .038, y=2.46)
    bx(c.p, 0, 2.13, 1.655, 1.22, .30, .03, 'paint', .01, rx=-.2); c.skin.quad('R', -.2, .2, .99, 1.02, .006, 'dark', 2, 1, False)
    if not lo: c.gs.line('R', [(.02, 1.23), (-.36, 1.33)], .014, .018, 'dark', .3, False); bx(c.p, 0, 1.75, 1.76, .04, .18, .06, 'dark', .015, tw=.3, tl=.5)
    c.door(-.95, .04, ta=.03); c.door(None, 1.08, ta=.04, tb=-.03); c.mirror(-.74, w=.21, h=.16, z=.12)
    for sg in (-1, 1): bx(c.p, sg * .66, .75, 1.758, .035, 2.15, .03, 'steel', .01 if not lo else 0)
    if not lo:
        for sg in (-1, 1): [bx(c.p, sg * .66, y, 1.715, .035, .09, .09, 'dark', .008) for y in (-.22, .75, 1.75)]
        for y in (.1, 1.35): bx(c.p, 0, y, 1.778, 1.3, .06, .022, 'dark', .006)
        k.line('Z', [(1.62, 1.03), (1.77, 1.03), (1.77, .91), (1.62, .91)], .008, .004, 'gap', .3, False, True)
    k.line('S', [(-1.07, .35), (0, .345), (1.07, .35)], .085, .006, 'dark', .4); k.line('S', [(-1.05, .455), (0, .45), (1.05, .455)], .012, .007, 'chrome', .4); k.patch('S', [(-2.13, .80), (-2.03, .80)], [(-2.13, .775), (-2.03, .775)], .006, 'sig')
    for w in c.wheels: k.line('S', [(w + math.cos(t * math.pi / 14) * (c.R + .028), c.wr + math.sin(t * math.pi / 14) * (c.R + .028)) for t in range(0, 15)], .05, .010, 'dark', 1)
    return c.done()

def bus_(lo=False):
    p = Part('bus' + ('_lo' if lo else '')); arcs = [(0, 1.0)]
    # long box with a round roof; the wheel openings are cut into the skirt
    WY, R, wr = (-4.3, 3.0), .60, .5; y0, y1 = -3.98, 4.70; st = {y0, y0 + .06, y1 - .06, y1} | ({WY[1] - R, WY[1] + R, WY[1], WY[1] - R * .7, WY[1] + R * .7} if lo else {round(WY[1] + math.cos(i / 12 * math.pi) * R, 3) for i in range(13)} | {-3.0, -2.0, -1.0, 0, 1.0, 2.0})
    st |= {WY[1] - R - .002, WY[1] + R + .002}; st = sorted(st)
    def bot(y): d = abs(y - WY[1]); return max(.55, wr + math.sqrt(max(0, R * R - d * d))) if d < R else .55
    prof = [(1.0, .30), (1.0, .72), (.985, .80), (.93, .9), (.8, .965), (.45, .995), (0, 1)] if not lo else [(1.0, .5), (.985, .8), (.8, .96), (0, 1)]
    def ring(y):
        e = .03 if y in (y0, y1) else 0; b = bot(y); W2 = 1.225 - e; H = 2.88 - e; half = ([] if lo else [(W2 - .05, b + .01)]) + [(W2, b)] + [(W2 * a, max(b + .05, .55 + (H - .55) * z)) for a, z in prof]; return [(x, y, z) for x, z in half] + [(-x, y, z) for x, z in reversed(half[:-1])]
    box = loft(p, st, ring, lambda i, k, y: 0, ['paint'], 35)
    # hood
    hs = sorted({-5.32, -5.28, -5.18, -3.95} | ({WY[0] - R, WY[0] + R - .28, WY[0] - R * .6, WY[0], WY[0] + .3} if lo else {round(WY[0] + math.cos(i / 12 * math.pi) * R, 3) for i in range(13) if WY[0] + math.cos(i / 12 * math.pi) * R < -3.95})); 
    def hbot(y): d = abs(y - WY[0]); return max(.55, wr + math.sqrt(max(0, R * R - d * d))) if d < R else .55
    def hring(y):
        e = {-5.32: .08, -5.28: .03}.get(y, 0); f = (y + 5.32) / 1.37; b = min(hbot(y) + e, 1.3); w = 1.10 - e + .08 * f; t = 1.50 + .22 * f - e * 1.4; half = [(w, b), (w, max(b + .04, 1.16)), (w * .985, max(b + .08, 1.26)), (w * .80, max(b + .1, t - .13)), (w * .70, t - .03), (w * .4, t), (0, t + .02)]; return [(x, y, z) for x, z in half] + [(-x, y, z) for x, z in reversed(half[:-1])]
    hood = loft(p, hs, hring, lambda i, k, y: 0, ['paint'], 35); k = Skin(p, [box, hood], lo); q = Skin(p, [box], lo)
    for wy in WY:
        for sg in (-1, 1):
            xo, xi, m = 1.2, (.8 if not lo else 1.1), (9 if not lo else 6); arc = [(wy + math.cos(math.pi * i / m) * R, wr + math.sin(math.pi * i / m) * R) for i in range(m + 1)]; arc = [(arc[0][0], .5)] + arc + [(arc[-1][0], .5)]
            if not lo: sheet(p, [[(sg * (xo - .1 * (wy < 0)), *a), (sg * (xo - .1 * (wy < 0)), *b), (sg * xi, *b), (sg * xi, *a)] for a, b in zip(arc, arc[1:])], 'under', (sg, wy, wr))
            sheet(p, [[(sg * xi, wy, wr), (sg * xi, *a), (sg * xi, *b)] for a, b in zip(arc, arc[1:])], 'under', (sg * 9, wy, wr))
            if lo:
                x = sg * 1.17; n = 9; c = [(wy + math.cos(i / n * math.tau) * wr, wr + math.sin(i / n * math.tau) * wr) for i in range(n)]; sheet(p, [[(x, *v) for v in c]], 'rubber', (sg * 9, wy, wr)); sheet(p, [[(x + sg * .012, wy + (v[0] - wy) * .62, wr + (v[1] - wr) * .62) for v in c]], 'rimlo', (sg * 9, wy, wr))
    bx(p, 0, .2, .58, 2.3, 8.8, .12, 'under', 0); bx(p, 0, -4.6, .62, 1.6, 1.3, .14, 'under', 0)
    # side: a row of windows, each split in two, and the black rails
    n = 9
    if lo: q.quad('S', -3.05, 4.40, 1.92, 2.42, .006, 'glassB', 1, 1); [q.line('S', [(-3.05 + i * .93, 1.92), (-3.05 + i * .93, 2.42)], .09, .012, 'paint', 9, near=False) for i in range(1, 8)]
    else:
        for i in range(8):
            a = -3.05 + i * .93; b = a + .85; q.quad('S', a - .025, b + .025, 1.89, 2.45, .004, 'seal', 1, 1); q.quad('S', a, b, 1.915, 2.425, .008, 'glassB', 1, 1); q.line('S', [(a, 2.18), (b, 2.18)], .028, .011, 'dark', 9)
    for z, w in ((1.80, .06), (1.42, .06), (1.08, .06), (.74, .07)): q.line('S', [(-3.0 if z > 1 else -2.9, z), (4.66, z)] if z > 1.15 else [(-2.9, z), (2.36, z)], w, .012, 'dark', 2.4, near=z not in (1.80, 1.08)); (q.line('S', [(3.64, z), (4.66, z)], w, .012, 'dark', 2.4) if z < 1.15 else None)
    # folding door on the kerb side (driver side is +x when seen from the front)
    d = 'Z'; q.quad(d, -3.86, -3.12, .62, 2.46, .006, 'seal', 1, 1, False)
    for a in (-3.83, -3.475): q.quad(d, a, a + .325, 1.55, 2.42, .010, 'glassB', 1, 1, False); q.quad(d, a, a + .325, .74, 1.47, .010, 'glassB', 1, 1, False)
    q.quad('S', -3.80, -3.16, 1.86, 2.44, .005, 'seal', 1, 1, False); q.quad('S', -3.77, -3.19, 1.89, 2.41, .009, 'glassB', 1, 1, False)
    # stop arm
    c = [(math.cos((i + .5) / 8 * math.tau), math.sin((i + .5) / 8 * math.tau)) for i in range(8)]
    sheet(p, [[(1.275, -2.62 + a * .23, 1.62 + b * .23) for a, b in c]], 'plate', (9, -2.6, 1.6)); sheet(p, [[(1.28, -2.62 + a * .205, 1.62 + b * .205) for a, b in c]], 'red2', (9, -2.6, 1.6))
    if not lo:
        for i in range(4): a = -2.745 + i * .068; sheet(p, [[(1.285, a, 1.58), (1.285, a + .04, 1.58), (1.285, a + .04, 1.67), (1.285, a, 1.67)]], 'plate', (9, -2.6, 1.6))
        bx(p, 1.25, -2.84, 1.62, .05, .06, .2, 'dark', .01)
    # front: windscreen in two panes, warning lamps, destination board
    q.patch('F', [(-1.02, 2.50), (0, 2.52), (1.02, 2.50)], [(-1.06, 1.75), (0, 1.75), (1.06, 1.75)], .006, 'seal', 2, 1, False); q.patch('F', [(.03, 2.485), (.98, 2.47)], [(.03, 1.78), (1.02, 1.78)], .010, 'glassB', 1, 1); q.quad('F', -.52, .52, 2.60, 2.78, .008, 'dark', 1, 1, False)
    for i in range(8):
        if not lo: q.quad('F', -.40 + i * .102, -.40 + i * .102 + .07, 2.65, 2.735, .012, 'plate', 1, 1, False)
    for v in 'FR':
        for x, m in ((.93, 'red'), (.70, 'sig')): q.disc(v, x, 2.67, .092, .008, 'dark', 12); q.disc(v, x, 2.67, .07, .014, m, 12)
    g = Skin(p, [hood], lo); g.patch('F', [(0, 1.32), (.50, 1.32)], [(0, .82), (.50, .82)], .008, 'under', 1); g.line('F', [(-.52, 1.34), (.52, 1.34), (.52, .80), (-.52, .80)], .035, .014, 'chrome', 1, False, True)
    for i in range(6): z = .87 + i * .08; g.line('F', [(-.5, z), (.5, z)], .022, .014, 'dark' if i % 2 else 'steel', 1, False)
    g.quad('F', .60, .97, .90, 1.18, .008, 'seal'); g.disc('F', .72, 1.05, .085, .014, 'lens', 14); g.disc('F', .72, 1.05, .098, .012, 'chrome', 14, .083); g.disc('F', .89, 1.05, .05, .014, 'sig', 10); g.gap = 0
    g.line('T', [(-.70, -5.25), (-.76, -4.0)], .014, .005, 'gap', .4); g.line('S', [(-5.24, 1.27), (-4.0, 1.30)], .014, .005, 'gap', .4)
    if not lo:
        for i in range(5): g.line('S', [(-4.70 + i * .07, 1.32), (-4.70 + i * .07, 1.42)], .022, .006, 'under', .4)
        [q.line('F', [(sg * .12, 1.80), (sg * .78, 1.86)], .018, .02, 'dark', 2, False) for sg in (-1, 1)]
    b0 = bx(p, 0, -5.40, .70, 2.34, .16, .24, 'dark', .04 if not lo else 0); Skin(p, [b0], lo).plate('F', .70, .006)
    # back: emergency door with a window, tail lamps, plate
    q.quad('R', -.46, .46, .66, 2.52, .005, 'seal', 1, 1, False); q.quad('R', -.44, .44, .68, 2.50, .008, 'paint', 1, 1, False); q.quad('R', -.36, .36, 1.78, 2.42, .012, 'seal', 1, 1, False); q.quad('R', -.33, .33, 1.81, 2.39, .015, 'glassB', 1, 1, False); q.quad('R', -.33, .33, 1.12, 1.55, .012, 'seal', 1, 1, False); q.quad('R', -.30, .30, 1.15, 1.52, .015, 'glassB', 1, 1, False)
    q.quad('R', .56, 1.0, 1.86, 2.40, .006, 'seal'); q.quad('R', .59, .97, 1.89, 2.37, .010, 'glassB'); q.quad('R', -.42, .42, 2.58, 2.76, .008, 'dark', 1, 1, False)
    for z, r, m in ((1.60, .085, 'tled'), (1.38, .085, 'sig'), (1.20, .055, 'rev')): q.disc('R', .88, z, r + .02, .008, 'dark', 12); q.disc('R', .88, z, r, .013, 'tred' if m == 'tled' else m, 12); (q.disc('R', .88, z, r * .7, .017, m, 10) if m == 'tled' else None)
    for z in (1.02, .74): q.line('R', [(.5, z), (1.16, z)], .06, .010, 'dark', 1)
    b1 = bx(p, 0, 4.76, .66, 2.40, .16, .24, 'dark', .04 if not lo else 0); q.plate('R', .90, .012, a=-.74); p.cyl(-.8, 4.8, .46, .05, .3, 'steel', 'Y', 10 if not lo else 5)
    # roof ribs, hatch, mirrors, clearance lamps
    if not lo:
        for i in range(9): y = -3.4 + i * .97; q.line('T', [(-1.05, y), (-.94, y), (-.78, y), (-.5, y), (0, y), (.5, y), (.78, y), (.94, y), (1.05, y)], .035, .012, 'paint', .6, False)
        for i in range(-1, 2): p.obs.append(bx(p, i * .22, -3.93, 2.86, .07, .05, .035, 'sig', .008)) if False else bx(p, i * .22, -3.93, 2.86, .07, .05, .035, 'sig', .008)
        p.beam((-1.05, -5.0, 1.45), (-1.18, -5.45, 1.62), .014, 'dark', 6); p.beam((1.05, -5.0, 1.45), (1.18, -5.45, 1.62), .014, 'dark', 6); [p.ball(sg * 1.18, -5.45, 1.66, .10, 'dark', 1, .5, 1.1, 10) for sg in (-1, 1)]
    for y in (-1.4, 2.4): bx(p, 0, y, 2.90, .62, .62, .07, 'paint', .02 if not lo else 0)
    for sg in (-1, 1):
        if not lo: p.beam((sg * 1.18, -3.9, 2.35), (sg * 1.44, -4.12, 2.33), .014, 'dark', 6); p.beam((sg * 1.18, -3.9, 1.85), (sg * 1.44, -4.12, 1.87), .014, 'dark', 6)
        bx(p, sg * 1.45, -4.12, 2.10, .22, .07, .46, 'dark', .02 if not lo else 0)
        if not lo: bx(p, sg * 1.45, -4.08, 2.10, .19, .012, .41, 'mirror', 0)
    return p.join()
for f in (sedan_, muscle_, pickup_, suv_, bus_): f(); f(True)

# wheels: radius 1, width along x; five looks
def tyre(p): p.cyl(0, 0, 0, 1, .62, 'rubber', 'X', 28, bev=.1); p.cyl(0, 0, 0, .74, .64, 'dark', 'X', 28)
def wheel(name, spokes, sw, m, twist=0, dish=.3):
    p = Part(name); tyre(p); bm = None
    for s in (-1, 1):
        r = p.cyl(s * .31, 0, 0, .74, .05, m, 'X', 28)
        p.tube([(s * .33, math.cos(a / 28 * math.tau) * .7, math.sin(a / 28 * math.tau) * .7) for a in range(29)], .045, m, 6)
        p.cyl(s * .325, 0, 0, .66, .035, 'dark', 'X', 28); p.cyl(s * .35, 0, 0, .15, .1, m, 'X', 14)
        for i in range(spokes):
            a = i / spokes * math.tau; p.box(s * .345, math.cos(a + twist * .5) * .4, math.sin(a + twist * .5) * .4, .05, .56, sw, m, .015, rx=a + twist)
    return p.join()
wheel('wheel', 5, .16, 'chrome')
wheel('wheel2', 10, .07, 'chrome'); wheel('wheel3', 6, .2, 'yellow', .5); wheel('wheel4', 3, .3, 'neon2', .35)

# the wheel of every car near by; the good side is +x, the game turns it round for the other side
def wheel_lo():
    w = Part('wheel_lo'); n = 20
    def turn(prof, m, flat=False):
        bm = bmesh.new(); R_ = [[bm.verts.new((x, math.cos(i / n * math.tau) * r, math.sin(i / n * math.tau) * r)) for i in range(n)] for x, r in prof]
        for a, b in zip(R_, R_[1:]):
            for i in range(n): bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
        for f in bm.faces: f.normal_update()
        me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(o); me.materials.append(mat(m))
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(48)); w.obs.append(o)
    # going from the outside in along x, normals look outwards
    turn([(-.42, .74), (-.45, .92), (-.36, 1.0), (.36, 1.0), (.44, .955), (.46, .86), (.43, .74)][::-1], 'rubber'); turn([(.43, .75), (.455, .735), (.44, .70)][::-1] if False else [(.44, .70), (.455, .735), (.43, .75)], 'rim'); turn([(.16, .67), (.44, .70)], 'rimin')
    def fan(x, r, m, k=14, r0=0, sg=1): c = [(math.cos(i / k * math.tau), math.sin(i / k * math.tau)) for i in range(k)]; sheet(w, [[(x, a * r, b * r) for a, b in c]] if not r0 else [[(x, a[0] * r, a[1] * r), (x, b[0] * r, b[1] * r), (x, b[0] * r0, b[1] * r0), (x, a[0] * r0, a[1] * r0)] for a, b in zip(c, c[1:] + c[:1])], m, (9 * sg, 0, 0))
    fan(.16, .67, 'under', 14); fan(.20, .55, 'disc', 18); fan(-.42, .74, 'under', 12, 0, -1); bx(w, .25, .30, .36, .12, .30, .16, 'red2', 0, rx=-.88 + math.pi / 2)
    for i in range(5):
        a = i / 5 * math.tau
        for s_ in (-1, 1):
            b = a + s_ * .24; d, t = Vector((0, math.cos(b), math.sin(b))), Vector((0, -math.sin(b), math.cos(b))); c0 = Vector((0, math.cos(a + s_ * .1), math.sin(a + s_ * .1))) * .14; c1 = d * .71; h0, h1 = .062, .05; q = [c0 - t * h0 + Vector((.36, 0, 0)), c0 + t * h0 + Vector((.36, 0, 0)), c1 + t * h1 + Vector((.435, 0, 0)), c1 - t * h1 + Vector((.435, 0, 0))]; lo_ = [v - Vector((.12, 0, 0)) for v in q]; sheet(w, [q], 'rim', (9, 0, 0)); sheet(w, [[q[1], q[2], lo_[2], lo_[1]]], 'rimin', tuple((c0 + c1) / 2 + t * 3)); sheet(w, [[q[0], q[3], lo_[3], lo_[0]]], 'rimin', tuple((c0 + c1) / 2 - t * 3))
    w.cyl(.33, 0, 0, .20, .10, 'rim', 'X', 10, r2=.16); fan(.385, .085, 'dark', 8)
    for i in range(5): a = (i + .5) / 5 * math.tau; fan_c = (math.cos(a) * .135, math.sin(a) * .135); sheet(w, [[(.383, fan_c[0] + math.cos(j / 4 * math.tau) * .02, fan_c[1] + math.sin(j / 4 * math.tau) * .02) for j in range(4)]], 'dark', (9, 0, 0))
    return w.join()
wheel_lo()

lb = Part('lightbar'); lb.box(0, 0, 0, 1.2, .26, .05, 'dark', .015); lb.box(-.33, 0, .07, .48, .2, .1, 'red', .03); lb.box(.33, 0, .07, .48, .2, .1, 'blue', .03); lb.box(0, 0, .07, .14, .2, .09, 'white', .02); lb.join()

# oil pump: frame and the moving beam (pivot at its origin)
pj = Part('pump'); pj.box(0, 0, .15, 2.2, 7.4, .3, 'steel', .04)
for s in (-1, 1): pj.beam((s * .8, -.9, .3), (s * .2, 0, 4.4), .1, 'yellow'); pj.beam((s * .8, .9, .3), (s * .2, 0, 4.4), .1, 'yellow'); pj.beam((s * .62, -.7, 1.4), (s * .62, .7, 1.4), .06, 'yellow')
pj.box(0, 2.3, .95, 1.2, 1.5, 1.3, 'steel', .12); pj.cyl(0, -3.1, .8, .16, 1.4, 'steel'); pj.cyl(0, -3.1, .5, .3, .3, 'red', bev=.04); pj.box(1.5, 2.6, .7, .7, 1.2, 1.0, 'dark', .08); pj.join()
pb = Part('pumpbeam'); pb.box(0, .1, 0, .34, 6.0, .42, 'yellow', .05); pb.box(0, 2.6, -.35, .8, .8, 1.0, 'dark', .1)
pts = [(-.0, -3.05 - .34 * math.cos(a), .1 + 1.15 * math.sin(a)) for a in [(-1.25 + i * .25) for i in range(11)]]; pb.tube(pts, .26, 'red', 8); pb.join()
pc = Part('pumpcrank'); 
for s in (-1, 1): pc.box(s * .78, 0, .3, .14, .5, 1.5, 'red', .08); pc.cyl(s * .78, 0, -.55, .62, .16, 'dark', 'X', 20)
pc.join()

def boot():
    p = Part('boot'); pr = [(-.0, 0), ]
    st = [(0.0, .0, 1.05, .46), (.12, .0, 1.12, .5), (.35, .02, 1.08, .5), (.62, .22, .82, .46), (.95, .42, .56, .42), (1.4, .46, .5, .42), (2.0, .44, .55, .46), (2.6, .42, .62, .52), (3.0, .42, .66, .55)]
    bm = bmesh.new(); rings = []
    for z, yc, ly, lx in st: rings.append([bm.verts.new((math.cos(a / 24 * math.tau) * lx, yc + math.sin(a / 24 * math.tau) * ly * (1.0 if math.sin(a / 24 * math.tau) > 0 else 1.18 if z < .5 else 1), z + .35 + (0.16 * abs(math.cos(a / 24 * math.tau)) if z > 2.9 else 0))) for a in range(24)])
    for a, c in zip(rings, rings[1:]):
        for k in range(24): bm.faces.new((a[k], a[(k + 1) % 24], c[(k + 1) % 24], c[k]))
    bm.faces.new(rings[0][::-1]); p.mesh(bm, 'boot', 70); p.box(0, -.15, .32, .98, 2.3, .1, 'boot2', .05); p.cyl(0, .72, .17, .46, .34, 'dark', n=20, r2=.42); p.tube([(math.cos(a / 20 * math.tau) * .56, .42 + math.sin(a / 20 * math.tau) * .67, 3.36 + .16 * abs(math.cos(a / 20 * math.tau))) for a in range(21)], .05, 'boot2', 6)
    for s in (-1, 1):
        star = [(s * (.5 + .05), .43 + math.cos(i / 10 * math.tau + math.pi / 2 * 0) * (.36 if i % 2 == 0 else .15), 2.35 + math.sin(i / 10 * math.tau) * (.36 if i % 2 == 0 else .15)) for i in range(11)]; p.tube(star, .035, 'neon2', 6)
        p.tube([(s * .46, -.95, .8), (s * .53, -.4, 1.05), (s * .47, .1, 1.4), (s * .5, .4, 1.75)], .035, 'neon', 6)
    return p.join()
boot()

wt = Part('watertower')
for i in range(6): a = i / 6 * math.tau; wt.beam((math.cos(a) * 4.6, math.sin(a) * 4.6, 0), (math.cos(a) * 3.2, math.sin(a) * 3.2, 15), .2, 'steel', 8); c = (i + 1) / 6 * math.tau; wt.beam((math.cos(a) * 4.1, math.sin(a) * 4.1, 5), (math.cos(c) * 3.65, math.sin(c) * 3.65, 10), .06, 'steel', 5); wt.beam((math.cos(a) * 4.1, math.sin(a) * 4.1, 5), (math.cos(c) * 4.1, math.sin(c) * 4.1, 5), .08, 'steel', 5); wt.beam((math.cos(a) * 3.65, math.sin(a) * 3.65, 10), (math.cos(c) * 3.65, math.sin(c) * 3.65, 10), .08, 'steel', 5)
wt.cyl(0, 0, 7.5, .5, 15, 'steel'); wt.cyl(0, 0, 18.3, 4.7, 6, 'white', n=36, bev=.35); wt.cyl(0, 0, 14.8, 2.4, 1.6, 'white', n=36, r2=4.5); wt.cyl(0, 0, 22.2, 4.6, 2, 'red', n=36, r2=.4); wt.cyl(0, 0, 15.5, 5.3, .15, 'steel', n=36)
wt.tube([(math.cos(a / 36 * math.tau) * 5.2, math.sin(a / 36 * math.tau) * 5.2, 16.5) for a in range(37)], .05, 'steel', 5); wt.ball(0, 0, 23.4, .35, 'red'); wt.join()

wm = Part('windmill')
for sx in (-1, 1):
    for sy in (-1, 1): wm.beam((sx * 1.4, sy * 1.4, 0), (sx * .25, sy * .25, 10), .08, 'steel', 6)
for z in (2.5, 5, 7.5):
    k = 1.4 - 1.15 * z / 10
    for a, c in (((-k, -k), (k, -k)), ((k, -k), (k, k)), ((k, k), (-k, k)), ((-k, k), (-k, -k))): wm.beam((*a, z), (*c, z), .045, 'steel', 5)
wm.box(0, 0, 10.2, .4, 1.1, .4, 'steel', .08); wm.box(0, 1.9, 10.3, .05, 1.5, 1.0, 'red', 0); wm.beam((0, .4, 10.2), (0, 1.4, 10.2), .05, 'steel'); wm.join()
wf = Part('windfan'); wf.cyl(0, 0, 0, .25, .2, 'steel', 'Y', 14)
for i in range(14): a = i / 14 * math.tau; bm = bmesh.new(); vs = [bm.verts.new(v) for v in ((-.1, .06, .4), (.1, -.06, .4), (.27, -.14, 2.0), (-.27, .14, 2.0))]; bm.faces.new(vs); bm.transform(Matrix.Rotation(a, 4, 'Y')); wf.mesh(bm, 'white', 0)
wf.tube([(math.cos(a / 28 * math.tau) * 1.5, 0, math.sin(a / 28 * math.tau) * 1.5) for a in range(29)], .03, 'steel', 5); wf.join()

random.seed(4)
def pear():
    p = Part('pear')
    def pad(x, y, z, r, tilt, yaw, lvl):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=7, radius=r); bm.transform(Matrix.Diagonal((.78, .2, 1, 1))); bm.transform(Matrix.Translation((0, 0, r * .92))); M_ = Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'Y'); bm.transform(M_); p.mesh(bm, 'green' if lvl % 2 else 'green2', 80)
        t = M_ @ Vector((0, 0, r * 1.75))
        if lvl < 3:
            for s in ((-1, 1) if lvl < 2 else (random.choice((-1, 1)),)): u = M_ @ Vector((s * r * .42, 0, r * 1.55)); pad(u.x, u.y, u.z, r * .82, tilt * .4 + s * random.uniform(.3, .75), yaw + random.uniform(-.7, .7), lvl + 1)
        else: p.ball(t.x, t.y, t.z, .05, 'neon', 1, 1, 1.3, 6)
    for i in range(3): a = i * 2.1; pad(math.cos(a) * .25, math.sin(a) * .25, 0, .36, .25, a, 0 if i == 0 else 1)
    return p.join()
pear()
yu = Part('yucca')
for i in range(34):
    a = i * 2.4; e = .25 + (i / 34) * 1.15; l = random.uniform(.8, 1.15); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))); sd = Vector((-math.sin(a), math.cos(a), 0)) * .045; b0 = Vector((0, 0, .2)); bm = bmesh.new(); vs = [bm.verts.new(v) for v in (b0 - sd, b0 + sd, b0 + d * l * .6 + sd, b0 + d * l, b0 + d * l * .6 - sd)]; bm.faces.new(vs); yu.mesh(bm, 'green2' if i % 3 else 'green', 0)
yu.cyl(0, 0, 1.1, .03, 2.0, 'boot2', n=6)
for i in range(18): a = i * 2.4; yu.ball(math.cos(a) * .12, math.sin(a) * .12, 1.35 + i * .045, .07, 'cream', 1, 1, 1.4, 6)
yu.join()

hy = Part('hydrant'); hy.cyl(0, 0, .06, .2, .12, 'red', n=14); hy.cyl(0, 0, .4, .13, .62, 'red', n=14); hy.ball(0, 0, .72, .15, 'red', 1, 1, .9); hy.cyl(0, 0, .88, .035, .08, 'white', n=6); hy.cyl(0, 0, .5, .07, .42, 'white', 'X', 10); hy.cyl(0, -.14, .5, .085, .12, 'white', 'Y', 10); hy.join()

# chair tuning parts, around the chair of game/hero.js at its own (unscaled) size
hn = Part('tune_horns')
for s in (-1, 1): hn.tube([(s * .04, -.5, .4), (s * .2, -.52, .42), (s * .36, -.56, .41), (s * .47, -.6, .47), (s * .5, -.6, .58)], [.03, .032, .026, .017, .004], 'horn', 10)
hn.box(0, -.49, .4, .13, .06, .1, 'boot', .02); hn.ball(0, -.525, .4, .024, 'yellow'); hn.join()
sp = Part('tune_wing'); sp.box(0, .62, .98, .84, .2, .02, 'paint', .008, rx=-.18); sp.box(0, .7, 1.04, .84, .05, .012, 'neon', .004, rx=-.3)
for s in (-1, 1): sp.box(s * .42, .62, .97, .015, .25, .13, 'dark', .005); sp.beam((s * .2, .38, .72), (s * .24, .6, .97), .014, 'chrome', 8)
sp.join()
eb = Part('tune_blower'); eb.box(0, .44, .3, .26, .2, .16, 'chrome', .03); eb.box(0, .44, .42, .2, .17, .08, 'dark', .02)
for i in range(4):
    for s in (-1, 1): eb.tube([(s * .12, .38 + i * .045, .3), (s * .24, .4 + i * .045, .29), (s * .3, .5 + i * .045, .38), (s * .31, .62 + i * .045, .5)], .015, 'chrome', 7)
eb.join()
bb = Part('tune_bar'); bb.tube([(-.31, -.46, .22), (-.3, -.58, .3), (0, -.63, .32), (.3, -.58, .3), (.31, -.46, .22)], .02, 'chrome', 10); bb.tube([(-.2, -.58, .29), (-.14, -.62, .43), (.14, -.62, .43), (.2, -.58, .29)], .014, 'chrome', 8)
for s in (-1, 1): bb.cyl(s * .16, -.655, .36, .05, .04, 'dark', 'Y', 16); bb.cyl(s * .16, -.68, .36, .042, .02, 'head', 'Y', 16)
bb.join()
fl = Part('tune_fender')
for s in (-1, 1): fl.tube([(s * .37, .165 + math.cos(a) * .37, .315 + math.sin(a) * .37) for a in [(-.1 + i * .3) for i in range(9)]], .022, 'paint', 8)
fl.join()

tri = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects}; print('TRIS', tri, sum(tri.values()))
bpy.ops.export_scene.gltf(filepath=argv[0], export_format='GLB', export_texcoords=False, export_yup=True, export_apply=True, export_materials='EXPORT')
if len(argv) > 1:
    # contact sheet
    pos = {'sedan': (0, 0), 'muscle': (3.2, 0), 'pickup': (6.6, 0), 'suv': (10, 0), 'bus': (14, -1), 'boot': (3.4, -5.6), 'wheel': (5.4, -6), 'wheel2': (7.8, -6), 'wheel3': (10.2, -6), 'wheel4': (12.6, -6), 'pear': (-3, -5), 'yucca': (-3, -1), 'hydrant': (-4.3, -4), 'lightbar': (-3, 2)}
    wheels = {'sedan': (1.45, 1.42, .33, .79), 'muscle': (1.5, 1.45, .36, .84), 'pickup': (1.85, 1.75, .43, .87), 'suv': (1.55, 1.55, .39, .86), 'bus': (4.3, 3.0, .5, 1.02)}
    for o in list(bpy.data.objects):
        if o.name in pos: o.location = (*pos[o.name], 1.0 if o.name.startswith('wheel') else 0); o.rotation_euler.z = .5 if not o.name.startswith('wheel') else 1.1
        elif o.name.startswith('tune'): o.location = (-6.5, -4 , 1); o.scale = (2.4,) * 3; o.rotation_euler.z = .5
        else: o.hide_render = True
        if o.name in wheels:
            f, r, rad, tx = wheels[o.name]
            for s in (-1, 1):
                for y in (-f, r):
                    w = bpy.data.objects.new('w', bpy.data.objects['wheel_lo'].data); bpy.context.collection.objects.link(w); w.parent = o; w.location = (s * tx, y, rad); w.scale = (rad * .7, rad, rad); w.rotation_euler.z = 0 if s > 0 else math.pi
    sc = bpy.context.scene; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); bpy.context.collection.objects.link(cam); cam.location = (3.6, -25, 8.5); cam.rotation_euler = (math.radians(74), 0, 0); cam.data.lens = 42; sc.camera = cam
    li = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); li.data.energy = 3.5; li.rotation_euler = (.7, .3, -.5); bpy.context.collection.objects.link(li)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .65, .85, 1)
    bpy.ops.mesh.primitive_plane_add(size=200); bpy.context.object.data.materials.append(mat('steel'))
    for m, c in (('paint', (.6, .03, .12, 1)),): MAT[m].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = c
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'; sc.render.resolution_x = 1500; sc.render.resolution_y = 720; sc.render.filepath = argv[1]; bpy.ops.render.render(write_still=True)
