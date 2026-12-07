"""Sculpt the Hall's understory, ravine rocks, pool and cascade in Blender 4.5.

blender -b -t 4 --python-exit-code 1 --python scripts/model-hall-falls.py
Set KORDI_FALLS_PREVIEW to render a scene sheet after export.
"""
from math import cos, sin, pi, exp
from pathlib import Path
from random import Random
from os import environ
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
TAU = 2*pi
bpy.ops.wm.read_factory_settings(use_empty=True)

def rgb(hex_value):
    def to_linear(n):
        t = int(n,16)/255
        return t/12.92 if t < .04045 else ((t+.055)/1.055)**2.4
    return tuple(to_linear(hex_value[i:i+2]) for i in (0,2,4))

class Mesh:
    def __init__(self):
        self.p, self.f, self.c = [], [], []
    def v(self, p, c):
        i = len(self.p)
        self.p.append(tuple(p))
        self.c.append((c,c,c) if isinstance(c,(int,float)) else c)
        return i
    def leaf(self, path, width, turn, color, fold=True):
        side = Vector((-sin(turn), cos(turn), 0))
        rings = []
        path = list(map(Vector,path))
        for i, center in enumerate(path[:-1]):
            t = i/(len(path)-1)
            tangent = (path[i+1] - center).normalized()
            up = tangent.cross(side).normalized()
            span = width*(.36+.82*sin(pi*t))*(1-t*.42)
            shade = tuple(c*(.72 + t*.32) for c in color)
            rings.append([self.v(center + side*span*k + up*span*.32*(1-abs(k)),
                                 tuple(c * (.82 if k == 1 else 1) for c in shade))
                          for k in ((-1,0,1) if fold else (-1,1))])
        tip = self.v(path[-1], color)
        for a,b in zip(rings,rings[1:]):
            for i in range(len(a)-1):
                self.f.append((a[i],a[i+1],b[i+1],b[i]))
        for i in range(len(rings[-1])-1):
            self.f.append((rings[-1][i],rings[-1][i+1],tip))
    def blade(self, origin, angle, height, bend, width, shade, high=True):
        origin = Vector(origin)
        axis = Vector((cos(angle),sin(angle),0))
        path = [origin + axis*bend*t**1.74 + Vector((0,0,height*(t+.40*sin(pi*t))))
                for t in ([0,.25,.56,.82,1] if high else [0,.48,.77,1])]
        self.leaf(path,width,angle,(shade,shade,shade),high)
    def block(self, center, radii, seed, palette, sides=9, bands=None):
        rng = Random(seed)
        angles = [TAU*i/sides+rng.uniform(-.12,.12) for i in range(sides)]
        weights = [rng.uniform(.82,1.13) for _ in angles]
        bands = bands or [(-.62,.71),(-.22,1),(.19,1.02),(.51,.79),(.69,.44)]
        loops = []
        for j,(z,r) in enumerate(bands):
            loop = []
            for i,a in enumerate(angles):
                c,s = cos(a),sin(a)
                rad = r*weights[i]*(1+.065*sin(j*2+i*2.3))
                p = (center[0]+radii[0]*(rad*c+j*.035),center[1]+radii[1]*rad*s,
                     center[2]+radii[2]*(z+.12*c-.08*s+.08*sin(i*2.6+j)))
                shade = .88 + rng.random()*.22
                col = palette[min(j,len(palette)-1)]
                loop.append(self.v(p,tuple(k*shade for k in col)))
            loops.append(loop)
        for a,b in zip(loops,loops[1:]):
            for i in range(sides):
                j=(i+1)%sides
                self.f.extend(((a[i],a[j],b[j]),(a[i],b[j],b[i])))
        self.f.extend((tuple(reversed(loops[0])),tuple(loops[-1])))
    def box(self, center, size, color):
        x,y,z=center; w,d,h=(v/2 for v in size)
        ids = [self.v((x+s*w,y+t*d,z+u*h),color)
               for s,t,u in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
        self.f.extend(tuple(ids[i] for i in face) for face in
                      [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
    def object(self, name, tint=None, uv=None, alpha=1):
        data=bpy.data.meshes.new(name)
        data.from_pydata(self.p,[],self.f)
        data.update()
        layer=data.color_attributes.new(name="Col",type="FLOAT_COLOR",domain="POINT")
        for i,c in enumerate(self.c):
            layer.data[i].color=(*c,1)
        if uv:
            uv_layer=data.uv_layers.new()
            for loop in data.loops:
                uv_layer.data[loop.index].uv=uv[loop.vertex_index]
        obj=bpy.data.objects.new(name,data)
        bpy.context.collection.objects.link(obj)
        material=bpy.data.materials.new(name+" · preview")
        material.diffuse_color=(*rgb(tint or "ffffff"),alpha)
        material.use_nodes=True
        n=material.node_tree.nodes
        bs=n.get("Principled BSDF")
        bs.inputs["Alpha"].default_value=alpha
        bs.inputs["Roughness"].default_value=.92 if alpha==1 else .37
        color=n.new("ShaderNodeVertexColor"); color.layer_name="Col"
        mix=n.new("ShaderNodeMixRGB"); mix.blend_type="MULTIPLY"
        mix.inputs[0].default_value=1
        mix.inputs[2].default_value=(*rgb(tint or "ffffff"),1)
        material.node_tree.links.new(color.outputs["Color"],mix.inputs[1])
        material.node_tree.links.new(mix.outputs[0],bs.inputs["Base Color"])
        data.materials.append(material)
        return obj

def plants():
    for high in (True,False):
        grass, bramble = Mesh(),Mesh()
        rng=Random(73)
        for i in range(10 if high else 6):
            a=i*2.39996
            height=rng.uniform(.28,.63) if i<6 else rng.uniform(.23,.50)
            grass.blade((.039*cos(a),.039*sin(a),-.017),a+rng.uniform(-.27,.29),height,
                        rng.uniform(.14,.37),rng.uniform(.023,.049),rng.uniform(.74,1.03),high)
        for i in range(11 if high else 7):
            a=i*2.39996; c,s=cos(a),sin(a)
            h=rng.uniform(.39,.81); span=rng.uniform(.38,.74)
            bramble.blade((.06*c,.06*s,-.022),a,h,span,.019,.53,False)
            for j in range(3 if high else 2):
                t=.36+.22*j
                for sign in (-1,1):
                    at=(c*(.06+span*t**1.74),s*(.06+span*t**1.74),h*(t+.40*sin(pi*t)))
                    bramble.blade(at,a+sign*rng.uniform(.59,1.19),rng.uniform(.02,.13),rng.uniform(.22,.37),
                                  rng.uniform(.057,.10),rng.uniform(.78,1.06),high)
        suffix="" if high else "_Low"
        grass.object("Meadow_Grass"+suffix,"86ab61")
        bramble.object("Bramble"+suffix,"729751")

def stones():
    for i,name in enumerate(("Slate_Boulder","Shore_Stone","Rubble_Chip")):
        stone=Mesh()
        scale=.92 if i==2 else 1
        shades=[.56,.69,.87,.99,1.04] if i==1 else [.70,.84,.93,.99,1.07]
        palette=[(n*.94,n,n*(1.04 if i==1 else .93)) for n in shades]
        stone.block((0,0,0),(1,.79,scale),47+i*16,palette,sides=7 if i==2 else 10,
                    bands=[(-.57,.72),(-.26,1),(.12,1.06),(.47,.81),(.69,.46)])
        stone.object(name,("969486","83918c","918a79")[i])

# Cliff coordinates are local to the centre of the cave mouth, front at Y=0.
# World mounting puts the origin at (POOL.x, 0, CLIFF.front).
def gorge():
    rock=Mesh()
    colors=list(map(rgb,("4d5855","646962","777c73","8f9285","a0a092")))
    for left,right in [(-22,-2),(2,20)]:
        rock.box(((left+right)/2,4.41,5.85),(right-left,7.64,11.7),rgb("656b62"))
        count=round((right-left)/1.4)+1
        heights=[0,.57,1.46,2.71,3.06,4.15,5.33,6.10,6.62,8.03,8.62,9.77,10.41,11.27,12.04]
        ridges=[.02,-.33,.12,-.27,.09,.10,-.18,.37,-.25,-.11,.21,-.22,.34,.02,.18]
        skin=[]
        sea=list(map(rgb,("565f58","636a61","74796e","858777","929283")))
        for row,h in enumerate(heights):
            ring=[]
            for i in range(count):
                frac=i/(count-1)
                edge=sin(pi*frac)**.5
                x=left+(right-left)*frac+.34*sin(row*2.7+i*3.1)*edge
                z=h + (.28*sin(i*.88+row*.29)+.14*cos(i*2.64-row*.4))*edge*max(0,sin(pi*h/12))**.5
                y=.34+ridges[row]+(.27*sin(i*1.72+row*.23)+.10*cos(i*2.3-row*2.9))*edge
                col=sea[(row+row//3)%len(sea)]
                shade=.89+.12*cos(i*1.77+row*2.6)
                ring.append(rock.v((x,y,z),tuple(c*shade for c in col)))
            skin.append(ring)
        for row,(lo,hi) in enumerate(zip(skin,skin[1:])):
            for i in range(count-1):
                if (i+row)%2:
                    rock.f.extend(((lo[i],lo[i+1],hi[i+1]),(lo[i],hi[i+1],hi[i])))
                else:
                    rock.f.extend(((lo[i],lo[i+1],hi[i]),(lo[i+1],hi[i+1],hi[i])))
            if row < len(skin)-1:
                for side,x in ((0,left),(-1,right)):
                    a,b=lo[side],hi[side]
                    ia=rock.v((x,1,rock.p[a][2]),sea[1])
                    ib=rock.v((x,1,rock.p[b][2]),sea[1])
                    rock.f.append((a,b,ib,ia) if side==0 else (ia,ib,b,a))
        cap=[]
        moss=list(map(rgb,("66794d","788952","89985c","718448")))
        for row,y in enumerate((.30,1.32,3.84,6.03,8.25)):
            cap.append([rock.v((left+(right-left)*i/(count-1),y,11.99+.10*sin(i*1.41+row)*sin(row*.44)),
                               moss[(i*3+row)%len(moss)]) for i in range(count)])
        for front,back in zip(cap,cap[1:]):
            rock.f.extend((front[i],front[i+1],back[i+1],back[i]) for i in range(count-1))
        for i in range(0,count,3):
            x=left+.51+(right-left-1.02)*i/(count-1)
            rock.block((x,.24,.47),(min(x-left+.14,right-x+.14,.96),.54,.78),325+i*9,colors,8)
            rock.block((x,.62,11.92),(.57,.73,.24),823+i*13,moss,7)
    # Recessed arch, custom asymmetric voussoirs, and dark interior walls.
    dark=rgb("312b3a")
    rock.box((0,11.8,5.7),(11,1.55,11.4),dark)
    rock.box((-3.9,7.95,4.98),(3.7,8.4,9.95),rgb("716f64"))
    rock.box((3.9,7.95,4.98),(3.7,8.4,9.95),rgb("615e58"))
    rock.box((0,5.99,.025),(4.1,12,.052),rgb("4a4560"))
    rock.box((0,4.17,11.88),(4.24,8.5,.88),rgb("77786a"))
    # Stone behind the cascade closes the high cleft, but leaves the walk-through arch open.
    for j in range(5):
        z=4.25+j*1.61
        rock.block((.09*sin(j*2),.82+.10*cos(j),z),(2.29,1.24,1.31),184+j*21,colors,9)
    for i in range(15):
        a=pi*i/14
        x=2.15*cos(a)
        z=1.25+1.90*sin(a)
        rock.block((x,.012,z),(.39,.53,.51),77+i*9,colors,7)
    for s in [-1,1]:
        for j in range(3):
            rock.block((s*(2.18+.085*j),-.025,j*.52+.23),(.46,.48,.49),300+j+12*s,colors,7)
    rock.object("Ravine_Cliff")

    fall,uv = Mesh(),[]
    wide,height=4.52,12.31
    nx,ny=32,24
    for j in range(ny+1):
        t=j/ny
        for i in range(nx+1):
            u=i/nx; x=(u-.5)*wide
            w=.97+.11*t+.025*sin(t*TAU)
            outward=.05+.42*(1-exp(-17*t))+.58*t**3
            fall.v((x*w,-outward-.055*sin(x*7.6+t*4)-.07*sin(x*2.2-t*7.4),height*(1-t)),1)
            uv.append((u,t))
            if i and j:
                k=j*(nx+1)+i
                fall.f.append((k-1,k,k-nx-1,k-nx-2))
    fall.object("Cascade_Sheet","a9dfe4",uv,.67)

    pool=Mesh(); uv=[(.5,.5)]
    pool.v((0,0,0),1)
    for i in range(64):
        a=TAU*i/64
        # Exported Y-up: Blender +Y corresponds to world -Z.
        radius=3.2*(1+.075*cos(2*a+.8)+.09*cos(3*a-.4)+.04*cos(5*a+1.4))
        pool.v((radius*cos(a),-radius*sin(a),0),1)
        uv.append((.5+cos(a)*.5,.5+sin(a)*.5))
        pool.f.append((0,(i+1)%64+1,i+1))
    pool.object("Ravine_Pool","75a9a3",uv,.86)

    foam=Mesh()
    for x,y in [(-2.56,-1.2),(2.56,-1.2),(2.56,1.2),(-2.56,1.2)]:
        foam.v((x,y,0),1)
    foam.f.append((0,1,2,3))
    foam.object("Cascade_Impact","edfafa",[(0,1),(1,1),(1,0),(0,0)],.40)

def organ():
    # Body origin is midway up the pipe; organ mouths and forest-floor roots are
    # separately mounted so short and tall notes share a natural ground datum.
    pipes=Mesh()
    rings=[(-.50,.78),(-.49,.97),(-.45,1),(-.38,.95),(-.26,.93),(-.07,.97),
           (.14,.975),(.33,.96),(.445,.98),(.471,1),(.49,1),(.499,.95),
           (.50,.86),(.477,.82),(.37,.82),(.29,.66)]
    colors=list(map(rgb,("6f7658","8a9769","9f9c71","a8a276","b4aa7d","c3b487","c0ac82","c8b48e",
                         "c9b184","b69965","d9ba87","d9c49c","a69267","5a5840","373b2c","2a3026")))
    loops=[]
    for j,(y,r) in enumerate(rings):
        loop=[]
        for i in range(32):
            a=TAU*i/32
            ripple=.015*sin(a*6+j*.9)+.009*cos(a*11-j*.38) if 3<=j<=8 else .006*sin(a*5)
            shade=.86+.13*sin(a*3+.48*j)+.06*sin(a*11-j)
            patina=rgb("7e9376")
            wear=(.28+.18*sin(a*2+j*.7)) if j<7 else .045
            color=tuple((c*(1-wear)+p*wear)*shade for c,p in zip(colors[j],patina))
            loop.append(pipes.v(((r+ripple)*cos(a),(r+ripple)*sin(a),y),color))
        loops.append(loop)
    for a,b in zip(loops,loops[1:]):
        for i in range(32):
            j=(i+1)%32
            pipes.f.append((a[i],a[j],b[j],b[i]))
    pipes.f.append(tuple(loops[-1]))
    body=pipes.object("Forest_Organ")
    for polygon in body.data.polygons:
        polygon.use_smooth=len(polygon.vertices)==4

    mouth=Mesh()
    # Shadow well, bronze lower lip and three layers of sculpted plate above the slot.
    mouth.box((0,-.965,.006),(.57,.12,.22),rgb("292d22"))
    mouth.box((0,-1.015,-.127),(.66,.12,.059),rgb("a59567"))
    for i,(z,wide,brown) in enumerate(((.16,.66,"b6a479"),(.245,.51,"bba77e"),(.313,.32,"c4b28b"))):
        mouth.block((0,-.98,z),(wide/2,.085,.085),100+i,[rgb(brown)],6)
    for side in (-1,1):
        mouth.block((side*.32,-1.0,.075),(.052,.052,.065),201+side,[rgb("8b835d")],6)
    mouth.object("Forest_Organ_Mouth")

    bed=Mesh()
    moss=[rgb(v) for v in ("4d5f3d","61734a","748851","82935d","9caa67")]
    for i,a in enumerate([0,.63,1.20,2.7,3.3,4.6,5.55]):
        bed.block((1.01*cos(a),1.01*sin(a),.035),(.28+.09*sin(i),.23,.17),620+i,moss,7)
    for angle in [.14,1.37,2.85,4.21,5.36]:
        direction=Vector((cos(angle),sin(angle),0))
        side=Vector((-sin(angle),cos(angle),0))
        for j in range(6):
            t=j/5
            angle2=angle+(-1 if j%2 else 1)*.76
            root=direction*(1.08-.16*t)+side*.12*sin(t*7)+Vector((0,0,.13+.77*t))
            bend=Vector((cos(angle2),sin(angle2),0))
            bed.leaf([root,root+bend*.14+Vector((0,0,.09)),root+bend*.30+Vector((0,0,.08-.07*t))],
                     .086,angle2,rgb("80985a"),False)
    bed.object("Forest_Organ_Growth")

plants();stones();gorge();organ()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.export_scene.gltf(filepath=str(ROOT/"public/world/models/hall-falls.glb"),export_format="GLB",
    export_materials="NONE",export_vertex_color="ACTIVE",export_all_vertex_colors=False)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"art/piano-world/hall-falls.blend"),compress=True)

if preview:=environ.get("KORDI_FALLS_PREVIEW"):
    scene=bpy.context.scene
    for obj in list(scene.objects):
        if obj.name.endswith("_Low") or obj.name.startswith("Forest_Organ"):
            obj.hide_render=True
    bpy.data.objects["Ravine_Pool"].location=(0,-1.6,.028)
    bpy.data.objects["Cascade_Impact"].hide_render=True
    obj=bpy.data.objects["Meadow_Grass"]
    shrub=bpy.data.objects["Bramble"]
    rock=bpy.data.objects["Shore_Stone"]
    rock.location=(3.4,-2.8,.04)
    shrub.location=(4.2,-3.21,0)
    bpy.data.objects["Slate_Boulder"].location=(-3.0,-3.8,.08)
    bpy.data.objects["Rubble_Chip"].location=(-4.3,-4.1,-.08)
    obj.location=(-3.5,-4.4,0)
    for i in range(30):
        source=obj if i%4 else shrub if i%8 else rock
        copy=source.copy();bpy.context.collection.objects.link(copy)
        a=i*2.4
        copy.location=(cos(a)*(3.35+i*.09),-2.1+sin(a)*2.1-i*.05,.03)
        copy.rotation_euler.z=i*1.76
        copy.scale=(.52,.52,.52) if source==rock else (.66,.66,.66)
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.055))
    floor=bpy.data.materials.new("Bank");floor.diffuse_color=(*rgb("777f57"),1)
    bpy.context.object.data.materials.append(floor)
    bpy.ops.object.camera_add(location=(13,-26,14))
    camera=bpy.context.object
    camera.rotation_euler=(Vector((0,0,5.6))-camera.location).to_track_quat("-Z","Y").to_euler()
    camera.data.type="ORTHO";camera.data.ortho_scale=24
    scene.camera=camera
    bpy.ops.object.light_add(type="AREA",location=(-6,-12,18))
    lamp=bpy.context.object;lamp.data.energy=3500;lamp.data.size=10
    lamp.rotation_euler=(Vector((0,0,4))-lamp.location).to_track_quat("-Z","Y").to_euler()
    scene.world=bpy.data.worlds.new("Soft sky");scene.world.use_nodes=True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value=(.55,.69,.78,1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value=.62
    scene.render.engine="CYCLES";scene.cycles.samples=12;scene.cycles.use_denoising=True
    scene.render.resolution_x=1100;scene.render.resolution_y=760;scene.render.resolution_percentage=100
    scene.render.filepath=preview
    bpy.ops.render.render(write_still=True)

if preview:=environ.get("KORDI_PIPES_PREVIEW"):
    scene=bpy.context.scene
    for obj in list(scene.objects):
        obj.hide_render=True
    seed=Random(144)
    for x,y,h,r in [(-4,1,5.5,.43),(-2,2.5,7.5,.60),(.5,2,5.3,.42),
                    (3,1.5,8,.61),(4.8,3.5,6.4,.49),(0,5,9,.68),(-4,5,8,.56)]:
        for name,at,size in [
          ("Forest_Organ",(x,y,h/2),(r,r,h)),("Forest_Organ_Mouth",(x,y,.9),(r,r,1)),
          ("Forest_Organ_Growth",(x,y,0),(r,r,1))]:
            source=bpy.data.objects[name]
            copy=source.copy();bpy.context.collection.objects.link(copy)
            copy.location=at;copy.scale=size;copy.hide_render=False
        for j in range(7):
            source=bpy.data.objects[("Meadow_Grass","Bramble","Rubble_Chip")[j%3]]
            copy=source.copy();bpy.context.collection.objects.link(copy)
            a=seed.uniform(0,TAU);distance=r+seed.uniform(.1,1)
            copy.location=(x+distance*cos(a),y+distance*sin(a),-.016)
            copy.rotation_euler.z=a
            copy.scale=(.73,.73,.73) if j%3!=2 else (.18,.18,.18)
            copy.hide_render=False
    bpy.ops.mesh.primitive_plane_add(size=200)
    floor=bpy.data.materials.new("Forest floor");floor.diffuse_color=(*rgb("747b50"),1)
    bpy.context.object.data.materials.append(floor)
    bpy.ops.object.camera_add(location=(9,-17,9))
    cam=bpy.context.object
    cam.rotation_euler=(Vector((0,2.2,4.4))-cam.location).to_track_quat("-Z","Y").to_euler()
    cam.data.type="ORTHO";cam.data.ortho_scale=15.7
    scene.camera=cam
    for pos,energy,color in [((-5,-7,13),1500,(1,.88,.63)),((6,5,11),1400,(.72,.88,1))]:
        bpy.ops.object.light_add(type="AREA",location=pos)
        light=bpy.context.object;light.data.energy=energy;light.data.color=color;light.data.size=8
        light.rotation_euler=(Vector((0,2.2,3))-light.location).to_track_quat("-Z","Y").to_euler()
    scene.world=bpy.data.worlds.new("Canopy sky");scene.world.use_nodes=True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value=(.55,.69,.78,1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value=.48
    scene.render.engine="CYCLES";scene.cycles.samples=12;scene.cycles.use_denoising=True
    scene.render.resolution_x=1100;scene.render.resolution_y=760
    scene.render.filepath=preview
    bpy.ops.render.render(write_still=True)
