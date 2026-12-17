"""Blender 4.5: blender -b -t 2 -P scripts/model-meadow.py from client.
All dimensions use game coordinates, +Y up and +Z towards the arrival path.
"""
import bpy
from pathlib import Path
from math import sin, cos, pi, tau, sqrt
from random import Random
from mathutils import Vector as V

root = Path(__file__).resolve().parents[1]
rng = Random(9182)
assets = {}
scene = bpy.data.scenes.new("Windflower Meadow")
old = bpy.context.window.scene
verts, faces, colors, smooth = [], [], [], []
wood, oak, trim = "57352e", "986046", "cc925c"
plaster, slate, ink = "ffe7b9", "497581", "393949"
brass, glass = "f3b74f", "ffc567"
stone = ["948882", "b29f8e", "c5b6a3", "a99d97", "d4be9c"]
leaves = ["487850", "75a347", "9fb846", "376456"]


def rgb(col, k=1):
    return tuple((v/255)**2.2*k for v in bytes.fromhex(col))+(1,)


def mesh(points, polygons, col, soft=False, shade=1):
    base = len(verts)
    color = rgb(col, shade) if isinstance(col,str) else None
    for i,(x, y, z) in enumerate(points):
        verts.append((x, -z, y))
        colors.append(color or col[i])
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
    assets[name] = ob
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



def mill():
    def drum(y,h,r,t,col):
        rod((0,y,0),(0,y+h,0),r,col,36,t,True)

    drum(-.43,7.95,2.63,1.7,plaster)
    for y,h,r,col in [(-.39,.66,2.72,stone[0]),(.21,.12,2.77,stone[3]),(.34,.1,2.61,wood),
                      (3.49,.19,2.38,wood),(3.71,.13,2.73,oak),(3.58,.16,2.81,wood),
                      (6.84,.23,1.95,wood),(7.33,.21,2.27,wood),(7.51,.14,2.39,trim)]:
        drum(y,h,r,r-.015,col)
    for i in range(16):
        a=i*tau/16
        def at(r,y,angle=a):
            return (sin(angle)*r,y,cos(angle)*r)
        rod(at(2.25,2.68),at(2.69,3.6),.096,wood,7)
        rod(at(2.66,3.78),at(2.66,4.49),.057,oak)
        rod(at(2.66,4.42),at(2.66,4.42,a+tau/16),.067,wood)
        rod(at(2.66,4.04),at(2.66,4.04,a+tau/16),.035,trim,6)
        if i%2==1:
            rod(at(2.54,.41),at(1.72,7.52),.118,wood)
            rod(at(2.09,4.02),at(1.8,6.79,a+tau/8),.073,oak)
        elif i:
            for y,r in [(1.96,2.35),(5.55,1.94)]:
                rod(at(r-.12,y),at(r+.1,y),.545,wood,18)
                rod(at(r+.1,y),at(r+.14,y),.43,glass,20)
                rod(at(r+.15,y-.44),at(r+.15,y+.44),.047,wood,6)
                x,_,z=at(r+.15,y)
                rod((x-.45*cos(a),y,z+.45*sin(a)),(x+.45*cos(a),y,z-.45*sin(a)),.05,wood,6)
    for i in range(8):
        # Swept, overlapping courses of teal shingles.
        r=2.53*(1-i/8)**.75
        t=2.53*(1-(i+1)/8)**.75
        drum(7.64+i*.34,.4,r,t*.88,["326068","397378","49868a","41868b"][i%4])
    drum(10.28,1.03,.116,.052,wood)
    oval(0,10.72,0,.23,.25,.23,brass,14,7)
    for x in (-.84,.84):
        box(x,1.02,2.48,.19,2.12,.38,wood,.033)
        box(x,.14,2.5,.33,.41,.51,stone[1],.06)
    for i in range(9):
        x=(i-4)*.165
        h=2.02+sqrt(.76**2-x*x)
        box(x,h/2,2.51,.159,h,.24,["894833","9e5b38","9d5e41"][i%3])
    arc(0,2.03,2.52,.735,.203,.36,wood,0,pi)
    for y in (.51,1.8):
        box(0,y,2.652,1.5,.112,.07,wood)
    arc(0,2.25,2.672,.196,.073,.05,brass)
    oval(.47,1.18,2.73,.09,.09,.096,brass)
    box(0,.025,2.83,2.27,.14,.94,stone[3],.093)
    for x in (-1.36,1.36):
        rod((x,2.32,2.05),(x,2.32,2.67),.054,wood)
        rod((x,1.78,2.61),(x,2.28,2.61),.151,glass,8,.18)
        rod((x,2.13,2.61),(x,2.35,2.61),.23,ink,8,.075)
    piece("Mill")

    # Four sails. Build the frames at their local pivot for in-game animation.
    rod((0,0,-1.19),(0,0,.34),.27,wood,16,.33)
    for i in range(4):
        a=i*pi/2
        def p(u,v,d=0):
            return (u*cos(a)-v*sin(a), v*cos(a)+u*sin(a),d)
        rod(p(0,.25),p(0,5.56),.13,oak,9,.068)
        rod(p(.58,1.16),p(1.16,5.4),.045,wood,7)
        for j in range(10):
            v=1.17+j*.465
            w=.583+.139*(v-1.17)
            rod(p(-.15,v),p(w+.14,v),.044,trim,7)
            if j==9:
                break
            # Cloth billows between spars.
            pts=[p((w+.065*k)*u/4+.02,v+.465*k,-.032-.16*sin(u*pi/4))
                 for k in range(2) for u in range(5)]
            mesh(pts,[(j,j+1,j+6,j+5) for j in range(4)],
                 "cd5237" if j in (1,7) else "ffeecd", True)
        oval(*p(0,5.56),.094,.094,.094,brass)
    for z,r,col in [(.24,.51,wood),(.37,.36,brass),(.46,.23,slate)]:
        rod((0,0,z),(0,0,z+.11),r,col,22,r*.93)
    piece("Sails")


