"""Blender 4.5: blender -b -t 2 -P scripts/model-yeoul.py from client.
All dimensions use game coordinates, +Y up and +Z towards the arrival path.
"""
import bpy
from pathlib import Path
from math import sin, cos, pi, tau, sqrt
from random import Random
from mathutils import Vector as V

root = Path(__file__).resolve().parents[1]
rng = Random(129)
lit_vertices, lit_faces = [], []
scene = bpy.data.scenes.new("Yeoul timber & water")
old = bpy.context.window.scene
verts, faces, colors, smooth = [], [], [], []
wood, oak, trim = "57352e", "986046", "cc925c"
plaster, slate, ink = "ffe5b2", "464a5d", "303045"
brass, glass = "f0b252", "ffce72"
stone = ["948882", "b29f8e", "c5b6a3", "a99d97", "d4be9c"]
leaves = ["487850", "75a347", "9fb846", "376456"]


def rgb(col, k=1):
    return tuple((v/255)**2.2*k for v in bytes.fromhex(col))+(1,)


def mesh(points, polygons, col, soft=False, shade=1):
    if col == glass:
        start = len(lit_vertices)
        lit_vertices.extend((x,-z,y) for x,y,z in points)
        lit_faces.extend(tuple(start+i for i in f) for f in polygons)
        return
    base = len(verts)
    color = rgb(col, shade)
    for x, y, z in points:
        verts.append((x, -z, y))
        colors.append(color)
    for f in polygons:
        faces.append(tuple(base+i for i in f))
        smooth.append(soft)


def piece(name):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.polygons.foreach_set("use_smooth", smooth)
    params = bpy.types.AttributeGroupMesh.bl_rna.functions["new"].parameters
    color = next(i.identifier for i in params["type"].enum_items if i.name == "Byte Color")
    points = next(i.identifier for i in params["domain"].enum_items if i.name == "Point")
    attr = data.color_attributes.new(name="Paint", type=color, domain=points)
    attr.data.foreach_set("color", [n for c in colors for n in c])
    data.update()
    ob = bpy.data.objects.new(name, data)
    scene.collection.objects.link(ob)
    for buf in (verts, faces, colors, smooth):
        buf.clear()
    return ob


def join(n):
    return [(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)]


def box(x, y, z, w, h, d, col, bevel=0, slope=0):
    a, b = w/2, d/2
    r = min(a*.8, b*.8, bevel)
    rect = [(-a,-b), (-a,b), (a,b), (a,-b)]
    if r:
        rect = [(-a,-b+r), (-a,b-r), (-a+r,b), (a-r,b), (a,b-r), (a,-b+r), (a-r,-b), (-a+r,-b)]
    n = len(rect)
    pts = [(x+i, y+j+i*slope, z+k) for j in (-h/2,h/2) for i,k in rect]
    mesh(pts, join(n)+[tuple(reversed(range(n))), tuple(range(n,2*n))], col)


def rod(a, b, r, col, n=8, end=None, soft=False):
    a, b = V(a), V(b)
    delta = (b-a).normalized()
    u = delta.orthogonal().normalized()
    v = delta.cross(u)
    ring = [cos(i*tau/n)*u+sin(i*tau/n)*v for i in range(n)]
    mesh([a+r*t for t in ring]+[b+(end if end is not None else r)*t for t in ring],
         join(n)+[tuple(reversed(range(n))),tuple(range(n,n*2))], col, soft)


def oval(x, y, z, a, b, c, col, n=8, layers=4):
    pts = [(x,y-b,z)]
    polys = []
    for j in range(1,layers):
        t=j*pi/layers
        for i in range(n):
            s=i*tau/n
            pts.append((x+a*cos(s)*sin(t), y-b*cos(t), z-c*sin(s)*sin(t)))
        if j>1:
            polys.extend(tuple(p+1+(j-2)*n for p in f) for f in join(n))
    top=len(pts)
    pts.append((x,y+b,z))
    for i in range(n):
        polys.append((0,1+(i+1)%n,1+i))
        polys.append((top-n+i,top-n+(i+1)%n,top))
    mesh(pts,polys,col,True)


