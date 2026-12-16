"""Build the Hall's three musical destinations as small editable Blender kits."""
from pathlib import Path
from math import pi, sin, cos
from runpy import run_path
from os import environ
import bpy
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[1]
shared=run_path(str(ROOT/"scripts/model-hall-falls.py"))
Mesh=shared["Mesh"];rgb=shared["rgb"]
TAU=2*pi

def ring(mesh, center, major, minor, color, n=28, side=7, vertical=False, arc=TAU, start=0):
    x,y,z=center
    rows=[]
    for j in range(n if arc==TAU else n+1):
        a=start+j*arc/n
        row=[]
        for k in range(side):
            b=k*TAU/side; r=major+minor*cos(b); height=minor*sin(b)
            p=(x+r*cos(a),y+height,z+r*sin(a)) if vertical else (x+r*cos(a),y+r*sin(a),z+height)
            row.append(mesh.v(p,color))
        rows.append(row)
    if arc==TAU:
        rows.append(rows[0])
    for a,b in zip(rows,rows[1:]):
        for i in range(side):
            face = (a[i],a[(i+1)%side],b[(i+1)%side],b[i])
            mesh.f.append(face if vertical else tuple(reversed(face)))

def lathe(mesh, center, profile, colors, sides=24, grooves=0):
    x,y,z=center
    rings=[]
    for j,(h,r) in enumerate(profile):
        row=[]
        for i in range(sides):
            a=i*TAU/sides
            radius=r*(1-grooves*(.52+.48*cos(a*12))**3) if 1<j<len(profile)-2 else r
            color=colors[min(j,len(colors)-1)]
            shade=.93+.07*cos(a*6+j*.52)
            row.append(mesh.v((x+radius*cos(a),y+radius*sin(a),z+h),tuple(c*shade for c in color)))
        rings.append(row)
    for a,b in zip(rings,rings[1:]):
        mesh.f.extend((a[i],a[(i+1)%sides],b[(i+1)%sides],b[i]) for i in range(sides))
    mesh.f.extend([tuple(reversed(rings[0])),tuple(rings[-1])])

def bar(mesh,start,end,r,color):
    a,b=Vector(start),Vector(end)
    w=(b-a).normalized()
    u=w.cross(Vector((0,1,0)) if abs(w.y)<.86 else Vector((1,0,0))).normalized()
    v=w.cross(u)
    sides=10 if r >= .045 else 8; rings=[]
    for p in (a,b):
        rings.append([mesh.v(p+(u*cos(i*TAU/sides)+v*sin(i*TAU/sides))*r,color) for i in range(sides)])
    low,high=rings
    mesh.f.extend((low[i],low[(i+1)%sides],high[(i+1)%sides],high[i]) for i in range(sides))
    mesh.f.extend((tuple(reversed(low)),tuple(high)))

def box(mesh,p,size,tone): mesh.box(p,size,rgb(tone))
def metal(tone): return [rgb(tone)]

