"""Build the record shop roof hideout in Blender 4.5."""
from pathlib import Path
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
root = Path(__file__).resolve().parent.parent

def material(name, rgb, emission=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    node = m.node_tree.nodes["Principled BSDF"]
    node.inputs["Base Color"].default_value = (*rgb, 1)
    node.inputs["Roughness"].default_value = .62
    node.inputs["Emission Color"].default_value = (*rgb, 1)
    node.inputs["Emission Strength"].default_value = emission
    return m

ink = material("Blue enamel", (.054, .064, .13))
wood = material("Amber stained ash", (.48, .23, .095))
gold = material("Warm paper lantern", (1, .45, .12), 1.3)
pink = material("Raspberry cushion", (.62, .18, .33))
leaf = material("Plant", (.07, .35, .23))
mint = material("Mint enamel", (.10, .49, .42))
parts = {}

def assign(name, mat):
    o = bpy.context.object
    o.name = name
    o.data.materials.append(mat)
    parts.setdefault(mat.name, []).append(o)
    return o

def box(name, loc, size, mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = assign(name, mat)
    o.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    modifier = o.modifiers.new("Soft edges", "BEVEL")
    modifier.width = min(size) * .19
    modifier.segments = 2
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.ops.object.modifier_apply(modifier=o.modifiers.new("Face normals", "WEIGHTED_NORMAL").name)
    return o

def disk(name, loc, r, depth, mat, bottom=None):
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=r if bottom is None else bottom,
                                     radius2=r, depth=depth, location=loc)
    return assign(name, mat)

# Bench against the parapet, listening table at one side, plants on the other.
for x in [-.85, .45]:
    box("Bench leg", (x, .26, .2), (.1, .47, .40), ink)
for i in range(4):
    box("Seat slat", (-.2, .05 + i * .10, .42), (1.63, .091, .085), wood)
for i in range(3):
    box("Back slat", (-.2, .48, .56 + i * .12), (1.64, .082, .10), wood)
for x in [-.55, .17]:
    box("Velvet cushion", (x, .23, .505), (.56, .35, .11), pink)
box("Listening table", (1.06, .04, .44), (.71, .61, .09), wood)
for x in [.78, 1.33]:
    box("Table leg", (x,.04,.22), (.07,.49,.42), ink)
box("Turntable housing", (1.06,.04,.53), (.61,.45,.10), mint)
disk("Vinyl", (1.015,.038,.588), .17,.024,ink)
disk("Vinyl label", (1.015,.038,.606), .062,.015,pink)
box("Tonearm", (1.27,.071,.62), (.027,.24,.023), wood).rotation_euler.z=-.23
for x, y in [(-1.47, .29), (1.56, .44)]:
    disk("Planter", (x,y,.19), .24,.38,mint,.18)
    disk("Soil", (x,y,.38), .22,.02,ink)
    for i, (dx, dy) in enumerate([(-.1,0),(.1,.03),(0,.095),(.015,-.07)]):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=.145, location=(x+dx,y+dy,.53+i*.037))
        plant=assign("Foliage",leaf)
        plant.scale=(.72,.92,1.65)
        plant.rotation_euler.y=i*.39-.58
for x in [-1.49, 1.49]:
    y=.65
    box("Lantern post", (x,y,.88), (.052,.052,1.76), ink)
    disk("Paper lantern", (x,y-.1,1.51), .117,.225,gold)
    disk("Lantern cap", (x,y-.1,1.64), .126,.045,ink)
    disk("Lantern base", (x,y-.1,1.377), .123,.042,ink)

for meshes in parts.values():
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
bpy.ops.wm.save_as_mainfile(filepath=str(root/"art/piano-world/neon-rooftop.blend"))
bpy.ops.export_scene.gltf(filepath=str(root/"public/world/models/neon-rooftop.glb"), export_format="GLB")
