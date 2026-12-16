"""Sculpt the Hall's understory, ravine rocks, pool and cascade in Blender 4.5.

blender -b -t 4 --python-exit-code 1 --python scripts/model-hall-falls.py
Set KORDI_FALLS_PREVIEW to render a scene sheet after export.
"""
from math import cos, sin, pi, exp
from pathlib import Path
from random import Random
from os import environ
import json
import struct
import bpy
import numpy as np
from mathutils import Vector
from mathutils.noise import noise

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
    def block(self, center, radii, seed, palette, sides=9, bands=None, worn=False):
        rng = Random(seed)
        angles = [TAU*i/sides+rng.uniform(-.12,.12) for i in range(sides)]
        weights = [rng.uniform(.82,1.13) for _ in angles]
        if worn:
            # Sample the same broad shoulders around the contour, keeping small
            # undulations without independent spikes at each corner.
            angles = [TAU*i/sides + .036*sin(5*i+seed) for i in range(sides)]
            weights = [1+.11*sin(3*a+seed)+.052*cos(5*a-seed) for a in angles]
        bands = bands or [(-.62,.71),(-.22,1),(.19,1.02),(.51,.79),(.69,.44)]
        loops = []
        for j,(z,r) in enumerate(bands):
            loop = []
            for i,a in enumerate(angles):
                c,s = cos(a),sin(a)
                ridge = sin(4*a+.64*j+seed) if worn else sin(j*2+i*2.3)
                swell = cos(3*a+seed+j*.62) if worn else sin(i*2.6+j)
                rad = r*weights[i]*(1+.065*ridge)
                p = (center[0]+radii[0]*(rad*c+j*.035),center[1]+radii[1]*rad*s,
                     center[2]+radii[2]*(z+.12*c-.08*s+.08*swell))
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

def smooth_curves(obj, limit=.85):
    for face in obj.data.polygons:
        face.use_smooth = True
    obj.data.set_sharp_from_angle(angle=limit)


def stones():
    for i,name in enumerate(("Slate_Boulder","Shore_Stone","Rubble_Chip")):
        stone=Mesh()
        scale=.92 if i==2 else 1
        shades=[.56,.69,.87,.99,1.04] if i==1 else [.70,.84,.93,.99,1.07]
        palette=[(n*.94,n,n*(1.04 if i==1 else .93)) for n in shades]
        stone.block((0,0,0),(1,.79,scale),47+i*16,palette,sides=9 if i==2 else 14, worn=True,
                    bands=[(-.57,.72),(-.26,1),(.12,1.06),(.47,.81),(.69,.46)])
        smooth_curves(stone.object(name,("969486","83918c","918a79")[i]), 1.18)

