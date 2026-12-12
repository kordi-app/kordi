"""Run from kordi-client in Blender. Each ornament has its own animation pivot."""
import bpy
from pathlib import Path
from math import sin, cos, tau
from mathutils import Vector

root = Path.cwd()
scene = bpy.data.scenes.new("Encore atelier")
bpy.context.window.scene = scene
vertices, faces, colors = [], [], []
gold, pearl, mint, rose = (1,.56,.10), (1,.95,.78), (.06,.93,.88), (1,.18,.38)


def tube(points, radii, color, sides=7):
    points = list(map(Vector, points))
    for i, p in enumerate(points):
        axis = (points[min(i+1,len(points)-1)] - points[max(0,i-1)]).normalized()
        u = axis.orthogonal().normalized() if not i else (u - axis * u.dot(axis)).normalized()
        v = axis.cross(u)
        base = len(vertices)
        for j in range(sides):
            a = j*tau/sides
            vertices.append(p + radii[i]*(u*cos(a)+v*sin(a)))
            colors.append((*color,1))
            if i:
                m,n = base+j,base+(j+1)%sides
                faces.append((m-sides,n-sides,n,m))


def ring(r,z,w,c,n=48):
    tube([(r*cos(i*tau/n),r*sin(i*tau/n),z) for i in range(n+1)], [w]*(n+1),c)


def gem(x,y,z,r,h,c,n=8):
    tube([(x,y,z+h*d) for d in [-1,-.45,.18,.55,1]], [0,r*.8,r,r*.8,0],c,n)


def piece(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    attr = mesh.color_attributes.new(name="Enamel",type='FLOAT_COLOR',domain='POINT')
    for a,c in zip(attr.data,colors):
        a.color = c
    obj = bpy.data.objects.new((kind+"-crown_" if kind else "")+name,mesh)
    scene.collection.objects.link(obj)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    vertices.clear()
    faces.clear()
    colors.clear()


for kind,metal,enamel in [('tide',mint,(.03,.24,.5)),('chrono',gold,(.22,.07,.025)),('maestro',pearl,(.44,.27,.93))]:
    bpy.ops.object.select_all(action="DESELECT")
    ring(.263,0,.052,enamel)
    for z in [-.054,.05]:
        ring(.27,z,.015,metal)
    for i in range(12):
        a = i*tau/12
        x,y = cos(a), sin(a)
        h = .105 if i%2==0 else .17
        gem(.31*x,.31*y,0,.026,.04,pearl if i%2 else gold)
        if kind == "tide":
            for s in [-1,1]:
                tube([(.26*x,.26*y,.03), (.29*x,.29*y,h*.6),(.29*x-s*.04*y,.29*y+s*.04*x,h)], [.022,.016,.007],rose)
                gem(.29*x-s*.04*y,.29*y+s*.04*x,h,.014,.016,pearl)
        else:
            gem(.26*x,.26*y,h*.6,.05,h*.66,metal,5)
            gem(.28*x,.28*y,h*1.22,.024,.042,mint if i%2 else gold)
    piece("Engraving")
    if kind=="tide":
        gem(0,0,.015,.085,.065,mint,14)
        ring(.078,0,.01,pearl,18)
        for i in range(7):
            a = i*tau/7
            tube([(.053*cos(a)+.02*sin(j+i),.05*sin(a),-.021*j) for j in range(8)],
                 [.009-.001*j for j in range(8)],rose if i%2 else mint)
        piece("Medusa")
    elif kind=="chrono":
        ring(.082,0,.014,gold,36)
        gem(0,0,0,.027,.022,mint)
        for i in range(12):
            a=i*tau/12
            tube([(r*cos(a),r*sin(a),0) for r in [.015 if i%2 else .08,.105,.109]],[.009,.015,0],gold,5)
        piece("Gear")
        ring(.57,0,.009,gold,64)
        for i,numeral in enumerate(["XII","I","II","III","IV","V","VI","VII","VIII","IX","X","XI"]):
            a = i*tau/12
            for j,c in enumerate(numeral):
                for sign in ([0] if c=="I" else [-1,1]):
                    pts=[]
                    for d in [-1,1]:
                        r=.508+d*.036
                        shift=(j-(len(numeral)-1)*.5)*.045+sign*.016*(d if c=="X" else (1+d)/2)
                        pts.append((r*sin(a)+shift*cos(a),-r*cos(a)+shift*sin(a),0))
                    tube(pts,[.006,.006],pearl,5)
        piece("Dial")
    else:
        for i in range(8):
            h=.68-.098*i
            tube([(.18,0,0),(.37,.03,h*.18),(.78,.05,h*.52),(1.19-.046*i,.06,h+.13)],
                 [.025,.083,.069,0],pearl if i%2 else mint)
        for i in range(5):
            tube([(.33,0,.02),(.57,-.06,.28-i*.052),(.88-.04*i,-.085,.57-i*.105)],
                 [.016,.038,0],gold if i==0 else pearl)
        piece("Wing")
        gem(0,0,0,.032,.025,gold)
        tube([(.022,0,0),(.022,0,.112),(.066,0,.085)],[.007,.009,.003],gold)
        piece("Note")
    bpy.ops.export_scene.gltf(filepath=str(root / f"public/world/wardrobe/{kind}-crown.glb"),
        use_active_scene=True, use_selection=True, export_format="GLB", export_vertex_color="ACTIVE",
        export_animations=False, export_materials="NONE")
bpy.data.libraries.write(str(root / "art/piano-world/course-rewards.blend"), {scene}, compress=True)
print("Exported",root)

# Landmarks. Positive Blender Z is up, negative Y faces the audience.
scene = bpy.data.scenes.new("Encore stage")
bpy.context.window.scene = scene
kind = ""
indigo,wood,brass,blue=(.022,.014,.075),(.52,.11,.025),(.7,.27,.04),(.08,.35,.83)


def box(x,y,z,w,d,h,c):
    start=len(vertices)
    for k in [-1,1]:
        for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]:
            vertices.append((x+i*w/2,y+j*d/2,z+k*h/2))
            colors.append((*c,1))
    for face in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
        faces.append(tuple(start+i for i in face))


