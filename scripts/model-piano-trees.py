"""Author Kordi's instanced Hall trees in Blender 4.5.

blender -b -t 4 --python scripts/model-piano-trees.py
Set KORDI_TREE_PREVIEW to a PNG path to render an optional model sheet.
"""
from math import cos, pi, sin
from pathlib import Path
import os
import random
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
TAU = 2 * pi
rng = random.Random(113)


class Sculpt:
    def __init__(self):
        self.vertices, self.faces, self.colors = [], [], []

    def point(self, xyz, shade):
        self.vertices.append(xyz)
        self.colors.append(shade)
        return len(self.vertices) - 1

    def skin(self, loops):
        for a, b in zip(loops, loops[1:]):
            n = max(len(a), len(b))
            for i in range(n):
                j = (i + 1) % n
                if len(a) == 1:
                    self.faces.append((a[0], b[j], b[i]))
                elif len(b) == 1:
                    self.faces.append((a[i], a[j], b[0]))
                else:
                    self.faces.append((a[i], a[j], b[j], b[i]))

    def limb(self, stations, sides=9, seed=0):
        centers = [Vector(row[:3]) for row in stations]
        loops = [[self.point(centers[0], .68)]]
        for i, (center, row) in enumerate(zip(centers, stations)):
            tangent = (centers[min(i + 1, len(centers) - 1)] - centers[max(0, i - 1)]).normalized()
            axis = Vector((0, 1, 0)) if abs(tangent.y) < .88 else Vector((1, 0, 0))
            u = axis.cross(tangent).normalized()
            v = tangent.cross(u).normalized()
            ring = []
            for j in range(sides):
                a = TAU * j / sides
                ridge = .56 * cos(a * 3 + seed + center.z * .75) + .44 * sin(a * 5 - seed)
                radius = row[3] * (1 + (.20 if center.z < .32 else .12) * ridge)
                tint = .80 + .16 * ridge + .07 * sin(a * 2 + seed)
                ring.append(self.point(center + radius * (cos(a) * u + sin(a) * v), tint))
            loops.append(ring)
        loops.append([self.point(centers[-1], .8)])
        self.skin(loops)

    def grain(self, centers, seed, count=8):
        # Tight dark ribbons on the trunk show the bark's split grain at player height.
        for i in range(count):
            a = TAU * i / count + seed
            shade = .36 + .10 * cos(i * 2.4)
            strip = []
            for j, (x, y, z, r) in enumerate(centers):
                theta = a + .10 * sin(j * .84 + i) + .038 * j
                for off in (-1, 1):
                    angle = theta + off * (.023 if 0 < j < len(centers) - 1 else .004)
                    ridge = .56 * cos(angle * 3 + seed + z * .75) + .44 * sin(angle * 5 - seed)
                    surface = r * (1 + (.20 if z < .32 else .12) * ridge) + .004
                    strip.append(self.point((x + surface * cos(angle), y + surface * sin(angle), z), shade))
            for j in range(0, len(strip) - 2, 2):
                self.faces.append((strip[j], strip[j + 1], strip[j + 3], strip[j + 2]))

    def lobe(self, center, scale, seed, sides=12, pine=False):
        # Wavy rings give rounded leaf clusters and drooping needle fans different silhouettes.
        x, y, z = center
        sx, sy, sz = scale
        loops = []
        profile = (
            [(-.54, 0), (-.43, .61), (-.24, 1), (.03, .91), (.34, .55), (.56, .22), (.70, 0)]
            if pine else
            [(-.94, 0), (-.67, .67), (-.25, .94), (.22, 1), (.63, .80), (.86, .44), (1, 0)]
        )
        for row, (height, radius) in enumerate(profile):
            loop = []
            for j in range(sides if radius else 1):
                a = TAU * j / sides
                tuck = .63 * cos((5 if pine else 4) * a + seed + height * 1.4) + .37 * sin(3 * a - seed)
                r = radius * (1 + (.25 if pine else .18) * tuck)
                shade = .80 + .15 * height + .12 * tuck * radius + .045 * cos(seed * 2)
                loop.append(self.point(
                    (x + sx * (r * cos(a) + .08 * height), y + sy * r * sin(a),
                     z + sz * (height - (.27 if pine else .13) * tuck * radius)),
                    max(.36, min(1, shade)),
                ))
            loops.append(loop)
        self.skin(loops)

    def make(self, name, preview_tint):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        for poly in mesh.polygons:
            poly.use_smooth = True
        paint = mesh.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
        for i, shade in enumerate(self.colors):
            paint.data[i].color = (shade, shade, shade, 1)
        material = bpy.data.materials.new(name + " pigment")
        material.diffuse_color = (*preview_tint, 1)
        material.use_nodes = True
        nodes = material.node_tree.nodes
        p = nodes.get("Principled BSDF")
        p.inputs["Roughness"].default_value = .85
        vc = nodes.new("ShaderNodeVertexColor")
        vc.layer_name = "Col"
        tint = nodes.new("ShaderNodeMixRGB")
        tint.blend_type = "MULTIPLY"
        tint.inputs[0].default_value = 1
        tint.inputs[2].default_value = (*preview_tint, 1)
        material.node_tree.links.new(vc.outputs["Color"], tint.inputs[1])
        material.node_tree.links.new(tint.outputs[0], p.inputs["Base Color"])
        mesh.materials.append(material)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


