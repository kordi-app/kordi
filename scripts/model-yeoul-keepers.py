"""Blender 4.5 · blender -b --factory-startup -P scripts/model-yeoul-keepers.py"""
from pathlib import Path
from math import cos, pi, sin, tau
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


def eye_pair(lumi, name):
    y = 1.637 if lumi else 1.604
    for side in [-1,1]:
        x = side * (.29 if lumi else .308)
        ink = "322447" if lumi else "4e2927"
        bead(x,y,.791,.083 if lumi else .096,.119 if lumi else .129,.049,ink,n=16)
        bead(x,y-.058,.829,.055,.038,.013,"9e759e" if lumi else "bc6532",n=12)
        bead(x-.023,y+.041,.834,.032,.037,.016,"fffdf7",n=10)
        bead(x+.035,y-.045,.839,.013,.014,.008,ivory,n=8)
    finish(name+"Eyes")


def face(lumi, name):
    eye_pair(lumi, name)
    skin = "ffebd6" if lumi else "ffdfb1"
    hair,shine = ("493572","715797") if lumi else ("994128","ce5b31")
    bead(0,1.655,-.108,.842,.786,.762,hair,n=30)
    bead(0,1.63,.19,.74,.68,.646,skin,n=32)
    for k in [-1,1]:
        bead(k*.426,1.463,.699,.104,.055,.028,"fa978c" if lumi else "fa8a69",n=14)
        bead(k*.297,1.826 if lumi else 1.814,.78,.082,.019,.018,hair,-.14*k,12)
        if lumi:
            # Round reading glasses. Recede at the temples to follow the cheek.
            rim=[(k*(.294+.176*cos(a)),1.622+.183*sin(a),.865-.061*cos(a))
                 for a in [i*tau/24 for i in range(25)]]
            chain(rim,.018,"b66c34",6)
            line((k*.47,1.62,.802),(k*.72,1.681,.393),.022,honey)
            bead(k*.474,1.63,.805,.038,.033,.027,gold,n=10)
            bead(k*.692,1.724,.395,.143,.398,.17,shine,k*.19,16)
            bead(k*.732,1.45,.499,.066,.107,.06,gold,n=10)
            bead(k*.732,1.354,.533,.048,.082,.04,"70fada",n=10)
        else:
            # A pair of low plaits with ribbons and a dusting of freckles.
            for i in range(3):
                bead(k*(.725+.047*i),1.68-.172*i,.3-.047*i,.19-.016*i,.197,.218,
                     shine if i%2==0 else hair,-k*.25,14)
            bead(k*.84,1.196,.2,.125,.055,.121,"ffba3f")
            bead(k*.856,1.111,.185,.115,.104,.117,hair)
            bead(k*.62,1.83,.517,.137,.261,.124,shine,k*.52,16)
            for x,y,z in [(.398,1.49,.738),(.455,1.516,.709),(.491,1.465,.671)]:
                bead(k*x,y,z,.017,.017,.017,"b94e35",n=8)
    if lumi:
        chain([(-.121,1.621,.864),(0,1.66,.901),(.121,1.621,.864)],.019,honey)
        chain([(.083*sin(a),1.527-.041*cos(a),.83) for a in [-1.33,-.84,0,.84,1.33]],.015,dark)
        for x,y,z,w,h,a in [(-.44,1.96,.639,.19,.137,.59),(-.2,1.995,.705,.31,.108,.32),(.37,1.985,.665,.23,.12,-.48)]:
            bead(x,y,z,w,h,.09,shine,a,16)
    else:
        # A broad smile with lifted corners.
        def smile(i,j,t):
            a = (i/8-.5)*(pi-.14)
            x = .105*cos(t)*cos(a)
            return x,1.471+.049*sin(a)+3.5*x*x,.825+.025*sin(t)*cos(a),dark
        rings(9,18,smile)
        bead(0,1.446,.845,.053,.021,.01,"ff9288",n=10)
        for x,y,w,h,angle in [(-.435,1.993,.146,.151,.42),(-.237,1.975,.166,.139,.52),
                              (-.027,2.017,.21,.142,.34),(.251,1.993,.178,.134,-.55),(.454,1.99,.144,.17,-.37)]:
            bead(x,y,.722-.41*x*x,w,h,.112,shine,angle,16)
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
    finish(name+"Head")


