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
        rock.block((0,0,0),(1,.81+.06*sin(i),1),142+i*67,palette,sides=(12,11,9,8,7,9)[i],bands=profile)
        obj=rock.object(name,("879691","a09988","aa9f87","969c94","cebea0","777e81")[i])
        if i<5:
            for polygon in obj.data.polygons:
                polygon.use_smooth=True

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
    log.object("Coast_Driftwood","a89475")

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

# Cliff coordinates are local to the centre of the cave mouth, front at Y=0.
# Fractures run up the rock, bend, and stop at different heights on either bank.
def rock_bank(rock, anchors, seed):
    rng=Random(seed)
    left,right=anchors[0],anchors[-1]
    cool=rgb("575e58")
    pale=rgb("a6a28f")
    moss=rgb("68794b")
    wet=rgb("333e3c")
    shades=list(map(rgb,("535852","77796b","77766a","919083","a4a18b")))
    stations=(0,.89,2.31,3.71,5.18,6.87,8.35,9.72,11.07,12.05)

    def tint(c,d,k):
        return tuple(i+(j-i)*k for i,j in zip(c,d))

    def terrain_color(x,z,y,stone):
        light=.34+.13*sin(x*.57+z*.23)+.11*cos(z*1.05-x*.26)
        color=tint(stone,pale,light)
        spill=max(0,1-(abs(x)-2)/4.6)
        streak=.5+.36*sin(x*3.5+z*.46)+.13*sin(x*6.1-z*.67)
        soak=spill*streak*(.87-.037*z)+max(0,1-z/2.9)*.21
        color=tint(color,wet,max(0,min(.82,soak)))
        fleck=.54+.32*sin(x*1.37-z*.38)+.16*cos(x*2.8+z*1.6)
        growth=max(0,(z-8.3)/3.9)*max(0,fleck+.28)*.48
        return tint(color,moss,min(.77,growth))

    # Common boundaries between the ribs make a solid continuous surface.
    ridges=[]
    for j,x0 in enumerate(anchors):
        at_edge=j==0 or j==len(anchors)-1
        phase=rng.uniform(0,TAU)
        trace=[]
        for level,z0 in enumerate(stations):
            x=x0 if at_edge else x0+.29*sin(z0*.57+phase)+.10*sin(z0*1.41+phase)
            z=z0 if level in (0,len(stations)-1) else z0+.46*sin(phase+level*1.74)
            y=.53+.18*cos(z*.69+phase)
            trace.append((x,y,z))
        ridges.append(trace)
    for k,(left_rib,right_rib) in enumerate(zip(ridges,ridges[1:])):
        skin=[]
        # Broad slabs alternate with narrower cracks. A tilted shoulder separates their facets.
        nose=rng.uniform(.28,.84); phase=rng.uniform(0,TAU)
        stone=shades[k%len(shades)]
        for row,(left_pt,right_pt) in enumerate(zip(left_rib,right_rib)):
            x0,y0,z0=left_pt; x1,y1,z1=right_pt
            ring=[]
            for col,t in enumerate((0,.23,.58,.86,1)):
                x=x0+(x1-x0)*t
                h=z0+(z1-z0)*t
                depth=y0+(y1-y0)*t
                crest=sin(t*pi)**.65
                if col in (1,2,3):
                    h+=.29*sin(phase+t*4.3+row*1.19)*crest if row not in (0,len(stations)-1) else 0
                    gouge=(.62+.32*sin(row*.93+phase)+.15*cos(row*1.8+t*3.7))
                    depth-=crest*nose*gouge
                    depth+=.15*sin(col*2.3+row*1.6+phase)
                # Fold local shelves into the wall itself rather than pasting rocks onto it.
                for cx, cz, span, lean in ((-6.8,2.65,2.2,.24),(-11.0,7.28,1.8,-.2),(5.9,6.24,1.42,-.31)):
                    rise=h-cz-lean*(x-cx)
                    depth-=.52*exp(-((x-cx)/span)**2-(rise/.85)**2)
                base=tint(cool,stone,.45+.22*crest)
                ring.append(rock.v((x,depth,h),terrain_color(x,h,depth,base)))
            skin.append(ring)
        for row,(lo,hi) in enumerate(zip(skin,skin[1:])):
            for i in range(4):
                if rng.random()<.55:
                    rock.f.extend(((lo[i],lo[i+1],hi[i+1]),(lo[i],hi[i+1],hi[i])))
                else:
                    rock.f.extend(((lo[i],lo[i+1],hi[i]),(lo[i+1],hi[i+1],hi[i])))
        front=skin[-1]
        cap=[]
        for depth in (1.44,3.19,5.31,8.24):
            row=[]
            for index in front:
                x=rock.p[index][0]
                z=12.05+.09*sin(x*.9+depth)*sin(min(1,depth))
                col=tint(moss,rgb("8c985d"),.44+.32*sin(x*.89+depth))
                row.append(rock.v((x,depth,z),col))
            for i in range(len(row)-1):
                rock.f.append((front[i],front[i+1],row[i+1],row[i]))
            front=row
    for edge,trace in enumerate((ridges[0],ridges[-1])):
        for a,b in zip(trace,trace[1:]):
            ids=[rock.v(v,terrain_color(v[0],v[2],v[1],cool)) for v in (a,b,(a[0],1.0,a[2]),(b[0],1.0,b[2]))]
            rock.f.append((ids[0],ids[1],ids[3],ids[2]) if edge==0 else (ids[2],ids[3],ids[1],ids[0]))
    rock.box(((left+right)/2,4.54,5.97),(right-left,7.43,11.94),cool)
    for i,x in enumerate(anchors[1:-1]):
        if (i+seed)%3==1: continue
        palette=[cool,rgb("646c60"),rgb("747b69"),rgb("8a8e7a"),moss]
        rock.block((x,.20+rng.uniform(-.21,.33),.30),(.54+rng.random()*.48,.54+rng.random()*.27,.50+rng.random()*.45),
                   seed*13+i*29,palette,7)