def arc(cx, cy, z, rad, width, d, col, start=0, span=tau, n=28):
    pts, polys = [], []
    for i in range(n+1):
        t=start+i*span/n
        pts.extend((cx+r*cos(t), cy+r*sin(t), z+u) for r,u in
                   [(rad,-d/2),(rad+width,-d/2),(rad+width,d/2),(rad,d/2)])
        if i: polys.extend(tuple(k+4*(i-1) for k in reversed(f)) for f in join(4))
    mesh(pts,polys+[(0,1,2,3),(4*n+3,4*n+2,4*n+1,4*n)],col)


def pot(x,y,z,r,col):
    rod((x,y,z),(x,y+r*1.28,z),r*.72,col,10,r)
    rod((x,y+1.08*r,z),(x,y+1.36*r,z),1.1*r,trim,12)
    for i in range(8):
        t=i*tau/8
        a,b=x+r*.89*cos(t),z+r*.89*sin(t)
        rod((x,y+r,z),(a,y+r*rng.uniform(1.7,2.6),b),.34*r,rng.choice(leaves),5,.015)
        if i%2: oval(a,y+2*r,b,.34*r,.36*r,.34*r,rng.choice(["ff986a","ffc958","fff2d9","cb84e3"]),6,3)


def lamp(x,y,z):
    rod((x,y+.22,z),(x,y+.52,z),.024,wood)
    rod((x,y-.18,z),(x,y+.17,z),.13,glass,8,.18)
    rod((x,y+.17,z),(x,y+.32,z),.245,slate,8,.045)
    rod((x,y-.22,z),(x,y-.16,z),.1,brass,8,.16)
    for side in (-1,1):
        rod((x+.125*side,y-.17,z),(x+.17*side,y+.17,z),.018,wood,5)


def barrel(x,y,z,r=.31):
    for a,b,ra,rb in [(0,1.2,.86,1),(1.2,2.35,1,.86)]:
        rod((x,y+a*r,z),(x,y+b*r,z),r*ra,oak,12,r*rb)
    for t in (.23,1.09,2.02):
        rod((x,y+t*r,z),(x,y+(t+.14)*r,z),(1.04-.105*abs(t-1.1))*r,slate,12)
    rod((x,y+2.36*r,z),(x,y+2.37*r,z),r*.74,trim,12)


def window(x,y,z,r=.49):
    box(x,y,z,2*r+.18,1.36,.15,wood,.04)
    box(x,y,z+.09,2*r,1.2,.06,glass)
    for i in (-1,0,1):
        box(x+r*i,y,z+.13,.056,1.26,.06,oak)
    box(x,y,z+.14,2*r,.06,.06,oak)
    box(x,y-.65,z+.12,2*r+.32,.12,.34,trim,.05)
    for side in (-1,1):
        box(x+side*(r+.22),y,z+.05,.29,1.31,.10,"4a8076",.02)
        for dy in (-.42,.42):
            box(x+side*(r+.22),y+dy,z+.12,.31,.07,.05,wood)


