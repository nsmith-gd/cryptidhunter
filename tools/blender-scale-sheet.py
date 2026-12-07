# #367 Blender (headless) scale sheet for a creature: imports a glTF exported from the game (three.js GLTFExporter of the
# built model, in the browser), renders orthographic side and front views at 1000 px across 2.2 m (454.5 px per metre).
# Usage: blender -b -P tools/blender-scale-sheet.py -- model.glb out-prefix   (writes out-prefix-side.png, -front.png)
# Needs python3-numpy for the glTF importer. The grid and labels are drawn afterwards from that scale.
import bpy, sys, math
argv = sys.argv[sys.argv.index('--') + 1:]
glb, out = argv[0], argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
for mat in bpy.data.materials:
    if mat.use_nodes:
        for n in mat.node_tree.nodes:
            if n.type == 'TEX_IMAGE': n.interpolation = 'Closest'
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False
sc.render.resolution_x, sc.render.resolution_y = 1000, 800
sc.render.film_transparent = False
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.012, 0.016, 0.05, 1); world.node_tree.nodes['Background'].inputs[1].default_value = 1.6
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.2; sun.data.color = (1.0, 0.85, 0.6)
sun.rotation_euler = (math.radians(50), 0, math.radians(35)); sc.collection.objects.link(sun)
rim = bpy.data.objects.new('rim', bpy.data.lights.new('rim', 'SUN')); rim.data.energy = 1.5; rim.data.color = (0.45, 0.45, 0.9)
rim.rotation_euler = (math.radians(60), 0, math.radians(200)); sc.collection.objects.link(rim)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.2   # 1000 px across 2.2 m: 454.5 px per metre
# glTF Y-up becomes Blender Z-up; the game's -Z (the creature's forward) becomes Blender +Y.
for name, loc, rot in [('side', (4, 0, 0.75), (math.radians(90), 0, math.radians(90))), ('front', (0, 4, 0.75), (math.radians(90), 0, math.radians(180)))]:
    cam.location = loc; cam.rotation_euler = rot
    sc.render.filepath = f'{out}-{name}.png'
    bpy.ops.render.render(write_still=True)