def gorge():
    rock=Mesh()
    colors=list(map(rgb,("4d5751","5d655a","73796c","858977","969986")))
    rock_bank(rock,(-22,-18.92,-16.74,-12.5,-11.04,-8.07,-5.52,-4.11,-2),17)
    rock_bank(rock,(2,3.68,5.68,9.27,10.53,13.45,17.85,20),81)
    # Recessed arch, custom asymmetric voussoirs, and dark interior walls.
    dark=rgb("312b3a")
    rock.box((0,11.8,5.7),(11,1.55,11.4),dark)
    rock.box((-3.9,7.95,4.98),(3.7,8.4,9.95),rgb("716f64"))
    rock.box((3.9,7.95,4.98),(3.7,8.4,9.95),rgb("615e58"))
    rock.box((0,5.99,.025),(4.1,12,.052),rgb("4a4560"))
    rock.box((0,4.67,11.55),(4.14,7.09,.86),rgb("686e61"))
    for i, x in enumerate((-1.54,-.56,.52,1.52)):
        rock.block((x,.95,11.91),(.74,.49,.37),964+i*19,colors,7)
    # Stone behind the cascade closes the high cleft, but leaves the walk-through arch open.
    for j in range(5):
        z=4.25+j*1.61
        rock.block((.09*sin(j*2),1.22+.10*cos(j),z),(2.29,.76,1.31),184+j*21,colors,9)
    for i,a in enumerate((0,.19,.52,.88,1.22,1.71,2.03,2.48,2.80,3.10)):
        x=(2.13+.09*sin(i*2.5))*cos(a)
        z=1.19+(1.97+.15*sin(i*2.1))*sin(a)
        rock.block((x,.024+.12*sin(i*1.7),z),(.52+.105*sin(i*3),.52,.56+.08*cos(i)),77+i*9,colors,7)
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

if __name__ == '__main__':
    plants();stones();gorge();organ();stream_and_coast();creek_character_stones();piano_reefs();piano_surfrocks()
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.export_scene.gltf(filepath=str(ROOT/"public/world/models/hall-falls.glb"),export_format="GLB",
        export_materials="NONE",export_vertex_color="ACTIVE",export_all_vertex_colors=False)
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
