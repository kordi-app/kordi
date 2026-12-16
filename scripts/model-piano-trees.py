"""Author Kordi's instanced Hall trees in Blender 4.5.

blender -b -t 4 --python scripts/model-piano-trees.py
Set KORDI_TREE_PREVIEW to a PNG path to render an optional model sheet.
"""
from math import atan2, cos, pi, sin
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

    def blade(self, at, ahead, length, width, shade, twist, needle=False, simple=False):
        """One folded leaf. A raised midrib catches light without a texture."""
        d = ahead.normalized()
        cross = Vector((-d.y, d.x, 0)).normalized()
        cross = (cross * cos(twist) + d.cross(cross) * sin(twist)).normalized()
        up = d.cross(cross)
        base = Vector(at)
        spine = base + d * length * .45 + up * width * .22
        points = [base, base + d * length * .36 - cross * width,
                  base + d * length * .74 - cross * width * .53,
                  base + d * length + up * width * .23,
                  base + d * length * .70 + cross * width * .65,
                  base + d * length * .29 + cross * width, spine]
        if simple:
            ids = [self.point(points[i], max(.25, min(1, shade * (1.14 if i == 6 else .83 if i == 1 else 1))))
                   for i in (0, 1, 3, 4, 6)]
            self.faces.extend([(ids[0],ids[1],ids[4]), (ids[1],ids[2],ids[4]),
                               (ids[2],ids[3],ids[4]), (ids[3],ids[0],ids[4])])
            return
        if needle:
            # Needle fans use two folded faces. Their tapered tip reads in silhouette.
            ids = [self.point(points[i], max(.25, min(1, shade * (.77 if i == 1 else 1.08 if i == 4 else 1))))
                   for i in (0, 1, 3, 4)]
            self.faces.extend([(ids[0],ids[1],ids[2]), (ids[0],ids[2],ids[3])])
            return
        # A curled eight-point contour with the same six triangles per oak leaf.
        outline = [(0,0),(.2,-.73),(.43,-1),(.72,-.66),(1,0),(.74,.61),(.46,.94),(.19,.66)]
        ids = []
        for t, side in outline:
            curl = .31*sin(pi*t) + .21*t*t + side*.13*sin(twist + 2*t)
            p = base + d*(t*length) + cross*(side*width) + up*(curl*width)
            ids.append(self.point(p, max(.25, min(1, shade*(.73 + .37*t + .09*side)))))
        for face in ((0,1,7),(7,1,2),(7,2,6),(6,2,3),(6,3,5),(5,3,4)):
            self.faces.append(tuple(ids[i] for i in face))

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


def oak_shoot(leaves, at, angle, extent, seed, low=False):
    local = random.Random(seed)
    outward = Vector((cos(angle), sin(angle), local.uniform(.13, .52)))
    side = Vector((-sin(angle), cos(angle), 0))
    shade = local.uniform(.57, .86) + (.10 if at.z > 4.5 else 0)
    count = 2 if low else 6
    for row in range(count):
        t = (row + .34) / count
        root = at + outward * (extent * (.22 + t * .66))
        root.z += .075 * sin(t * pi)
        for sign in (-1, 1):
            aim = outward * local.uniform(.45, .86) + side * sign * local.uniform(.68, 1.22)
            aim.z += local.uniform(-.32, .52)
            size = extent * (.92 if low else .55) * (1 - .24 * t) * local.uniform(.83, 1.16)
            leaves.blade(root, aim, size, size * .32, shade + local.uniform(-.11, .13),
                         local.uniform(-.82, .82), simple=low)
    leaves.blade(at + outward * (extent * .78), outward, extent * .47, extent * .136, shade, .16, simple=low)


def make_oak():
    bark, leaves, low = Sculpt(), Sculpt(), Sculpt()
    trunk = [(0, 0, -.14, .39), (0, 0, .22, .32), (.04, -.04, .7, .255), (.10, -.06, 1.38, .218),
             (.04, .07, 2, .188), (-.13, .03, 2.75, .153), (.05, -.12, 3.44, .097),
             (.26, -.19, 4.30, .055), (.05, -.38, 4.94, .013)]
    bark.limb(trunk, 17, .4)
    bark.grain([(x, y, z, r+.004) for x,y,z,r in trunk[1:7]], .4, 15)
    for i in range(6):
        a = TAU * i / 6 + rng.uniform(-.20, .20)
        c, s = cos(a), sin(a)
        bark.limb([(c*.12,s*.12,.35,.14), (c*.31,s*.31,.20,.10),
                   (c*.51,s*.51,.035,.064), (c*.82,s*.82,-.10,.016)], 7, a)
    # Broad, overlapping fans follow real branch forks, with gaps between the lower fans.
    tips = [(1.28,.20,3.77), (-1.15,-.34,3.64), (-.42,1.12,3.84), (.54,-1.05,4.08),
            (.60,.60,4.56), (-.49,-.51,4.70), (.08,-.25,5.03), (-.26,.29,4.65)]
    for i, tip in enumerate(tips):
        end = Vector(tip)
        angle = (i * 2.4 if i > 5 else atan2(end.y, end.x))
        start = Vector((-.02, 0, min(end.z-.6, 1.9 + .29*i)))
        shoulder = start.lerp(end,.52) + Vector((0,0,.09))
        bark.limb([(*start,.128-i*.007), (*shoulder,.074-i*.005),
                   (*end,.028), (*(end+Vector((cos(angle)*.34,sin(angle)*.34,.27))),.007)], 8, i*1.8)
        for j in range(10):
            a = angle + j * 2.39996
            t = .42 + .58 * ((j * 7) % 10) / 9
            at = shoulder.lerp(end, t)
            reach = .26 + .18 * sin(j*2.21+i)
            endlet = at + Vector((cos(a)*reach,sin(a)*reach,.1+.17*sin(j*1.7+i)))
            bark.limb([(*at,.026), (*(at.lerp(endlet,.58) + Vector((0,0,.05))),.013), (*endlet,.004)], 5, a)
            extent = .55 + .15 * sin(i*6+j*3) + (.16 if i < 6 else 0)
            oak_shoot(leaves,endlet,a,extent,i*42+j)
            if j % 3 != 1:
                oak_shoot(low,endlet,a,extent*1.08,i*42+j,True)
    return (bark.make("Oak_Bark", (.29,.153,.078)), leaves.make("Oak_Canopy", (.21,.46,.16)),
            low.make("Oak_Canopy_Low", (.21,.46,.16)))


