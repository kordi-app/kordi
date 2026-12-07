"""Build Kordi's rigged tabby with Blender 4.5 (blender -b -t 2 --python scripts/model-piano-cat.py)."""

from math import cos, exp, pi, sin, sqrt
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[1]
Y = lambda x, forward, height: Vector((x, -forward, height))
FPS = 30
STRIDE = 0.54  # The live controller advances the walk clip by this distance.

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
eye_skin = solid("Eyelid fur", "70513c", .83)
nose_colour = solid("Muted rose nose", "a76866", .58)
mouth_shade = solid("Muzzle crease", "73594d", .87)
whisker_mat = solid("Light whiskers", "dbc9ac", .89)
ear_inset = solid("Soft inner ear", "bc857b", .88)

# Anatomical points in (right, forward, up). Four separate leg chains drive one skin.
PAWS = {}
for side in (-1,1):
    ext = "L" if side < 0 else "R"
    PAWS[f"Fore.{ext}"] = ((side*.143,.279,.381),(side*.147,.193,.230),(side*.151,.291,.052),(side*.151,.367,.045), "Chest", 0.0 if side<0 else .50)
    PAWS[f"Hind.{ext}"] = ((side*.151,-.285,.371),(side*.159,-.180,.228),(side*.162,-.336,.053),(side*.162,-.257,.044), "Pelvis", .74 if side<0 else .24)
