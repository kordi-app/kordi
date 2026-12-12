"""Build the editable giant-catch scene and three runtime morphing GLBs.

Run from client in a fresh Blender scene, after exporting the procedural bases:
    node scripts/export-fish-models.mjs --blender-bases /tmp/kordi-giant-catch-bases
    blender -b --factory-startup --python-exit-code 1 --python scripts/model-giant-catches.py
The same script can run in the temporary Blender MCP authoring scene.
"""

from math import pi, sin
from pathlib import Path

import bpy
from mathutils import Vector


CLIENT = Path.cwd()
BASES = Path("/tmp/kordi-giant-catch-bases")
OUTPUT = CLIENT / "public/world/fish/models"
SOURCE = CLIENT / "art/piano-world/giant-catches.blend"
NAMES = ("hammerhead", "mantaRay", "whaleShark")


def smooth(t, lo, hi):
    t = max(0.0, min(1.0, (t - lo) / (hi - lo)))
    return t * t * (3.0 - 2.0 * t)


def sculpt(kind, obj):
    mesh = obj.data
    for vert in mesh.vertices:
        x, y, z = vert.co
        if kind == "hammerhead":
            # Thicken the eye lobes and curve the leading edge around the nasal lobes.
            head = smooth(x, 0.75, 1.29)
            lobe = smooth(abs(y), 0.23, 0.75)
            vert.co.y = y * (1 + 0.115 * head)
            vert.co.x += head * (0.035 * sin(pi * lobe) - 0.042 * (1 - lobe))
            vert.co.z += head * lobe * 0.024
        elif kind == "mantaRay":
            # Sweep the tapered tips back and lift their trailing edge off the plane.
            wing = smooth(abs(y), 0.36, 1.54)
            vert.co.x -= 0.115 * wing
            vert.co.z += 0.093 * wing * (0.4 + 0.6 * smooth(-x, -0.22, 0.48))
        else:
            # A broad, gently flattened brow makes the whale shark's blunt snout read.
            head = smooth(x, 0.68, 1.54)
            vert.co.y *= 1.0 + 0.088 * head
            vert.co.z -= head * 0.04 * smooth(z, 0.03, 0.3)
    mesh.update()

    # Refresh the imported custom vertex normals for the shaped silhouette.
    # Smooth disconnected details consistently while keeping all vertex paint.
    for poly in mesh.polygons:
        poly.use_smooth = True
    if mesh.has_custom_normals:
        bpy.context.view_layer.objects.active = obj
        bpy.ops.mesh.customdata_custom_splitnormals_clear()

    colors = mesh.color_attributes.get("Color")
    assert colors and colors.domain == "CORNER"
    for loop, color in zip(mesh.loops, colors.data):
        x, y, z = mesh.vertices[loop.vertex_index].co
        r, g, b, a = color.color
        # A soft marine cast on the dorsal side, without washing out eyes or spots.
        top = smooth(z, -0.13, 0.24)
        fleck = 0.5 + 0.5 * sin(x * 37 + sin(y * 24) + z * 28)
        weight = top * smooth((r + g + b) / 3, 0.035, 0.18)
        strength = (0.025 + 0.035 * fleck) * weight
        color.color = (min(1, r * (1 - 0.20 * weight) + strength * 0.18),
                       min(1, g * (1 + 0.06 * weight) + strength * 0.38),
                       min(1, b * (1 + 0.15 * weight) + strength * 0.72), a)