def make_oak():
    bark, leaves = Sculpt(), Sculpt()
    bark.limb([(0, 0, -.14, .39), (0, 0, .22, .32), (.04, -.04, .7, .255), (.10, -.06, 1.38, .218),
               (.04, .07, 2, .188), (-.13, .03, 2.75, .153), (.05, -.12, 3.44, .097), (.26, -.19, 4.30, .042)], 13, .4)
    bark.grain([(0, 0, .22, .325), (.04, -.04, .7, .26), (.10, -.06, 1.38, .223),
                (.04, .07, 2, .192), (-.13, .03, 2.75, .158)], .4, 11)
    for i in range(5):
        a = TAU * i / 5 + rng.uniform(-.20, .20)
        c, s = cos(a), sin(a)
        bark.limb([(c * .12, s * .12, .35, .135), (c * .31, s * .31, .20, .10),
                   (c * .52, s * .52, .035, .065), (c * .79, s * .79, -.10, .021)], 6, a)
    limbs = [(1.21, .17, 3.42), (-1.12, -.27, 3.38), (-.38, 1.0, 3.50), (.52, -.98, 3.70), (.55, .54, 4.15)]
    for i, (x, y, h) in enumerate(limbs):
        bark.limb([(.01, 0, 1.76 + i * .17, .133), (x * .31, y * .31, 2.36 + i * .17, .111),
                   (x * .73, y * .75, h - .62, .079), (x, y, h, .031)], 8, i * 1.8)
        bark.limb([(x * .57, y * .60, h - .77, .05), (x * .96 - y * .27, y * .99 + x * .27, h - .30, .037),
                   (x * 1.15 - y * .34, y * 1.17 + x * .34, h + .10, .012)], 5, i)
    for i, (x, y, z, sx, sy, sz) in enumerate([
        (-.25, .04, 4.18, 1.21, 1.12, 1.04), (.94, .15, 3.76, 1.03, .91, .77),
        (-1.02, -.31, 3.65, .97, .90, .80), (.23, -.27, 4.87, .94, .91, .73),
        (-.32, .81, 3.74, .94, .77, .68), (.46, -.85, 3.89, .83, .79, .65),
        (1.42, .46, 3.39, .52, .53, .43), (-1.30, .23, 3.47, .56, .55, .48),
        (.50, .81, 4.35, .60, .56, .49), (-.78, -.65, 4.35, .54, .55, .47),
        (.97, -.87, 4.23, .56, .51, .52), (-.25, .71, 4.77, .59, .55, .57),
    ]):
        leaves.lobe((x, y, z), (sx, sy, sz), i * 2.26, 14 if i < 6 else 9)
    # Smaller shoots break the big crown shapes without adding separate draw calls.
    for i in range(12):
        a = TAU * i / 12
        leaves.lobe((1.58 * cos(a), 1.25 * sin(a), 3.75 + .35 * sin(i * 1.9)),
                    (.30, .28, .23), i * 1.37, 7)
    return bark.make("Oak_Bark", (.29, .153, .078)), leaves.make("Oak_Canopy", (.21, .46, .16))


