"""Bake the relief on the concert piano and the six matching parterres."""
from pathlib import Path
from math import sin, cos, tau
from random import Random
import bpy
from mathutils import Vector

root = Path.cwd()
scene = bpy.data.scenes.new("Concert garden")
bpy.context.window.scene = scene
vertices, faces, colors = [], [], []
rng = Random(1808)


def point(xyz, color):
    vertices.append(xyz)
    colors.append((*color, 1))


def piece(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    attr = mesh.color_attributes.new(name="Glaze", type='FLOAT_COLOR', domain='POINT')
    for entry, color in zip(attr.data, colors):
        entry.color = color
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    vertices.clear()
    faces.clear()
    colors.clear()


def strand(points, radius, color, sides=6):
    path = list(map(Vector,points))
    for i, center in enumerate(path):
        tangent = (path[min(i+1,len(path)-1)] - path[max(i-1,0)]).normalized()
        normal = tangent.cross(Vector((0,1,0))).normalized()
        base = len(vertices)
        for j in range(sides):
            a = j*tau/sides
            point(center + radius*(cos(a)*normal + sin(a)*Vector((0,1,0))),color)
            if i:
                u,v = base+j,base+(j+1)%sides
                faces.append((u-sides,v-sides,v,u))


# A hammered brass lyre flanked by scrolls. The case front is local -Y.
gold, brass, pearl = (1,.62,.17), (.67,.3,.046), (1,.91,.58)
for sign in [-1,1]:
    strand([(sign*x,0,z) for x,z in [(0,-.135),(.115,-.11),(.161,-.045),(.17,.035),(.14,.121),(.19,.155),(.218,.12)]],.021,gold)
    for j in range(2):
        strand([(sign*(.22+t*.039),0,.084*sin(t*.16+j*3.14)*(1-t/65)) for t in range(61)],.012,brass if j else gold,4)
    for x in [.46,1.25,2.1,2.68]:
        strand([(sign*(x+.086*cos(i*tau/4)),0,.06*sin(i*tau/4)) for i in range(5)],.015,pearl,4)
for n in range(-2,3):
    strand([(.047*n,0,-.11),(.047*n,0,.082)],.008,pearl,4)
strand([(-.16,0,.083),(.16,0,.083)],.013,gold)
piece("Lyre")

# Segmented coping, with individual chamfered edges and a warmer shadowed foot.
for j in range(32):
    def rim(t):
        a = t*tau/32
        x,y = cos(a),sin(a)
        return Vector((3.52*x/(abs(x)**4+abs(y)**4)**.25,
                       .97*y/(abs(x)**4+abs(y)**4)**.25,0))
    tint = rng.uniform(.85,1)
    for n in range(4):
        c = rim(j+.022+.956*n/3)
        delta = rim(j+.023+.956*n/3) - c
        normal = Vector((delta.y,-delta.x,0)).normalized()
        for k,(d,z,col) in enumerate([(.09,-.02,(.31,.19,.12)),(.09,.09,(.60,.42,.27)),
                (.061,.134,(.98,.78,.55)),(-.075,.134,(.89,.66,.42)),(-.108,.093,(.59,.37,.22)),(-.108,0,(.29,.2,.1))]):
            u=len(vertices)
            point(c+d*normal+Vector((0,0,z)),tuple(v*tint for v in col))
            if n and k:
                faces.append((u-7,u-1,u,u-6))
# Folded leaves, darker at the root. One mesh for the full border.
for i in range(74):
    x,y = rng.uniform(-3.21,3.21),rng.uniform(-.72,.72)
    if (x/3.34)**4 + (y/.79)**4 > 1:
        continue
    for j in range(6):
        a = j*2.4+i
        h, length = rng.uniform(.15,.42),rng.uniform(.19,.42)
        blade = rng.choice([(.13,.43,.105),(.34,.61,.084),(.064,.36,.18)])
        base = len(vertices)
        for u,v,z,b in [(0,0,.02,.24),(.5,.087,h*.78,.7),(.47,0,h,.91),(.5,-.087,h*.76,.59),(1,0,h*.87,1.16)]:
            point((x+length*u*cos(a)-v*sin(a),y+length*u*sin(a)+v*cos(a),z),tuple(b*t for t in blade))
        for tri in [(0,2,1),(0,3,2),(1,2,4),(2,3,4)]:
            faces.append(tuple(base+k for k in tri))
piece("Parterre")
bpy.ops.export_scene.gltf(filepath=str(root / "public/world/models/concert-garden.glb"),
    use_active_scene=True, use_selection=True, export_format="GLB", export_vertex_color="ACTIVE",
    export_animations=False, export_materials="NONE")
bpy.data.libraries.write(str(root / "art/piano-world/concert-garden.blend"), {scene}, compress=True)