def roof(x,y,z,w,d,rise,palette):
    # Lifted eaves. Each course overlaps the one below and has a scalloped edge.
    for side in (-1,1):
        def point(t,q,off=0):
            return (x+side*t*w,y+rise*(1-t)**1.36+off+.18*(q/d)**4,z+q)
        for j in range(9):
            a,b=j/9,(j+1)/9
            for back in (-1,1):
                rod(point(a,d*back),point(b,d*back),.122,wood)
            for i in range(6):
                p,q=d*(i/3-1),d*((i+1)/3-1)
                f=(0,1,2,3) if side==1 else (3,2,1,0)
                mesh([point(a,p),point(a,q),point(b,q),point(b,p)],[f],wood)
            # Fan triangulation gives each tile a lightly rounded lip.
            count=round(d*3.3)
            for i in range(count):
                p,q=d*(2*i/count-1),d*(2*(i+1)/count-1)
                pts=[point(a,p,.085),point(a,q,.085)]
                for k in range(5):
                    s=k/4
                    pts.append(point(b,q+(p-q)*s,.095+.035*sin(pi*s)))
                    u,v,r=pts[-1]
                    pts[-1]=(u+side*(.045+.09*sin(pi*s)),v,r)
                pts.append(point((a+b)/2,(p+q)/2,.18))
                fs=[(7,k,(k+1)%7) for k in range(7)]
                mesh(pts,fs if side==1 else [f[::-1] for f in fs],rng.choice(palette),True)
        rod(point(1,-d),point(1,d),.14,wood)
    for i in range(11):
        rod((x,y+rise+.1,z-d+2*d*i/11),(x,y+rise+.1,z-d+2*d*(i+1)/11),
            .215,rng.choice(palette),10,.192)
    for s in (-1,1):
        oval(x,y+rise+.19,z+s*d,.17,.28,.16,brass)


def chimney(x,y,z):
    box(x,y-.2,z,1,2.65,.96,stone[0],.11)
    for i in range(6):
        for side in (-1,1):
            box(x+.26*side,y-1.2+.36*i,z,.5,.34,1.01,rng.choice(stone),.055)
    box(x,y+1,z,1.27,.23,1.25,wood,.09)
    for s in (-1,1):
        rod((x+.27*s,y+1.08,z),(x+.27*s,y+1.72,z),.222,"a8563c",10,.18)
        rod((x+.27*s,y+1.6,z),(x+.27*s,y+1.75,z),.24,oak,10)


red = ["c5603c","cf6c42","b24d35","d47144","c55839"]
blue = ["287975","488e82","307f7c","3c8784","286466"]
purple = ["57567a","565f80","796b88","6b6485"]


