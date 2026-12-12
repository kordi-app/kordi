"""Run from the client with Blender MCP after exporting bases. Use batch="expansion", "residents" or "collection"."""
from pathlib import Path
from math import sin, cos
import runpy
import bpy
from mathutils import Vector

root = Path.cwd()
base = root / 'scripts/model-fish-collection.py'
shared = runpy.run_path(str(base))
batch = globals().get("batch", "expansion")
assert batch in {"expansion", "residents", "collection"}
residents = batch == "residents"
ids = shared['FISH_RESIDENTS' if residents else 'FISH_EXPANSION']
if residents:
    shared['FISH_ROAM'].update(['bonito', 'ayu', 'lenok', 'capelin', 'cherrySalmon', 'stripedShiner', 'icefish'])
    shared['FISH_EELS'].update(['riverEel', 'loach', 'snakehead', 'spinedLoach', 'barracuda'])
shared['FISH_ROAM'].update(['arcticChar', 'pollock', 'mandarinFish', 'bitterling'])
shared['FISH_EELS'].add('catfish')
shared['FISH_FLAT'].add('moorishIdol')
FISH_BASE = Path(globals().get("bases",shared['FISH_BASE']))
if batch == "collection":
    ids = sorted(p.stem for p in FISH_BASE.glob("*.glb") if p.stem not in
                 {*shared["FISH_EXPANSION"], *shared["FISH_RESIDENTS"], *shared["FISH_HEROES"]})
    assert len(ids) == 40
fish_surface = shared['fish_surface']
fish_shape_keys = shared['fish_shape_keys']

scene = bpy.data.scenes.new(f"Kordi · {len(ids)} new residents")
bpy.context.window.scene = scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 640, 384
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 95
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new("Soft sky")
scene.world.color = (.36,.39,.44)
def attach(name, data, pos):
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = pos
    obj.rotation_euler = (-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    return obj
cam = attach('Field guide',bpy.data.cameras.new('Guide'),(1,-7,1.12))
scene.camera = cam
cam.data.type = 'ORTHO'
for pos,energy,color in [((3,-4,5),370,(1,.94,.83)),((-3,-2,1),110,(.72,.87,1)),((-2,3,4),390,(.62,.94,1))]:
    lamp=attach('Softbox',bpy.data.lights.new('Softbox','AREA'),pos)
    lamp.data.energy, lamp.data.size, lamp.data.color = energy,4,color
objects=[]
for name in sorted(ids, key=lambda name: name not in ("arcticChar","pollock")):
    bpy.ops.import_scene.gltf(filepath=str(FISH_BASE / (name+'.glb')))
    obj=bpy.context.selected_objects[0]
    assert obj.name == name
    bounds=fish_surface(name,obj)
    fish_shape_keys(name,obj,bounds)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    dest=root/'public/world/fish'
    bpy.ops.export_scene.gltf(filepath=str(dest/'models'/(name+'.glb')),export_format='GLB',use_selection=True,use_active_scene=True,export_vertex_color='MATERIAL',export_morph=True,export_morph_normal=False,export_animations=False)
    # Reveal the upper surface of flattened species without turning the upright seahorse.
    pitch = {"crayfish":1., "stingray":.62, "flyingfish":.46, "seaRobin":.51}.get(name,.22)
    cam.location = (1.6,-7*cos(pitch),7*sin(pitch))
    cam.rotation_euler = (-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.ortho_scale=max(bounds[2]*1.14,(bounds[4]*cos(pitch)+bounds[3]*sin(pitch))*1.91)
    scene.render.filepath=str(dest/(name+'.webp'))
    bpy.ops.render.render(write_still=True)
    obj.hide_render=True
    objects.append(obj)
for i,obj in enumerate(objects):
    obj.hide_render=False
    if batch == "collection":
        obj.location = ((i%8-3.5)*2.6,0,(2-i//8)*1.75)
        continue
    obj.location = (((i%6)-2.5)*2.6,0,(2-i//6)*1.75) if residents else (((i%4)-1.5)*2.6,0,(.5-i//4)*1.75)
cam.location = (0, -11, 1.8)
cam.rotation_euler = (-cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.ortho_scale=22 if batch == "collection" else 16 if residents else 11
bpy.data.libraries.write(str(root/'art/piano-world'/f'fish-{batch}.blend'),{scene},compress=True)
print('Completed',ids)
