# Rolln Texas - what is behind the windows: twelve small rooms, rendered from the exact spot the game's window shader expects
# blender --background --python rooms.py -- <outdir>
import bpy, sys, math, random, numpy as np
out = sys.argv[sys.argv.index('--') + 1]; N = 384; W, H, D = 4.0, 3.4, 4.6
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.render.resolution_x = sc.render.resolution_y = N; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.6, .7, .85, 1); sc.world.node_tree.nodes['Background'].inputs[1].default_value = .25
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
# the room is drawn as a unit square opening; the pixel aspect stretches it. Back wall comes out half as large.
cam.location = (0, -D, H / 2); cam.rotation_euler = (math.pi / 2, 0, 0); cam.data.angle = 2 * math.atan(W / 2 / D); sc.render.pixel_aspect_x = 1; sc.render.pixel_aspect_y = 1
M = {}
def mat(c, r=.6, m=0, e=0):
    k = (tuple(c), r, m, e)
    if k in M: return M[k]
    x = bpy.data.materials.new('m'); x.use_nodes = True; b = x.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = m
    if e: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = e
    M[k] = x; return x
objs = []
def box(x, y, z, sx, sy, sz, c, r=.6, m=0, e=0, rz=0):  # centre x, y; z = bottom
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + sz / 2), rotation=(0, 0, rz)); o = bpy.context.object; o.scale = (sx, sy, sz); o.data.materials.append(mat(c, r, m, e)); objs.append(o); return o
def cyl(x, y, z, r1, h, c, r=.5, m=0, e=0, r2=None, v=14):
    bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r1, radius2=r1 if r2 is None else r2, depth=h, location=(x, y, z + h / 2)); o = bpy.context.object; o.data.materials.append(mat(c, r, m, e)); bpy.ops.object.shade_auto_smooth(); objs.append(o); return o
def ball(x, y, z, r, c, ro=.6, e=0, s=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=r, location=(x, y, z)); o = bpy.context.object; o.scale = s; o.data.materials.append(mat(c, ro, 0, e)); bpy.ops.object.shade_smooth(); objs.append(o)
def lamp(x, y, z, p, c=(1, .8, .58), s=.6):
    d = bpy.data.lights.new('l', 'AREA'); d.energy = p; d.color = c; d.size = s; o = bpy.data.objects.new('l', d); o.location = (x, y, z); sc.collection.objects.link(o); objs.append(o)
def shell(wall, floor, ceil=(.8, .78, .74), side=None, planks=False):
    box(0, D + .05, 0, W, .1, H, wall, .85); [box(s * (W / 2 + .05), D / 2, 0, .1, D, H, side or wall, .85) for s in (-1, 1)]; box(0, D / 2, H, W, D, .1, ceil, .9); box(0, D / 2, -.1, W, D, .1, floor, .45)
    if planks:
        for i in range(17): box(-W / 2 + i * .25, D / 2, 0, .012, D, .002, tuple(v * .4 for v in floor))
    box(0, D - .02, 0, W, .05, .14, (.75, .72, .66)); 
R = random.Random(4); P = R.choice; U = R.uniform
COL = [(.55, .07, .05), (.05, .16, .38), (.75, .52, .12), (.08, .3, .18), (.7, .66, .6), (.06, .06, .08), (.5, .24, .1), (.65, .2, .32), (.2, .45, .5)]
def shelf(x, y, w, n, fill, dz=.46, c=(.3, .17, .08), z0=.25, turn=0):
    for i in range(n): 
        z = z0 + i * dz; box(x if not turn else x, y, z - .03, w if not turn else .36, .36 if not turn else w, .035, c); 
        if fill: fill(x, y, z, w, turn)
def goods(x, y, z, w, turn):
    q = -w / 2 + .08
    while q < w / 2 - .06:
        s = U(.07, .16); h = U(.14, .34); c = P(COL); a, b = (x + q, y) if not turn else (x, y + q)
        box(a, b, z, s * .85 if not turn else .2, .2 if not turn else s * .85, h, c, .4) if R.random() < .6 else cyl(a, b, z, s * .4, h, c, .25); q += s + .015
def bottles(x, y, z, w, turn):
    q = -w / 2 + .08
    while q < w / 2 - .05: 
        c = P([(.45, .2, .03), (.06, .22, .08), (.4, .03, .03), (.7, .6, .35), (.1, .2, .35)]); a, b = (x + q, y) if not turn else (x, y + q); cyl(a, b, z, .042, .22, c, .1); cyl(a, b, z + .22, .016, .1, c, .1, v=8); q += .105