def lantern():
    for h,r,t,col in [(-.19,.615,.58,stone[0]),(.25,.544,.46,stone[3]),(.49,.466,.372,stone[2]),
                      (1.68,.475,.482,stone[3]),(1.83,.41,.35,wood),(1.97,.321,.38,glass),
                      (2.56,.624,.398,slate),(2.74,.468,.095,"36817a"),(3.13,.083,.075,brass)]:
        end=min(k for k in (.25,.49,1.68,1.83,1.97,2.56,2.74,3.13,3.34) if k>h)
        rod((0,h,0),(0,end,0),r,col,8,t)
    for a in range(4):
        x,z=(.298*cos(a*pi/2),.298*sin(a*pi/2))
        rod((x,1.88,z),(x*1.23,2.57,z*1.23),.053,wood)
    for z in (-.398,.398):
        arc(0,1.12,z,.201,.049,.071,brass)
    oval(0,3.33,0,.117,.128,.117,brass)
    piece("Lamp")


def tuft(x,y,z,w,h,d,col,n=9,m=5,rough=.18,moss=False):
    # Different radii and an off-centre axis keep the crown and rock edges soft.
    pts,shades,polys=[],[],[]
    phase=rng.random()*tau
    for j in range(m+1):
        v=-cos(j*pi/m)
        for i in range(n if 0<j<m else 1):
            a=tau*i/n+.26*j
            r=sin(j*pi/m)*(1+rough*(.51*sin(3*a+phase)+.37*sin(5*a+j)+rng.random()-.5))
            vv=v+.13*sin(phase+a*3)*r
            pts.append((x+w*(r*cos(a)+v*.12), y+h*vv, z-d*r*sin(a)))
            c=col if not moss or vv<.58+.17*cos(5*a) else "89a74f"
            shades.append(rgb(c,(.81+.33*vv)*rng.uniform(.91,1.08)))
        if 1<j<m:
            polys.extend(tuple(k+1+(j-2)*n for k in f) for f in join(n))
    last=len(pts)-1
    for i in range(n):
        polys.extend([(0,1+(i+1)%n,1+i),(last-n+i,last-n+(i+1)%n,last)])
    mesh(pts,polys,shades,True)


