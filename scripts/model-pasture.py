"""Blender 4.5 · blender -b --factory-startup -P scripts/model-pasture.py"""
from pathlib import Path
from math import cos, sin, tau, pi, atan2, hypot
import bpy
from mathutils import Vector, Euler

out = Path(__file__).resolve().parents[1] / 'public/world/models/pasture.glb'
scene = bpy.data.scenes.new('Sunset Bell Pasture')
bpy.context.window.scene = scene
vertices, faces, colors = [], [], []
cream, wood, beam, dark, trim = 'ffe7bf','995132','6f382b','4c2c30','ffc156'
scarlet, green = 'c34036', '27877e'


def point(p, paint):
    x, y, z = p
    vertices.append((x,-z,y))
    colors.extend([(v/255)**2.2 for v in bytes.fromhex(paint)]+[1])


def lathe(x, y, z, rows, n=12, rotate=(0,0,0), offset=0):
    rot=Euler(rotate).to_matrix()
    start=len(vertices)
    for k,(h,rx,rz,c) in enumerate(rows):
        for j in range(n):
            a = j*tau/n + offset
            point(rot @ Vector((cos(a)*rx,h,sin(a)*rz)) + Vector((x,y,z)), c)
            if k:
                i = start+(k-1)*n
                l = (j+1)%n
                faces.append((i+j,i+n+j,i+n+l,i+l))
    end = len(vertices)
    faces.extend([tuple(range(start,start+n)),tuple(reversed(range(end-n,end)))])


def box(x,y,z,w,h,d,c,rz=0,ry=0):
    k=.5**.5
    lathe(x,y,z,[(-h/2,w*k,d*k,c),(h/2,w*k,d*k,c)],4,(0,ry,rz),pi/4)


def finish(name):
    data=bpy.data.meshes.new(name)
    data.from_pydata(vertices,[],faces)
    paint=data.color_attributes.new(name='Paint',type='BYTE_COLOR',domain='POINT')
    paint.data.foreach_set('color',colors)
    data.update()
    scene.collection.objects.link(bpy.data.objects.new(name,data))
    vertices.clear()
    faces.clear()
    colors.clear()


def cap(x,y,z,r,h,colors,n=8):
    lathe(x,y,z,[(i*h/(len(colors)-1),r*t,r*t,c) for i,(t,c) in enumerate(colors)],n)


def post(x,z):
    box(x,1.38,z,.37,3.65,.37,wood)
    box(x,.43,z,.66,1.58,.66,'96766b')
    box(x,1.28,z,.76,.18,.76,cream)
    box(x,3.18,z,.54,.18,.54,beam)
    box(x,3.55,z,.44,.62,.44,'ffdc71')
    box(x,3.9,z,.63,.14,.63,green)
    cap(x,3.94,z,.36,.35,[(1,green),(.27,'49beb0')])
    cap(x,4.26,z,.12,.24,[(.56,trim),(1,trim),(.24,cream)])


def belfry():
    # Flagstone plinth, slatted clock room and an open four-post bell stage.
    box(0,1.14,0,3.27,3.65,3.27,'cc8960')
    for i in range(6):
        box(0,.23+i*.49,0,3.31,.438,3.31,['ffdb9d','f2c18e','f9cc9b'][i%3])
    for x in (-1.44,1.44):
        for z in (-1.44,1.44):
            box(x,3.42,z,.39,7.46,.39,beam)
            for y in (.4,3.04,6.63):
                box(x,y,z,.51,.6,.51,wood)
                box(x,y+.28,z,.535,.085,.535,trim)
    for y,w,h,c in [(3.14,3.7,.27,'7c3625'),(3.37,4.1,.23,scarlet),(3.55,3.53,.16,trim),(6.88,3.92,.32,beam)]:
        box(0,y,0,w,h,w,c)
    for s in (-1,1):
        for t in (-1,1):
            box(s*.97,6.16,t*1.44,1.62,.26,.28,wood,s*.76)
            box(t*1.44,6.16,s*.97,1.62,.26,.28,wood,-s*.76,pi/2)
        rot=(s*pi/2,0,0)
        lathe(0,1.67,1.67*s,[(0,1.13,1.13,beam),(.09,1.12,1.12,trim),(.14,.99,.99,cream),(.17,.91,.91,green)],24,rot)
        for i in range(12):
            a=i*pi/6
            box(.78*sin(a),1.67+.78*cos(a),s*1.85,.052,.135,.055,cream,-a)
        for a,length in [(.62,.65),(-1.08,.51)]:
            box(.5*length*sin(a),1.67+.5*length*cos(a),s*1.887,.085,length,.071,cream,-a)
        box(0,1.67,s*1.91,.21,.21,.08,trim,.785)
    for i in range(6):
        r=3.37-.45*i
        lathe(0,7+i*.41,0,[(0,r,r,'8a3526'),(.13,r,r,'b6432b'),(.52,r-.64,r-.64,'f47847')],4,offset=pi/4)
    cap(0,9.37,0,.52,.88,[(1,trim),(.54,'ec8e2f'),(.1,cream)])
    box(0,10.34,0,.083,1.3,.083,beam)
    for i in range(8):
        box(.11+.192*i,10.57-.11*sin(i*.69),.13*sin(i*.72),.21,.64-i*.055,.06,'22978c' if i!=1 else cream)
    finish("BellTower")
    cap(0,-2.37,0,1.04,2.35,[(.94,'aa5723'),(1,trim),(.79,'e99028'),(.72,'fcbd38'),(.67,'ffc958'),(.64,'f8ad29'),(.56,'ffdc72'),(.32,trim),(.135,wood)],24)
    for y,r in [(-2.17,1.035),(-1.72,.835),(-.77,.684)]:
        cap(0,y,0,r,.085,[(1,'cc6b1d'),(1,'fff3ae')],24)
    cap(0,-2.63,0,.245,.43,[(.42,beam),(1,'d77d23'),(.7,trim)],12)
    finish("SwingBell")