def chapel():
    post=Mesh()
    lathe(post,(0,0,0),[(0,.64),(.12,.65),(.18,.58),(.32,.55),(.39,.49),(.54,.46),
        (.65,.47),(1.15,.43),(4.91,.39),(5.57,.42),(5.82,.46),(5.90,.51),
        (6.02,.48),(6.20,.57),(6.38,.60),(6.48,.57),(6.55,.56)],
        [rgb(v) for v in ("c3b49c","d5c6af","b7a88c","d5c7af","bbad97","dbccba",
                          "dcd1bd","d8cdb8","e0d5c2","e3d9c5","bfb099","e2d7c4")],48,.105)
    for y,r in [(.40,.50),(5.90,.51),(6.21,.59)]:
        ring(post,(0,0,y),r,.021,rgb("a49477"),32)
    box(post,(0,0,6.56),(1.27,1.27,.12),"cfc1ad")
    post.object("Chapel_Column")

    bell=Mesh()
    box(bell,(0,.05,.105),(1.62,1.32,.21),"aaa28c")
    box(bell,(0,.06,.23),(1.47,1.13,.052),"d5c5a3")
    col=rgb("9a8563")
    for x in [-.56,.56]:
        box(bell,(x,.19,1.09),(.16,.22,1.8),"bcad95")
        ring(bell,(x,.19,1.48),.10,.018,rgb("867353"))
    for x in [-.52,.52]:
        bar(bell,(x,.2,1.93),(x*.55,.20,2.29),.088,col)
        bar(bell,(x*.55,.2,2.29),(0,.20,2.39),.078,col)
    box(bell,(0,.18,1.99),(1.2,.20,.15),"b9a582")
    ring(bell,(0,.17,2.28),.19,.017,rgb("bb9963"),22,6,True)
    bell.object("Chapel_Belfry")
    swing=Mesh()
    lathe(swing,(0,0,0),[(-.65,.46),(-.60,.51),(-.55,.49),(-.49,.40),(-.38,.34),
        (-.19,.27),(.0,.22),(.08,.16),(.17,.13),(.22,.16),(.25,.15)],
        [rgb(v) for v in ("6b573e","d0aa64","a5834c","b89964","c8aa71","b19159","b69861")],28)
    for y,r in [(-.61,.50),(-.52,.46),(-.39,.356)]:
        ring(swing,(0,0,y),r,.018,rgb("e0bc78"))
    bar(swing,(0,0,-.10),(0,0,-.71),.038,rgb("513f2d"))
    lathe(swing,(0,0,0),[(-.76,.04),(-.71,.085),(-.66,.06)],metal("b48c50"),16)
    swing.object("Chapel_Bell")

    alcove=Mesh()
    box(alcove,(0,.05,.09),(2.38,1.10,.18),"aaa18b")
    box(alcove,(0,.37,.91),(1.77,.32,1.5),"7a7774")
    for x in (-.96,.96):
        box(alcove,(x,.34,1.17),(.21,.37,2.2),"cfc0a6")
        box(alcove,(x,.22,.48),(.34,.45,.13),"ad9c80")
    for j in range(17):
        a=pi*j/16
        t=a+.17
        p=(cos(a),.3,2.05+.85*sin(a))
        q=(cos(t),.3,2.05+.85*sin(t))
        if j<16: bar(alcove,p,q,.13,rgb("bead91"))
        box(alcove,(.85*cos(a),.16,2.02+.71*sin(a)),(.05,.05,.05),"a37f5b")
    for j,x in enumerate([-.62,-.36,-.12,.12,.36,.62]):
        box(alcove,(x,.06,.73+abs(x)*.14),(.16,.37,1.12-abs(x)*.31),
            ["5f8eaa","aa86af","d09d65","8cc2af","a493d1","7a9fc7"][j])
    box(alcove,(0,-.05,.21),(1.67,.39,.16),"928879")
    alcove.object("Chapel_Alcove")

    # The nave has actual colored glass and tracery behind the interactive foreground.
    screen=Mesh()
    box(screen,(0,.45,.46),(25,.94,.92),"a89b84")
    palette=("7b98c0","d8ad78","b18fae","83acaa","9e9aca","d2ac91","759baa")
    for k,cx in enumerate([-9.1,-4.55,0,4.55,9.1]):
        width=1.81
        shoulder=4.73+(k==2)*.70
        base=1.22
        box(screen,(cx,.42,.97),(3.95,.72,.32),"c5b599")
        # Leaded vertical lancets follow the masonry arch rather than a painted rectangular card.
        boundary=[(-width,base),(-width,shoulder)]
        for i in range(1,13):
            a=pi-i*pi/12
            boundary.append((width*cos(a),shoulder+1.59*sin(a)))
        boundary.append((width,base))
        for i,(start,end) in enumerate(zip(boundary,boundary[1:]+boundary[:1])):
            bar(screen,(cx+start[0],.06,start[1]),(cx+end[0],.06,end[1]),.115,rgb("cdbda7"))
        for i in range(11):
            x0 = width * (-.94 + i*.171)
            x1 = x0 + width*.161
            for row in range(8):
                top=shoulder+1.51*(1-min(.99,(max(abs(x0),abs(x1))/width)**2))**.5
                a=base+.08+(top-base-.14)*row/8
                b=base+.052+(top-base-.14)*(row+1)/8
                shift=.06*sin(row*.9+i*1.17)
                ids=[screen.v((cx+x,.15,z),rgb(palette[(i*3+row*2+k)%7]))
                    for x,z in [(x0,a+shift),(x1,a),(x1,b),(x0,b+shift)]]
                screen.f.append(tuple(ids))
        for x in [-.96,-.32,.32,.96]:
            height=shoulder+1.52*(1-(x/width)**2)**.5
            bar(screen,(cx+x,.11,base),(cx+x,.11,height),.026,rgb("726a60"))
        ring(screen,(cx,.071,shoulder+.68),.55,.032,rgb("e2c58f"),25,7,True)
        for j in range(8):
            angle=j*TAU/8
            bar(screen,(cx,.06,shoulder+.68),(cx+.52*cos(angle),.06,shoulder+.68+.52*sin(angle)),.021,rgb("806d63"))
        if k<4:
            x=cx+2.28
            box(screen,(x,.39,3.39),(.41,.77,6.78),"b4a48f")
            box(screen,(x,.24,6.75),(.60,.74,.17),"c4b599")
    screen.object("Chapel_Glass_Wall")