def stream_and_coast():
    # Closed, asymmetrical shells. Large parts have rounded facets, small gravel keeps a low triangle count.
    profiles = [
        [(-.65,.48),(-.45,.81),(-.14,1),(.22,.94),(.48,.67),(.58,.32)],
        [(-.62,.49),(-.35,.88),(-.03,1),(.35,.84),(.56,.44)],
        [(-.42,.56),(-.29,.91),(.01,1),(.22,.85),(.31,.45)],
        [(-.40,.61),(-.16,.96),(.08,1),(.24,.66),(.29,.28)],
        [(-.37,.65),(-.15,1),(.12,.86),(.20,.46)],
        [(-.45,.60),(-.18,1),(.04,.89),(.24,.65)],
    ]
    names=("Creek_Boulder_A","Creek_Boulder_B","Creek_Cobble_A","Creek_Cobble_B","Coast_Pebble","Coast_Surfrock")
    for i,(name,profile) in enumerate(zip(names,profiles)):
        if i<2:
            continue
        rock=Mesh()
        if i<4:
            palette=[(.37,.43,.44),(.50,.54,.52),(.64,.67,.62),(.76,.77,.70),(.85,.84,.77),(.90,.89,.82)]
        else:
            palette=[(.55,.52,.48),(.63,.59,.53),(.78,.73,.66),(.90,.86,.76),(.96,.92,.81)]
        rock.block((0,0,0),(1,.81+.06*sin(i),1),142+i*67,palette,sides=(12,11,12,11,9,16)[i],bands=profile,worn=True)
        obj=rock.object(name,("879691","a09988","aa9f87","969c94","cebea0","777e81")[i])
        smooth_curves(obj, 1.24)

    shell=Mesh()
    ridges=17
    rings=[]
    for j,r in enumerate((.10,.47,.79,1)):
        row=[]
        for i in range(ridges):
            t=i/(ridges-1)
            a=-1.15+2.3*t
            fold=.84+.16*cos(i*pi)
            x=.94*r*sin(a)
            y=.93*r*cos(a)-.33
            z=.40*sin(pi*(r*.89+.07))*fold+.055*cos(a)
            col=(1,.78+.16*fold,.62+.24*fold)
            row.append(shell.v((x,y,z),col))
        rings.append(row)
    for a,b in zip(rings,rings[1:]):
        shell.f.extend((a[i],a[i+1],b[i+1],b[i]) for i in range(ridges-1))
    shell.object("Coast_Scallop","f0cfb7")

    star=Mesh()
    center=star.v((0,0,.116),rgb("c86f52"))
    ring=[]
    for i in range(20):
        a=i*TAU/20
        r=(1,.63,.39,.61)[i%4]
        ring.append(star.v((r*cos(a),r*sin(a),.026+.035*sin(i*.68)**2),rgb("f0a27b") if i%2 else rgb("d67c5d")))
    star.f=[(center,ring[i],ring[(i+1)%20]) for i in range(20)]
    star.object("Coast_Star","f09b79")

    log=Mesh()
    # Section rings along X, capped with warm exposed end grain.
    colors=list(map(rgb,("76604a","978465","ad9878","b4a184","8d785e")))
    rows=[]
    for j,x in enumerate((-1,-.86,-.54,-.16,.19,.63,.91,1)):
        ring=[]
        for i in range(10):
            a=TAU*i/10
            r=(.15+.025*sin(i*3.1+j*.7))*(1-.25*abs(x))
            ring.append(log.v((x,.08*sin(x*2)+r*cos(a),.055+.05*sin(j*.61)+r*sin(a)),colors[(i+j//2)%len(colors)]))
        rows.append(ring)
    for a,b in zip(rows,rows[1:]):
        for i in range(10):
            k=(i+1)%10
            log.f.append((a[i],a[k],b[k],b[i]))
    log.f.extend((tuple(reversed(rows[0])),tuple(rows[-1])))
    for i,(x,y,z) in enumerate(((-.49,.14,.16),(.41,-.095,.19))):
        log.block((x,y,z),(.082,.087,.18),981+i,colors,6)
    smooth_curves(log.object("Coast_Driftwood","a89475"))

def carved_strata(mesh, name, rings, color, seed, sides=11, shoreline=False, vein=None):
    """Sculpt a distinct silhouette from hand-placed sections, with chipped mineral faces."""
    rng=Random(seed)
    phases=[rng.uniform(-.17,.16) for _ in range(sides)]
    fracture=[rng.uniform(.83,1.14) for _ in range(sides)]
    tint=rgb(color)
    mesh_rings=[]
    for j,(z,x,y,rx,ry,twist) in enumerate(rings):
        ring=[]
        for i in range(sides):
            a=i*TAU/sides+phases[i]+twist
            erosion=fracture[i]*(1+.05*sin(j*2.17+i*1.6))
            height=z+.095*rx*sin(a*2.8+j*.79)+.07*ry*cos(a*4.2+j*.93)
            wet=max(0,1-max(0,height)/(0.62 if shoreline else .26))
            shade=(.84+.18*sin(i*2.72+j*.81)**2)*(1-.39*wet)
            # Short continuous veins climb one face and fade as they cross the shoulders.
            seam=1+.19*max(0,cos(a+seed*.31))*(1 if j in (2,4) else 0)
            pigment=tuple(k*shade*seam*v for k,v in zip(tint,(1-wet*.06,1,1+wet*.12)))
            point=(x+rx*erosion*cos(a),y+ry*erosion*sin(a),height)
            ring.append(mesh.v(point,pigment))
        mesh_rings.append(ring)
    if vein:
        band=min(2,len(mesh_rings)-2)
        lo,hi=mesh_rings[band:band+2]
        band_color=rgb(vein)
        slips=[]
        for offset in (-.133,-.080,.064,.132):
            seam_ring=[]
            for i,(a,b) in enumerate(zip(lo,hi)):
                angle=i*TAU/sides
                t=.49+offset+.22*sin(angle+seed*.1)+.08*sin(angle*2.9)
                point=tuple(x+(y-x)*t for x,y in zip(mesh.p[a],mesh.p[b]))
                color=tuple(x+(y-x)*t for x,y in zip(mesh.c[a],mesh.c[b]))
                show=max(.12,min(1,.62+.48*cos(angle-seed*.19)))
                if abs(offset)<.10:
                    color=tuple(c+(v-c)*show*.78 for c,v in zip(color,band_color))
                seam_ring.append(mesh.v(point,color))
            slips.append(seam_ring)
        mesh_rings[band+1:band+1]=slips
    for j,(low,high) in enumerate(zip(mesh_rings,mesh_rings[1:])):
        for i in range(sides):
            k=(i+1)%sides
            if (j+i)%3:
                mesh.f.extend(((low[i],low[k],high[k]),(low[i],high[k],high[i])))
            else:
                mesh.f.extend(((low[i],low[k],high[i]),(low[k],high[k],high[i])))
    mesh.f.extend((tuple(reversed(mesh_rings[0])),tuple(mesh_rings[-1])))
    if name:
        mesh.object(name)

def creek_character_stones():
    # height, offset x/y, two radii, twist. Each upstream boulder gets a different profile.
    entries=[
        ("Creek_Boulder_A","9b9985", [(-.49,0,0,.66,.73),(-.18,0,0,.96,.77),(.06,0,0,.99,.78),(.24,.02,0,.91,.7),(.29,-.06,0,.60,.54)]),
        ("Creek_Boulder_B","75898a",[(-.48,0,0,.56,.62),(-.25,0,0,.82,.78),(.04,-.06,0,.95,.83),(.27,-.18,.03,.65,.62),(.54,-.35,.08,.38,.42),(.58,-.48,.09,.22,.28)]),
        ("Creek_Boulder_C","9b8977",[(-.46,0,0,.56,.66),(-.25,.08,0,.94,.72),(.04,.04,-.06,.92,.76),(.26,.13,-.08,.75,.58),(.40,.39,-.12,.44,.38),(.43,.47,-.19,.22,.25)]),
        ("Creek_Boulder_D","8e9690",[(-.46,0,0,.68,.68),(-.19,.05,.02,.88,.84),(.07,.07,0,.94,.86),(.30,-.02,-.02,.84,.74),(.44,-.12,0,.55,.53),(.52,-.21,.05,.30,.24)]),
        ("Creek_Boulder_E","767b83",[(-.47,0,0,.59,.55),(-.28,0,0,.95,.72),(-.02,0,0,1,.69),(.12,0,.06,.86,.6),(.32,.23,.18,.51,.39),(.38,.39,.23,.28,.32)]),
        ("Creek_Boulder_F","a2a28b",[(-.47,0,0,.56,.61),(-.22,-.04,.03,.89,.93),(.08,-.07,0,.89,.89),(.24,-.16,-.04,.76,.75),(.45,-.31,-.12,.46,.38)]),
    ]
    for i,(name,tone,profile) in enumerate(entries):
        mesh=Mesh()
        rings=[(*params,.12*sin(j*.8+i)) for j,params in enumerate(profile)]
        carved_strata(mesh,None,rings,tone,37+i*8,10+i%3,vein={0:"c4bda2",2:"ba8c68",4:"d0c4aa"}.get(i))
        if i in (0,4):
            carved_strata(mesh,None,[(-.37,.42,.31,.4,.24,0),(-.10,.49,.35,.41,.29,.1),
                                     (.11,.52,.41,.32,.26,.2),(.16,.54,.45,.2,.16,.24)],
                          "abb0a1" if i==4 else "81938a",481+i,8)
        stone=mesh.object(name)
        if i==3:
            for polygon in stone.data.polygons:
                polygon.use_smooth=True

    for name,tone,profile,seed in [
        ("Creek_Cobble_Slate","747e86",[(-.31,0,0,.65,.53),(-.12,0,0,.98,.72),(.1,.12,.03,.9,.72),(.19,.23,.05,.61,.42)],53),
        ("Creek_Cobble_Quartz","ad9f84",[(-.38,0,0,.54,.63),(-.1,0,0,.86,.77),(.15,-.06,0,.93,.7),(.37,-.28,.04,.52,.36)],65),
    ]:
        mesh=Mesh()
        carved_strata(mesh,name,[(*row,i*.048) for i,row in enumerate(profile)],tone,seed,8,
                      vein="e0d1ab" if name.endswith("Quartz") else None)

def piano_reefs():
    ridge=Mesh()
    # The west reef is a tilted slab. Its toe shelves below the water before the ridge rears up.
    carved_strata(ridge,None,[(-.50,0,0,2.65,1.38,.13),(-.08,0,0,3.02,1.58,.13),
        (.35,-.41,.09,2.75,1.44,.17),(.79,-.93,.16,2.14,1.30,.20),
        (1.42,-1.27,.35,1.52,1.02,.21),(2.16,-1.66,.43,1.02,.74,.13),
        (2.42,-1.93,.43,.63,.51,.10)],"747b77",681,15,True,vein="9aa398")
    carved_strata(ridge,None,[(-.48,1.72,-.35,1.48,1.17,-.21),(-.05,1.62,-.36,1.68,1.13,-.17),
        (.16,1.63,-.39,1.4,1.03,-.18),(.49,1.97,-.37,1.07,.78,-.17),(.67,2.17,-.38,.63,.50,-.15)],"969487",621,11,True)
    ridge.object("Piano_Reef_Ridge")

    crown=Mesh()
    # The east reef is a cleft stack with a low apron and a second separate shoulder.
    carved_strata(crown,None,[(-.61,-.17,0,2.32,1.55,-.06),(-.12,-.1,0,2.78,1.61,-.06),
        (.28,-.23,0,2.43,1.42,-.08),(.54,-.6,.08,1.95,1.08,-.12),(.76,-.63,.17,1.23,.85,-.15)],"868a81",731,13,True)
    carved_strata(crown,None,[(-.14,-1.08,.18,1.24,1.25,.17),(.23,-1.12,.20,1.22,1.13,.18),
        (.85,-1.24,.22,1.05,.94,.19),(1.37,-1.43,.25,.79,.75,.23),(1.69,-1.45,.29,.6,.49,.23)],"717b7c",772,11,True)
    carved_strata(crown,None,[(-.49,1.49,.03,1.03,1.14,.19),(-.09,1.66,.02,1.15,1.15,.18),
        (.34,1.73,.06,1.0,.94,.10),(.62,1.92,.1,.79,.72,.09),(1.02,2.02,.1,.47,.53,.09)],"8e9184",801,12,True)
    crown.object("Piano_Reef_Cleft")

PIANO_SURFROCKS = ("Piano_Surfrock_Ledge", "Piano_Surfrock_Fracture", "Piano_Surfrock_Worn")

def piano_surfrocks():
    """Build the small rocks in front of the pier as distinct weathered stone volumes."""
    # Sections: height, centre X/Y, radii, and the recess/darker pigment at fault lines.
    profiles = [
        [(-.40,.04,0,.68,.50,0),(-.24,.02,0,.99,.69,0),(-.10,0,.01,1.06,.71,0),
         (.01,-.04,.02,1.03,.71,0),(.09,-.07,.02,.95,.65,.8),(.14,-.04,.02,.99,.68,.1),
         (.27,-.12,.05,.91,.65,0),(.37,-.23,.09,.73,.56,0),(.43,-.27,.10,.62,.51,.65),
         (.48,-.29,.12,.60,.48,0),(.55,-.35,.12,.41,.31,0),(.57,-.39,.10,.21,.14,0)],
        [(-.41,.04,.03,.64,.55,0),(-.21,0,0,.93,.74,0),(-.04,-.01,.03,.95,.77,0),
         (.07,-.05,.02,.91,.72,.48),(.16,-.02,.02,.89,.69,0),(.28,-.10,-.04,.84,.65,0),
         (.37,-.15,-.10,.75,.55,.70),(.43,-.14,-.11,.75,.53,0),(.53,-.24,-.13,.64,.47,0),
         (.61,-.32,-.15,.45,.39,0),(.66,-.37,-.18,.26,.25,0)],
        [(-.41,0,0,.64,.53,0),(-.25,.01,.02,.94,.71,0),(-.09,.01,.01,1.01,.80,0),
         (.01,0,.01,1.00,.81,0),(.11,.01,.01,.90,.75,.26),(.17,.01,.02,.88,.73,0),
         (.23,-.02,.04,.80,.66,0),(.31,-.07,.05,.62,.57,0),(.37,-.14,.05,.46,.43,0),
         (.41,-.17,.02,.29,.25,0)],
    ]
    tones = [("918b7d","62665a","4e504a"),("858888","626b66","4e5354"),("989287","6e7162","595953")]
    for variant,(name,profile,(dry_hex,wet_hex,fault_hex)) in enumerate(zip(PIANO_SURFROCKS,profiles,tones)):
        mesh=Mesh()
        rnd=Random(731+variant*83)
        sides=18
        angle_step=TAU/sides
        perimeter=[(i*angle_step+rnd.uniform(-.08,.08),rnd.uniform(.94,1.06)) for i in range(sides)]
        dry,wet,fault=map(Vector,map(rgb,(dry_hex,wet_hex,fault_hex)))
        phase=rnd.uniform(0,TAU)
        stain=Vector((phase,2.6,1.8))

        def pigment(p,a,split=0):
            broad=noise(p*2.7+stain)
            grain=noise(p*8.0-stain)
            wet_line=max(0,min(1,(.15-p.z+broad*.055)/.38))**1.25
            section=p.z-.09*p.x+.06*p.y
            vein=exp(-4.4*sin(section*19+1.7*broad)**2)*max(0,sin(a+phase-.45))**2
            color=dry.lerp(wet,wet_line*.85)
            color=color.lerp(fault,split*max(0,cos(a-phase))*.68)
            color=color.lerp(dry*1.4,vein*(1-wet_line)*.27)
            return tuple(color*(1+.29*broad+.23*grain))

        rings=[]
        for j,(z,cx,cy,rx,ry,split) in enumerate(profile):
            ring=[]
            for a,edge in perimeter:
                c,s=cos(a),sin(a)
                # Tilt the bedding and chip chosen faces, instead of evenly stacking rings.
                region=max(0,cos(a-phase))
                chips=.038*sin(4*a+phase)+.025*cos(7*a-.51*j+phase)
                cut=(.08,.24,.04)[variant]*max(0,cos(a+phase*.61))**5*max(0,z+.19)
                radial=edge+chips-cut-split*.048*region
                x,y=cx+c*rx*radial,cy+s*ry*radial
                height=z+.095*x-.065*y+.03*sin(a*3+phase+j*.21)
                p=Vector((x,y,height))
                ring.append(mesh.v(p,pigment(p,a,split)))
            rings.append(ring)
        # A shallow chipped crown, with actual surface vertices for the mineral color.
        z,cx,cy,*_=profile[-1]
        crest=Vector((cx+.02,cy-.035,z+.035))
        crown=[]
        for i,(a,_) in enumerate(perimeter):
            p=Vector(mesh.p[rings[-1][i]]).lerp(crest,.59+.08*sin(3*a+phase))
            p.z+=.021*sin(5*a+.5*phase)
            crown.append(mesh.v(p,pigment(p,a)))
        rings.append(crown)
        for j,(lo,hi) in enumerate(zip(rings,rings[1:])):
            for i in range(sides):
                k=(i+1)%sides
                if (i+j)%2:
                    mesh.f.extend(((lo[i],lo[k],hi[k]),(lo[i],hi[k],hi[i])))
                else:
                    mesh.f.extend(((lo[i],lo[k],hi[i]),(lo[k],hi[k],hi[i])))
        center=mesh.v(crest,pigment(crest,phase))
        mesh.f.extend((crown[i],crown[(i+1)%sides],center) for i in range(sides))
        mesh.f.append(tuple(reversed(rings[0])))
        obj=mesh.object(name)
        for face in obj.data.polygons:
            face.use_smooth=True
        # Split only the occasional fracture edge; the rest reads as water-worn stone.
        breaks={frozenset((ring[i],ring[(i+1)%sides])) for j,ring in enumerate(rings[:-1])
                if profile[j][-1]>=.45 for i,(a,_) in enumerate(perimeter) if cos(a-phase)>.28}
        if variant==1:
            for j in range(7,len(profile)-1):
                breaks.update(frozenset((rings[j][i],rings[j+1][i]))
                              for i,(a,_) in enumerate(perimeter) if .63<cos(a+phase*.61)<.91)
        for edge in obj.data.edges:
            edge.use_edge_sharp=frozenset(edge.vertices) in breaks


# Local +Y runs inland from the lip. One continuous skin follows the entire
# walkable perimeter, including the return walls of the crystal passage.
SLATE, SHALE, SUN, MOSS, GRASS, FERN = map(rgb, (
    "364754", "68747a", "adab98", "497454", "96bc60", "6eab61"))

def mix(a, b, t):
    return tuple(x+(y-x)*t for x,y in zip(a,b))

def value(c, t):
    return tuple(x*t for x in c)

def wall(rock):
    outline = [(2,0),(19,0),(20,1),(20,7),(19,8),(6,8),(6,13),(5,14),
               (-5,14),(-6,13),(-6,8),(-21,8),(-22,7),(-22,1),(-21,0),(-2,0)]
    # A recessed seam at each bedding plane, with wider shoulders above it.
    beds = [(-.42,.08,.53),(.36,.01,.64),(1.53,.16,.93),(1.77,.44,.54),
            (1.98,.09,.75),(3.66,-.14,.96),(4.42,.38,1.06),(4.65,.62,.51),
            (5.06,.21,.77),(6.8,.05,.99),(7.2,.46,.68),(7.42,.24,.8),
            (9.16,-.21,1.05),(9.65,.23,.68),(10.64,.12,.97),(11.35,.33,.96),
            (11.63,.33,.90),(11.93,.56,1),(12,1.36,.98),(11.67,1.8,.77)]
    rng=Random(4421)
    rings=[]
    for edge, (a,b) in enumerate(zip(outline,outline[1:])):
        vx,vy=b[0]-a[0],b[1]-a[1]
        length=(vx*vx+vy*vy)**.5
        n=max(1,round(length/.74))
        for j in range(n+(edge==len(outline)-2)):
            t=(j+(rng.uniform(-.28,.28) if 0<j<n else 0))/n
            x,y=a[0]+t*vx,a[1]+t*vy
            nx,ny=-vy/length,vx/length
            if j==0 and edge>0:
                px,py=a[0]-outline[edge-1][0],a[1]-outline[edge-1][1]
                d=(px*px+py*py)**.5
                nx-=py/d; ny+=px/d
            if j in (0,n) and abs(x)==2:
                nx=0
            ring=[]
            phase=rng.uniform(0,TAU)
            rib=.45*cos(x*1.13+y*.87)+.26*sin(y*2.2-x*1.93)
            stone=mix(SHALE,SUN,.38+.23*sin(x*.91-y*.55)+.14*rng.random())
            for row,(h,inset,brightness) in enumerate(beds):
                crown=max(0,min(1,(h-8)/3.6))
                low=max(0,min(1,(h-1.9)/2))
                end=max(0,min(1,(abs(x)-2)/1.5+y/3))
                # Follow the existing collision faces at shoulder height. Erosion
                # and overhangs can extend further out above the player.
                r=inset + (.21+.29*low)*rib+.14*sin(h*1.37+phase)
                r+=.14*cos(x*.75-y*1.27+h*.63)
                shift=.18*sin(phase+h*.67) if 0<j<n else 0
                if row>=18:
                    r=inset
                    shift=0
                r=max(-.24-.61*low,r)*(.28+.72*end)
                xx=x+nx*r+vx/length*shift
                yy=y+ny*r+vy/length*shift
                xx=max(-22,min(20,xx))
                tilt=.27*sin(x*.81+y*.56+h*.43)+.23*sin(x*.31-y*.93-h*.31)
                summit=.54*sin(x*.68+y*.62)+.32*sin(y*1.42-x*.76)+.25*sin(phase)
                z=h+tilt*(1-crown)+summit*crown*end if row!=19 else h
                c=mix(stone,SLATE,.19+.3*exp(-((h-6)/3.8)**2)+.21*cos(x*.86-y*.33+h*.26))
                wet=max(0,1-max(0,abs(x)-2)/3.6)*max(0,1-y/3)
                c=mix(c,rgb("254352"),wet*.76)
                if row>=16:
                    c=mix(MOSS,GRASS,.35+.24*sin(x*1.57-y*.62)+.34*(row-16)/3)
                elif row in (6,10,15):
                    c=mix(c,MOSS,max(0,.15+.67*sin(x*.91+y*.71+row*.78)))
                ring.append(rock.v((xx,yy,z),value(c,brightness*rng.uniform(.9,1.06))))
            rings.append(ring)
    for a,b in zip(rings,rings[1:]):
        for i in range(len(a)-1):
            rock.f.append((a[i],b[i],b[i+1],a[i+1]))
    rock.f.append(tuple(a[-1] for a in rings))
    # Join both open ends to the tunnel jambs.
    for sign,ring in [(-1,rings[-1]),(1,rings[0])]:
        for i in range(len(ring)-1):
            a=rock.v((2*sign,2.3,rock.p[ring[i]][2]),SLATE)
            b=rock.v((2*sign,2.3,rock.p[ring[i+1]][2]),SLATE)
            face=(ring[i],ring[i+1],b,a)
            rock.f.append(face if sign==1 else face[::-1])

def shelf(mesh, x, y, z, rx, ry, height, seed, growth=.88):
    # Fractured slabs with a separate dark undercut and a thin turf overhang.
    rng=Random(seed)
    tone=mix(SHALE,SUN,rng.uniform(.14,.62))
    if abs(x)<5 and y<2: tone=mix(tone,SLATE,.46)
    grass=mix(FERN,GRASS,rng.uniform(.05,1))
    growth*=rng.uniform(.38,1) if seed%4==0 else 1
    bands=[(-1,.67,SLATE),(-.66,.96,value(tone,.68)),(-.39,.84,value(tone,.93)),
           (-.32,.98,value(tone,.68)),(-.13,1.03,tone),
           (-.055,1,mix(tone,MOSS,growth)),(.035,.86,mix(tone,grass,growth))]
    sides=7+seed%3
    angles=[(k+rng.uniform(-.22,.22))*TAU/sides for k in range(sides)]
    radii=[rng.uniform(.84,1.1) for _ in angles]
    lean=rng.uniform(-.22,.22)
    for i,(dz,r,col) in enumerate(bands):
        row=[]
        for a,radius in zip(angles,radii):
            spread=r*radius*(1+.08*sin(3.1*a+i*1.6))
            u=cos(a)*spread
            v=sin(a)*spread
            h=z+dz*height+(lean*u+.13*v)*min(height,1.45)+rng.uniform(-.065,.065)
            row.append(mesh.v((x+rx*(u+dz*.19*sin(seed)),y+ry*v,h),value(col,rng.uniform(.73,1.16))))
        if i:
            for k in range(sides):
                mesh.f.append((last[k-1],last[k],row[k],row[k-1]))
        else:
            mesh.f.append(tuple(reversed(row)))
        last=row
    mesh.f.append(tuple(row))

def rosette(mesh,x,y,z,size,seed):
    rng=Random(seed)
    for i in range(9):
        a=i*2.4+seed
        h=rng.uniform(.38,.98)*size
        d=size-h*.56
        stem=Vector((x,y,z-.08*size))
        tip=stem+Vector((cos(a)*d,sin(a)*d,h*.60))
        mid=(stem+tip)*.5+Vector((0,0,size*.26))
        side=Vector((-sin(a)*size*.122,cos(a)*size*.122,0))
        green=mix(FERN,GRASS,rng.random())
        verts=[mesh.v(stem,MOSS),mesh.v(mid+side,green),mesh.v(tip,value(green,1.24)),
               mesh.v(mid-side,green),mesh.v(mid+Vector((0,0,.055*size)),value(green,.8))]
        for j in range(4):
            mesh.f.append((verts[j],verts[4],verts[(j+1)%4]))

def ivy(mesh,x,y,z,length,seed,face):
    rng=Random(seed)
    for i in range(3):
        drop=length*rng.uniform(.45,1)
        start=x+(i-1)*.33
        count=max(4,int(drop/.145))
        for j in range(count):
            t=j/count
            r=(.18+.06*sin(j*1.56))*(1-.45*t)
            side=(-1)**j
            u=start+sin(6*t+i)*.15
            v=y+face*(.05+.11*sin(t*4))
            w=z+.1-t*drop
            base=mix(MOSS,GRASS,.29+.29*sin(i*5+j*.75)+.31*t)
            stem=[mesh.v((u+dx,v,w),MOSS) for dx in [-.015,.015]]
            if j: mesh.f.append((*previous,stem[1],stem[0]) if face>0 else (*stem,previous[1],previous[0]))
            previous=stem
            a=mesh.v((u,v,w),value(base,.6))
            b=mesh.v((u-r*.87+side*.096,v+face*.07,w-.10),base)
            c=mesh.v((u+side*r*.72,v+face*.10,w-1.85*r),value(base,1.13))
            d=mesh.v((u+r*.87+side*.096,v+face*.04,w-.09),base)
            mesh.f.append((a,b,c,d) if face<0 else (d,c,b,a))

def blossoms(mesh,x,y,z,seed):
    rng=Random(seed)
    color=rgb(("ffc66c","eea4af","b9a4fc","fff5c5")[seed%4])
    for i in range(4):
        r=rng.uniform(.08,.135)
        u,v=x+rng.uniform(-.29,.29),y+rng.uniform(-.14,.14)
        h=z+rng.uniform(.29,.73)
        foot=mesh.v((u,v,z-.11),MOSS)
        head=mesh.v((u,v,h),FERN)
        center=mesh.v((u,v,h+.016),rgb("ffd262"))
        for j in range(5):
            a=TAU*j/5
            p=mesh.v((u+cos(a)*r,v+sin(a)*r,h+.04),color)
            q=mesh.v((u+cos(a+.7)*r,v+sin(a+.7)*r,h+.11),value(color,.86))
            mesh.f.extend([(center,p,q),(center,q,p)])
        mesh.f.append((foot,head,mesh.v((u+.025,v,h-.05),FERN)))

def pine(mesh,x,y,z,size,seed):
    rng=Random(seed)
    lean=rng.uniform(-.15,.15)
    bark=rgb("544434")
    mesh.block((x,y,z+size*.36),(.052*size,.049*size,size*.69),seed,[bark],5)
    for l in range(4):
        h=.22+l*.17
        w=.32-l*.052
        indices=[]
        for k in range(12):
            a=k*TAU/12+l
            r=w*(.74 if k%2 else 1.05)*rng.uniform(.86,1.1)
            indices.append(mesh.v((x+size*(r*cos(a)+h*lean),y+size*r*sin(a),
                z+size*(h+rng.uniform(-.03,.05)+.06*(k%2))),
                mix(rgb("183f3a"),rgb("508765"),.25*l+rng.uniform(-.09,.14))))
        apex=mesh.v((x+size*lean*(h+.29),y,z+size*(h+.33)),rgb("81ab65"))
        for i in range(len(indices)):
            mesh.f.append((indices[i-1],indices[i],apex))
        mesh.f.append(tuple(reversed(indices)))


def woodland(rock):
    rng=Random(5446)
    # Crown: stone spurs backing a meandering spring, grouped trees with clear sky between.
    for i,(x,y,w,d,h) in enumerate([
        (-18.4,4,3.3,3.5,12.8),(-14,3.7,4.4,3.3,12.4),(-10,4.4,3.7,3.7,13.3),
        (-7,3.7,3.6,3.4,14.2),(-4.9,2.6,2.6,2.4,12.96),(-3.3,6,2.4,3.4,13.95),
        (-3.7,9.4,2.5,3.2,13.15),(-1.4,11.1,3,2.2,14.7),(2.6,11,2.8,2.6,13.8),
        (3.0,7.8,2.28,3.1,13.54),(4.66,3.25,2.6,3,13.16),(8.1,4.4,4,3.6,12.62),
        (12.3,4,3.2,3.2,13.56),(16.2,3.8,3.6,3.5,12.51)]):
        shelf(rock,x,y,h,w,d,h-10.4,i+735)
        if i in (0,2,3,6,8,10,12,13):
            pine(rock,x,y,h-.13,rng.uniform(2.3,4.6),i*9+476)
            pine(rock,x+1.11,y-.40,h-.24,rng.uniform(1.38,2.61),i*29+931)
    # Outcrops follow the bedding. Broad slabs support small offset crumbs.
    for i,(x,y,z,w,height) in enumerate([
        (-18,.14,8.31,2.7,3.1),(-15,.24,6.8,2.5,3.9),(-11,.2,10.6,2.9,2.2),
        (-8,.09,4.06,2.87,4.35),(-6.5,.03,7.8,2.4,3.1),(-5,.05,10.14,2.2,4.4),
        (-3.34,.32,12.85,1.5,2.5),(-3.31,.15,6.46,1.34,2.8),(-4,.32,2.45,1.77,3.45),
        (3.38,.34,11.7,1.39,2.6),(4.51,.03,8.4,2.68,3.75),(3.73,.25,4.36,1.74,3.96),
        (5.6,.53,2.14,2.44,3.2),(8.19,0,5.88,2.97,2.3),(10,.31,10.8,2.33,3.1),
        (14,.25,3.11,3.2,4),(16,.19,9.09,3.8,2.9),
        (-18,7.89,3.6,3.26,4),(-16,7.8,10.88,2.44,3.7),(-11,7.88,6.9,3.6,3.1),
        (-8,7.8,10.03,2.7,3.6),(-7,7.7,2.11,2.3,3.1),
        (-4.1,13.62,8.06,2.15,4.74),(-2.1,13.6,3.66,2.81,4.1),
        (1,13.8,11.45,3.68,4.1),(2.67,13.66,5.51,2.25,4.3),(3.8,13.72,1.39,1.73,2.54),
        (8.47,7.87,4.2,2.9,4.38),(10.45,7.96,8.45,3.84,2.75),
        (15,7.62,2.45,3.12,3.68),(17,7.84,9.62,2.85,2.6)]):
        face=1 if y>2 else -1
        depth=(.65 if z<3 else rng.uniform(1.02,1.67))
        seed=i*61+38
        shelf(rock,x,y,z,w,depth,height,seed)
        if height>2.7:
            rock.block((x-w*.41,y+face*depth*.41,z-height*.47),
                       (w*.56,depth*.62,height*.7),seed+37,[SLATE,SHALE,SHALE,mix(SHALE,SUN,.5),MOSS],7)
        xx=x+w*(.35 if i%2 else -.43)
        shelf(rock,xx,y+.17*face,z+.48,w*.49,depth*.71,1.3,seed+5,.46)
        rosette(rock,x,y+.55*face*depth,z,1.24,seed)
        rosette(rock,x-.52,y+.56*face*depth,z,.84,seed+60)
        if i%3!=0: blossoms(rock,x+.31,y+.63*face*depth,z,seed)
        if z>2 and i%4!=1:
            ivy(rock,x,y+face*depth,z,rng.uniform(1.32,3.27),seed,face)
    # Cap each side and the two rear corners with staggered ledges.
    for k,(x,y,sign) in enumerate([(-22,4,-1),(20,4,1),(-6,10.7,-1),(6,10.7,1)]):
        for i,z in enumerate([1.7,5.3,9,11.82]):
            u=x-sign*(.97 if z<3 else .90)
            v=y+.82*sin(i*4+k)
            shelf(rock,u,v,z,.91,2.31,3.31,881+k*20+i)
            rosette(rock,u+sign*.57,v,z,.88,900+k*20+i)
    # Pebbles, ferns and wet shoulders around the pool. Keep the strings and secret path clear.
    for i,(x,y,face) in enumerate([(-18,0,-1),(-9,0,-1),(-5.7,0,-1),(-3.95,0,-1),
        (3.91,0,-1),(7.8,0,-1),(12.2,0,-1),(17.1,0,-1),(-14,8,1),(-9,8,1),
        (-3.7,14,1),(.35,14,1),(2.2,14,1),(8,8,1),(14,8,1)]):
        for j in range(5):
            u=x+rng.uniform(-1.32,1.32)
            v=y+face*rng.uniform(.3,1.38)
            size=rng.uniform(.29,.88)
            if y==0 and abs(u)<3.31: continue
            rock.block((u,v,.02),(size,size*.68,size*.83),i*80+14+j,
                       [SLATE,SLATE,SHALE,MOSS,FERN],6,[(-.52,.5),(.16,1),(.64,.61)])
            rosette(rock,u+.24,v+face*.35,0,size*1.20,101+i*6+j)
            if j==2: blossoms(rock,u+.24,v+face*.35,.08,243+i)

def gorge():
    rock=Mesh()
    wall(rock)
    woodland(rock)
    colors=[SLATE,rgb("3b5359"),rgb("475f62"),rgb("5e7670"),MOSS]
    # Carve the uphill shoulders back over the rear footpaths. This leaves
    # clearance for the follow camera without flattening the profiles.
    for i,(x,y,h) in enumerate(rock.p):
        if y<=6 or h<=.3: continue
        lift=min(1,(h-.3)/.85)
        back=14-6*max(0,min(1,(abs(x)-5.3)/1.7))
        y-=max(0,y-back+2)*.42*lift
        # Set the inside corners farther back so the arms are clear when
        # looking down between the passage and either bank.
        bend=max(0,1-abs(abs(x)-6.15)/2.15)*lift
        x-=(1 if x>0 else -1)*min(1,max(0,(y-7)/1.3))*bend*1.21
        y-=min(1,max(0,(y-6)/2))*bend*.68
        rock.p[i]=(x,y,h)
    # Passage lining and throat sit behind the arch. No exposed rectangular rear shell.
    for side in (-1,1):
        rock.box((side*2.45,7.0,5.69),(.9,10.54,11.48),rgb("393952"))
    rock.box((0,12.36,5.83),(5,.76,11.77),rgb("292744"))
    rock.box((0,5.99,.025),(4.1,12,.052),rgb("4a4560"))
    rock.box((0,5.64,11.16),(4.6,9.12,1.1),SLATE)
    rock.box((0,1.55,7.79),(4.4,1.7,8.44),rgb("193e4b"))
    for i in range(8):
        x=(-1 if i%2 else 1)*.98
        rock.block((x,.72,4.19+i*1.04),(1.65,.67,1.73),136+i*41,colors,8)
    # Source bed, exposed stones at the spring and off-centre banks.
    for j in range(10):
        t=j/9
        center=.57*sin(5*t)
        for sign in (-1,1):
            x=center+sign*(2.68+.22*sin(j*2.6+sign))
            shelf(rock,x,.42+j,12.76+.23*sin(j*1.4)+t*.76,.89,1.27,1.86,122+j*32+sign,.67)
            if j%3==1: rosette(rock,x,j+.42,12.7+t*.76,.77,928+j+sign)
    for x,y,size in ((-.96,3,.48),(1.92,5.1,.77),(-1.46,7.76,.94),(.52,8.34,1.33)):
        rock.block((x,y,12.25),(size,size*.92,size*.75),171+int(y*73),colors)
    for i,a in enumerate((0,.19,.52,.88,1.22,1.71,2.03,2.48,2.80,3.10)):
        x=(2.13+.09*sin(i*2.5))*cos(a)
        z=1.19+(1.97+.15*sin(i*2.1))*sin(a)
        rock.block((x,.024+.12*sin(i*1.7),z),(.52+.105*sin(i*3),.52,.56+.08*cos(i)),77+i*9,colors,7)
    for s in [-1,1]:
        for j in range(3):
            rock.block((s*(2.18+.085*j),-.025,j*.52+.23),(.46,.48,.49),300+j+12*s,colors,7)
    cliff = rock.object("Ravine_Cliff")
    for face in cliff.data.polygons:
        face.use_smooth=True
    cliff.data.set_sharp_from_angle(angle=.56)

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
    # The first row of the curtain doubles as the downstream edge of the spring.
    # Extended V coordinates keep the current continuous through the waterfall lip.
    curtain = fall.f
    fall.f=[]
    last=list(range(nx+1))
    for j in range(1,24):
        row=[]
        t=j/23
        for i in range(nx+1):
            u=i/nx
            x=(u-.5)*wide*(.97+.09*sin(7*t))+.57*sin(5*t)
            depth=9.7*t-.05-.055*sin(x*7.6)-.07*sin(x*2.2)
            h=height+.16*(1-exp(-20*t))+.31*t+.019*sin(t*37+x*2)
            row.append(fall.v((x,depth,h),1))
            uv.append((u,-t))
            if i: fall.f.append((last[i-1],last[i],row[i],row[i-1]))
        last=row
    # Draw the translucent source first so it cannot cover the downstream sheet.
    fall.f.extend(curtain)
    # Shallow side runnels pull away from the main sheet below the lip.
    for k,(center,span,arc) in enumerate([(-.43,.12,.47),(.39,.08,.63),(-.21,.05,.29),(.51,.045,.39)]):
        for j in range(ny+1):
            t=j/ny
            for i in range(4):
                u=i/3
                x=(center+(u-.5)*span*(1+t*.35))*wide
                w=.97+.11*t+.025*sin(t*TAU)
                outward=.05+.42*(1-exp(-17*t))+.58*t**3
                offset=arc*(1-exp(-9*t))*(1-.38*t)+sin(x*7.6+t*4)*.055+sin(x*2.2-t*7.4)*.07
                m=fall.v((x*w,-outward-offset,height*(1-t)),1)
                uv.append((2+u,t))
                if i and j: fall.f.append((m-1,m,m-4,m-5))
    # The flow shader only reads position and UV. Smooth normals let adjacent
    # quads share their vertices while keeping the lip and ribbon UVs intact.
    sheet = fall.object("Cascade_Sheet","a9dfe4",uv,.67)
    for face in sheet.data.polygons:
        face.use_smooth=True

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
    # The body scales around its midpoint. Mount the mouth at a fixed height above ground.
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

def pack_cliff(path):
    """Pack the cliff's normals and colours for direct GPU upload.

    Blender writes separate, tightly packed views. Keep its float positions,
    topology and the other meshes intact, including the kit's mergeable rocks.
    """
    glb = path.read_bytes()
    json_size, = struct.unpack_from("<I", glb, 12)
    doc = json.loads(glb[20:20+json_size])
    data = memoryview(glb)[28+json_size:]
    cliff = next(m for m in doc["meshes"] if m["name"] == "Ravine_Cliff")
    attrs = cliff["primitives"][0]["attributes"]
    normals = doc["accessors"][attrs["NORMAL"]]
    colors = doc["accessors"][attrs["COLOR_0"]]
    assert normals["componentType"] == 5126 and colors["componentType"] == 5123
    assert colors["normalized"] and colors["count"] == normals["count"]

    packed = bytearray()
    for index, view in enumerate(doc["bufferViews"]):
        start = view.get("byteOffset", 0)
        block = data[start:start+view["byteLength"]]
        if index == normals["bufferView"]:
            # Signed normalized XYZ, padded to glTF's four-byte vertex alignment.
            xyz = np.frombuffer(block, dtype="<f4").reshape(normals["count"], 3)
            normal = np.zeros((len(xyz), 4), dtype=np.int8)
            normal[:, :3] = np.rint(xyz * 127)
            block = normal.tobytes()
            view["byteStride"] = 4
            normals.update(componentType=5120, normalized=True)
        elif index == colors["bufferView"]:
            rgba = np.frombuffer(block, dtype="<u2")
            block = np.rint(rgba / 257).astype(np.uint8).tobytes()
            colors["componentType"] = 5121
        view.update(byteOffset=len(packed), byteLength=len(block))
        packed.extend(block)
        packed.extend(bytes(-len(packed) % 4))

    for key in ("extensionsUsed", "extensionsRequired"):
        doc.setdefault(key, []).append("KHR_mesh_quantization")
    doc["buffers"][0]["byteLength"] = len(packed)
    header = json.dumps(doc, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    total = 28 + len(header) + len(packed)
    path.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, total, len(header), b"JSON")
                     + header + struct.pack("<I4s", len(packed), b"BIN\0") + packed)

if __name__ == '__main__':
    plants();stones();gorge();organ();stream_and_coast();creek_character_stones();piano_reefs();piano_surfrocks()
    bpy.context.preferences.filepaths.save_version=0
    target = ROOT/"public/world/models/hall-falls.glb"
    bpy.ops.export_scene.gltf(filepath=str(target),export_format="GLB",
        export_materials="NONE",export_vertex_color="ACTIVE",export_all_vertex_colors=False)
    pack_cliff(target)
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"art/piano-world/hall-falls.blend"),compress=True)

    if preview:=environ.get("KORDI_FALLS_PREVIEW"):
        scene=bpy.context.scene
        for obj in list(scene.objects):
            if obj.name.endswith("_Low") or obj.name.startswith(("Forest_Organ","Creek_","Coast_","Piano_Reef","Piano_Surfrock")):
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
              ("Forest_Organ",(x,y,h/2),(r,r,h)),("Forest_Organ_Mouth",(x,y,.9),(r,r,1))]:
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

    if preview:=environ.get("KORDI_SHORE_PREVIEW"):
        scene=bpy.context.scene
        for obj in list(scene.objects):
            obj.hide_render=True
        rng=Random(368)
        def copy_part(name,x,y,z,scale,yaw):
            obj=bpy.data.objects[name].copy()
            bpy.context.collection.objects.link(obj)
            obj.hide_render=False
            obj.location=(x,y,z);obj.rotation_euler.z=yaw;obj.scale=(scale,)*3
        for i in range(64):
            x=rng.uniform(-6,6)
            y=rng.uniform(-3,1.9)-.23*sin(x*.65)
            n=("Creek_Cobble_A","Creek_Cobble_B","Coast_Pebble","Coast_Scallop","Coast_Star")[i%5]
            size=rng.uniform(.06,.27) if i>=13 else rng.uniform(.24,.41)
            copy_part(n,x,y,.01,size,rng.uniform(0,TAU))
        copy_part("Piano_Reef_Ridge",-3.88,1.85,.003,.66,.17)
        copy_part("Piano_Reef_Cleft",3.63,2.41,.006,.72,-.22)
        for name,(x,y) in zip(PIANO_SURFROCKS,[(-4.6,.89),(2.15,1.32),(4.45,1)]):
            copy_part(name,x,y,.016,rng.uniform(.80,1.2),rng.uniform(0,TAU))
        copy_part("Coast_Driftwood",.6,-1.7,.035,.87,-.44)
        copy_part("Creek_Boulder_A",-2.8,-1.2,-.005,.89,.3)
        copy_part("Creek_Boulder_B",3.1,-1.3,-.005,.65,1.58)
        for x,y in [(-4,-2),(-3.8,-2.2),(-3.1,-2.56),(3.55,-1.93),(4.13,-2.05)]:
            copy_part("Meadow_Grass",x,y,-.01,.58,rng.uniform(0,TAU))
        bpy.ops.mesh.primitive_plane_add(size=150,location=(0,0,-.035))
        sand=bpy.data.materials.new("Damp sand");sand.diffuse_color=(*rgb("beaa8a"),1)
        bpy.context.object.data.materials.append(sand)
        bpy.ops.mesh.primitive_plane_add(size=18,location=(0,10.45,.024))
        surf=bpy.data.materials.new("Shallows");surf.diffuse_color=(*rgb("73a9a3"),1)
        bpy.context.object.data.materials.append(surf)
        bpy.ops.object.camera_add(location=(5,-9,8))
        cam=bpy.context.object
        cam.rotation_euler=(Vector((0,.20,0))-cam.location).to_track_quat("-Z","Y").to_euler()
        cam.data.type="ORTHO";cam.data.ortho_scale=13.6
        scene.camera=cam
        bpy.ops.object.light_add(type="AREA",location=(-4,-4,10))
        lamp=bpy.context.object;lamp.data.energy=2050;lamp.data.size=8
        lamp.rotation_euler=(Vector((0,0,0))-lamp.location).to_track_quat("-Z","Y").to_euler()
        scene.world=bpy.data.worlds.new("Shore sky");scene.world.use_nodes=True
        scene.world.node_tree.nodes["Background"].inputs[0].default_value=(.62,.74,.84,1)
        scene.world.node_tree.nodes["Background"].inputs[1].default_value=.6
        scene.render.engine="CYCLES";scene.cycles.samples=12;scene.cycles.use_denoising=True
        scene.render.resolution_x=1060;scene.render.resolution_y=675
        scene.render.filepath=preview
        bpy.ops.render.render(write_still=True)