def cottage(x,y,z,name,palette,w=3,d=2.3,h=3.9):
    rise=2.25
    front=z+d
    box(x,y+h/2-.22,z,w*2,h+.44,d*2,plaster,.11)
    for side in (-1,1):
        # Gable, collar beam, timbers and radial attic vent.
        g=z+side*d
        pts=[(x,y+h-.2,g),(x,y+h+rise,g)]
        for i in range(1,13):
            t=i/12
            pts.append((x+(w+.43)*t,y+h+rise*(1-t)**1.36,g))
        for s in (-1,1):
            mesh([(x+s*(u-x),v,q) for u,v,q in pts],
                 [(0,i+1,i) if s*side>0 else (0,i,i+1) for i in range(1,13)],plaster)
            rod((x,y+h+.06,g+side*.04),(x+1.36*s,y+h+.83,g+side*.04),.087,oak,6)
        box(x,y+h+.02,g,w*2+.17,.23,.26,wood)
        box(x,y+h-.86,g,w*2,.14,.16,oak)
        box(x,y+1.45,g,w*2,.105,.13,oak)
        rod((x,y+h+.84,g),(x,y+h+.84,g+side*.13),.47,glass,24)
        arc(x,y+h+.84,g+side*.155,.435,.126,.24,wood)
        box(x,y+h+.84,g+side*.23,.075,.95,.05,oak)
        box(x,y+h+.84,g+side*.23,.95,.07,.05,oak)
        for q in (-w+.07,-1.06,1.06,w-.07):
            box(x+q,y+h/2,g,.19,h,.24,wood,.03)
        for k in range(7):
            box(x+(k-3)*w*2/7,y+.21,g,w*2/7-.025,.49,.34,rng.choice(stone),.07)
        g=x+w*side
        for off in (0,1.45,h-.8):
            box(g,y+off+.18,z,.22,.19,d*2,oak)
        for q in (-d+.09,0,d-.09):
            box(g,y+h*.5,z+q,.17,h,.21,wood)
        for q in (-d*.52,d*.52):
            box(g,y+2,z+q,.23,1.44,.96,wood)
            box(g+side*.13,y+2,z+q,.08,1.22,.78,glass)
            box(g+side*.19,y+2,z+q,.07,1.25,.075,oak)
            box(g+side*.19,y+2,z+q,.07,.075,.87,oak)
        for q in (-d-.12,.2,d+.12):
            rod((x+side*w,y+h-.58,z+q),(x+side*(w+.52),y+h+.03,z+q),.096,wood)
    roof(x,y+h,z,w+.63,d+.66,rise,palette)
    if name != "Herbs":
        chimney(x-w*.57,y+h+.94,z-.8)
    for s in (-1,1):
        window(x+s*(w+1)/2,y+1.92,front,.45)
        pot(x+s*(w+1)/2,y+.45,front+.47,.31,"b56140")
    box(x,y+1.1,front,1.57,2.2,.29,wood,.04)
    for i in range(7):
        box(x+(i-3)*.193,y+1,front+.16,.184,1.95,.09,rng.choice(["754739","965739","88523b"]))
    arc(x,y+2,front+.14,.68,.14,.2,wood,0,pi,18)
    rod((x,y+1.99,front),(x,y+1.99,front+.13),.68,oak,24)
    for k in (.29,1.62): box(x,y+k,front+.22,1.38,.094,.08,wood)
    oval(x+.45,y+1.07,front+.33,.095,.095,.09,brass)
    box(x,y+.035,front+.36,1.96,.18,.85,stone[2],.1)
    lamp(x-.96,y+2.47,front+.36)
    if name in ("Forge","Herbs"):
        for i in range(12):
            q=x+(i-5.5)*.41
            col=(palette[i%len(palette)] if i%2 else "ffe6ab")
            rod((q,y+3.19,front+.13),(q,y+2.72,front+1.54),.219,col,6)
            oval(q,y+2.69,front+1.54,.207,.22,.15,col,8,4)
        for s in (-1,1):
            rod((x+s*2.31,y-.06,front+1.46),(x+s*2.31,y+2.95,front+1.46),.086,wood)
            rod((x+s*2.31,y+2.08,front+1.46),(x+s*2.31,y+2.83,front+.65),.07,oak)
            oval(x+s*2.31,y+2.96,front+1.46,.094,.14,.094,brass)
    piece(name)


# Game coordinates. Export this pivot with the rotor for the game and studio.
AXLE_X, AXLE_Y, AXLE_Z = -4.15, 1.2, 9


def mill_wheel():
    for z in (-.41,.41):
        arc(0,0,z,1.17,.185,.11,wood,n=48)
        arc(0,0,z,1.29,.048,.137,trim,n=48)
        for i in range(10):
            t=i*tau/10
            c,s=cos(t),sin(t)
            rod((0,0,z),(c*1.24,s*1.24,z),.087,oak,6,.064)
            oval(c*1.25,s*1.25,z+.065,.045,.045,.035,brass,6,3)
    for i in range(20):
        t=i*tau/20
        c,s=cos(t),sin(t)
        rod((1.31*c,1.31*s,-.49),(1.31*c,1.31*s,.49),.106,
            oak if i%2 else trim,6)
    rod((0,0,-.73),(0,0,.65),.25,wood,16)
    rod((0,0,.61),(0,0,.71),.21,brass,16)
    rod((0,0,.71),(0,0,.79),.108,slate,8)
    piece("Wheel").location = (AXLE_X, -AXLE_Z, AXLE_Y)