TAIL = [(0,-.439,.449),(.013,-.563,.475),(.036,-.703,.565),(.066,-.799,.711),(.091,-.834,.858),(.132,-.808,.971),(.184,-.749,1.010),(.219,-.687,.981)]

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
    origin = Y(.129*side,.441,.743)
    points = [
        (-.086,.017,-.035),(-.065,.008,.038),(-.041,-.012,.137),(-.012,-.017,.173),
        (.039,-.012,.147),(.069,-.002,.074),(.089,.019,-.023),(.018,.028,-.063),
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
    ellipsoid("Rib cage", (0,.058,.487), (.211,.319,.187), .03),
    ellipsoid("Tapered flank", (0,-.116,.480), (.184,.247,.158)),
    ellipsoid("Pelvis", (0,-.300,.459), (.202,.196,.178), -.09),
    ellipsoid("Chest", (0,.242,.449), (.183,.181,.194), .30),
    ellipsoid("Neck", (0,.338,.536), (.149,.198,.167), -.38),
    ellipsoid("Skull", (0,.465,.638), (.200,.189,.166), .12),
    ellipsoid("Lower jaw", (0,.553,.558), (.124,.112,.079), .19),
    ellipsoid("Bridge of muzzle", (0,.594,.591), (.086,.112,.069), .1),
]
for side in (-1,1):
    parts.extend([
        ellipsoid("Cheek", (side*.074,.532,.594), (.126,.127,.100)),
        ellipsoid("Whisker bed", (side*.053,.607,.571), (.073,.086,.053)),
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
    return [
        muscle(name+" shoulder", a,b,.082 if fore else .118,.087 if fore else .122),
        muscle(name+" shin", b,c,.045 if fore else .052,.049 if fore else .054),
        ellipsoid(name+" paw", tuple((c+d)*.5),( .058 if fore else .061,.079,.043)),
    ]
for name,(head,knee,ankle,toe,_,_) in PAWS.items():
    parts.extend(sculpt_chain(name,head,knee,ankle,toe,name.startswith("Fore")))

curve = catmull(TAIL,6)
radii = []
for i in range(len(curve)):
    t = i/(len(curve)-1)
    radii.append((.077-.043*t)*(1-.79*smooth(.94,1,t)))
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

amber, dark, cream, umber = (color(c) for c in ("b98253","674633","ebd4ad","9d6a47"))
def fur_paint(v):
    x,z = v.x,v.z
    f = -v.y
    if f < -.485:
        band = smooth(cos((z+.35)*35 + f*30),.02,.87)
        # Warm fur between soft dark bands, and a darker tail tip.
        return amber.lerp(dark, min(.82,.38*band+.32*smooth(.84,1.0,z)))
    face = smooth(.31,.44,f)*smooth(.49,.58,z)
    belly = (1-smooth(.235,.40,z)) * (1-smooth(.155,.25,abs(x)))
    socks = (1-smooth(.060,.114,z))*.72
    face_light = smooth(.49,.65,f)*(1-smooth(.56,.65,z))
    variation = .018*sin(121*x+78*f)*sin(96*z-34*f)
    stripes = smooth(cos(36*f+4*(z-.52)+.38*sin(19*z+8*x)+.24*cos(42*f)),.25,.90)
    body_mark = stripes*smooth(.28,.54,z)*(.24+.22*smooth(.52,.66,z))*(1-face)
    brow = face*smooth(.642,.752,z)*(1-smooth(.095,.174,abs(x)))*smooth(.41,.58,f)
    forehead = smooth(cos(x*58+2.4*(.74-z)+.4*sin(z*22)),.34,.95)*brow*.54
    outer = smooth(abs(x),.148,.183)*smooth(.57,.67,z)*face
    c = amber.lerp(umber,.08+.26*smooth(.45,.71,z)).lerp(cream, min(.86,max(socks,belly*.56,face_light*.83)))
    return c.lerp(dark,max(0.0,min(.75,body_mark+forehead+outer*.18+variation)))
painted(skin, fur_paint)

def xyz(v):
    return v.x,-v.y,v.z

# Eye surface and eyelids share an almond outline. The iris is painted into its surface.
details = []
for side in (-1,1):
    ext = "L" if side<0 else "R"
    center = Y(side*.099,.620,.654)
    n = Y(side*.45,.89,.055).normalized()
    vertical = (Vector((0,0,1))-n*n.z).normalized()
    horizontal = n.cross(vertical).normalized()
    size = (.053,.035)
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
    pupil, olive, gold, rim = (color(c) for c in ("201c16","807443","d6ad5b","3a2a20"))
    def pigment(v):
        p=v-center
        u=p.dot(horizontal)/size[0]
        w=p.dot(vertical)/size[1]
        iris_radius=sqrt(u*u+w*w)
        oval=sqrt(((u-.026)/.245)**2+((w+.01)/.80)**2)
        thread=.12*sin(43*(u+w))*sin(29*(u-w))
        c=gold.lerp(olive,clamp(.34+.36*iris_radius+thread)).lerp(rim,smooth(.73,.99,iris_radius))
        c=c.lerp(pupil,1-smooth(.85,1.16,oval))
        glint=sqrt(((u+.21)/.126)**2+((w-.37)/.126)**2)
        return c.lerp(color("f9e7c8"),.86*(1-smooth(.33,1.0,glint)))
    painted(socket,pigment)
    details.append((socket,"Head"))
    rim = [xyz(orb(cos(pi*i/25),sin(pi*i/25),.006)) for i in range(26)]
    upper = tube(f"Upper eyelid.{ext}",rim,[.003+.004*sin(pi*i/25)**.5 for i in range(26)],eye_skin,sides=8)
    recalc(upper)
    details.append((upper,"Head"))

    # Subtle inset on the thick ear, close to the rounded front surface.
    ear_coords = [Y(side*(.129+x),f,h) for x,f,h in [
        (-.052,.466,.760),(-.034,.443,.817),(-.011,.423,.869),(.012,.432,.855),
        (.045,.453,.781),(.007,.472,.748),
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
        guides = [(side*.083,.637,.559+w*.013),(side*.146,.667,.554+w*.019),(side*.234,.666,.553+w*.026),
                  (side*(.268+w*.014),.652,.543+w*.035)]
        path=catmull(guides,4)
        whisker=tube(f"Whisker.{ext}.{w}",path,[.0022*(1-.91*i/(len(path)-1)) for i in range(len(path))],whisker_mat,sides=5)
        recalc(whisker)
        details.append((whisker,"Head"))

nose = ellipsoid("Leather nose",(0,.701,.585),(.039,.019,.024),.10,nose_colour)
crease = ellipsoid("Muzzle groove",(0,.691,.559),(.005,.007,.014),.06,mouth_shade)
details.extend([(nose,"Head"),(crease,"Head")])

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
    BONES[name+".Lower"]=(k,a,name+".Upper")
    BONES[name+".Paw"]=(a,p,name+".Lower")
for i in range(len(TAIL)-1):
    BONES[f"Tail.{i:02}"]=(TAIL[i],TAIL[i+1],f"Tail.{i-1:02}" if i else "Pelvis")
for side in (-1,1):
    BONES["Ear."+("L" if side<0 else "R")]=((side*.132,.441,.754),(side*.132,.425,.89),"Head")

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

def bone_distance(v,h,t):
    along = t-h
    factor=clamp((v-h).dot(along)/along.length_squared)
    return (v-h-along*factor).length

def weights(v):
    f,z,x=-v.y,v.z,v.x
    spine=["Pelvis","Spine","Chest","Neck","Head"]
    if f<-.486:
        candidates=["Pelvis"]+[f"Tail.{i:02}" for i in range(len(TAIL)-1)]
    elif z>.735 and f>.333 and abs(x)>.071:
        candidates=["Head","Ear."+("L" if x<0 else "R")]
    elif z<.48 and (f<-.118 or f>.103):
        prefix=("Fore." if f>.103 else "Hind.")+("L" if x<0 else "R")
        leg=[prefix+".Upper",prefix+".Lower",prefix+".Paw"]
        if z<.245:
            candidates=leg
        else:
            candidates=leg+spine
    else:
        candidates=spine+["Tail.00"]
    distances=sorted((bone_distance(v,*rest_segments[n]),n) for n in candidates)[:4]
    result=[]
    for d,n in distances:
        dominance=.038 if (n.startswith(("Fore.","Hind.")) or n.startswith("Tail")) else .045
        w=exp(-((d-distances[0][0])/dominance)**1.35)
        if w>.004:
            result.append((n,w))
    total=sum(w for _,w in result)
    return [(n,w/total) for n,w in result]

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
    stance=.64
    extent=STRIDE*stance/2
    if p<stance:
        return extent-STRIDE*p,0
    u=(p-stance)/(1-stance)
    return -extent+2*extent*smooth(0,1,u),.088*sin(pi*u)**1.1

def world_pose(mode, p):
    radians=p*2*pi
    walk=float(mode=="Walk")
    sit=smooth(0,.46,p) if mode=="Sit" else 0
    pet=sin(pi*smooth(0,1,p))*.35+.65 if mode=="Pet" else 0
    wave=(sin(radians*2)*.010+cos(radians*2)*.010)*walk
    breath=.005*sin(radians) if mode=="Idle" else 0
    out={}
    def move(v):
        f=-v.y
        side=.012*sin(radians)*walk
        up=wave+breath+sit*(-.23+.30*smooth(-.36,.30,f))
        back=-.057*sit*(1-smooth(-.30,.38,f))
        return v+Y(side,back,up)
    for name in ("Root","Pelvis","Spine","Chest","Neck","Head"):
        h,e=rest_segments[name]
        if name=="Root":
            out[name]=arm_data.bones[name].matrix_local.copy()
            continue
        h,e=move(h),move(e)
        if name in ("Neck","Head"):
            e=e+Y(.009*cos(radians*.5)*(1-walk),0,.029*sit+(.075 if name=="Head" else .020)*pet+.011*sin(radians)*walk)
        out[name]=aim(name,h,e)
    for name,(*_, phase) in PAWS.items():
        front=name.startswith("Fore")
        hip=move(rest_segments[name+".Upper"][0])
        f,lift=stride((p+phase)%1)
        location=rest_segments[name+".Paw"][0]+Y(0,(f*walk)+sit*(.016 if front else .128),lift*walk)
        if (location-hip).length>(rest_segments[name+".Upper"][1]-rest_segments[name+".Upper"][0]).length+(rest_segments[name+".Lower"][1]-rest_segments[name+".Lower"][0]).length:
            # A stretched swing is shortened horizontally so the paw still touches down.
            location.y=hip.y+(location.y-hip.y)*.85
        knee=solve_knee(hip,location,name)
        move_foot=location+rest_segments[name+".Paw"][1]-rest_segments[name+".Paw"][0]+Y(0,0,-lift*.35*walk)
        out[name+".Upper"]=aim(name+".Upper",hip,knee)
        out[name+".Lower"]=aim(name+".Lower",knee,location)
        out[name+".Paw"]=aim(name+".Paw",location,move_foot)
    pos=[]
    for i, point in enumerate(TAIL):
        q=i/(len(TAIL)-1)
        base=move(Y(*point))
        pos.append(base+Y(q*(.075+.040*pet)*sin(radians-q*1.7)+.175*q*q*sit,
                          .11*q*q*sit,-.43*q*q*sit + q*.024*cos(radians-q)))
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
for mode,frames in (("Idle",90),("Walk",36),("Sit",54),("Pet",66)):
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