box(0,0,.6,1.6,.72,.32,indigo)
box(0,.16,.88,1.6,.42,.36,indigo)
box(0,.16,1.08,1.64,.46,.045,gold)
for i in range(14):
    box((i-6.5)*.1,-.42,.77,.095,.35,.07,pearl)
    if i%7 not in [2,6]:
        box((i-6)*.1,-.34,.828,.059,.21,.05,indigo)
for s in [-1,1]:
    for t in [-1,1]:
        tube([(s*.68,t*.28,z) for z in [0,.1,.4,.53]],[.055,.04,.075,.06],brass)
piece("Piano")
tube([(-.5,0,0),(-.6,0,1.32),(-.34,0,1.5),(.34,0,1.14),(.6,0,1.25),(-.32,0,.06),(-.5,0,0)],
     [.09,.065,.085,.07,.08,.14,.1],gold,10)
for i in range(11):
    x=-.42+i*.084
    tube([(x,0,max(.05,(x+.37)*1.29)),(x,0,1.32-x*.52)],[.009,.009],pearl)
gem(-.57,0,1.4,.1,.16,mint)
piece("Harp")
for z,r in [(.38,.38),(.89,.29)]:
    gem(0,0,z,r,r*1.13,wood,18)
    gem(0,-.105,z,r*.91,r,brass,16)
box(0,-.25,1.28,.14,.08,1.18,indigo)
gem(0,-.23,1.94,.125,.15,wood)
for i in [-1,1]:
    for z in [1.74,1.85]:
        gem(.17*i,-.23,z,.054,.05,gold)
    tube([(.17*i,-.38,.44),(.13*i,-.38,.58),(.2*i,-.38,.69)],[.019,.015,.02],indigo)
for i in range(4):
    tube([((i-1.5)*.022,-.48,.25),((i-1.5)*.022,-.31,1.85)],[.006,.006],pearl)
tube([(-.81,-.5,.39),(.85,-.5,.88)],[.022,.012],gold)
piece("Violin")
tube([(0,0,z) for z in [0,.05,.76,.78]],[.61,.61,.61,0],rose,32)
for z in [.04,.76]:
    ring(.61,z,.05,gold)
tube([(0,0,.79),(0,0,.8)],[.6,0],pearl,32)
for i in range(16):
    tube([(.62*cos(a*tau/16),.62*sin(a*tau/16),.05+.7*(a%2)) for a in [i,i+1]],[.018,.018],pearl)
for s in [-1,1]:
    tube([(s*.59,-.35,1.5),(s*.16,0,.92)],[.03,.03],gold)
    gem(s*.16,0,.92,.09,.09,pearl)
