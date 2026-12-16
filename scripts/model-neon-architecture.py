"""Build the four Neon Street storefronts and the pedestrian light standard in Blender."""
from math import cos, sin, tau
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[1]
INK, STEEL, EDGE = "202e42", "40556a", "738a98"
TEAL, JADE, PINK, AMBER = "8cf7ff", "48afbc", "ff559f", "ffba6d"

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0


class Surface:
    """Stack cross sections in game coordinates. Export each finish as one draw call."""
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.colors = []

    def loft(self, rings, color, capped=True):
        start = len(self.vertices)
        count = len(rings[0])
        for ring in rings:
            self.vertices.extend((x, -z, y) for x, y, z in ring)
        lower = list(range(start, start + count))
        if capped:
            self.faces.append(lower)
        for _ in rings[1:]:
            upper = [v + count for v in lower]
            for i in range(count):
                j = (i + 1) % count
                self.faces.append([lower[i], upper[i], upper[j], lower[j]])
            lower = upper
        if capped:
            self.faces.append(lower[::-1])
        srgb = [int(color[i:i+2], 16) / 255 for i in (0, 2, 4)]
        self.colors.extend([(*srgb, 1)] * (count * len(rings)))

    def slab(self, x, y, z, w, h, d, color, cut=.08, bevel=.024):
        cut = min(w * .22, d * .22, cut)
        bevel = min(bevel, h * .22, w * .09, d * .09)
        rings = []
        for height, inset in [(0, bevel), (bevel, 0), (h-bevel, 0), (h, bevel)]:
            a, b = w/2-inset, d/2-inset
            profile = [(-a+cut,-b),(a-cut,-b),(a,-b+cut),(a,b-cut),
                       (a-cut,b),(-a+cut,b),(-a,b-cut),(-a,-b+cut)]
            rings.append([(x+u, y+height, z+v) for u,v in profile])
        self.loft(rings, color)

    def lathe(self, x, y, z, profile, color, segments=24, capped=True):
        self.loft([[(x+r*cos(tau*i/segments), y+h, z+r*sin(tau*i/segments))
                    for i in range(segments)] for h,r in profile], color, capped)

    def object(self, name, material):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        for face in mesh.polygons:
            face.use_smooth = True
        mesh.set_sharp_from_angle(angle=.66)
        colors = mesh.color_attributes.new(name="Finish", type="BYTE_COLOR", domain="POINT")
        for entry, value in zip(colors.data, self.colors):
            entry.color_srgb = value
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        mesh.materials.append(material)
        return obj


def finish(name, luminous):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    shader = nodes.get("Principled BSDF")
    color = nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Finish"
    socket = "Emission Color" if luminous else "Base Color"
    material.node_tree.links.new(color.outputs["Color"], shader.inputs[socket])
    if luminous:
        shader.inputs["Emission Strength"].default_value = 1
    else:
        shader.inputs["Metallic"].default_value = .24
        shader.inputs["Roughness"].default_value = .5
    return material


metal = finish("Powder-coated steel and glazing", False)
tube = finish("Diffusers and lit glass", True)
placements = {}


def exhaust(shell, x, roof, z, r):
    shell.lathe(x, roof, z, [(0,r*1.15),(.12,r*1.15),(.18,r),(.55,r),(.62,r*1.12)], EDGE)
    shell.lathe(x, roof+.615, z, [(0,r*.94),(.02,r*.94)], INK)
    for i in range(-3,4):
        offset = r*i/4
        shell.slab(x,roof+.65,z+offset,1.8*(r*r-offset*offset)**.5,.032,.045,STEEL)


