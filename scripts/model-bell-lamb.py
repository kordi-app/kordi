"""Blender 4.5: blender -b --factory-startup -P scripts/model-bell-lamb.py"""
from math import cos, sin, pi, tau, sqrt
from pathlib import Path
import os
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# Author in game coordinates (+Z is forward). Each part turns about its own joint.
out = Path(__file__).resolve().parents[1] / "public/world/models/bell-lamb.glb"
scene = bpy.data.scenes.new("Windflower | Bell lamb")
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
        polish.factor, polish.iterations = .77, 23
        bpy.ops.object.modifier_apply(modifier=polish.name)
        dec = obj.modifiers.new("Game mesh", "DECIMATE")
        dec.ratio = min(1, wool / (2*len(data.polygons)))
        bpy.ops.object.modifier_apply(modifier=dec.name)
        finish = obj.modifiers.new("Round silhouette", "SMOOTH")
        finish.factor, finish.iterations = .63, 4
        bpy.ops.object.modifier_apply(modifier=finish.name)
        obj.select_set(False)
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


def fleece():
    oval((0,.865,-.185),(.715,.646,.83),"",24)
    for layer, (height, count, spread, puff) in enumerate([
        (.53,10,.72,.252),(.865,12,.945,.25),(1.19,10,.78,.27),(1.37,6,.46,.224)
    ]):
        for i in range(count):
            a = (i+.47*layer)*tau/count
            r = puff*(1+.103*sin(a*4+layer*3))
            oval((.61*spread*cos(a),height+.038*sin(a*3+layer),-.185+.776*spread*sin(a)),
                 (r,r*1.035,r*1.06),"")
    oval((0,1.414,-.18),(.29,.19,.33),"")
    part("Fleece",(0,.89,-.18),wool=3830)
    oval((0,.952,-1.104),(.188,.193,.183),"fff4da",14)
    oval((.052,1.059,-1.136),(.134,.136,.129),"fff7e5")
    part("Tail",(0,.9,-.96),wool=344)


def face():
    # Soft cocoa face with a pale muzzle, raised eyes and two catchlights.
    oval((0,1.106,.636),(.551,.481,.491),"af6746",28)
    oval((0,.969,1.058),(.217,.148,.086),"f6c593",18)
    for s in (-1,1):
        oval((s*.217,1.13,1.086),(.08,.104,.054),"321c29",16,yaw=s*.39)
        oval((s*.217-.012,1.169,1.134+s*.004),(.026,.027,.014),"fffef5",10)
        oval((s*.219+.015,1.101,1.132-s*.005),(.011,.012,.009),"f7bb98",8)
        oval((s*.332,1.018,1.016),(.089,.044,.033),"ff897f",12,tilt=s*.09,yaw=s*.73)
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
    part("Forelock",(0,1.4,.63),wool=2510)

    for s in (-1,1):
        oval((s*.727,1.105,.59),(.302,.137,.151),"af6746",16,tilt=-s*.45)
        oval((s*.77,1.105,.684),(.201,.079,.068),"ffad97",14,tilt=-s*.45)
        part("EarL" if s>0 else "EarR",(s*.493,1.203,.58))

        # Swept, tapering ram horns. The last turn curls back toward the brow.
        def curl(t):
            a = 2.46 - 6.13*t
            r = .291-.206*t
            return (s*(.644+r*cos(a)), 1.408+r*sin(a), .617+.209*t-.113*cos(a))
        cord(curl, lambda t:(.145-.113*t)*(1+.032*cos(13*tau*t)),
             lambda t:"c48239" if cos(13*tau*t)<-.6 else "f0b75b",52,10)
        oval(curl(1),(.034,.035,.035),"f3bf6d",8)
    part("Horns",(0,1.426,.609))


def legs():
    for name,x,z in [("FrontL",.364,.24),("FrontR",-.364,.24),("BackL",.373,-.587),("BackR",-.373,-.587)]:
        profile = [(0,.086,"422333"),(.016,.122,"432632"),(.051,.135,"5c3742"),
                   (.118,.126,"663940"),(.144,.121,"442732"),(.155,.116,"a06149"),
                   (.231,.133,"c57d53"),(.407,.163,"cc8756"),(.51,.128,"c87b4c")]
        def shoe(i,a):
            y,r,c = profile[i]
            return (x+r*cos(a),y,z+r*sin(a)+.038*(1-y/.51)),c
        surface(len(profile),14,shoe)
        part(name,(x,.462,z))


def collar():
    # A red neckerchief, knotted to one side, with a brass handbell.
    def band(i,a):
        r,y = [(.84,-.098),(1,-.086),(1.014,-.07),(1.018,-.058),(1.02,-.04),(1,.045),(.94,.06),(.82,.048)][i]
        return (.544*r*cos(a),.77+y-.072*sin(a)+.041*sin(a*2),.542+.487*r*sin(a)), ["a9253c","da2935","ff9351","ff9552","e8393c","ff5052","df3035","a1263e"][i]
    surface(8,40,band)
    for offset,angle in [(.02,-.39),(-.059,.73)]:
        oval((.527,.73+offset,.775),(.191,.081,.076),"ed4740",12,tilt=angle,yaw=.38)
    oval((.459,.76,.825),(.101,.098,.089),"f75443")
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
    oval((-.052,.554,1.182),(.019,.043,.009),"fffcac",10,tilt=-.28,yaw=-.34)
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
    bpy.ops.export_scene.gltf(filepath=str(out), use_active_scene=True,
        export_animations=False, export_vertex_color='ACTIVE')
    if os.getenv("BELL_LAMB_BLEND"):
        bpy.ops.wm.save_as_mainfile(filepath=os.environ["BELL_LAMB_BLEND"])
