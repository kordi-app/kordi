"""Build Kordi's rigged tabby with Blender 4.5 (blender -b -t 2 --python scripts/model-piano-cat.py)."""

from math import cos, pi, sin, sqrt
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[1]
Y = lambda x, forward, height: Vector((x, -forward, height))
FPS = 30
STRIDE = 0.84  # The live controller advances the walk clip by this distance.

def clamp(n):
    return max(0.0, min(1.0, n))

def smooth(lo, hi, v):
    u = clamp((v-lo)/(hi-lo))
    return u*u*(3-2*u)

def color(css):
    def channel(i):
        v = int(css[i:i+2], 16) / 255.0
        return v / 12.92 if v < 0.04045 else ((v+0.055)/1.055)**2.4
    return Vector([channel(i) for i in (0,2,4)])

def solid(name, css, roughness=.82, paint=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color(css), 1)
    shader.inputs["Roughness"].default_value = roughness
    if paint:
        vertex = m.node_tree.nodes.new("ShaderNodeVertexColor")
        vertex.layer_name = "Tabby coat"
        m.node_tree.links.new(vertex.outputs["Color"], shader.inputs["Base Color"])
    m.diffuse_color = (*color(css),1)
    return m

def smooth_faces(o):
    for f in o.data.polygons:
        f.use_smooth = True