def make_pine():
    bark, needles = Sculpt(), Sculpt()
    bark.limb([(0, 0, -.13, .29), (0, 0, .18, .245), (-.04, -.02, .65, .19), (.03, .015, 1.5, .147),
               (.07, -.035, 2.57, .103), (.11, .01, 3.61, .071), (.14, .04, 5.7, .024)], 11, 1.5)
    bark.grain([(0, 0, .18, .25), (-.04, -.02, .65, .194),
                (.03, .015, 1.5, .151), (.07, -.035, 2.57, .108)], 1.5, 8)
    for i in range(4):
        a = TAU * i / 4 + .47
        c, s = cos(a), sin(a)
        bark.limb([(c * .12, s * .12, .27, .098), (c * .31, s * .31, .12, .073),
                   (c * .58, s * .58, -.07, .022)], 6, a)
    for layer, (z, width, branches) in enumerate([(1.78, 1.59, 5), (2.67, 1.35, 5), (3.56, 1.11, 5), (4.39, .80, 4), (5.13, .49, 4)]):
        needles.lobe((.06 + layer * .018, 0, z + .33), (width * .76, width * .72, .95), layer * 1.7, 12, True)
        for i in range(branches):
            a = TAU * i / branches + layer * 1.75 + rng.uniform(-.20, .20)
            x, y = cos(a) * width, sin(a) * width
            h = z + rng.uniform(-.14, .11)
            if layer < 3:
                bark.limb([(.03, 0, h + .27, .080 - layer * .015), (x * .53, y * .53, h + .02, .052),
                           (x * .92, y * .92, h - .10, .016)], 6, a)
            needles.lobe((x * .68, y * .68, h), (width * (.54 + .08 * abs(cos(a))), width * (.53 + .08 * abs(sin(a))), .66 - layer * .045),
                         a + layer * 2.5, 8, True)
    needles.lobe((.14, 0, 5.63), (.31, .31, .64), 8.2, 9, True)
    return bark.make("Pine_Bark", (.25, .133, .071)), needles.make("Pine_Canopy", (.14, .34, .20))


def preview(path, oak, pine):
    for obj in oak:
        obj.location.x = -2.8
    for obj in pine:
        obj.location.x = 2.9
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -.035))
    floor = bpy.data.materials.new("Warm stone")
    floor.diffuse_color = (.36, .39, .31, 1)
    bpy.context.object.data.materials.append(floor)
    bpy.ops.object.camera_add(location=(8, -21, 10))
    camera = bpy.context.object
    camera.rotation_euler = (Vector((0, 0, 2.8)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 12
    scene = bpy.context.scene
    scene.camera = camera
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 20
    scene.cycles.use_denoising = True
    scene.world = bpy.data.worlds.new("Studio sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (.72, .82, 1, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = .36
    for pos, energy, size, color in [((-3, -6, 9), 1250, 6, (1, .88, .69)), ((3, 4, 8), 950, 5, (.75, .87, 1))]:
        bpy.ops.object.light_add(type="AREA", location=pos)
        light = bpy.context.object
        light.rotation_euler = (Vector((0, 0, 2.5)) - light.location).to_track_quat("-Z", "Y").to_euler()
        light.data.energy, light.data.size, light.data.color = energy, size, color
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 1100, 760, 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


bpy.ops.wm.read_factory_settings(use_empty=True)
oak, pine = make_oak(), make_pine()
for obj in (*oak, *pine):
    obj.data.calc_loop_triangles()
    print(f"{obj.name}: {len(obj.data.loop_triangles)} triangles")
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "art/piano-world/hall-trees.blend"), compress=True)
bpy.ops.export_scene.gltf(filepath=str(ROOT / "public/world/models/hall-trees.glb"), export_format="GLB",
                         export_materials="NONE", export_vertex_color="ACTIVE", export_all_vertex_colors=False)
if path := os.environ.get("KORDI_TREE_PREVIEW"):
    preview(path, oak, pine)