def robe(lumi, name):
    coat,shade,lapel = ("5c459e","322454","9983db") if lumi else ("29826b","1e4c4c","7ec99c")
    for k in [-1,1]:
        bead(.298*k,.125,.136,.221,.155,.303,"603442",n=16)
        bead(.298*k,.169,.142,.226,.132,.31,"955135",n=16)
    finish(name+"Boots")
    lathe([(.221,.607,.49,shade),(.25,.672,.533,gold),(.286,.687,.548,"ffe59b"),
           (.316,.68,.54,shade),(.34,.67,.53,coat),(.73,.573,.45,coat),
           (1.04,.498,.407,lapel),(1.22,.365,.332,shade)],n=40,flare=.022)
    lathe([(.75,.595,.461,honey),(.806,.574,.461,"763727"),(.827,.572,.459,gold)],n=32)
    lathe([(.894,.589,.475,gold),(.942,.623,.519,ivory),(1.093,.612,.522,lapel),
           (1.2,.523,.449,coat),(1.26,.412,.36,shade)],n=32)
    if lumi:
        for k in [-1,1]:
            chain([(k*.154,.885,.474),(k*.194,.635,.469),(k*.283,.331,.515)],.016,gold)
            for i in range(3):
                bead(k*(.343+i*.102),.468-.019*i,.447-i*.076,.025,.04,.021,gold,n=8)
    else:
        # The linen apron lies on the curved front of the skirt.
        def apron(i,j):
            t=(j/24-.5)*1.97
            y,rx,rz,c=[(.33,.687,.56,"e49d47"),(.356,.689,.562,"ffd678"),(.39,.688,.56,ivory),
                        (.73,.601,.475,"fff5db"),(.794,.594,.478,"e5bc76")][i]
            return rx*sin(t),y+.03*(1-cos(2*t)),rz*cos(t),c
        base=len(verts)
        for i in range(5):
            for j in range(25):
                point(*apron(i,j))
                if i and j:
                    a=base+(i-1)*25+j-1
                    faces.append((a,a+1,a+26,a+25))
        bead(.106,.53,.541,.15,.104,.032,"cc994b")
        for k in [-1,1]:
            bead(.106+k*.05,.616,.581,.047,.1,.017,"4d9a57",-.67*k)
    bead(0,.958,.52,.116,.141,.043,gold)
    bead(0,.96,.563,.069,.083,.038,"21d7c7" if lumi else "e34846")
    finish(name+"Coat")


def score():
    # Curved open pages and a stitched leather binding, held in the left palm.
    for side in [-1,1]:
        layers=[(.49,.325,-.021,"813848"),(.49,.325,.012,"a54c32"),(.464,.303,.045,"e4ac65"),(.451,.296,.075,ivory)]
        for layer,(width,depth,raise_y,c) in enumerate(layers):
            base=len(verts)
            for i in range(9):
                t=i/8
                for j in [-1,1]:
                    point(.19+side*width*t,.712+raise_y+.079*sin(t*2.6)+j*depth*.38,.938+j*depth,c)
                if i:
                    a=base+2*i-2
                    quad=(a,a+1,a+3,a+2)
                    if layer in (0,len(layers)-1):
                        faces.append(quad if (side>0)==(layer>0) else tuple(reversed(quad)))
            if layer:
                for i in range(8):
                    for j in (0,1):
                        a=base+2*i+j
                        b=a-18
                        q=(a,a+2,b+2,b)
                        faces.append(q if (j==0)==(side>0) else tuple(reversed(q)))
                faces.append((base+16,base+17,base-1,base-2) if side>0 else (base-2,base-1,base+17,base+16))
        for row in [-.124,.105]:
            for j in [-1,0,1]:
                z=row+.049*j
                chain([(.19+side*.451*t,.794+.079*sin(2.6*t)+.38*z,.938+z) for t in [.111,.25,.5,.75,.894]],.006,"a07964",5)
            for t in [.33,.71]:
                x,y,z=.19+side*.451*t,.808+.079*sin(2.6*t)+.38*row,.938+row
                bead(x,y,z,.033,.018,.026,dark,n=8)
                line((x+.024,y,z),(x+.024,y+.025,z+.069),.009,dark,6)
    line((.19,.59,.614),(.19,.841,1.269),.028,gold)
    chain([(.19,.787,.938),(.19,.926,1.236),(.19,.71,1.279)],.021,"c74251")