def mesh(name, vertices, faces, mat=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    o = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(o)
    if mat:
        data.materials.append(mat)
    smooth_faces(o)
    return o

def active(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o

def ellipsoid(name, center, size, tilt=0, mat=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, location=Y(*center))
    o = bpy.context.object
    o.name = name
    o.scale = size
    o.rotation_euler.x = tilt
    if mat:
        o.data.materials.append(mat)
    smooth_faces(o)
    return o

def recalc(o):
    active(o)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")

def tube(name, points, radii, mat=None, sides=10):
    points = [Y(*p) for p in points]
    vertices, faces = [], []
    for i, (p, r) in enumerate(zip(points, radii)):
        axis = (points[min(i+1,len(points)-1)]-points[max(i-1,0)]).normalized()
        a = axis.cross(Vector((1,0,0))).normalized()
        b = axis.cross(a).normalized()
        for k in range(sides):
            theta = k * 2*pi / sides
            vertices.append(p+r*(cos(theta)*a+sin(theta)*b))
    for i in range(len(points)-1):
        for k in range(sides):
            a, b = i*sides+k, i*sides+(k+1)%sides
            faces.append((a,b,b+sides,a+sides))
    faces += [tuple(range(sides-1,-1,-1)), tuple(range((len(points)-1)*sides,len(points)*sides))]
    return mesh(name, vertices, faces, mat)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
main = solid("Hand-painted caramel tabby", "ad784f", .87, paint=True)
eye = solid("Amber eyes", "b38942", .33, paint=True)
eye_skin = solid("Eyelid fur", "573628", .83)
nose_colour = solid("Muted rose nose", "a76866", .58)
mouth_shade = solid("Muzzle crease", "73594d", .87)
whisker_mat = solid("Light whiskers", "dbc9ac", .89)
ear_inset = solid("Soft inner ear", "e89983", .88)

# Anatomical points in (right, forward, up). Four separate leg chains drive one skin.
# The hind paw lands 72% of a stride after the ipsilateral forepaw.
# Keep the ankles 0.72 * STRIDE apart so the hind toes find the same print.
PAWS = {}
for side in (-1,1):
    ext = "L" if side < 0 else "R"
    phase = 0 if side < 0 else .5
    PAWS[f"Fore.{ext}"] = ((side*.099,.245,.439),(side*.096,.145,.275),(side*.083,.268,.051),(side*.083,.344,.044), "Chest", phase)
    PAWS[f"Hind.{ext}"] = ((side*.106,-.279,.484),(side*.113,-.154,.310),(side*.083,.268-.72*STRIDE,.051),(side*.083,.344-.72*STRIDE,.044), "Pelvis", phase+.28)
TAIL = [(0,-.423,.510),(.010,-.562,.566),(.021,-.662,.704),(.036,-.715,.867),(.054,-.708,1.009),(.077,-.652,1.101),(.108,-.567,1.124),(.139,-.509,1.074)]

def catmull(points, resolution=5):
    out = []
    for i in range(len(points)-1):
        a,b,c,d = [Vector(points[max(0,min(len(points)-1,j))]) for j in (i-1,i,i+1,i+2)]
        for j in range(resolution):
            t = j / resolution
            out.append(tuple((2*b + (-a+c)*t + (2*a-5*b+4*c-d)*t*t + (-a+3*b-3*c+d)*t*t*t)*.5))
    return out + [points[-1]]

def ear_geometry(side):
    # Tapered solid pinna, rounded from the tip to its wide join with the skull.
    origin = Y(.144*side,.444,.767)
    points = [
        (-.102,.037,-.019),(-.071,.024,.044),(.013,-.005,.151),(.044,-.013,.174),
        (.065,-.016,.147),(.079,-.012,.068),(.077,.008,-.027),(.024,.039,-.055),
    ]
    rim = [origin+Y(x*side, f, h) for x,f,h in points]
    back = [origin+Y(x*side, f-.054*(1-h*2),h) for x,f,h in points]
    faces = [tuple(range(8)),tuple(range(8,16))]
    faces.extend((i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8))
    o=mesh("Pinna sculpt guide", rim+back, faces)
    recalc(o)
    active(o)
    bevel = o.modifiers.new("Rounded ear silhouette","BEVEL")
    bevel.width = .012
    bevel.segments = 3
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    return o

parts = [
    ellipsoid("Rib cage", (0,.088,.514), (.174,.280,.169), .03),
    ellipsoid("Flank", (0,-.089,.532), (.151,.248,.136)),
    ellipsoid("Pelvis", (0,-.266,.519), (.178,.200,.175), -.09),
    ellipsoid("Chest", (0,.211,.483), (.162,.186,.193), .30),
    ellipsoid("Neck", (0,.304,.570), (.140,.189,.161), -.46),
    ellipsoid("Skull", (0,.451,.676), (.227,.190,.184), .04),
    ellipsoid("Chin", (0,.545,.570), (.125,.099,.065), .10),
    ellipsoid("Bridge of muzzle", (0,.591,.630), (.066,.076,.076), .15),
]
for side in (-1,1):
    parts.extend([
        ellipsoid("Cheek", (side*.090,.514,.637), (.141,.126,.108)),
        ellipsoid("Whisker bed", (side*.047,.601,.596), (.080,.073,.057)),
        ear_geometry(side),
    ])

def sculpt_chain(name, head, knee, ankle, toe, fore):
    a,b,c,d = map(Vector,(head,knee,ankle,toe))
    def muscle(label, p,q, rx, rz):
        orig = (p+q)*.5
        o = ellipsoid(label, tuple(orig), (rx,(q-p).length*.5+.05,rz))
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = Vector((0,1,0)).rotation_difference((Y(*q)-Y(*p)).normalized())
        return o
    if fore:
        leg = [muscle(name+" shoulder", a,b,.069,.078),
               muscle(name+" forearm", b,c,.044,.045)]
    else:
        hock = Vector((a.x*.90,-.375,.176))
        leg = [muscle(name+" haunch", a,b,.090,.113),
               muscle(name+" calf", b,hock,.055,.058),
               muscle(name+" ankle", hock,c,.041,.044)]
    return leg + [ellipsoid(name+" paw", tuple((c+d)*.5),(.054,.079,.048))]
for name,(head,knee,ankle,toe,_,_) in PAWS.items():
    parts.extend(sculpt_chain(name,head,knee,ankle,toe,name.startswith("Fore")))

curve = catmull(TAIL,6)
radii = []
for i in range(len(curve)):
    t = i/(len(curve)-1)
    radii.append((.058-.017*t)*(1-.68*smooth(.95,1,t)))
parts.append(tube("Tapered tail sculpt",curve,radii,sides=16))
recalc(parts[-1])

# Fuse every base part in Blender so shoulders, haunches and neck don't read as joints between toys.
active(parts[0])
for p in parts:
    p.select_set(True)
bpy.ops.object.join()
skin = bpy.context.object
skin.name = "Continuous tabby skin"
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
m = skin.modifiers.new("Fused animal anatomy", "REMESH")
m.mode = "VOXEL"
m.voxel_size = .0135
m.use_smooth_shade = True
bpy.ops.object.modifier_apply(modifier=m.name)
m = skin.modifiers.new("Soften sculpt transitions","SMOOTH")
m.factor = .70
m.iterations = 8
bpy.ops.object.modifier_apply(modifier=m.name)
smooth_faces(skin)
skin.data.materials.clear()
skin.data.materials.append(main)

def painted(o, get):
    attr = o.data.color_attributes.new(name="Tabby coat",type="FLOAT_COLOR",domain="POINT")
    o.data.color_attributes.active_color = attr
    for v in o.data.vertices:
        attr.data[v.index].color = (*get(v.co),1)

amber, dark, cream, umber = (color(c) for c in ("d88d4b","683420","ffebca","ac5628"))
def fur_paint(v):
    x,z,f = abs(v.x),v.z,-v.y
    if f < -.48 or (f < -.38 and z > .70):
        band = smooth(.08,.84,cos((z+.35)*40 + f*13))
        return amber.lerp(dark,.58*band+.26*smooth(.86,1.04,z))
    face = smooth(.30,.45,f)*smooth(.46,.58,z)
    socks = 1-smooth(.075,.129,z)
    bib = smooth(.245,.36,f)*smooth(.22,.33,z)*(1-smooth(.07,.157,x))*(1-smooth(.51,.61,z))
    belly = smooth(.235,.325,z)*(1-smooth(.32,.44,z))*(1-smooth(.018,.111,x))
    muzzle = smooth(.507,.635,f)*(1-smooth(.609,.665,z))
    stripes = smooth(.13,.89,cos(36*f+6*(z-.52)+.45*sin(21*z+13*x)))
    body_mark = stripes*smooth(.31,.55,z)*(.35+.26*smooth(.51,.68,z))*(1-face)
    brow = face*smooth(.693,.772,z)*(1-smooth(.10,.176,x))*smooth(.416,.553,f)
    forehead = smooth(.23,.93,cos(66*x-10*(z-.76)))*brow*.72
    cheeks = smooth(.153,.210,x)*smooth(.55,.67,z)*face*smooth(.20,.92,cos(89*z+12*f))
    c = amber.lerp(umber,.08+.22*smooth(.48,.72,z)).lerp(cream, .94*max(socks,belly,bib,muzzle))
    return c.lerp(dark,clamp(body_mark+forehead+cheeks*.55))
painted(skin, fur_paint)

def xyz(v):
    return v.x,-v.y,v.z

# Eye surface and eyelids share an almond outline. The iris is painted into its surface.
details = []
for side in (-1,1):
    ext = "L" if side<0 else "R"
    center = Y(side*.101,.626,.679)
    n = Y(side*.39,.92,.093).normalized()
    vertical = (Vector((0,0,1))-n*n.z).normalized()
    horizontal = n.cross(vertical).normalized()
    size = (.057,.045)
    def orb(u,v,depth):
        return center+horizontal*(size[0]*u)+vertical*(size[1]*v*(.78+.22*(1-abs(u))))+n*depth
    vertices, faces = [orb(0,0,.024)], []
    rings,sides = 11,48
    for r in range(1,rings+1):
        for i in range(sides):
            t=2*pi*i/sides
            radius=r/rings
            vertices.append(orb(cos(t)*radius,sin(t)*radius,.004+.020*(1-radius**2)))
    for i in range(sides):
        faces.append((0,1+i,1+(i+1)%sides))
    for r in range(rings-1):
        for i in range(sides):
            a,b=1+r*sides+i,1+r*sides+(i+1)%sides
            faces.append((a,a+sides,b+sides,b))
    socket = mesh(f"Amber iris.{ext}",vertices,faces,eye)
    # The front must face away from the head after orienting the almond to the cheek.
    if socket.data.polygons[0].normal.dot(n)<0:
        active(socket)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.flip_normals()
        bpy.ops.object.mode_set(mode="OBJECT")
    pupil, olive, gold, rim = (color(c) for c in ("20191c","707b49","e7c476","42271e"))
    def pigment(v):
        p=v-center
        u=p.dot(horizontal)/size[0]
        w=p.dot(vertical)/size[1]
        iris_radius=sqrt(u*u+w*w)
        oval=sqrt(((u-.014)/.47)**2+((w-.03)/.83)**2)
        thread=.12*sin(43*(u+w))*sin(29*(u-w))
        c=gold.lerp(olive,clamp(.34+.36*iris_radius+thread)).lerp(rim,smooth(.73,.99,iris_radius))
        c=c.lerp(pupil,1-smooth(.85,1.16,oval))
        glint=sqrt(((u+.22)/.215)**2+((w-.36)/.205)**2)
        return c.lerp(color("fff9e7"),1.0*(1-smooth(.33,1.0,glint)))
    painted(socket,pigment)
    details.append((socket,"Head"))
    rim = [xyz(orb(cos(pi*i/25),sin(pi*i/25),.006)) for i in range(26)]
    upper = tube(f"Upper eyelid.{ext}",rim,[.003+.004*sin(pi*i/25)**.5 for i in range(26)],eye_skin,sides=8)
    recalc(upper)
    details.append((upper,"Head"))

    # Skin the blink like the rest of the face. Keep the lid on the
    # surface of the cheek as the open eye folds underneath it.
    for part in (socket, upper):
        part.shape_key_add(name="Basis")
        blink=part.shape_key_add(name="Blink")
        for i,point in enumerate(blink.data):
            relative=point.co-center
            u=relative.dot(horizontal)/size[0]
            arc=1-min(1,u*u)
            height=relative.dot(vertical)
            if part==socket:
                point.co+=vertical*(.004*arc-.99*height)-n*.018
            else:
                # Move whole cross sections so the lid keeps its thickness.
                theta=pi*(i//8)/25
                point.co+=orb(cos(theta),.17*sin(theta),.008)-orb(cos(theta),sin(theta),.006)

    # Subtle inset on the thick ear, close to the rounded front surface.
    ear_coords = [Y(side*(.144+x),f,h) for x,f,h in [
        (-.065,.478,.797),(-.014,.463,.851),(.038,.444,.901),(.050,.447,.872),
        (.056,.456,.807),(.013,.476,.774),
    ]]
    inset = mesh(f"Inner ear.{ext}",ear_coords,[(0,1,2,3,4,5)],ear_inset)
    depth = inset.modifiers.new("Soft inset edge","SOLIDIFY")
    depth.thickness=.010
    bevel = inset.modifiers.new("Rounded inset outline","BEVEL")
    bevel.width=.006
    bevel.segments=3
    active(inset)
    bpy.ops.object.modifier_apply(modifier=depth.name)
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    details.append((inset,f"Ear.{ext}"))

    for w in range(3):
        guides = [(side*.081,.659,.577+w*.016),(side*.154,.677,.574+w*.022),(side*.247,.655,.564+w*.033),
                  (side*(.286+w*.016),.611,.536+w*.045)]
        path=catmull(guides,4)
        whisker=tube(f"Whisker.{ext}.{w}",path,[.0022*(1-.91*i/(len(path)-1)) for i in range(len(path))],whisker_mat,sides=5)
        recalc(whisker)
        details.append((whisker,"Head"))

nose = ellipsoid("Rose nose",(0,.667,.620),(.035,.015,.020),.10,nose_colour)
for v in nose.data.vertices:
    v.co.x *= .77 + .45*v.co.z
details.append((nose,"Head"))
for side in (-1,1):
    path=catmull([(0,.669,.608),(0,.666,.585),(side*.023,.668,.574),(side*.050,.667,.579)])
    crease=tube("Smiling muzzle",path,[.003]*len(path),mouth_shade,sides=6)
    details.append((crease,"Head"))

BONES = {
    "Root": ((0,0,0),(0,0,.16),None),
    "Pelvis": ((0,-.278,.447),(0,-.105,.472),"Root"),
    "Spine": ((0,-.105,.472),(0,.112,.487),"Pelvis"),
    "Chest": ((0,.112,.487),(0,.283,.512),"Spine"),
    "Neck": ((0,.278,.515),(0,.399,.605),"Chest"),
    "Head": ((0,.399,.605),(0,.558,.646),"Neck"),
}
for name,(h,k,a,p,body,_) in PAWS.items():
    BONES[name+".Upper"]=(h,k,body)
    if name.startswith("Hind"):
        hock = (h[0]*.90,-.375,.176)
        BONES[name+".Lower"]=(k,hock,name+".Upper")
        BONES[name+".Hock"]=(hock,a,name+".Lower")
        BONES[name+".Paw"]=(a,p,name+".Hock")
    else:
        BONES[name+".Lower"]=(k,a,name+".Upper")
        BONES[name+".Paw"]=(a,p,name+".Lower")
for i in range(len(TAIL)-1):
    BONES[f"Tail.{i:02}"]=(TAIL[i],TAIL[i+1],f"Tail.{i-1:02}" if i else "Pelvis")
for side in (-1,1):
    BONES["Ear."+("L" if side<0 else "R")]=((side*.144,.444,.780),(side*.182,.430,.938),"Head")

arm_data=bpy.data.armatures.new("Tabby skeleton")
rig=bpy.data.objects.new("Piano tabby",arm_data)
bpy.context.collection.objects.link(rig)
active(rig)
bpy.ops.object.mode_set(mode="EDIT")
for name,(head,end,parent) in BONES.items():
    b=arm_data.edit_bones.new(name)
    b.head,b.tail=Y(*head),Y(*end)
    if parent:
        b.parent=arm_data.edit_bones[parent]
    b.use_deform=name!="Root"
bpy.ops.object.mode_set(mode="OBJECT")
rig.show_in_front=True

def arm_bind(o):
    o.parent=rig
    mod=o.modifiers.new("Tabby skin weights","ARMATURE")
    mod.object=rig
    mod.use_deform_preserve_volume=True

def weights(v):
    # Blend across each joint. Closest-bone cutoffs split the belly and
    # haunch when one leg is planted and the other is swinging.
    f,z,x=-v.y,v.z,abs(v.x)
    side="L" if v.x<0 else "R"
    if f<-.44:
        tail=[f"Tail.{i:02}" for i in range(len(TAIL)-1)]
        seg=min(range(len(tail)),key=lambda i: (v-sum(rest_segments[tail[i]],Vector())*.5).length)
        a,b=rest_segments[tail[seg]]
        t=seg+clamp((v-a).dot(b-a)/(b-a).length_squared)
        joint=min(len(tail)-1,int(t+.5))
        k=smooth(joint-.5,joint+.5,t)
        return [(tail[joint-1] if joint else "Pelvis",1-k),(tail[joint],k)]
    if z>.765 and f>.29:
        k=smooth(.766,.873,z)*smooth(.065,.145,x)
        return [("Head",1-k),("Ear."+side,k)]
    result={}
    def put(bone,w):
        if w>.0001:
            result[bone]=w
    front=f>0
    prefix=("Fore." if front else "Hind.")+side
    leg=(1-smooth(.31,.554,z))*smooth(.010,.115,abs(f))
    leg*=1-smooth(.164,.266,z)*(1-smooth(.002,.103,x))
    if front:
        paw=1-smooth(.046,.109,z)
        upper=smooth(.216,.351,z)
        put(prefix+".Paw",leg*paw)
        put(prefix+".Lower",leg*(1-paw-upper))
        put(prefix+".Upper",leg*upper)
    else:
        paw=1-smooth(.047,.102,z)
        hock=1-smooth(.132,.219,z)
        upper=smooth(.231,.387,z)
        put(prefix+".Paw",leg*paw)
        put(prefix+".Hock",leg*(hock-paw))
        put(prefix+".Lower",leg*(1-hock-upper))
        put(prefix+".Upper",leg*upper)
    head=smooth(.306,.415,f)*smooth(.402,.529,z)
    neck=smooth(.200,.347,f)*smooth(.375,.554,z)
    chest=smooth(.008,.19,f)
    pelvis=1-smooth(-.292,-.076,f)
    put("Head",(1-leg)*head)
    put("Neck",(1-leg)*(1-head)*neck)
    put("Chest",(1-leg)*(1-head)*(1-neck)*chest)
    put("Spine",(1-leg)*(1-chest)*(1-pelvis))
    put("Pelvis",(1-leg)*pelvis)
    keep=sorted(result.items(),key=lambda entry:-entry[1])[:4]
    total=sum(w for _,w in keep)
    return [(n,w/total) for n,w in keep]

rest_segments={name:(Y(*h),Y(*t)) for name,(h,t,_) in BONES.items()}
groups={name:skin.vertex_groups.new(name=name) for name in BONES if name!="Root"}
for vertex in skin.data.vertices:
    for name,w in weights(vertex.co):
        groups[name].add([vertex.index],w,"REPLACE")
arm_bind(skin)
for item, bone in details:
    item.vertex_groups.new(name=bone).add(range(len(item.data.vertices)),1.0,"REPLACE")
    arm_bind(item)

def aim(name, h, end):
    rest=arm_data.bones[name].matrix_local
    a,b=rest_segments[name]
    q=(b-a).normalized().rotation_difference((end-h).normalized())
    transform=q.to_matrix().to_4x4() @ rest
    transform.translation=h
    return transform

def solve_knee(hip, paw, name):
    a,j=rest_segments[name+".Upper"]
    j2,b=rest_segments[name+".Lower"]
    upper,lower=(j-a).length,(b-j2).length
    point=paw-hip
    axis=point.normalized()
    length=max(abs(upper-lower)+.001,min(point.length,upper+lower-.001))
    span=(upper*upper-lower*lower+length*length)/(2*length)
    hint=Y(0,-1 if name.startswith("Fore") else 1,0)
    bend=(hint-axis*hint.dot(axis)).normalized()
    return hip+axis*span+bend*sqrt(max(0,upper*upper-span*span))

def stride(p):
    stance=.61
    extent=STRIDE*stance/2
    if p<stance:
        return extent-STRIDE*p,0
    u=(p-stance)/(1-stance)
    # Zero world speed at toe-off and touchdown, with a low arc between.
    return extent-STRIDE*p+STRIDE*smooth(0,1,u),.078*sin(pi*u)**1.6

def world_pose(mode, p):
    radians=p*2*pi
    walk=float(mode=="Walk")
    sit=smooth(0,.46,p) if mode=="Sit" else 0
    pet=.65+.35*sin(pi*p)**2 if mode=="Pet" else 0
    breath=.005*sin(radians) if mode=="Idle" else 0
    out={}
    def move(v):
        f=-v.y
        fore=smooth(-.26,.24,f)
        # Weight rolls from hip to opposite shoulder, not up and down in unison.
        side=-.014*walk*((1-fore)*sin(radians+1.76)+fore*sin(radians))
        up=breath+sit*(-.255+.309*smooth(-.33,.27,f))
        up-=walk*(.017+.006*cos(2*radians-fore*1.74))
        back=-sit*(.034+.161*smooth(-.30,.38,f))
        return v+Y(side,back,up)
    out["Root"]=arm_data.bones["Root"].matrix_local.copy()
    for name in ("Pelvis","Spine","Chest","Neck","Head"):
        h,e=rest_segments[name]
        h,e=move(h),move(e)
        if name=="Head":
            # Hold the gaze level while the shoulder blades pass under the neck.
            a,b=rest_segments[name]
            offset=Y(.005*walk*sin(radians),.018*walk-.198*sit,-.033*walk+.097*sit+breath)
            h,e=a+offset,b+offset
            e+=Y(.010*sin(radians)*(1-walk),0,.024*sit+.059*pet+.002*walk*sin(2*radians))
        if name=="Neck":
            e+=Y(0,0,.019*pet-.018*walk)
        out[name]=aim(name,h,e)
    for name,(*_, phase) in PAWS.items():
        front=name.startswith("Fore")
        step=(p+phase)%1
        f,lift=stride(step)
        hip=move(rest_segments[name+".Upper"][0])
        if front:
            hip+=Y(0,walk*(.34*f+.018),.024*walk*sin(2*pi*(step-.07))-.062*sit)
        else:
            hip+=Y(0,walk*.15*f,.012*walk*sin(2*pi*step))
        a,b=rest_segments[name+".Paw"]
        location=a+Y(0,f*walk+sit*(-.194 if front else .117),lift*walk)
        joint=location
        if not front:
            # A cat plants the toes, with the hock high and behind the ankle.
            angle=.30+.99*f*walk+1.04*sit+.29*walk*lift/.078
            joint=location+Y(.012 if name.endswith("R") else -.012,-.131*sin(angle),.131*cos(angle))
            out[name+".Hock"]=aim(name+".Hock",joint,location)
        knee=solve_knee(hip,joint,name)
        foot=location+b-a+Y(0,0,-lift*.33*walk)
        out[name+".Upper"]=aim(name+".Upper",hip,knee)
        out[name+".Lower"]=aim(name+".Lower",knee,joint)
        out[name+".Paw"]=aim(name+".Paw",location,foot)
    pos=[]
    tucked=[(0,-.45,.254),(.012,-.565,.177),(.066,-.645,.084),(.207,-.642,.072),
            (.316,-.56,.061),(.36,-.46,.057),(.352,-.365,.059),(.318,-.304,.067)]
    for i, point in enumerate(TAIL):
        q=i/(len(TAIL)-1)
        base=move(Y(*point))
        sway=(.065+.030*pet)*(1-walk)+.012*walk
        tip=base+Y(q*q*sway*sin(radians-q*1.7),0,q*(.022-.018*walk)*cos(radians-q))
        pos.append(tip.lerp(Y(*tucked[i]),sit))
    for i in range(len(TAIL)-1):
        name=f"Tail.{i:02}"
        out[name]=aim(name,pos[i],pos[i+1])
    head_base=out["Head"] @ arm_data.bones["Head"].matrix_local.inverted()
    for name in ("Ear.L","Ear.R"):
        rest=arm_data.bones[name].matrix_local
        ear_phase=radians+(0 if name.endswith(".L") else 1.75)
        out[name]=head_base @ rest @ Matrix.Rotation(.068*pet-.063*sin(ear_phase)**8,4,"Z")
    return out

def make_action(mode, frames):
    action=bpy.data.actions.new(mode)
    rig.animation_data.action=action
    previous={}
    for f in range(0,frames+1,2):
        wanted=world_pose(mode,f/frames)
        for name,(a,b,parent) in BONES.items():
            bone=arm_data.bones[name]
            pb=rig.pose.bones[name]
            kw={}
            if parent:
                kw={"parent_matrix":wanted[parent],"parent_matrix_local":arm_data.bones[parent].matrix_local}
            pb.matrix_basis=bone.convert_local_to_pose(wanted[name],bone.matrix_local,invert=True,**kw)
            rotation=pb.rotation_quaternion.copy()
            if name in previous and rotation.dot(previous[name])<0:
                rotation.negate()
                pb.rotation_quaternion=rotation
            previous[name]=rotation
            pb.keyframe_insert(data_path="location",frame=f,group=name)
            pb.keyframe_insert(data_path="rotation_quaternion",frame=f,group=name)
    return action

rig.animation_data_create()
for bone in rig.pose.bones:
    bone.rotation_mode="QUATERNION"
actions=[]
for mode,frames in (("Idle",90),("Walk",72),("Sit",54),("Pet",66)):
    action=make_action(mode,frames)
    action.use_fake_user=True
    actions.append(action)
    rig.animation_data.action=None
    track=rig.animation_data.nla_tracks.new()
    track.name=mode
    track.strips.new(mode,0,action)
    track.mute=True

scene.frame_start=0
scene.frame_end=90
rig.animation_data.action=actions[0]
scene.frame_set(0)
active(rig)
for o in [skin,*[o for o,_ in details]]:
    o.select_set(True)

asset_dir=ROOT/"public"/"world"/"models"
source_dir=ROOT/"art"/"piano-world"
asset_dir.mkdir(parents=True,exist_ok=True)
source_dir.mkdir(parents=True,exist_ok=True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(source_dir/"piano-tabby.blend"),compress=True)
bpy.ops.export_scene.gltf(filepath=str(asset_dir/"piano-tabby.glb"), export_format="GLB",
    use_selection=True, export_animations=True, export_animation_mode="ACTIONS",
    export_frame_step=2, export_force_sampling=True, export_vertex_color="MATERIAL",
    export_apply=False)
print("Kordi tabby:",len(skin.data.vertices),"skin vertices;",len(rig.data.bones),"bones;",[a.name for a in actions])