piece("Drum")
for r in [.18,.78,.91]:
    ring(r,0,.054,gold if r!=.78 else brass)
for i in range(24):
    a=i*tau/24
    tube([(r*cos(a),r*sin(a),0) for r in [.16 if i%4==0 else .9,1.04,1.045]],[.055,.07,0],brass if i%4 else gold,6)
piece("Wheel")
# Tracery, a pendulum and the gilt hour index of the cathedral.
for r in [1,1.04,.83]:
    ring(r,0,.014,gold,96)
for i in range(60):
    a=i*tau/60
    tube([(r*sin(a),r*cos(a),0) for r in [.84 if i%5==0 else .94,.98]],
         [.017,.017] if i%5==0 else [.006,.006],pearl,5)
for i in range(12):
    a=i*tau/12
    tube([(r*sin(a+d),r*cos(a+d),.02) for r,d in [(.2,0),(.6,-.15),(.79,0),(.6,.15),(.2,0)]],[.008]*5,brass)
piece("Face")
tube([(0,0,z) for z in [0,-2,-2.36]],[.045,.045,.09],gold)
gem(0,0,-2.45,.33,.38,brass,16)
gem(0,-.19,-2.45,.22,.26,gold,16)
piece("Pendulum")
# One shoal, drawn as a single mesh even in the mobile scene.
for i in range(14):
    x=sin(i*4.19)*2+i*.32
    y=cos(i*7.2)
    z=sin(i*2.5)*.64
    tube([(x+d,y,z) for d in [-.32,-.09,.12,.24]],[.015,.11,.095,0],mint if i%3 else gold,8)
    for sign in [-1,1]:
        tube([(x-.26,y,z),(x-.42,y,z+sign*.12)],[.058,0],pearl,5)
piece("Shoal")
# Inlaid planks, brass corner studs and a turquoise cabochon.
for i in range(4):
    box(0,-.308,.083+i*.14,.86,.035,.131,wood if i%2 else brass)
for sign in [-1,1]:
    box(.36*sign,-.338,.3,.083,.05,.59,gold)
    for z in [.08,.25,.42,.56]:
        gem(.36*sign,-.37,z,.019,.021,pearl)
box(0,-.35,.43,.21,.06,.22,gold)
gem(0,-.391,.43,.077,.1,mint,6)
piece("Inlay")
for i in range(16):
    a=i*tau/16
    gem(2*cos(a),2*sin(a),-.28,.18,.14,pearl if i%2 else gold)
for r in [1.72,2.22]:
    ring(r,-.26,.048,gold,64)
piece("Podium")
tube([(0,0,z) for z in [-.12,.02,.32,.53,.65,.68]],[.85,1,.91,.66,.34,0],blue,32)
ring(.96,0,.04,mint)
for i in range(18):
    a=i*tau/18
    gem(.94*cos(a),.94*sin(a),0,.12,.13,mint if i%2 else rose)
    tube([((.84-j*.022)*cos(a)+.12*sin(.55*j+i),(.84-j*.022)*sin(a),-j*(.12+.045*sin(i))) for j in range(19)],
         [.042-.002*j for j in range(19)],mint if i%3 else rose)
    tube([(r*cos(a),r*sin(a),z) for r,z in [(.95,0),(.92,.32),(.67,.54),(.34,.66),(0,.69)]],[.016]*5,mint,4)
piece("Jelly")
tube([(x,0,z) for x,z in [(-2,.48),(-1.4,.05),(-.5,0),(.5,0),(1.3,0),(1.57,0)]],[.05,.19,.45,.67,.51,0],blue,18)
for s in [-1,1]:
    tube([(-1.85,0,.4),(-2.1,s*.43,.59),(-2.28,s*.75,.73)],[.12,.14,0],mint)
    tube([(.2,s*.48,-.1),(-.15,s*.92,-.28),(-.55,s*1.25,-.32)],[.21,.14,0],blue)
    gem(.92,s*.595,.02,.06,.06,indigo)
    for i in range(6):
        gem(-.9+i*.23,s*(.32+.056*i),.07,.033,.035,pearl)
piece("Whale")
bpy.ops.export_scene.gltf(filepath=str(root / "public/world/models/encore.glb"),
    use_active_scene=True, use_selection=True, export_format="GLB", export_vertex_color="ACTIVE",
    export_animations=False, export_materials="NONE")
bpy.data.libraries.write(str(root / "art/piano-world/encore.blend"), {scene}, compress=True)
print("Stage complete")