def spots(n, y, p=55, c=(1, .84, .64)):
    for i in range(n): x = (i - (n - 1) / 2) * W / n; cyl(x, y, H - .16, .06, .16, (.05, .05, .05), .4); lamp(x, y, H - .2, p, c, .18)
def panel(y, p=90, c=(.92, .96, 1)): box(0, y, H - .03, 1.5, .5, .02, (1, 1, 1), .5, 0, 5); lamp(0, y, H - .06, p, c, 1.2)
def person(x, y, top, pant, h=1):
    cyl(x - .09, y, 0, .075, .85 * h, pant); cyl(x + .09, y, 0, .075, .85 * h, pant); cyl(x, y, .82 * h, .16, .62 * h, top, r2=.2); ball(x, y, 1.62 * h, .115, (.55, .32, .2)); [cyl(x + s * .23, y, .8 * h, .05, .6 * h, top) for s in (-1, 1)]
def clothes(x, y, w):
    cyl(x, y, 1.5, .015, .01, (.6, .6, .6)); o = box(x, y, 1.52, w, .025, .025, (.7, .7, .72), .2, 1); [box(x + s * w / 2, y, 0, .03, .03, 1.53, (.7, .7, .72), .2, 1) for s in (-1, 1)]
    q = -w / 2 + .08
    while q < w / 2 - .05: box(x + q, y, 1.5 - U(.7, .95), .045, .42, .8, P(COL), .9, rz=U(-.1, .1)); q += .075
def manq(x, y, c, c2): cyl(x, y, 0, .2, .04, (.1, .1, .1)); cyl(x, y, 0, .02, 1, (.7, .7, .7), .2, 1); cyl(x, y, .75, .17, .35, c2, r2=.15); cyl(x, y, 1.05, .14, .5, c, r2=.21); ball(x, y, 1.75, .1, (.85, .82, .78), .3)
def chair(x, y, c, s=1): box(x, y, .42, .42 * s, .42, .06, c); box(x, y + .2, .42, .42 * s, .05, .5, c); [box(x + a * .18 * s, y + b * .18, 0, .035, .035, .42, (.08, .08, .08)) for a in (-1, 1) for b in (-1, 1)]
def pic(x, z, w, h, c): box(x, D - .03, z, w, .04, h, (.08, .06, .05)); box(x, D - .055, z + .05, w - .1, .02, h - .1, c); box(x - w * .1, D - .068, z + .1, w * .4, .01, h * .4, P(COL))
def plant(x, y, s=1): 
    cyl(x, y, 0, .15 * s, .3 * s, (.5, .22, .12), r2=.2 * s)
    for i in range(16): ball(x + U(-.24, .24) * s, y + U(-.2, .2) * s, (.5 + U(0, .55)) * s, .12 * s, (.06, .2 + U(0, .12), .05), .5, 0, (.35, 1, 1.4))
def r0(): # clothes and boots
    shell((.62, .55, .45), (.32, .19, .1), planks=True); clothes(-1.1, 2.6, 1.3); clothes(1.1, 3.2, 1.3); shelf(0, D - .25, 3.4, 4, lambda *a: [box(a[0] + q * .24 - 1.5, a[1], a[2], .2, .26, U(.06, .2), P(COL), .9) for q in range(13)], .5, z0=.9); manq(-1.35, .75, (.55, .08, .06), (.05, .1, .25)); manq(1.2, .8, (.8, .75, .65), (.25, .13, .06)); spots(3, 1.2); spots(3, 3.2, 45)
def r1(): # guitars and records
    shell((.14, .1, .13), (.2, .12, .07), (.2, .18, .18), planks=True)
    for i in range(6):
        for z in (1.0, 2.05): x = -1.6 + i * .64; c = P([(.6, .1, .04), (.75, .45, .1), (.05, .05, .06), (.1, .3, .45), (.8, .75, .6)]); ball(x, D - .12, z + .2, .17, c, .15, 0, (1, .25, 1)); ball(x, D - .12, z + .42, .13, c, .15, 0, (1, .25, 1)); box(x, D - .12, z + .5, .05, .04, .55, (.2, .1, .05)); box(x, D - .12, z + 1.02, .08, .04, .14, (.1, .05, .03))
    for x in (-1, 1): box(x, 2.2, 0, 1.4, 1, .8, (.3, .17, .08)); [box(x - .6 + i * .075, 2.2, .8, .02, .85, .24, P(COL)) for i in range(17)]
    box(-1.55, 3.6, 0, .6, .5, .9, (.05, .05, .05)); box(-1.55, 3.33, .1, .5, .02, .7, (.2, .2, .2)); spots(3, 1.6, 50, (1, .7, .5)); spots(3, 3.7, 60, (1, .75, .6)); box(0, D - .03, 2.95, 1.6, .03, .06, (1, .1, .4), .5, 0, 9)
