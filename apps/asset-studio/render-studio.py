"""Render a standalone model.glb in a disposable Blender session."""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

preset, yaw, pitch, background = sys.argv[sys.argv.index("--") + 1:]
azimuth, elevation = math.radians(float(yaw)), math.radians(float(pitch))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=str(Path.cwd() / "model.glb"), import_pack_images=True)
# Imported lamps, cameras and other scenes must not change the studio rig.
for obj in list(scene.objects):
    if obj.type in {"LIGHT", "CAMERA"}:
        obj.hide_render = True
bpy.context.view_layer.update()
depsgraph = bpy.context.evaluated_depsgraph_get()
points = [item.matrix_world @ Vector(corner) for item in depsgraph.object_instances
          if item.object.type == "MESH" and not item.object.hide_render
          for corner in item.object.bound_box]
if not points:
    raise ValueError("No visible mesh")
low = Vector(map(min, zip(*points)))
high = Vector(map(max, zip(*points)))
size = (high - low).length
if not math.isfinite(size) or size <= 0:
    raise ValueError("Invalid model bounds")
# Keep the imported hierarchy, skin and pivots intact. Scale the studio around it.
center = (low + high) * .5
unit = size / .583
direction = Vector((math.sin(azimuth) * math.cos(elevation),
                    -math.cos(azimuth) * math.cos(elevation), math.sin(elevation)))
rotation = (-direction).to_track_quat("-Z", "Y")
camera = bpy.data.cameras.new("Product")
camera.lens = 65
camera.clip_start = size * .001
camera.clip_end = size * 200
view = bpy.data.objects.new("Product", camera)
scene.collection.objects.link(view)
scene.camera = view
view.rotation_euler = rotation.to_euler()
# Frame the full projected box, even for upright or unusually deep props.
corners = [rotation.inverted() @ (point - center) for point in points]
distance = max(z + 1.18 * max(abs(x), abs(y) * 16 / 9) * 2 * camera.lens / camera.sensor_width
               for x, y, z in corners)
view.location = center + direction * max(distance, size * 1.1)

sky, key, fill, rim, floor = {
    "studio": ((.155,.17,.22), (1,.91,.80), (.72,.87,1), (1,.94,.82), (.53,.61,.66)),
    "dusk": ((.18,.08,.12), (1,.44,.16), (.56,.35,.74), (1,.64,.42), (.43,.26,.29)),
    "night": ((.044,.062,.13), (.28,.52,1), (.28,.20,.65), (.32,.68,1), (.05,.076,.16)),
}[preset]
scene.world = bpy.data.worlds.new("Sky")
scene.world.color = sky

def softbox(name, offset, power, width, height, color):
    lamp = bpy.data.lights.new(name, "AREA")
    lamp.energy = power * unit ** 2
    lamp.shape = "RECTANGLE"
    lamp.size, lamp.size_y = width * unit, height * unit
    lamp.color = color
    obj = bpy.data.objects.new(name, lamp)
    scene.collection.objects.link(obj)
    obj.location = center + Vector(offset) * unit
    obj.rotation_euler = (center - obj.location).to_track_quat("-Z", "Y").to_euler()

softbox("Key", (-.54,-.54,.88), 12, .53,.80, key)
softbox("Fill", (.68,-.18,.47), 3.2, .19,.70, fill)
softbox("Rim", (-.17,.57,.67), 15, .68,.12, rim)
softbox("Front", (.08,-.68,.24), 1.4, .40,.23, key)

transparent = background == "transparent"
if not transparent and elevation >= 0:
    bpy.ops.mesh.primitive_plane_add(size=size * 180, location=(center.x, center.y, low.z - size * .0003))
    porcelain = bpy.data.materials.new("Porcelain")
    porcelain.use_nodes = True
    shader = porcelain.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*floor, 1)
    shader.inputs["Roughness"].default_value = .62
    bpy.context.object.data.materials.append(porcelain)

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 24
scene.cycles.use_adaptive_sampling = True
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 3
scene.cycles.use_denoising = True
scene.cycles.denoiser = "OPENIMAGEDENOISE"
scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - High Contrast"
scene.view_settings.exposure = -.37
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
scene.render.resolution_percentage = 100
scene.render.film_transparent = transparent
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
scene.render.filepath = str(Path.cwd() / "render.png")
bpy.ops.render.render(write_still=True)