def rig_motion(kind, obj):
    basis = obj.shape_key_add(name="Basis")
    sweep = obj.shape_key_add(name="TailSweep")
    flex = obj.shape_key_add(name="FinFlex")
    tail_end = min(v.co.x for v in basis.data)
    span = max(abs(v.co.y) for v in basis.data)
    for i, rest in enumerate(basis.data):
        x, y, z = rest.co
        tail = smooth(-x, -0.08 if kind != "mantaRay" else 0.45, -tail_end)
        turn = tail ** 1.4
        sweep.data[i].co = (x, y + (0.29 if kind == "hammerhead" else 0.24) * turn, z + 0.09 * turn)
        shoulder = smooth(abs(y), 0.18, span)
        if kind == "mantaRay":
            # A travelling flap begins at the shoulder; the trailing edge lags.
            amplitude = shoulder * (0.24 + 0.18 * smooth(-x, -0.18, 0.77))
            flex.data[i].co = (x - 0.065 * shoulder, y * (1 - 0.037 * shoulder), z + amplitude)
        else:
            outer_fin = shoulder * (1 - smooth(z, -0.035, 0.19)) * (1 - smooth(x, 0.37, 0.73))
            dorsal_tip = smooth(z, 0.32, 0.62) * (1 - tail)
            flex.data[i].co = (x, y + 0.09 * dorsal_tip, z + 0.18 * outer_fin)
    sweep.slider_min = flex.slider_min = -1
    obj["Catch pose notes"] = "TailSweep and FinFlex work in both directions. The game blends these with the catch pose."


def import_sculpt_export(kind):
    bpy.ops.import_scene.gltf(filepath=str(BASES / (kind + ".glb")))
    obj = bpy.data.objects[kind]
    assert obj.type == "MESH" and obj.data.color_attributes.get("Color")
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    sculpt(kind, obj)
    rig_motion(kind, obj)
    obj.data.name = kind + " / painted mesh"

    path = OUTPUT / (kind + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", use_selection=True, use_active_scene=True,
        export_vertex_color="MATERIAL", export_morph=True, export_morph_normal=True,
        export_animations=False,
    )
    print(f"{kind}: {len(obj.data.vertices)} vertices, two shape keys, {path.stat().st_size:,} bytes")
    return obj


def point_at(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def spotlight(name, position, power, size, rgb):
    data = bpy.data.lights.new(name, "AREA")
    data.energy, data.shape, data.size, data.color = power, "DISK", size, rgb
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = position
    point_at(obj, (0, 0, 0.05))


def set_up_review(objects):
    scene = bpy.context.scene
    scene.name = "Giant catches / studio"
    for x, fish, yaw in zip((-3.6, 0, 3.6), objects, (-0.26, 0.08, 0.21)):
        fish.location.x = x
        fish.rotation_euler.z = yaw
    objects[1].rotation_euler.x = 0.28

    camera = bpy.data.objects.new("Review / orthographic", bpy.data.cameras.new("Review"))
    scene.collection.objects.link(camera)
    camera.location = (0, -10.4, 8.9)
    camera.data.type, camera.data.ortho_scale = "ORTHO", 11.7
    point_at(camera, (0, 0, 0))
    scene.camera = camera

    spotlight("Soft key", (-4, -4, 6), 1000, 7, (0.86, 0.95, 1))
    spotlight("Shoulder rim", (2, 4, 4), 1280, 7, (0.47, 0.69, 1))
    spotlight("Warm fill", (5, -5, 2), 420, 6, (1, 0.81, 0.65))
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs["Color"].default_value = (0.025, 0.055, 0.084, 1)
    scene.world.node_tree.nodes.get("Background").inputs["Strength"].default_value = 0.55
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x, scene.render.resolution_y = 1500, 620
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False

    bpy.ops.object.select_all(action="DESELECT")
    objects[0].select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.region_3d.view_perspective = "CAMERA"
                area.spaces.active.shading.color_type = "VERTEX"


assert all((BASES / (name + ".glb")).is_file() for name in NAMES), "Export the three procedural bases first."
assert (CLIENT / "scripts/model-giant-catches.py").is_file(), "Run Blender from Kordi client."
assert not bpy.data.filepath, "Use a fresh Blender window to rebuild. Export directly from the .blend to keep hand edits."
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
set_up_review([import_sculpt_export(name) for name in NAMES])
bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE), compress=True)
