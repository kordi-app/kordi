"""Carve the warp stones and the travel-gate frames in Blender 4.5."""
from pathlib import Path
from math import cos,sin,pi
from runpy import run_path
from os import environ
from mathutils import Vector
import bpy

ROOT=Path(__file__).resolve().parents[1]
shared=run_path(str(ROOT/"scripts/model-hall-falls.py"))
Mesh=shared["Mesh"]
rgb=shared["rgb"]
TAU=2*pi

def tube(mesh, points, radius, color, sides=8):
    points=list(map(Vector,points))
    rings=[]
    for i,point in enumerate(points):
        w=(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
        normal=Vector((0,1,0)) if abs(w.y)<.86 else Vector((1,0,0))
        u=w.cross(normal).normalized();v=w.cross(u).normalized()
        r=radius[i] if isinstance(radius,list) else radius
        rings.append([mesh.v(point+r*(cos(a*TAU/sides)*u+sin(a*TAU/sides)*v),color) for a in range(sides)])
    for a,b in zip(rings,rings[1:]):
        mesh.f.extend((a[i],a[(i+1)%sides],b[(i+1)%sides],b[i]) for i in range(sides))
    mesh.f.extend([tuple(reversed(rings[0])),tuple(rings[-1])])

def courses(mesh, outline, profile, color):
    rings=[]
    for j,(z,scale) in enumerate(profile):
        ring=[]
        for i,(x,y) in enumerate(outline):
            shade=.81+.14*sin(i*2.4+j*.7)+.10*z
            ring.append(mesh.v((x*scale+.021*sin(j*1.42),y*scale,z),
                               tuple(c*shade for c in color)))
        rings.append(ring)
    n=len(outline)
    for a,b in zip(rings,rings[1:]):
        mesh.f.extend((a[i],a[(i+1)%n],b[(i+1)%n],b[i]) for i in range(n))
    mesh.f.extend((tuple(reversed(rings[0])),tuple(rings[-1])))

def warp():
    plinth=Mesh()
    circle=[(cos(i*TAU/12),sin(i*TAU/12)) for i in range(12)]
    courses(plinth,circle,[(0,1.24),(.047,1.27),(.115,1.23),(.14,1.14),(.155,1.09),(.23,1.02),(.285,.93),(.300,.87)],(.81,.78,.73))
    for i in range(8):
        a=i*TAU/8
        p=(.927*cos(a),.927*sin(a),.253)
        plinth.block(p,(.08,.08,.033),301+i,[(.54,.57,.55)],6)
    plinth.object("Warp_Plinth","b2a68e")

    body=Mesh()
    outline=[(-.37,-.34),(.37,-.34),(.52,-.207),(.54,.15),(.32,.29),(-.35,.30),(-.55,.15),(-.53,-.19)]
    courses(body,outline,[(.28,1.05),(.35,1.02),(.42,.9),(.70,1.0),(1.17,.97),(1.47,.89),
        (1.80,.81),(1.96,.73),(2.10,.48),(2.19,.18)],(.79,.81,.86))
    for sign in (-1,1):
        points=[(sign*(.33-.04*t+.025*sin(8*t)),-.338+.027*t,.55+1.27*t) for t in (0,.15,.33,.6,.83,1)]
        tube(body,points,[.010,.013,.011,.012,.013,.006],(.29,.35,.39),6)
    # Recessed dark mineral bed around the luminous carving.
    plaque=[(-.19,-.34),(.19,-.34),(.23,-.321),(.20,-.307),(-.19,-.307),(-.23,-.321)]
    courses(body,plaque,[(.87,.90),(.92,1.08),(1.44,1.02),(1.61,.82),(1.67,.49)],(.26,.31,.39))
    body.object("Warp_Monolith","82929c")

    glyph=Mesh()
    notes=[(0,-.372,1.171),(0,-.363,1.267),(0,-.354,1.465),(0,-.35,1.533),
           (.078,-.35,1.474),(.123,-.349,1.41)]
    tube(glyph,notes,[.024,.021,.019,.020,.019,.012],(1,1,1),7)
    glyph.block((-.065,-.381,1.18),(.089,.036,.061),64,[(1,1,1)],9)
    for i in range(4):
        start=i*pi/2+.11
        points=[(.745*cos(start+j*1.34/16),.745*sin(start+j*1.34/16),.309) for j in range(17)]
        tube(glyph,points,.010,(1,1,1),6)
    for i in range(8):
        a=i*TAU/8
        tube(glyph,[(.795*cos(a),.795*sin(a),.313),(.86*cos(a),.86*sin(a),.308)],.012,(1,1,1),6)
    glyph.object("Warp_Inlay","b8edff")

    rune=Mesh()
    courses(rune,[(cos(i*TAU/6),sin(i*TAU/6)) for i in range(6)],
            [(-.30,.01),(-.091,.15),(.041,.23),(.14,.17),(.32,.01)],(.83,.93,1))
    rune.object("Warp_Rune","b7d8fa")

def portal():
    # Floating metal fragments follow the edge but never block the light or form a solid door.
    rails=Mesh()
    accents=Mesh()
    for index,(a0,span,factor) in enumerate(((-1.24,2.07,1),(1.82,2.48,.98),(.91,.55,1.04),(4.47,.31,1.04))):
        points=[]; widths=[]; trace=[]
        for j in range(35):
            t=j/34;a=a0+t*span
            f=factor+.024*sin(t*TAU+index)
            x=.82*f*cos(a);z=1.25*f*sin(a)
            y=.055*sin(a*2)+.035*cos(a*5)
            points.append((x,y,z))
            widths.append(.018+.057*sin(pi*t)**.72)
            trace.append((x*1.018,y-.062,z*1.016))
        tube(rails,points,widths,rgb("9a886c"),10)
        tube(accents,trace,[.008+.014*sin(pi*j/34) for j in range(35)],(1,1,1),7)
        for j in (8,18,28):
            x,y,z=points[j]
            rails.block((x*1.01,y-.044,z*1.016),(.069,.075,.082),117+j+index*41,
                        [rgb("caba9e"),rgb("c5b389")],6)
    rails.object("Portal_Frame")
    accents.object("Portal_Inlay","bad9e4")

warp();portal()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.export_scene.gltf(filepath=str(ROOT/"public/world/models/travel-stones.glb"),export_format="GLB",
    export_materials="NONE",export_vertex_color="ACTIVE",export_all_vertex_colors=False)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"art/piano-world/travel-stones.blend"),compress=True)

