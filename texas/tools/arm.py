# Rolln Texas - the robot arm on the chair, in five moving pieces. Every piece starts at its own joint and runs along +Z; joints turn about X.
# blender --background --python arm.py -- <out.glb> [preview.png]
import os
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'models.py')).read(); exec(src[:src.index('def lerp(')])
def shell(p, z0, z1, w0, d0, w1, d1, m, x=0, y=0, n=20, k=3.2, mid=1.12):
    """a rounded, slightly swollen cover between two joints"""
    bm = bmesh.new(); rows = []
    for i in range(9):
        t = i / 8; s = 1 + (mid - 1) * math.sin(t * math.pi); e = .72 + .28 * min(1, min(t, 1 - t) * 6); w, d = (w0 + (w1 - w0) * t) * s * e, (d0 + (d1 - d0) * t) * s * e; r = []
        for j in range(n):
            a = j / n * math.tau; c, q = math.cos(a), math.sin(a); f = (abs(c) ** k + abs(q) ** k) ** (-1 / k); r.append(bm.verts.new((x + c * f * w, y + q * f * d, z0 + (z1 - z0) * t)))
        rows.append(r)
    for a, b in zip(rows, rows[1:]):
        for j in range(n): bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1]); return p.mesh(bm, m, 50)
def motor(p, r, l, z=0, ring='neon2'):
    p.cyl(0, 0, z, r, l, 'steel', 'X', 28, bev=.004); p.cyl(0, 0, z, r * .8, l + .012, 'dark', 'X', 24, bev=.003); p.cyl(0, 0, z, r * .34, l + .02, 'chrome', 'X', 16, bev=.002)
    for s in (-1, 1):
        p.cyl(s * l * .36, 0, z, r + .0016, .006, ring, 'X', 28)
        for i in range(6): a = i * math.tau / 6; p.cyl(s * (l / 2 + .007), math.cos(a) * r * .6, z + math.sin(a) * r * .6, .0035, .005, 'chrome', 'X', 6)
L1, L2 = .34, .32
b = Part('arm_base'); b.cyl(0, 0, -.074, .054, .012, 'neon2', n=28); b.cyl(0, 0, -.1, .05, .04, 'dark', n=28, bev=.006); b.cyl(0, 0, -.2, .024, .17, 'chrome', n=18); b.box(.02, 0, -.285, .1, .075, .05, 'dark', .01); b.box(.045, 0, -.16, .09, .035, .03, 'steel', .006, ry=.5)
r = Part('arm_turn'); r.cyl(0, 0, -.052, .05, .036, 'steel', n=28, bev=.005)
for s in (-1, 1):
    r.box(s * .045, 0, -.012, .012, .052, .07, 'steel', .005); b.cyl(-.02 + s * .025, -.04, -.285, .007, .012, 'chrome', 'Y', 6)
