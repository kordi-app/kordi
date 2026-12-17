"""Blender 4.5 · blender -b --factory-startup -P scripts/model-meadow-hunt.py"""
from pathlib import Path
from math import cos, pi, sin, tau, sqrt
import bpy

out = Path(__file__).resolve().parents[1] / "public/world/models/meadow-hunt.glb"
previous = bpy.context.window.scene
scene = bpy.data.scenes.new("Windflower | First encounter")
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


def rings(rows, segments, sample, reverse=False):
    start = len(faces)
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
    if reverse:
        faces[start:] = [tuple(reversed(face)) for face in faces[start:]]


def bead(x, y, z, rx, ry, rz, color, angle=0, n=12):
    def sample(i, j, t):
        a = (i / (n // 2) - .5) * (pi - .14)
        dx, dy = rx * cos(t) * cos(a), ry * sin(a)
        return (x + dx * cos(angle) - dy * sin(angle), y + dy * cos(angle) + dx * sin(angle),
                z + rz * sin(t) * cos(a), color)
    rings(n // 2 + 1, n, sample)


def jelly():
    # A puddled foot flows up into a gently tilted dome. Shift the widest
    # contour down and break the edge into soft lobes instead of a flat rim.
    profile = [
        (.008,.34,'156282'), (.012,.59,'067895'), (.034,.742,'0896a6'),
        (.077,.82,'0eb3b7'), (.14,.85,'12c6bb'), (.22,.842,'21d7bd'),
        (.316,.805,'33e6bf'), (.425,.782,'42ecc6'), (.55,.774,'51f2ce'),
        (.66,.755,'64f6d3'), (.77,.712,'73f9da'), (.88,.65,'83fbda'),
        (.98,.56,'93fbda'), (1.061,.46,'a7ffe0'), (1.125,.34,'bcffe9'),
        (1.167,.212,'cdfff0'), (1.19,.093,'dbfff4'), (1.196,.024,'defff5')]
    def surface(i, j, a):
        h, r, col = profile[i]
        lip = max(0, 1 - h / .53) ** 1.5
        r *= 1 + lip * (.107 * cos(5*a - .72) + .052*sin(3*a))
        return (r*cos(a) - .055*h*h, h, r*sin(a)*.973 - .033*h*h, col)
    rings(len(profile), 48, surface)
    finish("Jelly")

    # Warm seed and air bubbles share a single floating core.
    bead(0,0,0,.175,.152,.158,"ffdf69",n=16)
    for x,y,z,r in [(-.31,.1,.19,.062),(.245,.17,-.07,.048),(.15,-.13,.21,.035),
                    (.38,-.09,.13,.065),(-.19,.265,-.19,.037)]:
        bead(x,y,z,r,r,r,"fffad2",n=8)
    finish("Heart")

    for side in (-1,1):
        # The eye is domed. Large catchlights read from the high game camera.
        x = side*.282 - .022
        bead(x,.71,.625,.107,.142,.084,"123143",side*.08,n=16)
        bead(x,.689,.679,.085,.105,.049,"153047",n=12)
        bead(x-.026,.766,.703,.039,.042,.032,"ffffff",n=10)
        bead(x+.034,.669,.723,.021,.018,.012,"9ceaff",n=8)
        bead(side*.447-.014,.57,.586,.107,.048,.048,"ff9692",side*.18)

    def smile(i,j,a):
        u = i/8 - 1
        return (.105*u-.018, .606+.058*u*u+.022*cos(a), .738-.015*u*u+.024*sin(a), "173347")
    rings(17,8,smile,reverse=True)
    for side in (-1,1):
        bead(.105*side-.018,.664,.723,.022,.022,.022,"173347",n=8)
    # Two folded leaves with a bright vein curl away from a tiny meadow bloom.
    for side in (-1,1):
        def leaf(i,j,a):
            t = i/14
            width = (.235+.028*side) * sqrt(.003 + sin(pi*t)) * (.72+.52*t)
            x = -.065 + side*(.56+.04*side)*t
            y = 1.145 + (.155 + side*.119)*t + .20*sin(t*pi)
            y += width*(.235*cos(a) - .52*abs(sin(a)) + .32*sin(a))
            col = "ebff99" if j == 0 else "bcec49" if cos(a) > 0 else "419947"
            return (x, y, width*sin(a)-.083*t, col)
        rings(15,12,leaf,reverse=side > 0)
    bead(-.066,1.212,.046,.064,.115,.06,"84b736")
    for j in range(5):
        a = tau*j/5
        bead(-.066-.096*sin(a),1.317+.09*cos(a),.065+.064*sin(a),
             .065,.097,.056,"fff8d4",a,n=10)
    bead(-.066,1.317,.13,.082,.081,.066,"ffc23e")
    finish("Sprout")


def sword():
    # The grip centre is the origin and the blade points up local +Y.
    def band(rows, segments=12):
        def section(i,j,a):
            y,w,d,col = rows[i]
            return (w*cos(a), y, d*sin(a), col[j % len(col)] if isinstance(col,list) else col)
        rings(len(rows),segments,section)
    gold, bronze, navy, edge = "ffda79","a96235","24344c","ffefac"
    # One-handed grip, with a short counterweight that clears the rounded belly.
    band([(-.235,.032,.032,bronze),(-.19,.108,.099,gold),(-.15,.08,.08,bronze),
          (-.13,.065,.065,navy),(.212,.071,.071,navy),(.249,.091,.091,gold)])
    for y in (-.11,-.05,.01,.07,.13,.19):
        band([(y,.073,.073,bronze),(y+.021,.074,.074,gold)])
    # A broad leaf profile with a raised silver bevel and a recessed teal fuller.
    # Keep the point and grip fixed so both the impact pose and trail still line up.
    section = [(1,0,"e9faff"),(.76,.62,"ffffff"),(.7,.68,"b3edff"),
               (.66,.71,"5296ce"),(.29,1,"75d5ff"),(.23,.98,"16345c"),
               (.12,.88,"106780"),(0,.86,"83fff8"),(-.12,.88,"106780"),
               (-.23,.98,"16345c"),(-.29,1,"3a90bd"),(-.66,.71,"679fcc"),
               (-.7,.68,"e7ffff"),(-.76,.62,"d0f6ff")]
    section += [(-x,-z,c) for x,z,c in section]
    profile = [(.30,.142,.076),(.52,.255,.096),(.60,.308,.112),
               (.74,.281,.105),(.96,.267,.100),(1.31,.280,.098),
               (1.49,.268,.088),(1.66,.216,.075),(1.89,.106,.049),(2.08,.002,.002)]
    def blade(i,j,a):
        y,w,d = profile[i]
        x,z,c = section[j]
        return (w*x,y,d*z,c)
    rings(len(profile),len(section),blade)
    for side in (-1,1):
        def wing(i,j,a):
            t = i/10
            r = .097*(1-t**3)+.007
            return (side*(.026+.456*t),.287+.146*t**3-.064*sin(pi*t)+r*cos(a),
                    side*r*.81*sin(a),[edge,gold,bronze,bronze,gold,edge][j//2])
        rings(11,12,wing,reverse=True)
        # Blue enamel ribbon inset in both faces of each quillon.
        for face in (-1,1):
            def enamel(i,j,a):
                t = .22 + .65 * i/12
                radius = .097*(1-t**3)+.007
                band_width = .018 * sin(pi * i/12)**.7 + .001
                return (side*(.026+.456*t),
                        .287+.146*t**3-.064*sin(pi*t) + band_width*cos(a),
                        face*(radius*.81 + .004*sin(a)), "105478" if j < 3 else "69e7de")
            rings(13,6,enamel,reverse=side*face > 0)
    band([(.203,.097,.11,bronze),(.314,.21,.12,gold),(.418,.142,.094,edge),
          (.586,.052,.069,bronze)],8)
    for side in (-1,1):
        bead(0,.337,side*.096,.125,.161,.054,bronze,n=10)
        bead(0,.337,side*.121,.103,.14,.05,edge,n=10)
        bead(0,.337,side*.145,.078,.107,.045,"1ac8c8",n=8)
        # A faceted gold kite ties the fuller to the cabochon.
        bead(0,.659,side*.106,.071,.148,.023,gold,n=4)
        bead(0,.660,side*.118,.041,.097,.016,"fff5c6",n=4)
        bead(-.018,.374,side*.184,.022,.027,.010,"eaffff",n=8)
        bead(0,-.19,side*.076,.044,.04,.031,"37d6dd",n=8)
    finish("Cadence",False)


def grasp():
    # The palm, curled fingertips and opposing thumb are one draw, tinted by
    # Kordi's skin material. The fingers meet on the far side of the grip.
    bead(-.029,.005,-.038,.190,.166,.153,"fffdfb",n=18)
    for level, size in [(-.085,.90),(.003,1.),(.09,.96)]:
        def curl(i,j,a):
            t = i/14
            angle = -1.55 + t*3.43
            pad = (.1 + .9*sin(pi*t)**.32)*size
            radius = .108 + .034*sin(pi*t) + .067*pad*cos(a)
            shade = "ffece0" if sin(a) < -.8 else "fffdfb"
            return (radius*cos(angle),level + .057*pad*sin(a)-.018*t,
                    radius*sin(angle),shade)
        rings(15,12,curl,reverse=True)
    bead(-.089,.033,.102,.117,.075,.083,"fff8ee",-.47,n=16)
    bead(-.022,.012,.150,.078,.064,.062,"fffdfb",-.21,n=14)
    finish("Grasp",True)


try:
    bpy.context.window.scene = scene
    jelly()
    sword()
    grasp()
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
