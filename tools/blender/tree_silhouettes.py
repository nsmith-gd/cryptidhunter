# #363 Blender silhouette sheet + triangle audit for the Oro-Medonte tree set.
# Run: blender -b -P tools/blender/tree_silhouettes.py -- <oro-trees.glb> <out.png> <out.json>
# Imports the prototypes exported by tools/export-t363-trees.mjs, lays them out in two bands (four species each:
# variants 0, 1, 2 and the sapling, then a 1.75 m figure), and renders them as flat dark shapes against the
# Oro-Medonte afternoon sky colour (Workbench, orthographic, front view): the look bible's "silhouettes dark against a
# lit background" test. Writes each prototype's triangle count and size to the JSON.
import bpy, sys, json

argv = sys.argv[sys.argv.index('--') + 1:]
glb, out_png, out_json = argv[0], argv[1], argv[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)

SPECIES = ['maple', 'oak', 'beech', 'whitePine', 'hemlock', 'birch', 'aspen', 'cedar']
objs = {o.name.split('.')[0]: o for o in bpy.context.scene.objects if o.type == 'MESH'}
audit = {}
dg = bpy.context.evaluated_depsgraph_get()
for name, o in objs.items():
    me = o.evaluated_get(dg).to_mesh()
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    audit[name] = {'triangles': tris, 'size_m': [round(d, 2) for d in o.dimensions]}
    o.evaluated_get(dg).to_mesh_clear()

CELL, BAND = 15.0, 34.0
def put(o, x, z):
    o.location = (x, 0, z); o.rotation_euler = (1.5708, 0, 0)   # glTF Y-up was imported as Z-up; reset to upright
    o.rotation_mode = 'XYZ'

for o in objs.values(): o.hide_render = True
col_x = 0.0
for i, sp in enumerate(SPECIES):
    band, slot = divmod(i, 4)
    x0 = slot * CELL * 5.2
    keys = [f'{sp}:0', f'{sp}:1', f'{sp}:2', f'sapling:{sp}']
    for j, k in enumerate(keys):
        o = objs.get(k)
        if not o: continue
        o.hide_render = False
        put(o, x0 + j * CELL, -band * BAND)
        o.color = (0.06, 0.06, 0.08, 1)
    # A 1.75 m figure for scale, then the species name under the group.
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x0 + 4 * CELL - 4, 0, -band * BAND + 0.875))
    fig = bpy.context.object; fig.scale = (0.45, 0.3, 1.75); fig.color = (0.5, 0.08, 0.06, 1)
    bpy.ops.object.text_add(location=(x0 - 5, 0, -band * BAND - 3.2), rotation=(1.5708, 0, 0))
    t = bpy.context.object; t.data.body = sp.upper(); t.data.size = 2.2; t.color = (0.06, 0.06, 0.08, 1)

scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'FLAT'
scene.display.shading.color_type = 'OBJECT'
scene.display.shading.show_shadows = False
scene.world = bpy.data.worlds.new('sky'); scene.world.color = (0.20, 0.27, 0.63)   # #8090d0 in linear
scene.display_settings.display_device = 'sRGB'; scene.view_settings.view_transform = 'Standard'
cam_data = bpy.data.cameras.new('cam'); cam_data.type = 'ORTHO'
width = 4 * CELL * 5.2
cam_data.ortho_scale = width
cam = bpy.data.objects.new('cam', cam_data); scene.collection.objects.link(cam)
cam.location = (width / 2 - CELL * 0.8, -200, -BAND / 2 + 12); cam.rotation_euler = (1.5708, 0, 0)
cam_data.clip_end = 1000
scene.camera = cam
scene.render.resolution_x, scene.render.resolution_y = 3000, int(3000 * (2 * BAND + 6) / width)
scene.render.filepath = out_png
bpy.ops.render.render(write_still=True)
with open(out_json, 'w') as f: json.dump(audit, f, indent=1, sort_keys=True)
print('silhouettes', out_png, 'prototypes', len(audit))