def r2(): # diner
    shell((.72, .3, .24), (.75, .73, .7), side=(.8, .76, .68))
    for i in range(8):
        for j in range(9):
            if (i + j) % 2: box(-1.75 + i * .5, .25 + j * .5, 0, .5, .5, .003, (.05, .05, .06), .2)
    box(0, 3.3, 0, 3.6, .5, 1.02, (.6, .08, .07), .3); box(0, 3.25, 1.02, 3.7, .66, .06, (.85, .83, .8), .15); [box(0, 3.04, z, 3.6, .02, .04, (.85, .85, .85), .1, 1) for z in (.2, .4, .6)]
    for x in (-1.4, -.7, 0, .7, 1.4): cyl(x, 2.7, 0, .03, .68, (.8, .8, .8), .15, 1); cyl(x, 2.7, .68, .19, .09, (.6, .05, .05), .25)
    shelf(0, D - .2, 3.2, 3, goods, .5, (.7, .7, .7), 1.4); person(.5, 3.85, (.85, .85, .85), (.1, .1, .1)); box(-1.35, 1, .7, .9, .7, .05, (.85, .83, .8), .2); cyl(-1.35, 1, 0, .05, .7, (.7, .7, .7), .2, 1); box(1.35, 1, .7, .9, .7, .05, (.85, .83, .8), .2); cyl(1.35, 1, 0, .05, .7, (.7, .7, .7), .2, 1); [box(s * 1.35, 1.65, .0, 1, .2, 1.05, (.55, .06, .05), .3) for s in (-1, 1)]; spots(4, 2.6, 40); panel(1, 70, (1, .9, .75))
def r3(): # liquor and groceries
    shell((.7, .72, .7), (.55, .53, .5)); shelf(0, D - .2, 3.7, 5, bottles, .47, (.75, .75, .75)); [shelf(s * 1.78, 2.5, 3, 5, goods, .47, (.75, .75, .75), .25, 1) for s in (-1, 1)]; box(0, 2.3, 0, .8, 1.8, .14, (.3, .3, .3)); shelf(-.0, 1.45, .8, 3, goods, .4, (.7, .7, .7), .3); box(0, 1.65, 0, .8, .03, 1.4, (.7, .7, .7)); shelf(0, 2.6, .8, 3, goods, .4, (.7, .7, .7), .3); panel(1.2, 110); panel(3.2, 110)
def r4(): # barber
    shell((.16, .3, .3), (.3, .28, .26), side=(.2, .34, .34)); [box((-1 + i) * 1.25, D - .03, 1, .8, .03, 1.2, (.8, .85, .85), .03, 1) for i in range(3)]; box(0, D - .25, .75, 3.7, .45, .07, (.35, .2, .1)); [bottles((-1 + i) * 1.2, D - .2, .82, .5, 0) for i in range(3)]
    for x in (-1.2, 0, 1.2): cyl(x, 2.7, 0, .24, .06, (.7, .7, .7), .15, 1); cyl(x, 2.7, 0, .06, .5, (.7, .7, .7), .15, 1); box(x, 2.7, .5, .55, .55, .16, (.4, .05, .04), .3); box(x, 2.95, .6, .5, .12, .72, (.4, .05, .04), .3); [box(x + s * .3, 2.7, .74, .06, .45, .06, (.75, .75, .75), .2, 1) for s in (-1, 1)]
    person(.5, 3.2, (.8, .8, .78), (.06, .07, .1)); spots(4, 2, 48); spots(3, 3.8, 46)
