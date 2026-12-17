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


def jelly():
    profile = [
        (.015, .38, '158095'), (.026, .59, '16909d'), (.06, .70, '15a5a7'),
        (.125, .766, '19b9ae'), (.21, .795, '22ceba'), (.32, .789, '38ddbe'),
        (.46, .76, '58eac7'), (.60, .725, '6aeccc'), (.75, .669, '7deed3'),
        (.89, .58, '89f5d6'), (1.01, .46, '9bf9db'), (1.091, .32, 'adffdf'),
        (1.143, .18, 'c4ffe6'), (1.164, .075, 'e2fff1')]
    def surface(i, j, a):
        h, r, col = profile[i]
        r *= 1 + .062 * sin(5 * a + .8) * max(0, 1 - h * 2.1)
        return (r * cos(a), h, r * sin(a), col)
    rings(len(profile), 40, surface)
    finish("Jelly")
    bead(0, 0, 0, .255, .224, .244, "ffeda2", n=16)
    bead(-.24, .19, .075, .053, .052, .057, "faffc1")
    bead(.21, .24, -.1, .037, .04, .04, "fff8c7")
    finish("Heart")
    for side in (-1, 1):
        x = side * .254
        # Eyes and highlights follow the dome, even from a high camera angle.
        bead(x, .63, .673, .081, .11, .064, "103446", n=16)
        bead(x - .019, .677, .73, .025, .027, .022, "ffffff")
        bead(side * .411, .511, .63, .088, .036, .035, "ff9d90", side * .08)
    for i in range(11):
        t = i / 5 - 1
        bead(.083*t, .553+.046*t*t, .74-.014*t*t, .018, .018, .018, "173648", n=6)
    bead(-.314, .945, .427, .129, .057, .044, "f7ffff", .44)
    bead(-.468, .822, .424, .037, .045, .034, "ffffff")
    bead(.409, .898, -.426, .09, .047, .049, "e8fff9", -.51)
    # Two curled leaves fold along a pale midrib.
    for side in (-1, 1):
        def leaf(i, j, a):
            t = i / 10
            width = .15 * sqrt(.012 + sin(pi*t))
            return (side*.41*t, 1.115 + (.23 + side*.057)*t + .095*sin(t*pi)
                    + width * (.28*cos(a) - .47*abs(sin(a))), width*sin(a),
                    "d6fa66" if j in (0, 1, 9) else "92d341" if cos(a) > 0 else "438b52")
        rings(11, 10, leaf)
    bead(.004, 1.19, .04, .071, .075, .069, "ffe78c")
    finish("Sprout")


def sword():
    # The grip is the origin. The cutting edge runs along local +Y.
    def band(rows, segments):
        def section(i, j, a):
            y, w, d, col = rows[i]
            return (w*cos(a), y, d*sin(a), col[j % len(col)] if isinstance(col, list) else col)
        rings(len(rows), segments, section)
    gold, bronze, navy = "ffdc82", "b66934", "253a53"
    band([(-.37,.045,.045,bronze),(-.30,.088,.088,gold),(-.235,.061,.061,navy),
          (.185,.065,.065,navy),(.22,.076,.076,gold)], 12)
    for y in (-.18, -.075, .03, .135):
        band([(y,.066,.066,bronze), (y+.025,.067,.067,gold)], 12)
    blade = ["ffffff","bfe9ff","7996d3","d4ffff","ffffff","d8fcff","89acd4","d0e6ff"]
    band([(.24,.098,.05,bronze), (.42,.168,.062,blade), (.61,.14,.059,blade),
          (1.67,.099,.043,blade), (1.98,.003,.002,"ffffff")], 8)
    bead(0,.233,0,.37,.073,.096,gold,n=12)
    for side in (-1, 1):
        bead(side*.313,.295,0,.071,.171,.07,gold,-side*.69)
        bead(0,.292,side*.062,.141,.193,.08,bronze)
        bead(0,.303,side*.089,.115,.158,.08,gold)
        bead(0,.302,side*.142,.072,.112,.055,"30cdd8")
    finish("Cadence", False)


try:
    bpy.context.window.scene = scene
    jelly()
    sword()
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