def arm(lumi, name, k):
    color = "9370cd" if lumi else "5ebd88"
    trim = "675199" if lumi else "367a61"
    skin = "ffebd6" if lumi else "ffdfb1"
    hand = ((-.59,.781,.718) if k<0 else (.495,.604,.853)) if lumi else (
        (-.694,.669,.769) if k<0 else (.866,.633,.391))
    x,y,z=hand
    p=(k*.517,1,.105)
    elbow=(k*.732,.732,.33)
    wrist=(x+.035*k,y+.024,z-.115)
    bead(*p,.184,.173,.193,color)
    line(p,elbow,.184,color,16)
    bead(*elbow,.189,.19,.19,color,n=16)
    line(elbow,wrist,.179,trim,16)
    bead(*wrist,.187,.153,.177,ivory,n=16)
    bead(x,y,z,.153,.15,.154,skin,n=16)
    bead(x-.1*k,y+.069,z+.043,.079,.081,.075,skin)
    if lumi and k>0:
        score()
    elif lumi:
        # A small brass tuning fork, held just outside the glasses.
        h=(-.848,1.145,.856)
        line((-.52,.65,.668),h,.037,honey,12)
        chain([(-1.094,1.396,.925),(-.929,1.11,.854),h,(-.765,1.192,.856),(-.922,1.494,.929)],.034,gold)
        for a,b in [(-1.094,1.396),(-.922,1.494)]:
            bead(a,b,.925,.049,.048,.047,"fff1a8")
    elif k<0:
        bottle(-.672,.694,.823,.52,"ff414c")
    finish(name+("Right" if k<0 else "Left"))


def workshop(lumi, name):
    # One low circular table per keeper, facing the town square.
    wood="85422c"
    lathe([(0,.47,.47,wood),(.065,.489,.489,honey),(.099,.4,.4,wood),(.185,.213,.213,honey),
           (.503,.153,.153,wood),(.624,.36,.36,honey),(.665,.569,.569,wood),(.793,.58,.58,wood)],n=24)
    cloth="6948a0" if lumi else "288573"
    lathe([(.587,.626,.626,gold),(.609,.629,.629,ivory),(.642,.632,.632,cloth),
           (.8,.62,.62,cloth),(.821,.58,.58,cloth)],n=40,flare=.032)
    if lumi:
        # Resting lap harp with a dark sounding box and five strings.
        lathe([(.825,.42,.21,wood),(.89,.44,.21,gold),(.954,.363,.17,honey)],n=20)
        for k in [-1,1]:
            arc=[(k*x,y,0) for x,y in [(.18,.943),(.355,1.094),(.427,1.338),(.395,1.56),(.284,1.738)]]
            chain(arc,.06,"e08a30")
            bead(*arc[-1],.084,.088,.084,gold)
        line((-.37,1.608,0),(.37,1.608,0),.044,honey)
        for i in range(-2,3):
            line((.096*i,.938,0),(.104*i,1.645,0),.014,ivory)
            bead(.104*i,1.65,0,.031,.035,.031,gold,n=8)
        bead(0,.95,.176,.1,.109,.046,"51d9d9")
    else:
        for x,z,s,c in [(-.227,.228,.43,"e55875"),(.169,.287,.34,"ed9933"),(-.311,-.153,.58,"469cff")]:
            bottle(x,.821,z,s,c)
        lathe([(.823,.117,.117,wood),(1.09,.212,.212,"b55331"),(1.116,.24,.24,"f6cd79"),
              (1.163,.232,.232,"ffdb9e"),(1.17,.201,.201,wood)],.212,-.146,16)
        for i in range(9):
            a=i*tau/9
            r=.194 if i%2 else .103
            bead(.212+r*cos(a),1.282+.114*(i%3),-.146+r*sin(a),.083,.271,.088,
                 ["76b64c","c3df4d","309e67"][i%3],-.89*cos(a))
    finish(name+"Table")


