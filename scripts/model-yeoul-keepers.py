"""Blender 4.5 · blender -b --factory-startup -P scripts/model-yeoul-keepers.py"""
from pathlib import Path
from math import cos, pi, sin, tau, sqrt
import bpy

out = Path(__file__).resolve().parents[1] / "public/world/models/yeoul-keepers.glb"
previous = bpy.context.window.scene
scene = bpy.data.scenes.new("Yeoul | Keepers")
verts, faces, colors = [], [], []


def point(x, y, z, paint):
    verts.append((x, -z, y))
    colors.extend([(v / 255) ** 2.2 for v in bytes.fromhex(paint)] + [1])


def finish(name, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.polygons.foreach_set("use_smooth", [smooth] * len(faces))
    params = bpy.types.AttributeGroupMesh.bl_rna.functions["new"].parameters
    mode = next(i.identifier for i in params["type"].enum_items if i.name == "Byte Color")
    domain = next(i.identifier for i in params["domain"].enum_items if i.name == "Point")
    attr = data.color_attributes.new(name="Paint", type=mode, domain=domain)
    attr.data.foreach_set("color", colors)
    data.update()
    scene.collection.objects.link(bpy.data.objects.new(name, data))
    verts.clear()
    faces.clear()
    colors.clear()


def rings(rows, segments, sample):
    base = len(verts)
    for i in range(rows):
        for j in range(segments):
            point(*sample(i, j, tau * j / segments))
            if i:
                a = base + (i - 1) * segments + j
                b = base + (i - 1) * segments + (j + 1) % segments
                faces.append((a, a + segments, b + segments, b))
    top = base + (rows - 1) * segments
    faces.extend([tuple(range(base, base + segments)), tuple(reversed(range(top, top + segments)))])


def bead(x, y, z, rx, ry, rz, color, angle=0, n=12):
    def sample(i, j, t):
        a = (i / (n // 2) - .5) * (pi - .14)
        dx, dy = rx * cos(t) * cos(a), ry * sin(a)
        return (x + dx * cos(angle) - dy * sin(angle), y + dy * cos(angle) + dx * sin(angle),
                z + rz * sin(t) * cos(a), color)
    rings(n // 2 + 1, n, sample)


# Mesh coordinates are in world units, Y up. Both heads turn around the collar.
gold, honey, ivory, dark = "ffcc63", "b16b2f", "fff1ce", "352339"

def lathe(rows, x=0, z=0, n=32, flare=0):
    def sample(i, j, a):
        y, width, depth, color = rows[i][:4]
        wave = 1 + flare * cos(a*10)
        return x+width*cos(a)*wave, y, z+depth*sin(a)*wave, color
    rings(len(rows), n, sample)


def line(a, b, r, color, n=8):
    from mathutils import Vector
    a,b = Vector(a),Vector(b)
    d = (b-a).normalized()
    u = d.orthogonal().normalized()
    v = u.cross(d)
    def sample(i,j,t):
        p = (b if i else a) + r * (u*cos(t)+v*sin(t))
        return *p,color
    rings(2,n,sample)


def chain(points, radius, paint, n=8):
    for a,b in zip(points,points[1:]):
        line(a,b,radius,paint,n)
    for p in points[1:-1]:
        bead(*p,radius,radius,radius,paint,n=6)


def bottle(x,y,z,s,color):
    lathe([(y+s*h,s*r,s*r,c) for h,r,c in [
        (0,.22,"703545"),(.1,.34,color),(.37,.4,color),(.6,.35,color),(.71,.27,"ffefcb"),
        (.82,.17,"90d9db"),(.89,.18,gold),(.92,.22,honey),(1,.22,gold),
        (1.01,.15,"80452f"),(1.13,.17,"cc854a")]],x,z,16)
    bead(x-.16*s,y+.51*s,z+.328*s,.068*s,.125*s,.04*s,"fff8e5",-.25,8)


def face(lumi):
    skin = "ffeacf" if lumi else "ffe5bc"
    if lumi:
        bead(0,1.66,-.145,.852,.803,.785,"443572",n=32)
    else:
        bead(0,1.63,-.08,.84,.75,.738,"99472c",n=32)
    bead(0,1.63,.19,.74,.68,.646,skin,n=36)
    for k in [-1,1]:
        bead(k*.435,1.49,.704,.107,.057,.023,"fb9581",n=16)
        bead(k*.299,1.64,.786,.09,.118,.051,dark,n=16)
        bead(k*.299-.02,1.69,.831,.032,.036,.015,"fffdf7",n=10)
        bead(k*.30,1.581,.826,.03,.015,.014,"bd724d",n=8)
        if lumi:
            bead(k*.676,1.725,.384,.132,.38,.162,"615592",k*.225,16)
            bead(k*.732,1.45,.499,.065,.114,.059,gold,n=10)
            bead(k*.732,1.393,.533,.046,.07,.04,"70fada",n=10)
        else:
            bead(k*.76,1.543,.274,.187,.207,.19,"b4512c",n=16)
            bead(k*.67,1.809,.47,.14,.262,.12,"c25b31",k*.48,16)
            bead(k*.553,1.546,.626,.021,.021,.025,honey,n=8)
    chain([(.087*sin(a),1.535-.053*cos(a),.828) for a in [-1.33,-.84,0,.84,1.33]],.016,dark)
    if lumi:
        # Brim, velvet folds and an asymmetric pointed cap with a brass tassel.
        lathe([(2,.78,.73,"47386b"),(2.044,1.013,.912,"372957"),(2.084,1.02,.92,gold),
               (2.115,1,.9,"ffc873"),(2.17,.767,.696,"6756a2"),(2.21,.74,.67,"2e2757"),
               (2.31,.69,.63,"352655"),(2.33,.68,.62,gold)],n=44)
        hat=[(2.3,0,.69),(2.42,-.04,.61),(2.57,-.12,.51),(2.704,-.24,.37),(2.79,-.39,.254),(2.81,-.54,.165),(2.775,-.68,.1),(2.681,-.836,.038)]
        def bent(i,j,t):
            y,x,r=hat[i]
            return x+r*cos(t),y-.46*r*cos(t)*i/7,r*sin(t),("443270" if i<1 else "6551a4")
        rings(len(hat),32,bent)
        line((-.83,2.7,0),(-.84,2.5,0),.017,gold)
        bead(-.84,2.47,0,.077,.107,.075,gold)
        for k in [-1,1]:
            bead(k*.157,2.247,.655,.167,.04,.041,gold,k*.31)
        bead(0,2.245,.72,.134,.136,.058,gold)
        bead(0,2.245,.774,.082,.088,.04,"59ded7")
    else:
        lathe([(2,.716,.675,"214849"),(2.055,.812,.768,"356b5c"),(2.082,.856,.796,ivory),
               (2.155,.873,.812,"ffe9ac"),(2.24,.929,.839,"388969"),(2.335,.91,.818,"51af7f"),
               (2.445,.745,.701,"58be8b"),(2.535,.47,.44,"56ac72"),(2.56,.13,.12,"49905d")],n=40)
        bead(.04,2.575,0,.113,.064,.12,"f3a240")
        for i in range(3):
            bead(.64+i*.076,2.36-i*.092,.447,.089,.276,.066,"a0d754",-.25-i*.45)
        for i in range(6):
            t=tau*i/6
            bead(.57+.113*cos(t),2.23+.113*sin(t),.64,.094,.067,.05,ivory,t)
        bead(.574,2.23,.694,.086,.086,.05,"ffb029")
    finish("LumiHead" if lumi else "MoaHead")


def costume(lumi):
    coat,shade,lapel = ("554397","29284e","9482d0") if lumi else ("33846a","204c4b","81c694")
    for k in [-1,1]:
        bead(.335*k,.125,.14,.24,.136,.331,"663735",n=16)
    lathe([(.135,.722,.53,shade),(.17,.782,.569,gold),(.223,.79,.58,"ffe395"),
           (.253,.782,.56,shade),(.316,.765,.55,coat),(.7,.679,.486,coat),
           (1.04,.55,.437,lapel),(1.22,.39,.35,shade)],n=50,flare=.028)
    lathe([(.749,.684,.512,honey),(.818,.662,.5,"713c28"),(.835,.655,.494,gold)],n=36)
    lathe([(.91,.621,.54,gold),(.953,.687,.587,ivory),(1.093,.718,.6,lapel),
           (1.22,.606,.524,coat),(1.26,.414,.36,shade)],n=36)
    for k in [-1,1]:
        bead(k*.66,.857,.207,.211,.356,.225,lapel,k*.69,16)
        bead(k*.753,.732,.375,.177,.115,.17,ivory,k*.29)
        bead(k*.765,.744,.488,.142,.152,.152,"ffe5bc",n=16)
    bead(0,.943,.603,.122,.149,.049,gold)
    bead(0,.945,.652,.076,.087,.042,"21d7c7" if lumi else "e34846")
    if lumi:
        # Gilt staff, open lyre, a single suspended note.
        x,z=-.907,.506
        line((x,.026,z),(x,1.84,z),.042,"ad5926",12)
        line((x,.97,z),(x,1.755,z),.032,gold)
        for y,r in [(.12,.062),(.604,.065),(.954,.071),(1.65,.091),(1.78,.12)]:
            bead(x,y,z,r,r*.66,r,gold)
        for k in [-1,1]:
            chain([(x,1.76,z),(x+k*.21,1.9,z),(x+k*.255,2.12,z),(x+k*.177,2.277,z)],.043,gold)
            bead(x+k*.177,2.277,z,.055,.055,.055,ivory)
        bead(x-.04,2,.54,.094,.073,.068,"54f9ea",.27)
        line((x+.032,2,.54),(x+.032,2.252,.54),.022,"fff291")
        line((x+.032,2.252,.54),(x+.127,2.206,.54),.024,"ffdb60")
        # Open score, raised binding, parchment and ink lines.
        for k in [-1,1]:
            bead(.4+k*.192,.676,.713,.243,.24,.048,"7f3938",-.11*k,16)
            bead(.4+k*.188,.694,.752,.217,.214,.034,ivory,-.11*k,16)
            for j in range(3):
                line((.4+k*.06,.63+j*.055,.793),(.4+k*.316,.653+j*.055,.793),.009,"b08565")
            bead(.4+k*.18,.694,.8,.034,.022,.012,dark)
            line((.4+k*.18+.024,.694,.8),(.4+k*.18+.024,.804,.8),.009,dark)
        line((.4,.422,.8),(.4,.9,.8),.021,gold)
    else:
        for k in [-1,1]:
            bead(.438*k,.459,.442,.208,.219,.101,"b06238",n=14)
            bead(.438*k,.545,.514,.211,.102,.063,"d88c4b",n=14)
            bead(.438*k,.503,.574,.043,.048,.022,gold)
        bottle(-.767,.689,.637,.502,"fc414b")
        bottle(.767,.689,.637,.502,"428cff")
        for k in [-1,1]:
            bead(k*.07,1.041,.607,.08,.146,.03,"bbf198",-.93*k)
    finish("LumiCoat" if lumi else "MoaCoat")


try:
    bpy.context.window.scene = scene
    for lumi in [True, False]:
        costume(lumi)
        face(lumi)
    def option(key, name):
        choices = bpy.ops.export_scene.gltf.get_rna_type().properties[key].enum_items
        return next(e.identifier for e in choices if e.name.lower() == name)
    bpy.ops.export_scene.gltf(filepath=str(out), use_active_scene=True,
        export_vertex_color=option("export_vertex_color","active"), export_animations=False,
        export_materials=option("export_materials","no export"), export_active_vertex_color_when_no_material=True)
    print({ob.name: len(ob.data.polygons) for ob in scene.objects})
finally:
    bpy.context.window.scene = previous
    objects = list(scene.objects)
    bpy.data.batch_remove([scene, *objects, *(ob.data for ob in objects)])