def r5(): # gallery, plants, coffee
    shell((.8, .78, .74), (.42, .27, .15), planks=True); pic(-1, 1.2, 1, 1.3, (.1, .25, .4)); pic(.25, 1.3, .8, 1, (.75, .4, .15)); pic(1.3, 1.2, .7, 1.2, (.5, .1, .1)); box(.9, 3, 0, 1.6, .55, 1.05, (.25, .14, .07)); box(.9, 3, 1.05, 1.7, .65, .05, (.75, .72, .68), .15); box(1.2, 3, 1.1, .5, .4, .42, (.7, .7, .72), .15, 1); person(.55, 3.6, (.12, .2, .14), (.05, .05, .06)); cyl(-1, 1.6, .7, .38, .04, (.35, .2, .1)); cyl(-1, 1.6, 0, .03, .7, (.05, .05, .05)); chair(-1.55, 1.9, (.05, .05, .05)); chair(-.45, 1.7, (.05, .05, .05)); plant(1.55, .8, 1.3); plant(-1.6, 3.9, 1.5); spots(3, 1.3, 50); spots(3, 3.4, 55)
def r6(): # living room
    shell((.55, .47, .36), (.36, .22, .12), planks=True); box(0, 3.7, .1, 2.1, .8, .35, (.16, .24, .3), .95); box(0, 4.1, .1, 2.1, .22, .85, (.16, .24, .3), .95); [box(s * 1.05, 3.7, .1, .2, .8, .58, (.16, .24, .3), .95) for s in (-1, 1)]; box(-.5, 3.75, .45, .4, .15, .35, (.75, .45, .12), .9); box(.6, 3.75, .45, .4, .15, .35, (.7, .66, .58), .9); box(0, 2.6, 0, 2.6, 1.6, .015, (.5, .2, .14), .95); box(0, 2.5, .3, 1.1, .55, .05, (.25, .14, .07)); [box(a * .5, 2.5 + b * .2, 0, .05, .05, .3, (.1, .06, .03)) for a in (-1, 1) for b in (-1, 1)]; pic(-.6, 1.55, .9, .7, (.15, .3, .35)); pic(.6, 1.5, .7, .9, (.6, .45, .3)); cyl(1.6, 4.1, 0, .02, 1.5, (.1, .1, .1)); cyl(1.6, 4.1, 1.45, .2, .28, (1, .75, .45), .5, 0, 5, .13); lamp(1.5, 3.9, 1.5, 38, (1, .7, .4), .3); lamp(0, 2, H - .1, 60, (1, .78, .55), .5); plant(-1.6, 4, 1.3)
def r7(): # office
    shell((.72, .74, .76), (.2, .23, .27), (.85, .86, .87)); 
    for y in (1.6, 3.4):
        for x in (-1, 1): box(x, y, .7, 1.5, .75, .04, (.75, .72, .66), .4); [box(x + s * .7, y, 0, .04, .7, .7, (.6, .6, .62)) for s in (-1, 1)]; box(x, y + .15, .78, .6, .03, .36, (.03, .03, .04), .15); box(x, y + .13, .8, .56, .01, .32, (.25, .5, .8), .3, 0, 1.2); box(x, y + .15, .74, .2, .14, .02, (.1, .1, .1)); chair(x, y - .5, (.05, .06, .08))
    box(-1.5, D - .25, 0, .9, .4, 1.5, (.6, .6, .62)); pic(.6, 1.4, 1.5, .9, (.8, .82, .84)); plant(1.6, 4.2, 1.3); panel(1.3, 95); panel(3.3, 95)
def r8(): # bedroom
    shell((.38, .42, .46), (.4, .3, .22), side=(.42, .45, .48)); box(0, 3.4, .1, 1.7, 2, .32, (.75, .72, .66), .95); box(0, 3.1, .4, 1.75, 1.4, .1, (.3, .1, .12), .95); [box(s * .42, 4.1, .44, .65, .4, .16, (.85, .83, .8), .95) for s in (-1, 1)]; box(0, D - .08, .1, 1.9, .1, 1.1, (.24, .13, .07)); [box(s * 1.25, 4.2, 0, .45, .4, .5, (.24, .13, .07)) for s in (-1, 1)]; [cyl(s * 1.25, 4.2, .72, .15, .22, (1, .72, .42), .5, 0, 5, .1) for s in (-1, 1)]; [lamp(s * 1.25, 4, .95, 22, (1, .66, .36), .2) for s in (-1, 1)]; pic(0, 1.6, 1.3, .8, (.5, .4, .28)); lamp(0, 2, H - .1, 30, (1, .8, .6), .5)