b.tube([(0, .05, -.1), (.01, .075, -.17), (.05, .06, -.25), (.07, .03, -.29)], .008, 'rubber', 8); b.join(); r.join()
u = Part('arm_upper'); motor(u, .04, .078); shell(u, .024, L1 - .03, .026, .03, .02, .024, 'paint'); u.box(0, -.026, L1 * .5, .018, .016, L1 * .5, 'dark', .005); u.box(0, -.035, L1 * .5, .007, .003, L1 * .36, 'neon2', .001); u.tube([(.03, .02, .03), (.034, .034, .12), (.03, .032, .22), (.036, .012, L1 - .01)], .006, 'rubber', 8); u.tube([(-.03, .02, .03), (-.034, .034, .12), (-.03, .032, .22), (-.036, .012, L1 - .01)], .006, 'rubber', 8)
for z in (.1, .22): u.box(0, .0315, z, .062, .009, .014, 'steel', .003)
u.join()
f = Part('arm_fore'); motor(f, .034, .092); f.cyl(0, 0, .046, .024, .03, 'steel', n=20, bev=.003); shell(f, .05, L2 * .62, .024, .026, .018, .02, 'paint'); f.cyl(0, 0, L2 * .66, .0195, .03, 'dark', n=20, bev=.003); f.cyl(0, 0, L2 * .705, .0205, .007, 'neon2', n=20); shell(f, L2 * .72, L2 - .018, .018, .02, .015, .017, 'steel'); f.tube([(.034, .01, .01), (.03, .03, .08), (.02, .028, .17), (.012, .024, .24)], .005, 'rubber', 8); f.join()
h = Part('arm_hand'); motor(h, .022, .046); h.cyl(0, 0, .034, .019, .03, 'dark', n=20, bev=.003); h.cyl(0, 0, .0525, .03, .008, 'neon2', n=24); h.cyl(0, 0, .067, .031, .024, 'steel', n=24, r2=.036, bev=.003); h.cyl(0, 0, .082, .03, .008, 'dark', n=24); h.ball(0, 0, .084, .011, 'glass', sz=.6); h.cyl(0, 0, .0866, .0135, .003, 'chrome', n=18)
for i in range(3): a = i * math.tau / 3; h.box(math.sin(a) * .033, math.cos(a) * .033, .076, .018, .02, .024, 'dark', .004, rz=-a)
h.join()
g = Part('arm_finger'); g.cyl(0, 0, 0, .0085, .019, 'chrome', 'X', 14, bev=.001); g.box(0, .003, .021, .0125, .012, .04, 'paint', .003, rx=.16); g.cyl(0, .0062, .043, .0072, .016, 'steel', 'X', 12); g.box(0, .001, .063, .0115, .010, .042, 'paint', .003, rx=-.28); g.box(0, -.0065, .066, .0095, .005, .032, 'rubber', .002, rx=-.28); g.ball(0, -.0062, .084, .0062, 'rubber', n=10); g.join()
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=argv[0], export_format='GLB', export_texcoords=False, export_yup=True, export_apply=True, export_materials='EXPORT')
if len(argv) > 1:
    O = bpy.data.objects; O['arm_upper'].rotation_euler = (.5, 0, 0); E = Vector((0, -math.sin(.5) * L1, math.cos(.5) * L1)); O['arm_fore'].location = E; O['arm_fore'].rotation_euler = (1.9, 0, 0); W = E + Vector((0, -math.sin(1.9) * L2, math.cos(1.9) * L2)); O['arm_hand'].location = W; O['arm_hand'].rotation_euler = (1.5, 0, 0)
    for i in range(3):
        q = bpy.data.objects.new('fi', g.obs[0].data if i == 0 and False else O['arm_finger'].data); bpy.context.collection.objects.link(q); a = i * math.tau / 3; q.matrix_world = Matrix.Translation(W) @ Matrix.Rotation(1.5, 4, 'X') @ Matrix.Translation((math.sin(a) * .033, math.cos(a) * .033, .085)) @ Matrix.Rotation(-a, 4, 'Z') @ Matrix.Rotation(-.35, 4, 'X')
    O['arm_finger'].location = (0, 0, -5); sc = bpy.context.scene; cam = O.new('c', bpy.data.cameras.new('c')); bpy.context.collection.objects.link(cam); cam.location = (-1.25, -.75, .35); cam.rotation_euler = (Vector((0, -.2, .08)) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 60; sc.camera = cam
    li = O.new('s', bpy.data.lights.new('s', 'SUN')); li.data.energy = 3.5; li.rotation_euler = (.7, -.5, -.5); bpy.context.collection.objects.link(li); w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .65, .85, 1)
    MAT['paint'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.8, .8, .8, 1); sc.render.engine = 'CYCLES'; sc.cycles.samples = 32; sc.render.resolution_x = 1000; sc.render.resolution_y = 750; sc.render.filepath = argv[1]; bpy.ops.render.render(write_still=True)
