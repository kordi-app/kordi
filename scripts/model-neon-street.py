"""Build neon street props with Blender 4.5. Run from the client root."""
import math
from pathlib import Path

import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
root = Path(__file__).resolve().parent.parent
palette = {}

def material(name, hex_color, emit=False, metallic=0.1):
    rgba = tuple(((int(hex_color[i:i+2], 16) / 255 + .055) / 1.055)**2.4 for i in (0, 2, 4)) + (1,)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = rgba
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = .36
    if emit:
        shader.inputs["Emission Color"].default_value = rgba
        shader.inputs["Emission Strength"].default_value = 2
    palette[name] = mat

for name, color, glow in [
    ("ink","242336",False), ("steel","61798E",False), ("violet","734F92",False),
    ("teal","237F77",False), ("red","A64752",False), ("cream","F7CCA2",False),
    ("gold","EB9C59",False), ("mint","62F5CB",True), ("pink","FF72B7",True),
    ("amber","FFCB76",True), ("blue","83AFFF",True), ("glass","283E5D",False)
]:
    material(name, color, glow)

groups = {}
parent = None

def prop(name, preview_x):
    global parent
    parent = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(parent)
    groups[name] = (parent, preview_x, {})

def finish(obj, mat):
    obj.parent = parent
    obj.data.materials.append(palette[mat])
    groups[parent.name][2].setdefault(mat, []).append(obj)
    return obj

def box(name, x, y, z, w, d, h, mat, bevel=.045):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z))
    obj = bpy.context.object
    obj.name = name
    obj.scale = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = obj.modifiers.new("Soft machined edges", "BEVEL")
        mod.width = min(bevel, w*.24, d*.24, h*.24)
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
        mod = obj.modifiers.new("Face normals", "WEIGHTED_NORMAL")
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return finish(obj, mat)

def disk(name,x,y,z,r,depth,mat,front=False,lower=None):
    bpy.ops.mesh.primitive_cone_add(vertices=28, radius1=r if lower is None else lower,
        radius2=r, depth=depth, location=(x,y,z), rotation=(math.pi/2,0,0) if front else (0,0,0))
    obj=bpy.context.object
    obj.name=name
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) == 4
    return finish(obj,mat)

def wire(name, points, mat, thick=.023):
    curve=bpy.data.curves.new(name,"CURVE")
    curve.dimensions="3D"
    curve.bevel_depth=thick
    curve.bevel_resolution=2
    curve.use_fill_caps=True
    spline=curve.splines.new("POLY")
    spline.points.add(len(points)-1)
    for point, coords in zip(spline.points, points):
        point.co=(*coords,1)
    obj=bpy.data.objects.new(name,curve)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.object.convert(target="MESH")
    return finish(bpy.context.object,mat)

def ring(name,x,y,z,r,mat,thick=.024,front=False):
    a=[i*math.tau/32 for i in range(33)]
    return wire(name, [(x+r*math.cos(t),y if front else y+r*math.sin(t),
                         z+r*math.sin(t) if front else z) for t in a],mat,thick)

def speaker(x,y,z,r):
    disk("Speaker gasket",x,y,z,r,.08,"ink",True)
    disk("Speaker cone",x,y-.047,z,r*.73,.028,"steel",True)
    disk("Dust cap",x,y-.064,z,r*.34,.03,"violet",True)
    ring("Speaker halo",x,y-.046,z,r*.92,"mint",.013,True)

prop("neonDispatch", 0)
box("Booth plinth",0,0,.09,1.68,.98,.18,"ink")
box("Mixing console body",0,0,.67,1.5,.84,1.05,"violet")
box("Control deck",0,-.03,1.19,1.67,1.0,.15,"steel")
for x in [-.46,.46]:
    disk("Slipmat",x,-.08,1.285,.3,.052,"ink")
    ring("Record groove",x,-.08,1.32,.23,"mint",.014)
    disk("Record label",x,-.08,1.32,.085,.019,"pink")
    speaker(x,-.44,.65,.26)
for i in range(5):
    box("VU strip",0,-.443,.44+i*.09,.17,.025,.032,"mint" if i<3 else "amber")
box("Antenna boom",0,.31,1.74,.09,.09,1.03,"steel")
disk("On-air disc",0,.23,2.18,.31,.13,"ink",True)
ring("On-air halo",0,.146,2.18,.257,"pink",.036,True)
wire("Radio waveform",[(-.17,.115,2.18),(-.095,.115,2.18),(-.046,.115,2.29),(.039,.115,2.07),(.094,.115,2.18),(.17,.115,2.18)],"amber")