def bridge():
    for s in (-1,1):
        # Dark arch stones and a lighter cap, with radial joints along the arch.
        for i in range(15):
            t=pi*(i+.5)/15
            a=pi*i/15+.005
            b=pi*(i+1)/15-.005
            pts=[(s*1.96+u,-2.21+r*sin(k),9+r*cos(k))
                 for u in (-.17,.17) for r,k in [(2.36,a),(2.68,a),(2.68,b),(2.36,b)]]
            mesh(pts, [f[::-1] for f in join(4)]+[(0,1,2,3),(7,6,5,4)],rng.choice(stone))
        for i in range(14):
            z=5.75+i*.5
            h=.26+.26*max(0,1-((z-9)/3.5)**2)
            box(s*1.97,h+.12,z,.38,.61,.487,rng.choice(stone),.042)
            box(s*1.97,h+.48,z,.46,.135,.497,"e4d1ab",.05)
        for z in (5.65,12.35):
            box(s*1.97,.59,z,.56,.94,.56,stone[1],.05)
            box(s*1.97,1.03,z,.68,.14,.68,stone[3],.06)
            rod((s*1.97,1.1,z),(s*1.97,1.28,z),.19,slate)
            lamp(s*1.97,1.47,z)
    piece("Bridge")


def bazaar():
    # Blacksmith's sword rack and anvil.
    box(-10,.52,.8,2.3,1.1,.85,oak,.07)
    box(-10,1.12,.8,2.46,.16,.97,trim,.07)
    for i in range(4):
        q=-10.8+i*.42
        rod((q,1.14,.77),(q,2.21,.77),.077,"cadce1",5,.11)
        box(q,2.22,.77,.42,.07,.11,brass)
        rod((q,2.25,.77),(q,2.55,.77),.05,wood)
        oval(q,2.55,.77,.085,.085,.085,brass)
    rod((-8.13,0,1),(-8.13,.64,1),.55,wood,12,.46)
    box(-8.13,.76,1,.59,.34,.5,slate,.065)
    box(-8.13,1.01,1,.99,.22,.61,ink,.055)
    rod((-7.72,1,1),(-7.24,1,1),.17,slate,8,.01)
    for x,z in [(-15.6,-1),(-14.9,0),(-15.7,0),(7,-.05),(7.8,.16)]:
        barrel(x,0,z,.43)
    piece("SmithTools")
    box(9,.52,-.04,2.25,1.12,.98,oak,.05)
    box(9,1.09,-.04,2.45,.14,1.11,trim,.04)
    for i in range(6):
        x=8.1+i*.36
        c=["cb4760","5eb7de","a875d1"][i%3]
        oval(x,1.36,0,.15,.205,.15,c)
        rod((x,1.49,0),(x,1.67,0),.07,c)
        rod((x,1.62,0),(x,1.71,0),.093,trim)
        oval(x-.06,1.4,.128,.042,.056,.036,"fff8e4",6,3)
    for j in range(2):
        box(14.2,.16,1.1*j-1,3.7,.38,1.02,oak,.06)
        for i in range(8):
            pot(12.65+.44*i,.29,1.1*j-1,.24,"87523d")
    piece("Garden")


