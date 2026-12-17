"""Blender MCP workshop for Kordi and the whole wardrobe catalogue.

Run from client after node scripts/export-wardrobe-bases.mjs. The Blender scene
is isolated from the user's open art files and exports only the selected piece.
"""

from math import atan2, cos, exp, pi, sin
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

WARDROBE_CLIENT = Path.cwd()
WARDROBE_BASES = Path("/tmp/kordi-wardrobe-bases")
GARMENTS = ("tide-sailor", "apricot-frock", "kelp-haori", "rain-slicker", "velvet-maestro", "cloud-cape", "lantern-kimono", "aurora-mantle")
HATS = ("ribbon", "beret", "headphones", "flower", "shell-bonnet", "buoy-cap", "koi-comb", "brass-visor", "orchid-fascinator", "orrery-halo")
TRINKETS = ("scarf", "bowtie", "glasses", "gold-necklace", "musicbox-brooch", "pearl-collar", "courier-satchel",
            "tide-lantern", "moth-wings", "compass-pin", "comet-ribbon")
CROWNS = ("crown", "star-crown", "flame-crown")
TAU = 2 * pi


def wardrobe_rgb(hex):
    rgb = [int(hex[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb)


def wardrobe_finish(name, hex, roughness=0.54, metal=0.0):
    asset = bpy.data.materials.new(name)
    asset.use_nodes = True
    color = (*wardrobe_rgb(hex), 1)
    asset.diffuse_color = color
    shader = asset.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metal
    return asset


def wardrobe_import(path):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return [obj for obj in bpy.context.scene.objects if obj not in before and obj.type == "MESH"]


def wardrobe_threads(name, paths, material, radius):
    paths = [p for p in paths if len(p) >= 2]
    if not paths:
        return None
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth, curve.bevel_resolution, curve.resolution_u = radius, 2, 2
    for path in paths:
        line = curve.splines.new("POLY")
        line.points.add(len(path) - 1)
        for v, point in zip(line.points, path):
            v.co = (*point, 1)
    curve.materials.append(material)
    obj = bpy.data.objects.new(name, curve)
    bpy.context.scene.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    return bpy.context.view_layer.objects.active


def wardrobe_paint(obj, kind):
    mesh = obj.data
    core = obj.name.startswith("kordi_")
    for vertex in mesh.vertices if core else ():
        x, y, z = vertex.co
        if kind == "Body":
            # Keep the collar/face anchors. Sculpt softer planes into the cheek and upper belly.
            cheek = exp(-(((abs(x) - 0.335) / 0.095) ** 2 + ((z - 0.88) / 0.10) ** 2))
            torso = exp(-(((z - 0.43) / 0.18) ** 2 + (x / 0.28) ** 2))
            vertex.co.y -= (0.011 * cheek + 0.005 * torso) * max(0, -y / 0.46)
        elif kind == "Mitten":
            cushion = exp(-(((z + 0.18) / 0.086) ** 2))
            vertex.co.y *= 1 + 0.08 * cushion
        else:
            toe = max(0, -y / 0.21)
            vertex.co.z += 0.006 * toe * max(0, z / 0.10)
    if core:
        mesh.update()
        if mesh.has_custom_normals:
            bpy.context.view_layer.objects.active = obj
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        # The lathe and sphere bases duplicate their UV seam. Share the surface
        # before Blender computes normals, retaining separate UVs on face corners.
        surface = bmesh.new()
        surface.from_mesh(mesh)
        bmesh.ops.remove_doubles(surface, verts=list(surface.verts), dist=1e-7)
        surface.to_mesh(mesh)
        surface.free()
        mesh.update()
    color = mesh.color_attributes.get("Color")
    if color is None or color.domain != "CORNER":
        return
    for loop, sample in zip(mesh.loops, color.data):
        x, y, z = mesh.vertices[loop.vertex_index].co
        r, g, b, a = sample.color
        if kind == "Boot":
            angle = atan2(y / 0.208, x / 0.15)
            welt = exp(-(((z + 0.033) / 0.010) ** 2))
            stitch = welt * (0.27 + 0.73 * max(0, cos(angle * 29)) ** 3) * 0.17
            toe = max(0, -y / 0.21) * 0.045
            sample.color = (min(1, r + stitch + toe), min(1, g + stitch * 0.73 + toe * 0.6),
                            min(1, b + stitch * 0.48), a)
        else:
            weave = sin(x * 142 + z * 54) * cos(y * 98 - z * 81)
            soft_fold = (0.5 + 0.5 * cos(atan2(y, x) * 7 + z * 5))
            grain = 1 + 0.027 * weave - 0.054 * soft_fold if not core else 1 - 0.025 * soft_fold
            sample.color = tuple(min(1, c * grain) for c in (r, g, b)) + (a,)


def wardrobe_chisel(path, bvh, back):
    segments, active = [], []
    for x, z in path:
        start = (x, 1.8 if back else -1.8, z)
        direction = (0, -1 if back else 1, 0)
        hits = [tree.ray_cast(start, direction, 3.8) for tree in bvh]
        hits = [hit for hit in hits if hit[0] is not None]
        if not hits:
            if active:
                segments.append(active)
                active = []
            continue
        point = min(hits, key=lambda hit: hit[3])[0]
        lifted = (point.x, point.y + (0.0037 if back else -0.0037), point.z)
        if active and abs(lifted[1] - active[-1][1]) > 0.036:
            segments.append(active)
            active = []
        active.append(lifted)
    if active:
        segments.append(active)
    return segments


def wardrobe_glyph(style, x, z, r):
    def stroke(points):
        return [(x + r * u, z + r * v) for u, v in points]
    if style == "wave":
        return [stroke([(-1 + i / 12, row + 0.18 * sin(i / 24 * TAU)) for i in range(25)])
                for row in (-0.44, 0, 0.44)]
    if style == "frond":
        return [stroke([(0.14 * sin(t * pi), 2 * t - 1) for t in [i / 24 for i in range(25)]])] + [
            stroke([(0.10, row), (side * 0.48, row + 0.16), (side * 0.72, row + 0.44)])
            for row in (-0.56, -0.21, 0.18) for side in (-1, 1)
        ]
    if style == "rosette":
        return [stroke([(cos(a) * (0.62 + 0.3 * cos(5 * a)), sin(a) * (0.62 + 0.3 * cos(5 * a)))
                        for a in [i * TAU / 60 for i in range(61)]])]
    if style == "rain":
        return [stroke([(u - 0.22, 0.63), (u + 0.12, 0.10), (u - 0.1, -0.48)]) for u in (-0.60, 0, 0.60)]
    if style == "keys":
        return [stroke([(u, -0.59), (u, 0.59)]) for u in (-0.82, -0.41, 0, 0.41, 0.82)] + [
            stroke([(-0.82, v), (0.82, v)]) for v in (-0.59, 0.59)
        ]
    return [stroke([(0, 1), (0.26, 0.26), (1, 0), (0.26, -0.26), (0, -1), (-0.26, -0.26), (-1, 0), (-0.26, 0.26), (0, 1)])]


MOTIFS = {
    "tide-sailor": ("wave", "eedcaf"), "apricot-frock": ("rosette", "a64b42"),
    "kelp-haori": ("frond", "c0d2a0"), "rain-slicker": ("rain", "8f6220"),
    "velvet-maestro": ("keys", "f2c575"), "cloud-cape": ("star", "b1c5e5"),
    "lantern-kimono": ("rosette", "f7c3a4"), "aurora-mantle": ("star", "d8f4cc"),
    "ribbon": ("wave", "ffe2e9"), "beret": ("rosette", "e89586"), "headphones": ("keys", "eac19c"),
    "flower": ("star", "df7d98"), "shell-bonnet": ("frond", "c27b73"), "buoy-cap": ("wave", "f8e5b9"),
    "koi-comb": ("wave", "f7d795"), "brass-visor": ("keys", "f9cf95"), "orchid-fascinator": ("rosette", "ad6d93"),
    "orrery-halo": ("star", "f9d393"),
    "scarf": ("wave", "f8bbb1"), "bowtie": ("wave", "baccf8"), "glasses": ("keys", "b88a64"),
    "gold-necklace": ("star", "fff0bd"), "musicbox-brooch": ("wave", "ffe3a4"), "pearl-collar": ("star", "f6dfad"),
    "courier-satchel": ("wave", "f1cb86"), "tide-lantern": ("star", "fff3c0"), "moth-wings": ("frond", "d6b9e8"),
    "compass-pin": ("star", "f0cc7b"), "comet-ribbon": ("star", "fff2ce"),
}


def wardrobe_embroider(id, parts):
    if id == "headphones":
        seams = [[(s * 0.563, 0.107 * cos(a), 0.9 + 0.107 * sin(a))
                  for a in [i * TAU / 48 for i in range(49)]] for s in (-1, 1)]
        seams += [[(0.580 * cos(a), y, 0.9 + 0.580 * sin(a))
                   for a in [0.16 + 2.82 * i / 44 for i in range(45)]] for y in (-0.015, 0.015)]
        return wardrobe_threads(id + "_Stitch", seams, wardrobe_finish("Headphone / warm inlay", "dda572", 0.39, 0.30), 0.0034)
    if id == "tide-lantern":
        bands = [[(-0.358 + radius * cos(a), -0.385 + radius * sin(a), z)
                  for a in [i * TAU / 36 for i in range(37)]] for z, radius in ((0.280, 0.069), (0.477, 0.089))]
        return wardrobe_threads(id + "_Stitch", bands, wardrobe_finish("Lantern / brass beading", "f1bb69", 0.34, 0.53), 0.0033)
    is_garment = id in GARMENTS
    body = [obj for obj in parts if ("_Cloth" in obj.name if is_garment else True)]
    coordinates = [[obj.matrix_world @ v.co for v in obj.data.vertices] for obj in body]
    flat = [v for group in coordinates for v in group]
    if not flat:
        return None
    trees = [BVHTree.FromPolygons(group, [tuple(poly.vertices) for poly in obj.data.polygons])
             for obj, group in zip(body, coordinates)]
    x0, x1 = min(v.x for v in flat), max(v.x for v in flat)
    z0, z1 = min(v.z for v in flat), max(v.z for v in flat)
    back = id in {"cloud-cape", "aurora-mantle", "moth-wings", "comet-ribbon", "courier-satchel"}
    glyph, tint = MOTIFS[id]
    x, z = (x0 + x1) / 2, (z0 + z1) / 2
    width, height = x1 - x0, z1 - z0
    if is_garment:
        x = -0.23 if not back else 0
        z += 0.035 if back else -0.085
    r = 0.080 if is_garment else min(width, height) * (0.16 if id in HATS else 0.18)
    design = wardrobe_glyph(glyph, x, z, r)
    if is_garment:
        # Visible topstitches follow the outer panels, away from the moving arms and throat.
        for side in (-1, 1):
            for k in range(9):
                y = z0 + height * (0.19 + 0.041 * k)
                room = (0.28 + 0.032 * sin(k / 9 * pi)) * side
                design.append([(room, y), (room + side * 0.003, y + 0.009)])
    subdivided = [[(a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6)
                   for a, b in zip(path, path[1:]) for i in range(6)] + [path[-1]] for path in design]
    stitched = [segment for path in subdivided for segment in wardrobe_chisel(path, trees, back)]
    material = wardrobe_finish(id + " / thread and engraving", tint, 0.55 if is_garment else 0.4, 0.25 if not is_garment else 0)
    return wardrobe_threads(id + "_Stitch", stitched, material, 0.0026 if is_garment else 0.0017)


def wardrobe_crown(id):
    tint = {"crown": "fad98c", "star-crown": "e4cdff", "flame-crown": "e6a66d"}[id]
    # Authored filigree sits in the middle of the original band; it leaves the moving reward gems intact.
    basis = Matrix.Translation((0, 0, 1.33)) @ Matrix.Rotation(0.12, 4, "Y")
    paths = []
    for n in range(10):
        angle = n * TAU / 10
        loop = []
        for i in range(25):
            a = i * TAU / 24
            theta = angle + 0.15 * cos(a)
            loop.append(tuple(basis @ Vector((0.251 * cos(theta), 0.251 * sin(theta), 0.033 * sin(a)))))
        paths.append(loop)
    return wardrobe_threads(id + "_Engraving", paths, wardrobe_finish(id + " / engraved crown", tint, 0.34, 0.52), 0.0045)


def wardrobe_export(id, parts, out):
    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.export_scene.gltf(filepath=str(out / (id + ".glb")), export_format="GLB", use_selection=True,
                             use_active_scene=True, export_vertex_color="MATERIAL", export_animations=False)


def wardrobe_camera(scene):
    rig = bpy.data.objects.new("Lookbook camera", bpy.data.cameras.new("Lookbook"))
    scene.collection.objects.link(rig)
    rig.location = (0, -11, 4.4)
    rig.rotation_euler = (Vector((0, 0, 0.82)) - rig.location).to_track_quat("-Z", "Y").to_euler()
    rig.data.type, rig.data.ortho_scale = "ORTHO", 8.65
    scene.camera = rig
    for label, position, power, color in [
        ("Warm window", (-3, -4, 5), 760, (1.0, 0.9, 0.75)),
        ("Daylight bounce", (4, -3, 3), 420, (0.72, 0.87, 1.0)),
        ("Shoulder light", (1, 3, 4), 940, (0.85, 0.93, 1.0)),
    ]:
        light = bpy.data.lights.new(label, "AREA")
        light.energy, light.color, light.size = power, color, 5
        obj = bpy.data.objects.new(label, light)
        scene.collection.objects.link(obj)
        obj.location = position
        obj.rotation_euler = (Vector((0, 0, 0.8)) - obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.world = bpy.data.worlds.new("Wardrobe / blue evening")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.033, 0.057, 0.082, 1)
    bg.inputs["Strength"].default_value = 0.55
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x, scene.render.resolution_y = 1540, 610
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"


def wardrobe_lookbook(scene, made, initial):
    def copy(source, pivot, local=Matrix.Identity(4)):
        obj = source.copy()
        scene.collection.objects.link(obj)
        obj.parent = pivot
        obj.matrix_local = local @ initial[source]
        return obj

    samples = (
        ("", "ribbon", "scarf"),
        ("tide-sailor", "shell-bonnet", "pearl-collar"),
        ("rain-slicker", "buoy-cap", "compass-pin"),
        ("lantern-kimono", "orchid-fascinator", "gold-necklace"),
        ("aurora-mantle", "orrery-halo", "comet-ribbon"),
    )
    for n, sample in enumerate(samples):
        pivot = bpy.data.objects.new("Lookbook / " + (sample[0] or "Kordi"), None)
        scene.collection.objects.link(pivot)
        pivot.location.x, pivot.rotation_euler.z = (n - 2) * 1.58, (-0.25, 0.14, -0.33, 0.23, 0.34)[n]
        for part in made["kordi"]:
            if part.name.startswith("kordi_Body"):
                copy(part, pivot)
            else:
                for side in (-1, 1):
                    arm = part.name.startswith("kordi_Mitten")
                    fit = Matrix.Translation((side * (0.451 if arm else 0.189), -0.035, 0.754 if arm else 0.064))
                    if arm:
                        fit @= Matrix.Rotation(side * 0.47, 4, "Y")
                    copy(part, pivot, fit)
        for eye in made["review-eyes"]:
            copy(eye, pivot)
        for id in [id for id in sample if id]:
            for part in made[id]:
                if "_Sleeve" not in part.name:
                    copy(part, pivot)
    wardrobe_camera(scene)


def wardrobe_scene():
    assert (WARDROBE_CLIENT / "scripts/model-wardrobe.py").is_file(), "Run Blender from Kordi client."
    scene = bpy.data.scenes.new("Kordi / wardrobe workshop")
    bpy.context.window.scene = scene
    out = WARDROBE_CLIENT / "public/world/wardrobe"
    out.mkdir(parents=True, exist_ok=True)
    made, initial = {}, {}
    ids = ("kordi", *GARMENTS, *HATS, *TRINKETS, *CROWNS)
    for id in (*ids, "review-eyes"):
        if id in CROWNS:
            parts = [wardrobe_crown(id)]
        else:
            parts = wardrobe_import(WARDROBE_BASES / (id + ".glb"))
            for part in parts:
                wardrobe_paint(part, part.name.split("_")[-1])
            if id in MOTIFS:
                trim = wardrobe_embroider(id, parts)
                if trim:
                    parts.append(trim)
                    print("Fitted detail:", id)
        assert parts and all(part.type == "MESH" for part in parts), id
        bpy.context.view_layer.update()
        if id != "review-eyes":
            wardrobe_export(id, parts, out)
        made[id] = parts
        initial.update((part, part.matrix_world.copy()) for part in parts)
    wardrobe_lookbook(scene, made, initial)
    for label, group in (("Avatar construction", ("kordi", "review-eyes")), ("Eight tailored garments", GARMENTS),
                         ("Hats and rewards", (*HATS, *CROWNS)), ("Jewelry and accessories", TRINKETS)):
        collection = bpy.data.collections.new(label)
        collection.hide_render = True
        scene.collection.children.link(collection)
        for n, id in enumerate(group):
            mount = bpy.data.objects.new(id + " / edit at origin", None)
            collection.objects.link(mount)
            for part in made[id]:
                for old in list(part.users_collection):
                    old.objects.unlink(part)
                collection.objects.link(part)
                part.parent = mount
                part.matrix_local = initial[part]
            mount.location = ((n % 6 - 2.5) * 1.7, (4 if label == "Avatar construction" else 7) + n // 6 * 2,
                              (0 if label == "Avatar construction" else 1.4 if label == "Hats and rewards" else -1))
    bpy.data.libraries.write(str(WARDROBE_CLIENT / "art/piano-world/kordi-wardrobe.blend"), {scene}, compress=True)
    print(f"Finished {len(ids)} individually exportable wardrobe GLBs.")
    return scene


wardrobe_review_scene = wardrobe_scene()