def grove():
    for name,hero,far in [("Oak",False,False),("Bloom",True,False),("Grove",False,True)]:
        H=5.1 if not hero else 6.6
        size=1.43 if hero else 1
        limbs=[(0,-.42,0),(.14,1.44,-.02),(-.24,H*.56,.09),(.34,H*.74,0)]
        for i in range(3):
            rod(limbs[i],limbs[i+1],(.43-.083*i)*size,wood,7 if far else 12,(.36-.085*i)*size,True)
        if not far:
            for j in range(7):
                a=j*tau/7
                rod((.09,1.11,0),(cos(a)*.88,-.11,sin(a)*.86),.24,"634331",8,.117,True)
        for i in range(12 if hero else 7):
            a=i*2.4
            r=size*rng.uniform(1.52,2.26)
            top=H+rng.uniform(-.87,.48)
            x,z=r*cos(a),r*sin(a)
            if not far:
                b=(x*.64,top-1.51,z*.64)
                rod(limbs[1+i%2],b,.205*size,"6c4137",9,.118,True)
                rod(b,(x,top,z),.147,"704239",8,.068,True)
                if hero and i%2==0:
                    u,v=x*.8,z*.8
                    rod((u,top-1.14,v),(u,top-2.56,v),.018,brass,5)
                    for j in range(3):
                        q=u+(j-1)*.14
                        rod((q,top-2.31,v),(q,top-3+j*.117,v),.052,brass,7)
                    arc(u,top-2.29,v,.239,.031,.044,brass,0,pi,12)
            def leaf():
                return rng.choice(["fff1db","ffb4ad","f0888c","ffccb4","ff9c98"] if hero else
                                  ["91bf5b","5b9f55","7db751","b4d860","72ae4c"])
            if far:
                tuft(x,top,z,1.46,1.42,1.51,leaf(),7,4,.24)
                continue
            # Clusters branch into sprays. Orient each leaf around its own tangent
            # and lift its upper face, so the canopy has a ragged outline from above.
            for j in range(7 if hero else 5):
                t=j*2.4+a
                cx=x+size*cos(t)*.92
                cy=top+rng.uniform(-.79,1.05)
                cz=z+size*sin(t)*.9
                col=leaf()
                R=rng.uniform(.72,1.13)
                tuft(cx,cy,cz,R,R*.79,R,col,8,4,.19)
                for k in range(22 if hero else 16):
                    v=rng.uniform(-.8,1)
                    phi=2.4*k+j
                    u=R*sqrt(1-v*v)
                    pt=V((cx+u*cos(phi),cy+R*.82*v,cz+u*sin(phi)))
                    direction=V((cos(phi),rng.uniform(-.6,1),sin(phi)))*rng.uniform(.22,.37)
                    wing=V((-sin(phi),rng.uniform(-.46,.46),cos(phi)))*.146
                    tip=pt+direction
                    cols=[rgb(col,.8),rgb(col,1.06),rgb(leaf(),1.1),rgb(col,.93)]
                    mesh([pt-direction*.43,pt+wing,tip-direction*.14+wing*.55,tip-direction*.14-wing*.55,pt-wing],[(0,1,2,3,4)],[*cols[:3],*cols[2:]],True)
        for j in range(3 if far else 7):
            a=j*2.4
            tuft(cos(a)*size,H+.46+sin(j)*.47,sin(a)*size,1.16,.98,1.16,leaf(),7 if far else 10,4 if far else 5,.14)
        piece(name)
    for n in ("Fir","Pine"):
        rod((0,-.5,0),(0,7.63,0),.38,wood,7,.061)
        for i in range(5):
            r=2.15-i*.345
            h=1.72+1.25*i
            col=["266956","326e57","368563","429066","6baf70"][i]
            tuft(0,h+.94,0,r,1.68,r,col,9,4,.31)
            if n=="Fir":
                for j in range(8):
                    a=j*tau/8+i
                    tuft(cos(a)*r*.68,h+.58+sin(j*6.6)*.29,sin(a)*r*.68,r*.57,.88,r*.55,col,6,3,.24)
        piece(n)
    tuft(0,.29,0,1,.67,.88,"a09a85",12,6,.21,True)
    piece("Moss")
    tuft(0,.2,0,1,.59,.84,"a19b90",10,5,.23)
    piece("Pebble")
    for i in range(7):
        tuft(.47*cos(i),.43+rng.random()*.3,.44*sin(i),.59,.552,.632,rng.choice(leaves),6,3,.36)
    piece("Briar")