def jazz():
    station=Mesh()
    dark=rgb("4b2e30")
    sides=[(-1,-.03),(-.69,-.45),(.69,-.45),(1,-.03),(.69,.45),(-.69,.45)]
    for h,scale,shade in [(.055,1.13,"34282a"),(.10,1.1,"855943"),(.115,1.03,"604047")]:
        ids=[station.v((x*scale,y*scale,h),rgb(shade)) for x,y in sides]
        station.f.append(tuple(ids))
    for x in [-.83,.83]:
        box(station,(x,.32,.41),(.095,.126,.64),"522e2b")
    box(station,(0,.28,.64),(1.77,.19,.12),"795140")
    station.object("Jazz_Stage")

    bass=Mesh()
    # Body outline lofted into a carved double bass, with neck, bridge, pegs and strings.
    outline=[(-.06,.20),(-.30,.27),(-.45,.49),(-.39,.76),(-.25,.94),(-.28,1.15),(-.36,1.29),
        (-.24,1.45),(-.105,1.59),(.105,1.59),(.24,1.45),(.36,1.29),(.28,1.15),(.25,.94),
        (.39,.76),(.45,.49),(.30,.27),(.06,.20)]
    rows=[]
    for y,ss,color in [(.20,.84,"4e2527"),(.12,.98,"733c31"),(-.10,1,"814631"),(-.19,.91,"ae6d43")]:
        rows.append([bass.v((x*ss,y, .92+(z-.92)*ss),rgb(color)) for x,z in outline])
    for a,b in zip(rows,rows[1:]):
        bass.f.extend((a[i],a[(i+1)%len(a)],b[(i+1)%len(a)],b[i]) for i in range(len(a)))
    bass.f.extend([tuple(reversed(rows[0])),tuple(rows[-1])])
    box(bass,(0,-.12,1.81),(.13,.15,.72),"60403c")
    box(bass,(0,-.205,1.52),(.127,.055,.85),"3a3335")
    box(bass,(0,-.222,.8),(.25,.092,.087),"d3b180")
    box(bass,(0,-.217,.44),(.18,.08,.28),"4c3630")
    for i,x in enumerate([-.045,-.015,.015,.045]):
        bar(bass,(x,-.24,.54),(x*.59,-.223,2.13),.007,rgb("dcd0af"))
        box(bass,((-1)**i*.102,-.124,2.01+i*.061),(.21,.047,.044),"b59065")
    bar(bass,(0,0,.20),(0,0,.03),.03,dark)
    bass.object("Jazz_Bass")

    drums=Mesh()
    for x,y,z,r,d,hue in [(-.30,-.10,.54,.43,.49,"753a4c"),(.39,.03,.46,.29,.22,"7f483d"),(-.14,.31,.95,.22,.23,"96634d")]:
        if r>.4:
            # Barrel rises horizontally to face the room.
            rows=[]
            for dz,color in [(-d/2,"d1c3a0"),(-d/2+.07,hue),(d/2-.04,hue),(d/2,"b0a386")]:
                rows.append([drums.v((x+r*cos(j*TAU/24),y+dz,z+r*sin(j*TAU/24)),rgb(color)) for j in range(24)])
            for a,b in zip(rows,rows[1:]): drums.f.extend((a[i],a[(i+1)%24],b[(i+1)%24],b[i]) for i in range(24))
            drums.f.extend((tuple(rows[0]),tuple(reversed(rows[-1]))))
            ring(drums,(x,y-d/2-.012,z),r,.023,rgb("c6a978"),24,7,True)
        else:
            lathe(drums,(x,y,z),[(-d/2,r),(-d/2+.03,r-.018),(d/2-.037,r-.018),(d/2,r)],
                  [rgb("aa9a7d"),rgb(hue),rgb(hue),rgb("c5b198")])
            bar(drums,(x,y,0),(x,y,z-.1),.022,rgb("73645e"))
    for x,y,z in [(-.78,.30,1.38),(.62,.31,1.2)]:
        lathe(drums,(x,y,z),[(-.045,.32),(-.015,.32),(.018,.22),(.05,.105),(.053,.046)],
            [rgb("a27b47"),rgb("d2ac6e"),rgb("b68b53"),rgb("e3b974")])
        bar(drums,(x,y,0),(x,y,z),.024,rgb("89766b"))
        for a in (0,2.07,4.19):
            bar(drums,(x,y,.24),(x+.24*cos(a),y+.24*sin(a),.045),.018,rgb("756860"))
    drums.object("Jazz_Drums")

    keys=Mesh()
    for x in [-.65,.65]:
        for y in [-.22,.19]: bar(keys,(x,y,0),(x*.86,y,.83),.034,rgb("8e7869"))
    box(keys,(0,0,.94),(1.55,.68,.21),"3e3439")
    box(keys,(0,.20,1.07),(1.56,.35,.11),"795648")
    box(keys,(0,-.29,.93),(1.56,.067,.11),"5b3a39")
    for i in range(14):
        x=-.65+i*.10
        box(keys,(x,-.15,1.055),(.088,.29,.045),"e0caa8")
        if i%7 not in (2,6): box(keys,(x+.048,-.052,1.09),(.051,.16,.078),"30272d")
    for i in range(5):
        box(keys,(.10+i*.10,.18,1.145),(.045,.044,.041),"b0a27d" if i%2 else "bf7562")
    keys.object("Jazz_Rhodes")

    bar_top=Mesh()
    box(bar_top,(0,.04,.58),(3.42,.82,1.16),"65413d")
    box(bar_top,(0,-.40,.53),(3.25,.11,.85),"4a3038")
    for x in [-1.43,-.71,0,.71,1.43]:
        box(bar_top,(x,-.468,.53),(.075,.062,.86),"986245")
    box(bar_top,(0,.01,1.17),(3.62,.99,.16),"9d704d")
    box(bar_top,(0,-.50,1.22),(3.63,.043,.041),"b68e65")
    for i in range(6):
        x=-1.28+i*.49
        lathe(bar_top,(x,.12,1.25),[(0,.08),(.03,.095),(.13,.095),(.21,.06),(.30,.049),(.33,.055)],
            metal(["456d59","84604c","695878"][i%3]),10)
    bar_top.object("Jazz_Bar")

    crate=Mesh()
    box(crate,(0,.01,.28),(.98,.57,.56),"553d39")
    box(crate,(0,-.29,.48),(1.01,.047,.17),"9f724d")
    box(crate,(0,.29,.51),(1.01,.049,.21),"916447")
    for side in [-1,1]:
        box(crate,(side*.468,.0,.46),(.06,.60,.29),"885d49")
    for i,(x,y,tone) in enumerate([(-.16,.10,"955966"),(.0,.025,"4c6d70"),(.14,-.06,"b48253")]):
        box(crate,(x,y,.70),(.56,.038,.51),tone)
        for j in range(3):
            box(crate,(x,y-.027,.76-j*.057),(.37-j*.03,.011,.021),"dbbe91")
        ring(crate,(x,y-.03,.67),.068,.015,rgb("c99d73"),16,6,True)
    crate.object("Jazz_Record_Crate")

    lamp=Mesh()
    lathe(lamp,(0,0,0),[(.01,.28),(.06,.29),(.10,.24),(.13,.045),(.19,.041),(2.64,.036),(2.73,.077),(2.78,.071)],
       [rgb(v) for v in ("604943","987854","866b51","6e5749","876c52","a37f5e","a88964")])
    lathe(lamp,(0,0,0),[(2.66,.43),(2.69,.44),(2.75,.43),(3.09,.23),(3.14,.19),(3.16,.16)],
       [rgb(v) for v in ("9c664c","b58865","c79a72","d7b287","b38764","93704d")],24)
    ring(lamp,(0,0,2.68),.431,.023,rgb("dec18c"))
    lamp.object("Jazz_Lamp")

    backdrop=Mesh()
    box(backdrop,(0,.52,1.72),(16.8,.68,3.44),"473038")
    box(backdrop,(0,.12,.34),(17.06,.20,.68),"5e3d42")
    box(backdrop,(0,.09,3.21),(17.06,.34,.14),"956f50")
    for panel in range(7):
        x=-7.08+panel*2.36
        box(backdrop,(x,.13,1.88),(2.14,.17,2.19),"623947")
        box(backdrop,(x,.016,1.88),(1.99,.096,2.01),"7b4e55" if panel%2 else "704451")
        for n in range(11):
            box(backdrop,(x-.89+n*.178,-.05,1.90),(.037,.058,1.87),"81575a" if (n+panel)%2 else "8f6161")
        box(backdrop,(x,-.093,.88),(2.01,.058,.062),"a57f5a")
        if panel%2==0:
            ring(backdrop,(x,-.10,2.59),.159,.021,rgb("d1a976"),24,6,True)
    for x in [-4.51,0,4.51]:
        box(backdrop,(x,-.19,1.2),(1.66,.29,.15),"966747")
        for i in range(5):
            box(backdrop,(x-.64+.29*i,-.23,1.43),(.18,.094,.35),
                ["8e6868","9f7b5f","6b7775","78728c","ae976b"][i])
    backdrop.object("Jazz_Backdrop")


