# Rolln Texas - a light version of the CC0 human (Quaternius Universal Base Characters) for the people on the street.
# blender --background --python ped.py -- man_plain.glb out.glb
import bpy, sys
argv = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=argv[0])
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    print('MESH', o.name, len(o.data.vertices), len(o.data.polygons), [m.name for m in o.data.materials], o.parent and o.parent.name)
    if len(o.data.vertices) < 900 or not o.vertex_groups: bpy.data.objects.remove(o); continue
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.0004); bpy.ops.object.mode_set(mode='OBJECT')
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = 2600 / len(o.data.polygons); m.use_symmetry = True; m.symmetry_axis = 'X'
    while o.modifiers[0].name != 'd': bpy.ops.object.modifier_move_up(modifier='d')
    bpy.ops.object.modifier_apply(modifier='d')
    for p in o.data.polygons: p.use_smooth = True
    o.data.materials.clear(); print('NOW', len(o.data.vertices), len(o.data.polygons))
bpy.ops.export_scene.gltf(filepath=argv[1], export_format='GLB', export_texcoords=False, export_animations=False, export_materials='NONE', export_skins=True, export_yup=True)