if output:=environ.get("KORDI_TRAVEL_PREVIEW"):
    scene=bpy.context.scene
    for name in ("Warp_Monolith","Warp_Inlay","Warp_Plinth","Warp_Rune"):
        bpy.data.objects[name].location.x=-1.6
    bpy.data.objects["Warp_Rune"].location.z=2.64
    for name in ("Portal_Frame","Portal_Inlay"):
        bpy.data.objects[name].location=(1.75,0,1.40)
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.024))
    mat=bpy.data.materials.new("Ground");mat.diffuse_color=(*rgb("64726e"),1)
    bpy.context.object.data.materials.append(mat)
    bpy.ops.object.camera_add(location=(4.8,-11,5.6))
    cam=bpy.context.object
    cam.rotation_euler=(Vector((0,0,1.46))-cam.location).to_track_quat("-Z","Y").to_euler()
    cam.data.type="ORTHO";cam.data.ortho_scale=6.7
    scene.camera=cam
    for location,energy,color in [((-3,-4,7),550,(.69,.86,1)),((4,3,5),600,(1,.78,.54))]:
        bpy.ops.object.light_add(type="AREA",location=location)
        lamp=bpy.context.object;lamp.data.energy=energy;lamp.data.color=color;lamp.data.size=4
        lamp.rotation_euler=(Vector((0,0,1.2))-lamp.location).to_track_quat("-Z","Y").to_euler()
    scene.world=bpy.data.worlds.new("Dusk");scene.world.use_nodes=True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value=(.48,.64,.76,1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value=.42
    scene.render.engine="CYCLES";scene.cycles.samples=12;scene.cycles.use_denoising=True
    scene.render.resolution_x=1000;scene.render.resolution_y=675
    scene.render.filepath=output
    bpy.ops.render.render(write_still=True)
