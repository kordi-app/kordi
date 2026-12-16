"""Hand-shaped Blender landmarks off the walkable routes in the Piano World."""
from math import cos,sin,pi
from pathlib import Path
from runpy import run_path
import bpy
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[1]
shared=run_path(str(ROOT/"scripts/model-hall-falls.py"))
Mesh=shared["Mesh"];rgb=shared["rgb"]
TAU=2*pi

def block(mesh, at, size, tone): mesh.box(at,size,rgb(tone))
def boulder(mesh, at, size, seed, colors):
    mesh.block(at,size,seed,[rgb(c) for c in colors],12,worn=True)

def needle(mesh, a, b, radius, tone):
    start,end=Vector(a),Vector(b)
    d=(end-start).normalized()
    u=d.cross(Vector((0,1,0)) if abs(d.y)<.88 else Vector((1,0,0))).normalized()
    v=d.cross(u)
    rings=[]
    for p,f in [(start,1),(end,.77)]:
        rings.append([mesh.v(p+f*radius*(u*cos(i*TAU/7)+v*sin(i*TAU/7)),rgb(tone)) for i in range(7)])
    low,hi=rings
    mesh.f.extend((low[i],low[(i+1)%7],hi[(i+1)%7],hi[i]) for i in range(7))
    mesh.f.extend((tuple(reversed(low)),tuple(hi)))

def sweep(mesh, center, radius, thick, start, arc, tone, height=1):
    points=[(center[0]+radius*cos(start+i*arc/24),center[1],
             center[2]+radius*height*sin(start+i*arc/24)) for i in range(25)]
    for i,(a,b) in enumerate(zip(points,points[1:])):
        needle(mesh,a,b,thick*(.62+.38*sin(pi*i/24)),tone)

def sky():
    wind=Mesh()
    boulder(wind,(0,0,.03),(.81,.56,.27),86,["a1abc8","bec6e6","d9def1"])
    for x,h in [(-.65,2.4),(.66,2.4)]:
        needle(wind,(x,0,.09),(x*.83,.03,h),.075,"aeb5cd")
    sweep(wind,(0,0,1.83),.67,.058,0,pi,"d3c8a6",.88)
    needle(wind,(-.55,0,2.23),(.56,0,2.24),.069,"808baa")
    for i in range(5):
        x=(i-2)*.194
        needle(wind,(x,0,2.22),(x,0,1.89),.018,"ab886c")
        needle(wind,(x,0,1.89),(x,.015,1.38+.13*i),.048,["dbcba6","b6b9d1"][i%2])
    wind.object("Cloud_Chimes")

    moon=Mesh()
    boulder(moon,(0,0,.14),(.92,.62,.33),153,["202944","374566","516587"])
    sweep(moon,(0,0,1.13),.85,.109,-1.36,3.89,"798fb6")
    sweep(moon,(0,-.022,1.14),.61,.042,1.14,3.7,"bbc5df")
    for i in range(3):
        a=i*2.079
        boulder(moon,(.52*cos(a),-.07,1.13+.59*sin(a)),(.116,.118,.16),i+68,["a3b4d7","d2d7ea"])
    moon.object("Night_Orrery")

    stone=Mesh()
    for i in range(4):
        boulder(stone,(.02*i,0,.27+i*.36),(.57-i*.058,.42-i*.032,.29),145+i*31,["584842","725a4a","8e6a50"])
    for s in [-1,1]:
        needle(stone,(s*.16,-.04,1.39),(s*.83,.05,1.78),.12,"a18460")
        needle(stone,(s*.83,.05,1.78),(s*.57,.10,2.23),.079,"b39665")
    ringcenter=(0,-.035,1.71)
    sweep(stone,ringcenter,.29,.067,0,TAU,"d1a468",1.08)
    stone.object("Ruins_Wingstone")

def coasts():
    coral=Mesh()
    boulder(coral,(0,0,.03),(.75,.56,.28),249,["454465","625880","8e78a9"])
    for i in range(7):
        a=TAU*i/7
        x=.25*cos(a); y=.25*sin(a)
        h=.70+.6*(.5+.5*sin(i*2.1))
        needle(coral,(x*.31,y*.31,.18),(x*1.65,y*1.65,h),.13,"a580b4")
        needle(coral,(x*.96,y*.96,h*.61),(x*2.15-.083,y*1.8+.13,h+.16),.075,"be9cc9")
        boulder(coral,(x*1.65,y*1.65,h),(.119,.109,.169),29+i*7,["b6a1cb","e7cce9"])
    coral.object("Dream_Coral")

    spire=Mesh()
    boulder(spire,(0,0,.042),(.53,.53,.23),31,["453957","695679","7d6893"])
    for i in range(5):
        a=TAU*i/5
        h=.5+.32*sin(i*2.1+.2)
        x=.246*cos(a);y=.246*sin(a)
        boulder(spire,(x,y,h*.58),(.142,.13,h),86+i*13,["5c4a7e","9269aa","b891d1"])
    spire.object("Cave_Geode")

    brass=Mesh()
    block(brass,(0,.02,.12),(1.82,.59,.24),"785148")
    block(brass,(0,0,.55),(1.50,.26,.85),"8d634c")
    for x,r,z in [(-.43,.43,.59),(.32,.30,.61),(.15,.21,.99)]:
        sweep(brass,(x,-.18,z),r,.067,0,TAU,"d4ad72")
        for i in range(12):
            a=TAU*i/12
            needle(brass,(x+(r-.06)*cos(a),-.18,z+(r-.06)*sin(a)),
                (x+(r+.08)*cos(a),-.18,z+(r+.08)*sin(a)),.038,"a97a4b")
    brass.object("Comb_Relief")

    sign=Mesh()
    boulder(sign,(0,0,.06),(.64,.36,.20),102,["8a8070","a59b87","b8af96"])
    block(sign,(0,0,.65),(.16,.19,1.16),"66574e")
    for i,direction in enumerate([1,-1,1]):
        z=.69+i*.21
        # Small brass arrows are ambiguous visual cues, not hidden route markers.
        block(sign,(direction*.19,-.09,z),(.63,.072,.16),["ac9e77","b39470","9eab97"][i])
        ids=[sign.v((direction*x,-.137,z+y),rgb("dfc99f")) for x,y in ((.52,.079),(.66,0),(.52,-.079))]
        sign.f.append(tuple(ids if direction==-1 else reversed(ids)))
    sign.object("Hall_Milepost")

sky();coasts()
bpy.context.preferences.filepaths.save_version=0
for obj in bpy.context.scene.objects:
    shared["smooth_curves"](obj)
bpy.ops.export_scene.gltf(filepath=str(ROOT/"public/world/models/world-waypoints.glb"),export_format="GLB",
    export_materials="NONE",export_vertex_color="ACTIVE",export_all_vertex_colors=False)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"art/piano-world/world-waypoints.blend"),compress=True)