def neon():
    frame=Mesh()
    box(frame,(0,.04,.14),(8.95,1.01,.28),"292339")
    for x in (-4.36,4.36):
        box(frame,(x,.28,1.62),(.27,.53,3.14),"3f3555")
        box(frame,(x,-.017,1.63),(.071,.043,2.37),"8b638e")
    box(frame,(0,.3,1.86),(8.55,.56,2.67),"15192e")
    box(frame,(0,-.016,.55),(8.67,.10,.16),"4e5470")
    box(frame,(0,.08,3.21),(8.65,.71,.38),"42385c")
    for i in range(23):
        x=-4.12+i*.374
        box(frame,(x,-.31,3.21),(.23,.06,.09),["518884","af7396","a0855d"][i%3])
    for x in (-3.88,3.88):
        ring(frame,(x,-.021,3.46),.129,.031,rgb("a78eb4"),21,6,True)
    frame.object("Neon_Mural_Bevel")

    board=Mesh()
    box(board,(0,.05,.075),(9.35,3.61,.15),"272136")
    box(board,(0,1.83,.12),(9.43,.10,.15),"73516a")
    box(board,(0,-1.73,.116),(9.43,.11,.127),"5d4c6a")
    for i,color in enumerate(("ac7153","558b89","94648f")):
        for x in [-4.53,4.53]:
            ring(board,(x,(i-1)*1.08,.147),.145,.033,rgb(color),20,6)
    board.object("Neon_Sequencer_Bed")