prop("neonArcade", 2)
box("Sled",0,0,.12,1.38,1.05,.24,"ink")
box("Cabinet",0,.02,1.2,1.17,.94,2.2,"violet")
box("CRT bezel",0,-.47,1.81,1.05,.22,.78,"ink")
box("CRT glass",0,-.593,1.82,.87,.095,.59,"glass",.08)
for i in range(8):
    h=.16+.14*math.sin(i*1.95)+.09
    box("Spectrum bar",-.33+i*.094,-.647,1.58+h/2,.049,.016,h,"mint" if i<4 else "pink")
box("Marquee",0,-.08,2.43,1.39,1,.34,"ink")
wire("Marquee lightning",[(-.48,-.596,2.39),(-.28,-.596,2.49),(-.09,-.596,2.39),(.11,-.596,2.49),(.29,-.596,2.39),(.48,-.596,2.49)],"amber")
box("Overhanging controls",0,-.32,1.23,1.27,.87,.18,"steel")
for i,mat in enumerate(["mint","amber","pink","blue"]):
    disk("Pad",-.39+i*.26,-.55,1.34,.079,.066,mat)
box("Coin door",0,-.472,.6,.38,.079,.42,"ink")
box("Coin slot",0,-.517,.7,.12,.015,.023,"amber")

prop("neonNoodles", 4)
box("Yatai counter",0,0,.56,1.33,.87,1.12,"red")
box("Counter rim",0,0,1.11,1.48,1,.13,"cream")
for x in [-.63,.63]:
    box("Awning post",x,.3,1.57,.065,.065,.9,"gold")
for i in range(7):
    box("Awning stripe",-.66+i*.22,-.02,2.04,.22,.95,.11,"red" if i%2 else "cream")
disk("Serving bowl",0,-.16,1.29,.35,.25,"cream",lower=.17)
disk("Broth",0,-.16,1.419,.31,.016,"gold")
for i in range(3):
    wire("Noodles",[(-.21+t*.014,-.26+i*.1+.024*math.sin(t*.49+i),1.441) for t in range(31)],"cream",.019)
for x in [-.12,.004,.14]:
    wire("Steam",[ (x+.057*math.sin(i*.32),-.09,1.53+i*.023) for i in range(16)],"amber",.018)

prop("neonRecords", 6)
box("Record kiosk",0,0,.46,1.37,.91,.92,"teal")
box("Crate lip",0,-.34,.94,1.4,.15,.19,"cream")
for i, mat in enumerate(["violet","pink","gold","blue"]):
    sleeve=box("Record sleeve",-.23+i*.15,-.23+i*.14,1.1+i*.05,.7,.048,.68,mat)
    sleeve.rotation_euler.x=.19
box("Sign mount",-.48,.33,1.23,.083,.083,1.05,"steel")
disk("Giant vinyl sign",-.38,.29,1.98,.49,.12,"ink",True)
for r in [.21,.32,.435]:
    ring("Vinyl groove",-.38,.22,1.98,r,"mint" if r>.4 else "steel",.017,True)
disk("Vinyl label",-.38,.202,1.98,.131,.039,"pink",True)
disk("Vinyl spindle",-.38,.178,1.98,.027,.014,"ink",True)

prop("neonPier", 8)
box("Dry box",0,0,.51,1.25,.9,1.02,"steel")
box("Lid",0,0,1.02,1.35,1,.16,"gold")
for x in [-.43,.43]:
    box("Reinforcing rib",x,-.45,.56,.094,.06,.84,"ink")
ring("Lifebuoy",0,-.514,.6,.265,"red",.075,True)
for a in range(4):
    wire("Lifebuoy tape",[(.265*math.cos(a*math.pi/2+t*.043),-.514,
                          .6+.265*math.sin(a*math.pi/2+t*.043)) for t in range(-4,5)],"cream",.079)
box("Harbor light mast",.48,.34,1.36,.09,.09,.67,"ink")
disk("Harbor light",.48,.34,1.72,.118,.19,"amber")
disk("Light hood",.48,.34,1.85,.185,.08,"ink")

# Merge by material for compact runtime meshes; keep each prop as an independent named root.
for obj, _, batches in groups.values():
    for mat, parts in batches.items():
        bpy.ops.object.select_all(action="DESELECT")
        for part in parts:
            part.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        if len(parts)>1:
            bpy.ops.object.join()
        parts[0].name=f"{obj.name}.{mat}"
    bpy.context.view_layer.objects.update()

bpy.ops.export_scene.gltf(filepath=str(root/"public/world/models/neon-street.glb"), export_format="GLB")
for obj, x, _ in groups.values():
    obj.location.x=x
bpy.ops.wm.save_as_mainfile(filepath=str(root/"art/piano-world/neon-street.blend"))
