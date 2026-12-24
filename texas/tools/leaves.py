# Rolln Texas - a leafy oak twig and a palm frond, modelled leaf by leaf and rendered flat for the tree cards
# blender --background --python leaves.py -- <outdir>
import bpy, bmesh, sys, math, random
from mathutils import Vector, Matrix
out = sys.argv[sys.argv.index('--') + 1]; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; R = random.Random(11)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.quality = 88
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
su = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); su.data.energy = 1.5; su.data.angle = .6; su.rotation_euler = (.5, .4, 0); sc.collection.objects.link(su)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2; cam.location = (0, 0, 5); sc.collection.objects.link(cam); sc.camera = cam
def mat(c):
    m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = .55; return m
def obj(bm, mats):
    me = bpy.data.meshes.new('x'); bm.to_mesh(me); bm.free(); [me.materials.append(m) for m in mats]; o = bpy.data.objects.new('x', me); sc.collection.objects.link(o); [setattr(p, 'use_smooth', True) for p in me.polygons]; return o
def leaf(bm, M, l, wd, mi, fold=.25, n=6):
    rows = []
    for i in range(n + 1):
        t = i / n; k = math.sin(math.pi * min(1, t * .92 + .08)) ** .8 * wd * (1 + .12 * math.sin(t * 19)); z = -.18 * l * t * t; rows.append([bm.verts.new(M @ Vector(p)) for p in ((-k, t * l, z + k * fold), (0, t * l, z), (k, t * l, z + k * fold))])
    for a, b in zip(rows, rows[1:]):
        for j in (0, 1): f = bm.faces.new((a[j], a[j + 1], b[j + 1], b[j])); f.material_index = mi
def stick(bm, a, b, r0, r1, mi):
    q = (b - a).to_track_quat('Z', 'Y'); A = [bm.verts.new(a + q @ Vector((math.cos(k * 1.257) * r0, math.sin(k * 1.257) * r0, 0))) for k in range(5)]; B = [bm.verts.new(b + q @ Vector((math.cos(k * 1.257) * r1, math.sin(k * 1.257) * r1, 0))) for k in range(5)]
    for k in range(5): f = bm.faces.new((A[k], A[(k + 1) % 5], B[(k + 1) % 5], B[k])); f.material_index = mi
G = [mat(c) for c in ((.045, .10, .018), (.07, .15, .025), (.11, .20, .035), (.17, .25, .05), (.24, .27, .07))] + [mat((.13, .09, .055))]
bm = bmesh.new()
for i in range(17):
    a = R.random() * math.tau; d = math.sqrt(R.random()) * .42; p = Vector((math.cos(a) * d * .3, math.sin(a) * d * .3, -.3)); e = Vector((math.cos(a) * (d + .28), math.sin(a) * (d + .28), R.uniform(-.25, .3))); stick(bm, p, e, .014, .005, 5)
    for k in range(17):
        t = R.uniform(.25, 1.05); q = p.lerp(e, t); an = a + R.uniform(-1.5, 1.5); M = Matrix.Translation(q) @ Matrix.Rotation(an - math.pi / 2, 4, 'Z') @ Matrix.Rotation(R.uniform(-.7, .5), 4, 'X') @ Matrix.Rotation(R.uniform(-.8, .8), 4, 'Y'); leaf(bm, M, R.uniform(.13, .22), R.uniform(.028, .045), min(4, max(0, int(R.gauss(1.7 + e.z * 2, 1)))))
o = obj(bm, G); sc.render.resolution_x = sc.render.resolution_y = 512; sc.render.filepath = out + '/leaf.webp'; bpy.ops.render.render(write_still=True); bpy.data.objects.remove(o)
# palm frond: 1 wide, 4 long, root at the bottom
P = [mat(c) for c in ((.06, .12, .025), (.09, .17, .035), (.14, .21, .05), (.23, .22, .08))] + [mat((.28, .24, .10))]
bm = bmesh.new(); stick(bm, Vector((0, -2, 0)), Vector((0, 1.9, 0)), .035, .006, 4)
for i in range(88):
    t = i / 87; y = -1.78 + t * 3.6; ln = .62 * math.sin(math.pi * min(1, .16 + t * .8)) ** .7
    for s in (-1, 1):
        an = -s * (1.02 - t * .62 + R.uniform(-.07, .07)); M = Matrix.Translation((0, y, 0)) @ Matrix.Rotation(an, 4, 'Z') @ Matrix.Rotation(R.uniform(-.25, .1), 4, 'X') @ Matrix.Rotation(s * R.uniform(.1, .6), 4, 'Y'); leaf(bm, M, ln * R.uniform(.88, 1.05), .017, 3 if R.random() < .1 else R.choice((0, 1, 1, 2)), .5, 5)
o = obj(bm, P); cam.data.ortho_scale = 4; sc.render.resolution_x = 256; sc.render.resolution_y = 1024; sc.render.filepath = out + '/frond.webp'; bpy.ops.render.render(write_still=True)