chapel();jazz();neon()
bpy.context.preferences.filepaths.save_version=0
for venue,prefix in [("neon","Neon_"),("cathedral","Chapel_"),("lounge","Jazz_")]:
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.context.scene.objects:
        if obj.name.startswith(prefix):
            shared["smooth_curves"](obj)
            obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(ROOT/f"public/world/models/music-{venue}.glb"),export_format="GLB",
        use_selection=True, export_materials="NONE",export_vertex_color="ACTIVE",export_all_vertex_colors=False)
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"art/piano-world/music-venues.blend"),compress=True)

if output:=environ.get("KORDI_VENUE_PREVIEW"):
    scene=bpy.context.scene
    locations={"Chapel_Column":(-9,0,0),"Chapel_Belfry":(-6.8,0,0),"Chapel_Bell":(-6.8,.17,1.79),"Chapel_Alcove":(-4.3,.2,0),
        "Jazz_Bass":(-1.8,-.15,0),"Jazz_Drums":(.15,.0,0),"Jazz_Rhodes":(2.1,0,0),"Jazz_Bar":(.2,1.7,0),
        "Jazz_Record_Crate":(2.8,-1.42,0),"Jazz_Lamp":(3.15,1.42,0),"Jazz_Stage":(1.1,-1.62,0),"Neon_Mural_Bevel":(8.75,.25,0),"Neon_Sequencer_Bed":(8.75,-3.01,0)}
    for name,pos in locations.items(): bpy.data.objects[name].location=pos
    bpy.data.objects["Chapel_Glass_Wall"].hide_render=True
    bpy.data.objects["Jazz_Backdrop"].hide_render=True
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.026))
    mat=bpy.data.materials.new("Backdrop");mat.diffuse_color=(*rgb("545163"),1)
    bpy.context.object.data.materials.append(mat)
    bpy.ops.object.camera_add(location=(5,-25,15))
    cam=bpy.context.object
    cam.rotation_euler=(Vector((2,0,2.3))-cam.location).to_track_quat("-Z","Y").to_euler()
    cam.data.type="ORTHO";cam.data.ortho_scale=25
    scene.camera=cam
    for location,energy,color in [((-8,-10,12),2250,(.72,.83,1)),((11,6,11),2250,(1,.77,.61))]:
        bpy.ops.object.light_add(type="AREA",location=location)
        lamp=bpy.context.object;lamp.data.energy=energy;lamp.data.color=color;lamp.data.size=8
        lamp.rotation_euler=(Vector((1,0,1))-lamp.location).to_track_quat("-Z","Y").to_euler()
    scene.world=bpy.data.worlds.new("Evening");scene.world.use_nodes=True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value=(.47,.56,.73,1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value=.53
    scene.render.engine="CYCLES";scene.cycles.samples=12;scene.cycles.use_denoising=True
    scene.render.resolution_x=1350;scene.render.resolution_y=720;scene.render.resolution_percentage=100
    scene.render.filepath=output
    bpy.ops.render.render(write_still=True)