def herbs():
    for kind in ("Grass","Daisy","Poppy","Sage","Reeds"):
        blades=kind in ("Grass","Reeds")
        for i in range(8 if blades else 3):
            a=i*2.4
            h=rng.uniform(.16,.44) if kind=="Grass" else rng.uniform(.46,.82)
            if kind=="Reeds": h+=.51
            x,z=cos(a)*.12,sin(a)*.12
            tip=(x*2.38,h,z*2.38) if kind=="Grass" else (1.63*x,h,z*1.63)
            if blades:
                b,c=.038*sin(a),-.038*cos(a)
                mesh([(x-b,-.07,z-c),(x+b,-.07,z+c),tip],[(0,1,2)],[
                     rgb("559048"),rgb("508748"),rgb("dbdc65")])
                if kind=="Reeds" and i<3:
                    rod(tip,(x*1.81,h+.24,z*1.81),.047,"9e4c26",6)
                continue
            mesh([(x-.013,-.07,z),(x+.013,-.07,z),(tip[0]+.012,h,tip[2]),(tip[0]-.012,h,tip[2])],[(0,1,2,3)],"619443")
            for j in range(2):
                q=(-1)**j
                mesh([(x,.11,z),(x+.074,.19,z),(x*q*3,h*.66,z*q*2),(x-.051,.188,z+.061)],
                     [(0,1,2,3)],"72aa45")
            if kind=="Sage":
                for j in range(4):
                    oval(tip[0],h+.07*j,tip[2],.079-.008*j,.075,.071,["756ad6","a69cf5","dfbeff"][j//2],4,2)
            else:
                r=.16 if kind=="Poppy" else .128
                for j in range(6):
                    t=tau*j/6
                    v=V((r*cos(t),r*.44,r*sin(t)))
                    w=V((-v.z,0,v.x))*.455
                    b=V(tip)
                    mesh([b,b+v*.64+w,b+v*1.2,b+v*.64-w],[(0,1,2,3)],"ff6745" if kind=="Poppy" else "fffbdb")
                oval(*tip,.061,.057,.061,"ffb72b",4,2)
        piece(kind)
    for i in range(3):
        x,z=.31*cos(i*2.32),.31*sin(i*2.32)
        oval(x,.014+i*.012,z,.293,.031,.31,"68aa62",12,3)
    for i in range(8):
        oval(.31+.081*cos(i*2.4),.092+i*.01,.088*sin(i*2.4),.098,.102,.073,"ffbac2",6,3)
    oval(.31,.225,0,.064,.044,.064,"ffc544")
    piece("Lily")


def village_edge():
    # Dry stone and a turf cap. The wall follows the slope in separate blocks.
    for h in (0,.32):
        box(0,h+.064,0,1.09,.41,.94,rng.choice(stone),.103)
    tuft(0,.633,0,.692,.204,.59,"8da752",11,5,.09)
    piece("Wall")
    def sag(x):
        return 2.86+.081*x*x
    for i in range(20):
        x=-2.84+i*.284
        rod((x,sag(x),0),(x+.284,sag(x+.284),0),.028,wood,5)
        if i%3==1:
            rod((x,sag(x),0),(x,sag(x)-.33,0),.022,oak,5)
            rod((x,sag(x)-.28,0),(x,sag(x)-.45,0),.06,brass,9,.106)
            oval(x,sag(x)-.468,0,.043,.041,.044,trim)
    piece("Chimes")
    # Only the roofline shows over the rise on the way home.
    box(0,1,0,5.6,4.3,4.2,plaster,.08)
    for side in (-1,1):
        for row in range(10):
            x=side*(row+.5)*.339
            y=5.1-row*.228
            for j in range(11):
                box(x,y,(j-5)*.466,.373,.22,.46,["52597c","667296","555e8c"][(row+j*j)%3],.038,-side*.67)
        for z in (-2.55,2.55):
            box(1.7*side,4,z,3.47,.24,.16,wood,.03,-side*.67)
            mesh([(0,5,z),(3.12*side,2.9,z),(0,2.9,z)],[(0,1,2)],plaster)
        for x in (-2.6,0,2.6):
            box(x,1,side*2.09,.196,4.05,.177,wood)
        for x in (-1.61,1.61):
            box(x,2.16,side*2.13,1.05,1.31,.174,wood)
            box(x,2.16,side*2.19,.87,1.11,.16,glass)
            box(x,2.16,side*2.291,.09,1.23,.09,wood)
            box(x,2.16,side*2.291,.91,.09,.09,wood)
            box(x,1.55,side*2.23,1.28,.16,.32,oak,.034)
            for direction in (-1,1):
                box(x+.67*direction,2.16,side*2.24,.27,1.16,.13,slate,.03)
        box(0,.92,side*2.14,1.31,2.52,.27,wood)
        box(0,.93,side*2.26,1.09,2.37,.15,oak)
        box(0,2.23,side*2.36,1.52,.14,.56,wood)
        for h in (.49,1.59):
            box(0,h,side*2.35,1.1,.13,.1,wood)
        rod((0,3.47,side*2.41),(0,3.47,side*2.59),.53,wood,18)
        rod((0,3.47,side*2.54),(0,3.47,side*2.61),.4,glass,18)
        box(0,3.47,side*2.62,.096,.88,.07,wood)
        box(0,3.47,side*2.62,.89,.092,.07,wood)
        box(0,2.98,side*2.46,5.8,.17,.31,wood)
    rod((0,5.2,-2.63),(0,5.2,2.63),.19,oak,10)
    box(1.8,4.51,.1,.84,2.71,.88,wood,.09)
    box(1.8,5.71,.1,1.06,.28,1.09,trim,.09)
    piece("Rooftop")


try:
    bpy.context.window.scene=scene
    mill()
    lantern()
    grove()
    herbs()
    village_edge()
    def option(key,name):
        choices=bpy.ops.export_scene.gltf.get_rna_type().properties[key].enum_items
        return next(e.identifier for e in choices if e.name.lower()==name)
    bpy.ops.export_scene.gltf(filepath=str(root/"public/world/models/meadow.glb"),
        use_active_scene=True, export_vertex_color=option("export_vertex_color","active"),
        export_animations=False, export_materials=option("export_materials","no export"),
        export_active_vertex_color_when_no_material=True)
    print({name:len(ob.data.polygons) for name,ob in assets.items()})
finally:
    bpy.context.window.scene=old
    parts=list(scene.objects)
    bpy.data.batch_remove([scene, *parts, *(ob.data for ob in parts)])
