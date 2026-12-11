"""Mint and photograph the Kordi Note. Run with Blender in background mode."""
from math import cos, sin, tau, radians
from pathlib import Path
import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0


def metal(name, rgb, metallic, roughness):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    return mat


brass = metal("Brushed brass edge", (.59, .26, .045), .68, .28)
gold = metal("Polished gold relief", (1, .67, .18), .58, .22)
enamel = metal("Deep tide enamel", (.025, .17, .18), .32, .26)


def bevel(obj, width):
    modifier = obj.modifiers.new("Rounded die edge", "BEVEL")
    modifier.width = width
    modifier.segments = 3
    obj.modifiers.new("Face normals", "WEIGHTED_NORMAL")


def disc(name, x, y, z, radius, depth, material):
    bpy.ops.mesh.primitive_cylinder_add(vertices=80, radius=radius, depth=depth, location=(x, y, z))
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(material)
    bevel(obj, min(.035, depth / 3))
    return obj


def rim(name, radius, tube, z):
    bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=tube,
                                      major_segments=96, minor_segments=12, location=(0, 0, z))
    bpy.context.object.name = name
    bpy.context.object.data.materials.append(gold)


def relief(points, z, depth):
    mesh = bpy.data.meshes.new("Minted N monogram")
    n = len(points)
    mesh.from_pydata([(x, y, h) for h in [z, z+depth] for x,y in points], [],
                     [list(reversed(range(n))), list(range(n, n*2))] +
                     [[i, (i+1)%n, n+(i+1)%n, n+i] for i in range(n)])
    obj = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(gold)
    bevel(obj, .022)


disc("Coin blank", 0, 0, 0, 1, .25, brass)
disc("Enamel inset", 0, 0, .13, .83, .045, enamel)
rim("Outer lip", .945, .046, .117)
rim("Enamel bezel", .815, .023, .155)
for i in range(28):
    a = tau*i/28
    stud = disc("Mint mark", .882*cos(a), .882*sin(a), .13, .021, .026, gold)
    stud.scale.x = 1.4
    stud.rotation_euler.z = a
# A broad block N and a milled edge identify the currency at inventory-icon size.
relief([(-.42,-.40),(-.23,-.40),(-.23,.10),(.21,-.40),(.40,-.40),
        (.40,.42),(.21,.42),(.21,-.09),(-.23,.42),(-.42,.42)], .155, .085)

scene = bpy.context.scene
def aim(obj):
    obj.rotation_euler = (-obj.location).to_track_quat("-Z","Y").to_euler()
bpy.ops.object.camera_add(location=(2.1,-2.7,7.8))
camera = bpy.context.object
aim(camera)
# Align the face to screen vertical while leaving the bottom-right edge in view.
camera.rotation_euler.rotate_axis("Z", radians(-34))
camera.data.type = "ORTHO"
camera.data.ortho_scale = 2.16
scene.camera = camera
for name,pos,power,size in [("Softbox",(-3,3,5),510,4),("Fill",(2,-3,4),260,3),("Edge",(4,2,2),230,2)]:
    bpy.ops.object.light_add(type="AREA", location=pos)
    obj=bpy.context.object
    obj.name=name
    obj.data.energy=power
    obj.data.size=size
    aim(obj)
scene.world = bpy.data.worlds.new("Studio")
scene.world.color = (.32,.32,.32)
scene.render.engine="CYCLES"
scene.cycles.samples=24
scene.render.film_transparent=True
scene.render.resolution_x=scene.render.resolution_y=192
scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
scene.render.image_settings.color_mode="RGBA"
scene.render.filepath="//../../public/world/currency/note.png"
bpy.ops.wm.save_as_mainfile(filepath=str(root/"art/piano-world/note.blend"), compress=True)
bpy.ops.render.render(write_still=True)