def pine_spray(leaves, at, angle, length, shade, low=False):
    direction = Vector((cos(angle), sin(angle), -.19))
    lateral = Vector((-sin(angle), cos(angle), 0))
    count = 1 if low else 3
    for row in range(count):
        t = (row+.25+.13*sin(angle*12+row*3))/count
        for sign in (-1, 1):
            start = at + direction * (length*t*.73)
            aim = direction * .72 + lateral * sign*(.72-.35*t) + Vector((0,0,.29*sign + .18*cos(angle*3+row)))
            size = length*(.69-.28*t)*(.95+.14*cos(row*2+angle*6+sign))
            leaves.blade(start,aim,size,size*(.31 if low else .215),shade*(.89+.17*t),
                         sign*(.48+.14*t), needle=True)
    leaves.blade(at+direction*length*.42,direction,length*.57,length*.115,shade*1.16,.18,needle=True)


def make_pine():
    bark, needles, low = Sculpt(), Sculpt(), Sculpt()
    trunk = [(0,0,-.13,.29), (0,0,.18,.245), (-.04,-.02,.65,.19), (.03,.015,1.5,.147),
             (.07,-.035,2.57,.103), (.11,.01,3.61,.071), (.14,.04,5.7,.024), (.14,.03,5.91,.004)]
    bark.limb(trunk, 15, 1.5)
    bark.grain([(x,y,z,r+.005) for x,y,z,r in trunk[1:6]], 1.5, 12)
    for i in range(5):
        a = TAU * i / 5 + .47
        c,s = cos(a),sin(a)
        bark.limb([(c*.12,s*.12,.27,.098), (c*.31,s*.31,.12,.073), (c*.58,s*.58,-.07,.022)], 6, a)
    for layer,(z,width,n) in enumerate([(1.83,1.66,6),(2.58,1.45,6),(3.34,1.21,6),
                                       (4.08,.93,5),(4.74,.68,5),(5.32,.42,4),(5.69,.24,4)]):
        for i in range(n):
            a=TAU*i/n + layer*1.52 + rng.uniform(-.23,.23)
            radial=Vector((cos(a),sin(a),0))
            sideways=Vector((-sin(a),cos(a),0))
            base=Vector((.07,0,z+rng.uniform(-.13,.15)))
            elbow=base + radial*width*.46 + Vector((0,0,-.16))
            tip=base + radial * width + Vector((0,0,-.09+rng.uniform(-.10,.13)))
            bark.limb([(*base,.075-layer*.009), (*elbow,.048-layer*.006), (*tip,.006)], 6,a)
            for j in range(5):
                t=(j+.75)/5.6
                for sign in (-1,1):
                    at=elbow.lerp(tip,t) if j else base.lerp(elbow,.46)
                    at += sideways*(sign*.045)
                    spray=width*(.65-.31*t)+.075
                    shade=.54+.05*layer + .13*sin(a*2+j)
                    pine_spray(needles,at,a+sign*(1.13-.36*t),spray,shade)
                    if j % 2 == 0:
                        pine_spray(low,at,a+sign*(1.13-.36*t),spray*1.06,shade,True)
    return (bark.make("Pine_Bark", (.25,.133,.071)), needles.make("Pine_Canopy", (.14,.34,.20)),
            low.make("Pine_Canopy_Low", (.14,.34,.20)))


def preview(path, oak, pine):
    for obj in (oak[-1], pine[-1]):
        obj.hide_render = True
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
bpy.ops.export_scene.gltf(filepath=str(ROOT / "public/world/models/hall-trees.glb"), export_format="GLB",
                         export_materials="NONE", export_vertex_color="ACTIVE", export_all_vertex_colors=False)
for obj in (oak[-1], pine[-1]):
    obj.hide_set(True)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "art/piano-world/hall-trees.blend"), compress=True)
if path := os.environ.get("KORDI_TREE_PREVIEW"):
    preview(path, oak, pine)