def barn():
    box(0,1.73,0,7.6,4.3,5.35,'ab4031')
    for i in range(23):
        x=(i-11)*.326
        h=6.46-abs(x)*.715
        for s in (-1,1):
            box(x,h*.5-.1,s*2.68,.301,h+.26,.13,[scarlet,'d65939','be4634'][i%3])
    for side in (-1,1):
        box(0,.22,side*2.75,7.62,.41,.12,cream)
        for x in (-3.7,3.7):
            box(x,1.85,side*2.66,.32,4.16,.33,cream)
        box(0,3.79,side*2.78,7.72,.25,.17,cream)
        for x in (-2.78,2.78):
            box(x,2.27,side*2.81,1.21,1.36,.16,cream)
            box(x,2.27,side*2.92,.98,1.13,.09,'593441')
            for a in (0,pi/2):
                box(x,2.27,side*2.97,.083,1.14,.08,trim,a)
        box(0,4.67,side*2.84,1.54,1.44,.19,cream)
        box(0,4.67,side*2.96,1.26,1.16,.11,dark)
        for s in (-1,1):
            box(s*.3,4.67,side*3.04,.47,1.11,.12,green)
            box(s*.844,1.63,side*2.84,1.65,3.3,.24,wood)
            for x in (.08,1.66):
                box(s*x,1.63,side*2.99,.15,3.42,.17,cream)
            for a in (.47,-.47):
                box(s*.85,1.63,side*2.967,.1,3.17,.14,cream,a)
            for y in (.14,3.2):
                box(s*.87,y,side*3,1.68,.18,.16,cream)
        angle=-side*atan2(3,4.34)
        box(side*2.17,5.07,0,5.4,.27,6.67,'553d41',angle)
        for i in range(7):
            x=(i+.54)*.63
            box(side*x,6.75-.691*x,0,.85,.156,6.75,['246568','307772','327e75'][i%3],angle)
        for z in (-3.36,3.36):
            box(side*2.17,5.19,z,5.53,.23,.21,cream,angle)
    box(0,6.77,0,.36,.29,6.92,green)
    finish("Barn")


def props():
    post(0,0)
    finish("Gatepost")
    for x in (-1.42,1.42):
        box(x,.51,0,.15,1.37,.17,wood)
        box(x,1.14,0,.178,.17,.187,cream)
    for y in (.4,.92):
        box(0,y,.04,3,.13,.13,'ffe5af')
    finish("Rail")
    # Round straw bale with twine and a coiled cut end.
    for z in (-.43,.43):
        lathe(0,.61,z,[(-.039,.654,.654,beam),(.039,.654,.654,wood)],18,(pi/2,0,0))
    lathe(0,.61,0,[(-.62,.58,.58,trim),(-.51,.644,.644,'e4a339'),(.52,.644,.644,'ffcb55'),(.62,.58,.58,'f3b449')],18,(pi/2,0,0))
    for i in range(47):
        a=i*.337
        r=.08+.009*i
        box(r*sin(a),.61+r*cos(a),.626,.065+r*.25,.047,.034,'cc7924',-a)
    finish("Hay")
    cap(0,-.46,0,.28,2.89,[(1,beam),(.78,wood),(.6,wood)])
    cap(0,1.5,0,1.17,5.8,[(.4,'315c43'),(.85,'427941'),(1,'71a645'),(.91,'98b443'),(.62,'c0ca50'),(.33,'dbd95c'),(.06,'f1cf5a')],10)
    finish("Poplar")


belfry()
barn()
props()
bpy.ops.export_scene.gltf(filepath=str(out),use_active_scene=True,export_vertex_color='ACTIVE',
    export_active_vertex_color_when_no_material=True,export_materials='NONE',export_animations=False)