def r9(): # kitchen
    shell((.76, .7, .56), (.5, .42, .34)); box(0, 4.25, 0, 3.8, .6, .88, (.2, .32, .28)); box(0, 4.22, .88, 3.9, .68, .05, (.8, .78, .74), .2); [box(-1.45 + i * .72, 4.4, 1.6, .66, .34, .8, (.2, .32, .28)) for i in (0, 1, 3, 4)]; box(1.5, 4.1, 0, .7, .7, 1.9, (.8, .81, .82), .25, .6); box(0, 4.2, 0, .65, .72, .92, (.75, .75, .77), .2, .8); box(0, 4.35, 1.75, .7, .45, .2, (.7, .7, .72), .2, 1); cyl(-.4, 2.3, .72, .6, .05, (.45, .27, .14)); cyl(-.4, 2.3, 0, .05, .72, (.2, .12, .07)); chair(-1.1, 2.6, (.6, .2, .1)); chair(.35, 2.5, (.6, .2, .1)); cyl(-.4, 2.3, H - 1.2, .22, .2, (.85, .3, .1), .4, r2=.08); lamp(-.4, 2.3, H - 1.24, 40, (1, .78, .5), .25); lamp(.5, 3, H - .1, 55, (1, .85, .68), .5)
def r10(): # books and desk
    shell((.3, .2, .14), (.26, .15, .08), (.5, .45, .4), planks=True); shelf(0, D - .2, 3.8, 6, goods, .48, (.2, .11, .05), .2); box(.2, 2.6, .72, 1.6, .75, .06, (.28, .15, .07), .3); [box(.2 + s * .7, 2.6, 0, .1, .65, .72, (.28, .15, .07)) for s in (-1, 1)]; chair(.2, 3.2, (.25, .08, .05), 1.2); cyl(.75, 2.6, .78, .02, .3, (.7, .55, .2), .2, 1); cyl(.75, 2.6, 1.05, .16, .14, (.1, .5, .25), .3, 0, 2, .08); lamp(.7, 2.5, 1.05, 16, (1, .75, .4), .2); lamp(0, 2.2, H - .1, 65, (1, .74, .48), .5); box(-1.4, 1.6, .0, .75, .75, .42, (.35, .1, .06), .4); box(-1.4, 1.95, .4, .75, .15, .5, (.35, .1, .06), .4)
def r11(): # meeting room
    shell((.55, .58, .6), (.16, .17, .19), (.8, .8, .8), side=(.7, .72, .73)); box(0, 2.6, .72, 1.5, 2.6, .06, (.2, .12, .07), .15); box(0, 2.6, 0, .5, 1.6, .72, (.08, .08, .08)); [chair(s * 1.1, y, (.06, .06, .07)) for s in (-1, 1) for y in (1.7, 2.6, 3.5)]; box(0, D - .04, 1.1, 1.8, .05, 1, (.02, .02, .03), .1); box(0, D - .07, 1.15, 1.7, .01, .9, (.15, .35, .6), .3, 0, 1); person(-1.45, 3.9, (.08, .12, .22), (.05, .05, .06)); person(1.4, 1.4, (.6, .6, .62), (.08, .08, .1)); panel(1.4, 85, (1, .95, .88)); panel(3.2, 85, (1, .95, .88))
rows = []
for i, f in enumerate([r0, r1, r2, r3, r4, r5, r6, r7, r8, r9, r10, r11]):
    f(); sc.render.filepath = f'{out}/r{i}.png'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(f'{out}/r{i}.png'); a = np.empty(N * N * 4, np.float32); im.pixels.foreach_get(a); rows.append(a.reshape(N, N, 4)[::-1])
    for o in objs: bpy.data.objects.remove(o)
    objs.clear()
A = np.concatenate(rows, 0); im = bpy.data.images.new('rooms', N, N * 12, alpha=False); im.pixels.foreach_set(A[::-1].ravel()); im.file_format = 'WEBP'; im.filepath_raw = f'{out}/rooms.webp'; im.save(quality=84)
S2 = np.ones((N * 3, N * 4, 4), np.float32)
for i, r in enumerate(rows): S2[(i // 4) * N:(i // 4 + 1) * N, (i % 4) * N:(i % 4 + 1) * N] = r
im = bpy.data.images.new('sheet', N * 4, N * 3); im.pixels.foreach_set(S2[::-1].ravel()); im.file_format = 'JPEG'; im.filepath_raw = f'{out}/sheet.jpg'; im.save()