def furniture():
    # A planked walkway from the old mill door to the north bank bearing.
    left, right = -11.1, AXLE_X+.74
    width = right-left
    for i in range(22):
        x=left+(i+.5)*width/22
        box(x,.212,7.295,width/22-.016,.17,1.316,rng.choice([oak,trim,"b47a51"]),.018)
    for z in (6.85,7.82):
        box((left+right)/2,.091,z,width,.2,.19,wood)
        span=(width-.7)/6
        for i in range(7):
            x=left+.35+i*span
            rod((x,-.73,z),(x,.92,z),.115,wood,10,.099)
            rod((x,.895,z),(x,.98,z),.115,trim,10)
            if i>0 and z>7:
                rod((x-span,.77,z),(x,.77,z),.062,oak,8)

    x,y=AXLE_X,AXLE_Y
    for z in (AXLE_Z-.85,AXLE_Z+.84):
        for s in (-1,1):
            rod((x+s*.61,-.56,z),(x,y+.06,z),.127,wood,8)
        box(x,y-.02,z,.51,.52,.27,oak,.08)
        box(x,y+.23,z,.59,.09,.36,slate,.055)
        rod((x,y,z-.2),(x,y,z+.2),.147,brass,12)
    rod((x,y,7.21),(x,y,AXLE_Z+.97),.127,wood,12)
    wall=-5.7
    rod((x,y,7.21),(wall,y,7.21),.12,wood,10)
    pitch=(x-wall)/7
    for i in range(6):
        box(x-(i+1)*pitch,y+.315,7.21,pitch*.75,.09,.76+i*.09,trim,.02)
    piece("Millrace")
    # Benches and lanterns by the apothecary and the plaza.
    for x,y,z in [(-4.8,0,1.18),(-12,2.94,-12)]:
        for side in (-1,1):
            box(x+side*.9,y+.19,z,.19,.56,.62,wood,.05)
            box(x+side*.9,y+.61,z-.28,.105,.94,.11,wood)
        for k in range(3):
            box(x,y+.49,z+k*.21-.21,2.44,.1,.192,trim,.04)
        for k in range(2):
            box(x,y+.78+k*.22,z-.28,2.44,.19,.087,oak,.033)
    for x,z,y in [(-4.38,3.57,.05),(4.38,3.57,.05),(-3.3,-4,0),(5.2,-5.3,0),
                  (-3,14.69,.75),(3,14.69,.75),(-12,-12.8,2.9)]:
        rod((x,y-.31,z),(x,y+2.23,z),.114,wood,10,.076)
        for h in (.14,1.98):
            rod((x,y+h,z),(x,y+h+.15,z),.149,brass,10)
        dx=-.48 if x>0 else .48
        rod((x-dx*.4,y+2.15,z),(x+dx*1.3,y+2.15,z),.07,wood)
        rod((x,y+1.69,z),(x+dx,y+2.15,z),.045,oak)
        lamp(x+dx,y+1.7,z)
        pot(x,y,z,.275,"92543b")
    piece("Lanterns")
    # Inset waterwheel in the plaza paving, narrow brass outlines like the Hall's piano.
    def disk(r, y, col):
        rod((0,y-.032,0),(0,y,0),r,col,48)
    disk(1.255,.052,wood)
    disk(1.208,.058,brass)
    disk(1.16,.064,"3d746b")
    for j in range(10):
        a=tau*j/10
        def ray(r,t):
            return (r*sin(t),.074,r*cos(t))
        mesh([ray(.21,a),ray(.65,a+.19),ray(1.087,a),ray(.65,a-.19)],[(0,3,2,1)],"f4cc7a")
    disk(.254,.078,brass)
    disk(.183,.084,"bf7948")
    piece("Inlay")


def gate():
    # The meadow trail rises through a pair of moss-capped stone piers.
    for s in (-1,1):
        x=4+s*2.78
        for i in range(7):
            w=1.12 if i in (0,6) else .87
            box(x,1.52+i*.39,-18,w,.382,w,rng.choice(stone),.104)
        box(x,4.13,-18,1.32,.19,1.36,slate,.08)
        rod((x,4.23,-18),(x,4.75,-18),.84,"397e78",8,.214)
        oval(x,4.85,-18,.17,.235,.17,brass)
        lamp(x,3.15,-17.48)
        arc(x,2.27,-17.528,.228,.051,.07,brass)
        for i in range(1,10):
            t=i*1.08
            z=-18+.07*t*t
            y=1.5 if z<-18 else 1.5*(min(1,(-z-6)/12)**2)*(3-2*min(1,(-z-6)/12))
            for j in range(2):
                box(x+s*t,y+.14+j*.38,z,1.09,.46,1.26,rng.choice(stone),.13)
            oval(x+s*t,y+.74,z,.71,.17,.65,rng.choice(leaves),9,4)
    for j in range(18):
        x=1.22+j*5.56/18
        y=4.08-.49*sin(pi*j/18)
        rod((x,y,-18),(x+5.56/18,4.08-.49*sin(pi*(j+1)/18),-18),.035,wood,6)
        if j%3==1:
            rod((x,y-.31,-18),(x,y,-18),.014,oak,5)
            rod((x,y-.42,-18),(x,y-.26,-18),.105,brass,10,.045)
            oval(x,y-.46,-18,.032,.044,.032,wood,6,3)
    piece("MeadowGate")