def portraits():
    """Render the same game meshes for the two conversation close-ups."""
    from mathutils import Matrix, Vector
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = 320
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.view_settings.view_transform = 'Standard'
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.world = bpy.data.worlds.new("Soft daylight")
    scene.world.color = (.54,.53,.56)
    paint = bpy.data.materials.new("Keeper colors")
    paint.use_nodes = True
    nodes = paint.node_tree.nodes
    attr = nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Paint"
    shader = nodes.get("Principled BSDF")
    shader.inputs['Roughness'].default_value = .73
    paint.node_tree.links.new(attr.outputs["Color"],shader.inputs["Base Color"])
    figures=list(scene.objects)
    for ob in figures:
        ob.location.x=0
        ob.data.materials.append(paint)
    def aim(data, pos):
        obj = bpy.data.objects.new(data.name,data)
        scene.collection.objects.link(obj)
        obj.location = pos
        obj.rotation_euler = (Vector((0,0,1.52))-obj.location).to_track_quat('-Z','Y').to_euler()
        return obj
    for location,power,tint in [((-3,-4,6),365,(1,.89,.77)),((3,2,5),530,(1,.86,.58)),((3,-4,2),124,(.78,.89,1))]:
        lamp=bpy.data.lights.new('Daylight','AREA')
        lamp.energy, lamp.color, lamp.size = power,tint,4
        aim(lamp,location)
    camera=bpy.data.cameras.new("Portrait")
    camera.type='ORTHO'
    camera.ortho_scale=2.91
    scene.camera=aim(camera,(-1.85,-7,3.2))
    directory = out.parents[1] / "yeoul"
    directory.mkdir(exist_ok=True)
    for name in ['Lumi','Moa']:
        for ob in figures:
            ob.hide_render = not ob.name.startswith(name) or ob.name.endswith("Table")
            if ob.name=='MoaLeft':
                pivot=Matrix.Translation((.517,-.105,1))
                ob.matrix_world = pivot @ Matrix.Rotation(-.91,4,'Y') @ Matrix.Rotation(-.73,4,'X') @ pivot.inverted()
        scene.render.filepath=str(directory/(name.lower()+".png"))
        bpy.ops.render.render(write_still=True,scene=scene.name)


try:
    bpy.context.window.scene = scene
    for lumi in [True, False]:
        name = "Lumi" if lumi else "Moa"
        robe(lumi, name)
        face(lumi, name)
        for side in [-1,1]:
            arm(lumi,name,side)
        workshop(lumi,name)
    # Studio displays the whole scene. The game places each geometry separately.
    for ob in scene.objects:
        ob.location.x = (-1 if ob.name.startswith("Lumi") else 1) * (3 if ob.name.endswith("Table") else 1.2)
    def option(key, name):
        choices = bpy.ops.export_scene.gltf.get_rna_type().properties[key].enum_items
        return next(e.identifier for e in choices if e.name.lower() == name)
    bpy.ops.export_scene.gltf(filepath=str(out), use_active_scene=True,
        export_vertex_color=option("export_vertex_color","active"), export_animations=False,
        export_materials=option("export_materials","no export"), export_active_vertex_color_when_no_material=True)
    portraits()
finally:
    bpy.context.window.scene = previous
    objects = list(scene.objects)
    bpy.data.batch_remove([scene, *objects, *(ob.data for ob in objects)])
