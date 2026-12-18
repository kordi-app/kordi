"""Blender 4.5: blender -b --factory-startup -P scripts/model-bell-lamb.py"""
from math import cos, sin, pi, tau, sqrt
from pathlib import Path
import os
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# Author in game coordinates (+Z is forward). Each part turns about its own joint.
out = Path(__file__).resolve().parents[1] / "public/world/models/bell-lamb.glb"
scene = bpy.data.scenes.new("Sunset Bell Pasture | Bell lamb")
bpy.context.window.scene = scene
verts, faces, paints = [], [], []
parts = []


def vertex(point, color):
    x, y, z = point
    verts.append((x, -z, y))
    paints.append(color)


def surface(rows, n, sample):
    first = len(verts)
    for i in range(rows):
        for j in range(n):
            vertex(*sample(i, j * tau / n))
            if i:
                a = first + n * (i - 1)
                k = (j+1) % n
                faces.append((a+j, a+j+n, a+k+n, a+k))
    last = len(verts) - n
    faces.extend([tuple(range(first, first+n)), tuple(reversed(range(last, last+n)))])


def oval(center, radii, color, n=12, tilt=0, yaw=0):
    def sample(i, a):
        t = (i / (n // 2) - .5) * (pi - .16)
        x, y, z = radii[0]*cos(t)*cos(a), radii[1]*sin(t), radii[2]*cos(t)*sin(a)
        x, y = x*cos(tilt)-y*sin(tilt), y*cos(tilt)+x*sin(tilt)
        return Vector(center)+Vector((x*cos(yaw)+z*sin(yaw), y, z*cos(yaw)-x*sin(yaw))), color
    surface(n//2+1, n, sample)


def cord(path, radius, color, steps, n=8):
    def sample(i, a):
        t = i / steps
        p = Vector(path(t))
        tangent = (Vector(path(t+.001))-Vector(path(t-.001))).normalized()
        u = tangent.cross(Vector((.027, .016, 1))).normalized()
        v = u.cross(tangent)
        r = radius(t) if callable(radius) else radius
        return p+r*(u*cos(a)+v*sin(a)), color(t) if callable(color) else color
    surface(steps+1, n, sample)


def material(name, rough, metal):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    shader = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    paint = tree.nodes.new("ShaderNodeVertexColor")
    paint.layer_name = "Paint"
    tree.links.new(paint.outputs[0], shader.inputs["Base Color"])
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    return mat


velvet = material("Short pile", .69, 0)
brass = material("Brushed gold", .28, .44)


def part(name, pivot, mat=velvet, wool=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    if wool:
        # Fuse the curls to give the fleece one continuous silhouette.
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        data.remesh_voxel_size = .018
        bpy.ops.object.voxel_remesh()
        polish = obj.modifiers.new("Soften seams", "SMOOTH")
        polish.factor, polish.iterations = .72, 12
        bpy.ops.object.modifier_apply(modifier=polish.name)
        dec = obj.modifiers.new("Game mesh", "DECIMATE")
        dec.ratio = min(1, wool / (2*len(data.polygons)))
        bpy.ops.object.modifier_apply(modifier=dec.name)
        finish = obj.modifiers.new("Round silhouette", "SMOOTH")
        finish.factor, finish.iterations = .57, 3
        bpy.ops.object.modifier_apply(modifier=finish.name)
        obj.select_set(False)
        data.validate()
        data.update()
    data.polygons.foreach_set("use_smooth", [True]*len(data.polygons))
    neighbours = []
    if wool:
        # Even out normal changes where the decimator leaves skinny triangles.
        normals = [v.normal.copy() for v in data.vertices]
        neighbours = [[] for v in data.vertices]
        for edge in data.edges:
            a, b = edge.vertices
            neighbours[a].append(b)
            neighbours[b].append(a)
        for _ in range(2):
            normals = [(normal + sum((normals[i] for i in row), Vector()) / len(row)).normalized()
                       for normal, row in zip(normals, neighbours)]
        data.normals_split_custom_set_from_vertices(normals)
    data.materials.append(mat)
    data.update()
    parts.append((obj, Vector((pivot[0], -pivot[2], pivot[1])),
                  ["fff4dc"]*len(data.vertices) if wool else paints.copy(), neighbours))
    verts.clear()
    faces.clear()
    paints.clear()


def lock(center, normal, size, phase, turns=1.04):
    """Sculpt a raised, tapering spiral into a tuft before the wool is fused."""
    up = Vector((0,1,0))
    out = Vector(normal).normalized()
    side = up.cross(out).normalized()
    up = out.cross(side)
    def ridge(t):
        angle = phase + turns*tau*t
        reach = size*(1-.91*t)
        return (Vector(center) + (side*cos(angle)+up*sin(angle))*reach
                + out*size*(.38*sin(pi*t*.77) - .232))
    cord(ridge, lambda t:size*(.48-.16*t), "", 30)


def fleece():
    oval((0,.865,-.185),(.685,.608,.81),"",24)
    for layer, (height, count, spread, puff) in enumerate([
        (.52,11,.75,.245),(.802,13,.958,.235),(1.1,12,.89,.244),(1.34,9,.652,.217),(1.472,5,.342,.18)
    ]):
        for i in range(count):
            a = (i+.47*layer)*tau/count
            r = puff*(1+.085*sin(a*4+layer*3))
            oval((.61*spread*cos(a),height+.038*sin(a*3+layer),-.185+.776*spread*sin(a)),
                 (r,r*1.035,r*1.06),"")
    oval((0,1.414,-.18),(.29,.19,.33),"")
    for side in (-1,1):
        lock((side*.781,.884,-.205),(side,.13,-.05),.169,1.68)
        lock((side*.615,1.162,-.592),(side,.47,-.57),.128,2.42)
        lock((side*.38,.783,-1.035),(side*.56,0,-1),.133,-.4)
    part("Fleece",(0,.89,-.18),wool=5350)
    oval((0,.952,-1.104),(.21,.198,.195),"fff4da",14)
    oval((.052,1.059,-1.136),(.158,.154,.131),"fff7e5")
    oval((-.078,.99,-1.193),(.135,.124,.119),"")
    oval((.057,.934,-1.197),(.163,.157,.145),"")
    part("Tail",(0,.9,-.96),wool=456)


def face():
    # Soft cocoa face with a pale muzzle, raised eyes and two catchlights.
    oval((0,1.106,.636),(.551,.481,.491),"af6746",28)
    oval((0,.969,1.058),(.217,.148,.086),"f6c593",18)
    for s in (-1,1):
        # Chestnut iris below the dark pupil; the upper lid casts a fine shadow.
        oval((s*.216,1.13,1.081),(.086,.109,.044),"381e2a",16,yaw=s*.39)
        oval((s*.221,1.112,1.099),(.069,.08,.029),"ac5734",14,yaw=s*.39)
        oval((s*.225,1.14,1.108),(.066,.08,.028),"291a2b",14,yaw=s*.39)
        oval((s*.23-.014,1.175,1.13+s*.005),(.026,.027,.017),"fffef5",10)
        oval((s*.231+.013,1.103,1.13-s*.005),(.011,.012,.009),"ffdfae",8)
        cord(lambda t:(s*(.174+.092*t),1.263+.026*sin(t*pi)+.008*t,1.074-.038*t-.013*sin(t*pi)),
             lambda t:.006+.01*sin(pi*t),"744035",7,6)
        oval((s*.332,1.018,1.016),(.089,.044,.033),"ff897f",12,tilt=s*.09,yaw=s*.73)
        for x,y in ((.117,.994),(.148,.974),(.109,.958)):
            oval((s*x,y,1.058+.086*sqrt(1-(x/.217)**2-((y-.969)/.148)**2)),(.009,.008,.006),"c6784f",6)
        cord(lambda t:(s*.094*t,.952-.036*sin(t*pi)+.002*t,1.146-.009*t*t),
             lambda t:.012-.006*t,"552532",10)
    oval((0,.984,1.15),(.048,.03,.021),"532734")
    part("Face",(0,1.02,.47))

    oval((0,1.408,.559),(.578,.344,.549),"")
    for i in range(9):
        t = i*tau/9
        oval((.46*sin(t),1.417+.04*cos(4*t),.593+.408*cos(t)),(.189,.202,.193),"")
    for i in range(5):
        t = i*tau/5
        oval((.271*cos(t),1.62+.033*cos(3*t),.61+.298*sin(t)),(.222,.205,.229),"")
    oval((-.065,1.596,.952),(.26,.233,.234),"")
    oval((.033,1.699,.68),(.258,.206,.224),"")
    oval((0,1.435,1.059),(.176,.137,.153),"")
    lock((-.078,1.581,1.148),(0,.21,1),.162,2.52,1.12)
    lock((.306,1.62,.952),(.55,.48,.76),.114,1.26)
    part("Forelock",(0,1.4,.63),wool=3270)

    for s in (-1,1):
        # Folded pinna, with an outer rim and a recessed rose-coloured lining.
        def ear(i,a):
            t,r,c = [(0,.05,"814129"),(.06,.61,"a35b39"),(.24,.96,"b56a44"),
                     (.5,1,"c57952"),(.71,.89,"d58a5b"),(.84,.72,"ffbd91"),
                     (.845,.62,"ffab8b"),(.78,.42,"eb7c70"),(.72,.08,"c85b57")][i]
            u = .316*r*cos(a)
            v = .146*r*sin(a)*(1-.23*cos(a))
            return (s*(.731+.91*u+.412*v),1.087+.912*v-.413*u-.033*cos(a)**2,
                    .473+.312*t-.18*u), c
        surface(9,18,lambda i,a:ear(i,a*s))
        part("EarL" if s>0 else "EarR",(s*.493,1.203,.58))

        # Swept, tapering ram horns. The last turn curls back toward the brow.
        def curl(t):
            a = 2.46 - 6.13*t
            r = .291-.206*t
            return (s*(.644+r*cos(a)), 1.408+r*sin(a), .617+.209*t-.113*cos(a))
        def horn_color(t):
            groove = cos(12*tau*t)
            if groove < -.73:
                return "b26c32" if t < .46 else "d79543"
            if groove < .1:
                return "edaa52" if t < .46 else "ffca77"
            return "efa444" if t < .31 else "ffca6a" if t < .72 else "ffe197"
        cord(curl, lambda t:(.146-.113*t)*(1+.051*cos(12*tau*t)),horn_color,72,10)
        oval(curl(1),(.035,.035,.035),"ffe2a3",8)
    part("Horns",(0,1.426,.609))


def legs():
    for name,x,z in [("FrontL",.364,.24),("FrontR",-.364,.24),("BackL",.373,-.587),("BackR",-.373,-.587)]:
        # A tapered pastern above a split hoof. Each leg is still one draw.
        profile = [(.038,.105,"472737"),(.117,.124,"5c3542"),(.14,.12,"402435"),
                   (.153,.114,"8b4833"),(.232,.13,"bf714c"),(.407,.154,"cc8756"),(.51,.118,"c87b4c")]
        def shoe(i,a):
            y,r,c = profile[i]
            return (x+r*cos(a),y,z+r*sin(a)+.026*(1-y/.51)),c
        surface(len(profile),12,shoe)
        for side in (-1,1):
            def hoof(i,a):
                y,w,d,c = [(0,.049,.092,"321e2b"),(.02,.066,.131,"472739"),
                           (.055,.069,.135,"583440"),(.091,.067,.126,"71434b"),
                           (.118,.054,.092,"58333c")][i]
                return (x+side*.063+w*cos(a),y,z+.045+d*sin(a)),c
            surface(5,10,hoof)
        def cuff(i,a):
            y,r,paint = [(.309,.135,"e4ab78"),(.327,.177,"f5c690"),(.372,.19,"fff1d7"),
                         (.434,.174,"fff4db"),(.47,.136,"ffecca")][i]
            return (x+r*cos(a),y+.023*sin(5*a),z+r*sin(a)),paint
        surface(5,15,cuff)
        part(name,(x,.462,z))


def collar():
    # A red neckerchief, knotted to one side, with a brass handbell.
    def band(i,a):
        r,y = [(.84,-.098),(1,-.086),(1.014,-.07),(1.018,-.058),(1.02,-.04),(1,.045),(.94,.06),(.82,.048)][i]
        return (.544*r*cos(a),.77+y-.072*sin(a)+.041*sin(a*2),.542+.487*r*sin(a)), ["a9253c","da2935","ff9351","ff9552","e8393c","ff5052","df3035","a1263e"][i]
    surface(8,40,band)
    # A row of short cream stitches follows the folds along the scarf.
    for j in range(17):
        a=.19+.164*j
        oval((.556*cos(a),.785-.072*sin(a)+.041*sin(2*a),.542+.497*sin(a)),
             (.023,.009,.008),"ffe9ac",6,tilt=.11*cos(a*2),yaw=pi/2-a)
    for offset,angle in [(.02,-.39),(-.059,.73)]:
        oval((.527,.73+offset,.775),(.191,.081,.076),"ed4740",12,tilt=angle,yaw=.38)
    oval((.459,.76,.825),(.101,.098,.089),"f75443")
    for s in (-1,1):
        cord(lambda t:(.495+.114*t,.754+s*(.014+.048*t),.891-.072*t),
             lambda t:.014-.01*t,"ffab68",6,6)
    part("Kerchief",(0,.762,.536))
    cord(lambda t:(.044*cos(t*tau),.677+.052*sin(t*tau),1.031),.016,"ffca54",16)
    profile = [(.358,.151,"8e4017"),(.358,.19,"ffbe25"),(.374,.201,"ffdf62"),
               (.397,.199,"ffca37"),(.418,.171,"bd6717"),(.432,.159,"f1951f"),
               (.51,.137,"ffba22"),(.579,.13,"ffcb3a"),(.627,.099,"ffe272"),
               (.648,.052,"fff0a0"),(.654,.022,"e99b24")]
    def bell(i,a):
        y,r,c = profile[i]
        return (r*cos(a),y,1.056+r*sin(a)),c
    surface(len(profile),24,bell)
    oval((0,.333,1.057),(.059,.061,.059),"ef9120")
    # Inlaid quaver on the brass, with a raised rim and a visible clapper.
    oval((-.026,.493,1.20),(.038,.026,.01),"8c4019",10,tilt=.32)
    cord(lambda t:(.002,.499+.099*t,1.201-.018*t),.009,"904722",5)
    cord(lambda t:(.002+.051*sin(t*1.76),.595-.052*t,1.184+.002*t),
         lambda t:.014-.008*t,"904722",6)
    oval((-.081,.556,1.166),(.013,.035,.009),"fffcac",10,tilt=-.28,yaw=-.54)
    part("Bell",(0,.693,1.031),brass)


def finish():
    # Bake warm contact shading into vertex colours, including between the curls.
    points, polygons = [], []
    for obj, _, _, _ in parts:
        base = len(points)
        points.extend(v.co for v in obj.data.vertices)
        polygons.extend(tuple(i+base for i in f.vertices) for f in obj.data.polygons)
    bvh = BVHTree.FromPolygons(points, polygons)
    directions = []
    for i in range(48):
        z = (i+.5)/24-1
        r = sqrt(1-z*z)
        directions.append(Vector((r*cos(2.39996*i), r*sin(2.39996*i), z)))
    for obj, pivot, palette, neighbours in parts:
        mesh = obj.data
        attr = mesh.color_attributes.new(name="Paint",type='BYTE_COLOR',domain='POINT')
        shades = []
        for v in mesh.vertices:
            shade = 0
            for direction in directions:
                w = v.normal.dot(direction)
                if w < .04:
                    continue
                d = bvh.ray_cast(v.co + .004*v.normal, direction, .331)[3]
                if d is not None:
                    shade += w*(1-d/.331)
            shade = min(.8, shade/12) + .085*(1-v.normal.z)
            shades.append(shade)
        if neighbours:
            for _ in range(3):
                shades = [(shade + sum(shades[i] for i in row)/len(row))*.5
                          for shade, row in zip(shades, neighbours)]
        for v, hex_color, shade in zip(mesh.vertices, palette, shades):
            if neighbours:
                # Cream on the crown, biscuit tones under the belly and in the curls.
                warm = min(1, .66*shade + .59*max(0, 1.29-v.co.z))
                rgb = (255-18*warm, 248-58*warm, 228-81*warm)
            else:
                rgb = bytes.fromhex(hex_color)
            attr.data[v.index].color_srgb = [c/255*(1-w*shade) for c,w in zip(rgb,(.26,.43,.49))]+[1]
            v.co -= pivot
        obj.location = pivot
        mesh.update()
    print("Triangles:",sum(
        len(f.vertices)-2 for obj,_,_,_ in parts for f in obj.data.polygons))


if __name__ == "__main__":
    fleece()
    face()
    legs()
    collar()
    finish()
    for obj, *_ in parts:
        if obj.data.validate(clean_customdata=False):
            raise RuntimeError("Invalid geometry: " + obj.name)
    bpy.ops.export_scene.gltf(filepath=str(out), use_active_scene=True,
        export_animations=False, export_vertex_color='ACTIVE')
    if os.getenv("BELL_LAMB_BLEND"):
        bpy.ops.wm.save_as_mainfile(filepath=os.environ["BELL_LAMB_BLEND"])