def details():
    # A tall bottle over the herbalist, crossed swords at the forge.
    for x,z,s in [(10,-1.08,1),(-12,-.02,-1)]:
        rod((x,4.56,z-.7),(x,4.56,z+.65),.065,wood)
        rod((x,4.56,z+.52),(x,4.18,z+.52),.025,brass)
        rod((x,3.89,z+.43),(x,3.89,z+.60),.62,wood,24)
        arc(x,3.89,z+.615,.55,.055,.08,brass)
        if s==1:
            oval(x,3.78,z+.71,.29,.278,.083,"80d8ae",12,6)
            box(x,4.065,z+.71,.19,.28,.14,"80d8ae",.02)
            box(x,4.25,z+.71,.26,.09,.16,trim,.024)
            oval(x-.113,3.846,z+.788,.054,.075,.025,"e4fff0",6,3)
        else:
            for t in (-1,1):
                rod((x-.28*t,3.59,z+.68),(x+.32*t,4.21,z+.68),.068,"ccd7ed",6,.027)
                rod((x-.28*t,3.59,z+.68),(x-.36*t,3.51,z+.68),.056,brass)
                rod((x-.08*t,3.55,z+.68),(x-.32*t,3.79,z+.68),.042,brass)
    # Rounded apothecary turret and dormer trim.
    rod((12.58,-.24,-4.78),(12.58,4.62,-4.78),1.17,plaster,24,1.08)
    for y in (1,3,4.32):
        rod((12.58,y,-4.78),(12.58,y+.14,-4.78),1.183,oak,24)
    for i in range(8):
        y=4.45+i*.34
        r=1.64*(1-i/8)**1.38
        rod((12.58,y,-4.78),(12.58,y+.42,-4.78),r,rng.choice(blue),24,max(.09,r-.3))
    oval(12.58,7.29,-4.78,.146,.283,.146,brass,12,5)
    for i in range(7):
        a=tau*i/7
        rod((12.58+sin(a)*1.097,3.36,-4.78+cos(a)*1.097),
            (12.58+sin(a)*1.097,4.14,-4.78+cos(a)*1.097),.093,glass,8)
    piece("TradeSigns")



def build():
    cottage(-12,0,-3,"Forge",red)
    cottage(10,0,-4,"Herbs",blue,2.85,2.15,3.64)
    cottage(-8,.15,5.15,"Mill",purple,2.64,1.85,3.06)
    bridge()
    mill_wheel()
    bazaar()
    furniture()
    gate()
    details()
    verts.extend(lit_vertices)
    faces.extend(lit_faces)
    smooth.extend([False]*len(faces))
    colors.extend([rgb(glass)]*len(verts))
    piece("Windows")


try:
    bpy.context.window.scene = scene
    build()
    def identifier(key, name):
        prop=bpy.ops.export_scene.gltf.get_rna_type().properties[key]
        return next(item.identifier for item in prop.enum_items if item.name.lower()==name)
    # The exporter defaults to binary glTF. No material dependency in the game.
    bpy.ops.export_scene.gltf(filepath=str(root/"public/world/models/yeoul.glb"),
        use_active_scene=True, export_vertex_color=identifier("export_vertex_color","active"),
        export_animations=False, export_materials=identifier("export_materials","no export"),
        export_active_vertex_color_when_no_material=True)
    if "blend_path" in globals():
        bpy.data.libraries.write(str(blend_path), {scene}, fake_user=True)
    print("Yeoul",[(o.name,len(o.data.polygons)) for o in scene.objects])
finally:
    bpy.context.window.scene = old
    parts = list(scene.objects)
    bpy.data.batch_remove([scene, *parts, *(ob.data for ob in parts)])