def storefront(kind, w, d, h, map_x, map_z):
    shell, lit = Surface(), Surface()
    f = d/2
    accent = {"motel":TEAL,"records":PINK,"noodles":AMBER,"workshop":JADE}[kind]
    shell.slab(0,0,0,w,h,d,STEEL,.18,.055)
    shell.slab(0,0,.06,w+.25,.23,d+.23,EDGE)
    shell.slab(0,h-.24,0,w+.18,.24,d+.18,INK)
    shell.slab(0,2.18,f+.17,w+.18,.22,.85,INK)
    lit.slab(0,2.22,f+.60,w-.08,.05,.045,accent)
    for edge in (-1,1):
        shell.slab(edge*(w/2-.14),.16,f,.22,1.99,.32,EDGE)
    # The roof edge is the playable platform. Plant sits along the rear parapet.
    if kind == "motel":
        for row,y in enumerate((2.76,4.5)):
            shell.slab(0,y,0,w+.24,.17,d+.24,INK)
            for j in range(5):
                x = -3.3 + j*1.65
                shell.slab(x,y+.24,f,1.49,1.05,.16,"192b41")
                lit.slab(x,y+.33,f+.095,1.21,.76,.04,
                         ("548290","e8a479","65b4bb","477780","7cafb9")[(j+row)%5])
                for slat in range(3):
                    shell.slab(x,y+.83+slat*.12,f+.12,1.35,.055,.19,EDGE)
        shell.slab(-3.14,1.22,f+.29,1.33,4.25,.50,INK)
        lit.slab(-3.14,1.25,f+.52,1.22,4.18,.05,TEAL)
        shell.slab(.9,h,-1.1,4.3,.54,1.25,STEEL,.18)
        for x in (-.35,1,2.2):
            exhaust(shell,x,h+.54,-1.1,.46)
        for x,top in ((-3.3,2.1),(-2.95,1.16)):
            shell.lathe(x,h,-1.57,[(0,.14),(.35,.12),(.39,.055),(top,.04)],EDGE,10)
            lit.lathe(x,h+top,-1.57,[(0,.055),(.12,.048)],PINK,10)
    elif kind == "noodles":
        # Folded sheet-metal canopy and a row of ribbed amber lanterns.
        shell.slab(0,2.43,f+.4,w+.38,.15,1.55,"78444b",.2)
        for i in range(16):
            shell.slab((i-7.5)*w/16,2.57,f+.43,.045,.04,1.36,"b56d59")
        for x in (-3,-1.5,1.5,3):
            profile=[(0,.11),(.06,.18),(.18,.23),(.35,.23),(.47,.16),(.51,.10)]
            lit.lathe(x,1.92,f+.92,profile,AMBER)
            for y,r in ((1.90,.12),(2.06,.224),(2.24,.236),(2.4,.13)):
                shell.lathe(x,y,f+.92,[(0,r),(.025,r)],"67404a")
        shell.slab(-1.9,h,-1.1,2.65,.3,1.16,EDGE)
        for x in (-2.55,-1.32):
            exhaust(shell,x,h+.3,-1.1,.49)
    elif kind == "records":
        # A pressed vinyl sign, tilted toward the approach to the shop.
        record, label = Surface(), Surface()
        record.lathe(0,0,0,[(0,1.1),(.12,1.22),(.22,1.22),(.26,1.16)],INK,48)
        for r in (.65,.85,1.04,1.16):
            record.lathe(0,.255,0,[(0,r),(.022,r),(.023,r-.022)],"8197a6",48,capped=False)
        label.lathe(0,.28,0,[(0,.34),(.03,.34)],PINK,36)
        label.lathe(0,.315,0,[(0,.055),(.015,.055)],INK,16)
        for src,dest in ((record,shell),(label,lit)):
            start = len(dest.vertices)
            for x,by,bz in src.vertices:
                dest.vertices.append((x-2.57, -f-.12+by*.34-bz*.94, h-.40+by*.94+bz*.34))
            dest.faces.extend([[i+start for i in face] for face in src.faces])
            dest.colors.extend(src.colors)
        for i in range(6):
            shell.slab(0,h-.05,-1.9+i*.28,w-.45,.18,.09,EDGE)
    else:
        for i in range(8):
            shell.slab(.1,3.16+i*.21,f+.07,w-.7,.095,.28,EDGE)
        for x in (-1.8,0,1.8):
            exhaust(shell,x,h,-.9,.56)
    for suffix,batch,mat in (("Shell",shell,metal),("Light",lit,tube)):
        obj = batch.object(kind+suffix,mat)
        placements[obj.name] = (map_x,-map_z,0)


storefront("motel",8.7,4.8,6.6,.8,-13.7)
storefront("noodles",7.8,4.6,3.8,-22.1,-4.5)
storefront("records",8.7,4.8,4.6,15.1,-14.6)
storefront("workshop",6,5,5.1,-30.4,-9.2)

# Folded cantilever light. Both strips face down toward the pedestrian.
shell, lit = Surface(), Surface()
shell.slab(0,0,0,.56,.19,.58,EDGE)
shell.slab(0,.17,0,.30,1.12,.34,STEEL)
shell.slab(0,1.21,0,.17,3.05,.20,EDGE)
shell.loft([[(-.10,y,z-.12),(.10,y,z-.12),(.10,y,z+.12),(-.10,y,z+.12)]
            for y,z in ((3.96,0),(4.15,0),(4.82,.97),(4.84,1.10))],STEEL)
shell.slab(0,4.70,1.06,.49,.23,.81,INK,.12)
lit.slab(0,4.67,1.06,.39,.045,.67,TEAL)
# The optical band wraps around the top housing, visible from the hall camera.
lit.slab(0,4.82,1.06,.50,.042,.82,JADE,.12)
shell.slab(0,4.92,1.06,.39,.033,.66,STEEL)
lit.slab(0,1.40,.108,.055,.44,.028,JADE)
shell.slab(0,2.05,.04,.42,.84,.25,INK)
for i in range(3):
    lit.slab(-.055+i*.055,2.24+i*.07,.18,.19,.045,.035,JADE)
for suffix,batch,mat in (("Shell",shell,metal),("Light",lit,tube)):
    batch.object("pylon"+suffix,mat)

bpy.ops.export_scene.gltf(filepath=str(ROOT/"public/world/models/neon-architecture.glb"),
                          export_vertex_color="ACTIVE",export_yup=True)
for name, location in placements.items():
    bpy.data.objects[name].location = location
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"art/piano-world/neon-architecture.blend"),compress=True)
