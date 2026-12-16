"""Polish the forty remaining catch assets in an isolated Blender scene.

Run from client after scripts/export-fish-models.mjs. The three separately
authored giants stay untouched. Run with Blender MCP or with blender -b.
"""

from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Vector

FISH_CLIENT = Path.cwd()
FISH_BASE = Path("/tmp/kordi-fish-bases")
FISH_HEROES = {"hammerhead", "mantaRay", "whaleShark"}
FISH_EXPANSION = ("crucian", "bitterling", "catfish", "mandarinFish", "arcticChar", "pollock", "moorishIdol", "cardinalfish", "bellTrout")
FISH_RESIDENTS = ('stripedShiner', 'darkChub', 'ayu', 'lenok', 'cherrySalmon', 'carp', 'koi', 'grassCarp', 'silverCarp', 'loach', 'spinedLoach', 'gudgeon', 'perch', 'bluegill', 'bass', 'snakehead', 'riverEel', 'bullhead', 'icefish', 'shiner', 'capelin', 'atkaMackerel', 'sablefish', 'lumpfish', 'bonito', 'yellowTang', 'emperorAngel', 'sergeantMajor', 'squirrelfish', 'barracuda')
FISH_FLAT = {"stingray", "flyingfish", "seaRobin", "halibut", "butterflyfish"}
FISH_EELS = {"oarfish", "morayEel", "needlefish", "wolffish"}
FISH_ROAM = {"amberjack", "bluefinTuna", "herring", "mackerel", "sardine", "smelt", "swordfish", "sailfish",
             "atlanticSalmon", "mahiMahi", "minnow", "trout", "bellTrout"}
FISH_STILL = {"seahorse", "crayfish", "pufferfish"}


def fish_smooth(x, a, b):
    t = max(0, min(1, (x - a) / max(0.00001, b - a)))
    return t * t * (3 - 2 * t)


def fish_surface(id, obj):
    m = obj.data
    lo = [min(v.co[i] for v in m.vertices) for i in range(3)]
    hi = [max(v.co[i] for v in m.vertices) for i in range(3)]
    length, width, height = [max(0.01, y - x) for x, y in zip(lo, hi)]
    for v in m.vertices:
        x, y, z = v.co
        along = (x - lo[0]) / length
        flank = fish_smooth(along, 0.22, 0.56) * (1 - fish_smooth(along, 0.70, 0.89))
        if id in FISH_FLAT:
            wing = fish_smooth(abs(y), width * 0.14, width * 0.49)
            v.co.z += wing * height * 0.13
            v.co.x -= wing * length * 0.021
        elif id in FISH_ROAM:
            v.co.y *= 1 + 0.055 * flank
            v.co.z += height * 0.025 * flank * fish_smooth(z, lo[2], hi[2])
        elif id in FISH_EELS:
            v.co.y += width * 0.07 * (1 - along) * sin(along * pi * 2)
        elif id == "pufferfish":
            v.co.y *= 1 + 0.045 * flank
        elif id not in FISH_STILL:
            v.co.z += height * 0.04 * flank
    m.update()
    color = m.color_attributes.get("Color")
    assert color and color.domain == "CORNER", id
    for loop, pixel in zip(m.loops, color.data):
        x, y, z = m.vertices[loop.vertex_index].co
        u = (x - lo[0]) / length
        v = (z - lo[2]) / height
        r, g, b, a = pixel.color
        light = (r + g + b) / 3
        usable = fish_smooth(light, 0.034, 0.18)
        side = fish_smooth(abs(y) / width, 0.08, 0.28)
        stripe = max(0, 1 - abs(v - (0.58 + 0.038 * sin(u * pi))) * 14) * side
        stripe *= fish_smooth(u, 0.17, 0.40) * (1 - fish_smooth(u, 0.74, 0.85))
        mottled = (0.55 + 0.45 * sin(x * 39 + y * 21 + z * 34)) * usable
        cool = usable * fish_smooth(v, 0.38, 0.88)
        sheen = (0.064 if id in FISH_ROAM else 0.027) * stripe * usable
        pixel.color = (min(1, r * (1 - 0.08 * cool) + sheen * 0.78),
                       min(1, g * (1 + 0.05 * cool) + sheen + 0.009 * mottled),
                       min(1, b * (1 + 0.08 * cool) + sheen * 1.15 + 0.013 * mottled), a)
    return lo, hi, length, width, height


def fish_shape_keys(id, obj, bounds):
    lo, hi, length, width, height = bounds
    rest = obj.shape_key_add(name="Basis")
    sweep = obj.shape_key_add(name="TailSweep")
    flex = obj.shape_key_add(name="FinFlex")
    for i, v in enumerate(rest.data):
        x, y, z = v.co
        tail = 1 - fish_smooth(x, lo[0], lo[0] + length * 0.54)
        wing = fish_smooth(abs(y), width * 0.09, width * 0.49)
        if id == "seahorse":
            curl = 1 - fish_smooth(z, lo[2], lo[2] + height * 0.58)
            sweep.data[i].co = (x + height * 0.06 * curl, y + height * 0.12 * curl, z)
            flex.data[i].co = (x, y + 0.05 * height * wing, z + 0.035 * height * wing)
        elif id == "crayfish":
            claw = fish_smooth(x, lo[0] + length * 0.55, hi[0]) * wing
            sweep.data[i].co = (x, y, z + height * 0.18 * tail)
            flex.data[i].co = (x, y + y * 0.19 * claw, z + height * 0.13 * claw)
        elif id in FISH_FLAT:
            sweep.data[i].co = (x, y + length * 0.088 * tail, z + height * 0.09 * tail)
            flex.data[i].co = (x - length * 0.022 * wing, y, z + (height * 0.12 + width * 0.055) * wing)
        elif id in FISH_EELS:
            # Eels bend through the body instead of pivoting the entire fluke.
            wave = sin(2.6 * pi * (1 - tail)) * (0.16 + 0.84 * tail)
            sweep.data[i].co = (x, y + length * 0.076 * wave, z + height * 0.16 * tail)
            flex.data[i].co = (x, y + height * 0.11 * (1 - tail) * wing, z)
        else:
            dorsal = fish_smooth(z, lo[2] + height * 0.57, hi[2])
            knee = wing * (1 - dorsal)
            sweep.data[i].co = (x, y + length * 0.088 * tail ** 1.4, z + height * 0.13 * tail)
            flex.data[i].co = (x, y + height * 0.10 * dorsal, z + height * 0.14 * knee)
    sweep.slider_min = flex.slider_min = -1


def fish_collection_scene():
    assert (FISH_CLIENT / "scripts/model-fish-collection.py").is_file(), "Run Blender from Kordi client."
    paths = [path for path in sorted(FISH_BASE.glob("*.glb")) if path.stem not in FISH_HEROES and path.stem not in FISH_EXPANSION and path.stem not in FISH_RESIDENTS]
    assert len(paths) == 40, "Export the procedural fish bases first."
    scene = bpy.data.scenes.new("Kordi fish collection")
    bpy.context.window.scene = scene
    groups = {}
    for label in ("Open-water swimmers", "Reef and coastal", "Rays and flyers", "Eels and long fish", "Crawlers and hoverers"):
        collection = bpy.data.collections.new(label)
        scene.collection.children.link(collection)
        groups[label] = collection
    for n, path in enumerate(paths):
        id = path.stem
        bpy.ops.import_scene.gltf(filepath=str(path))
        obj = bpy.context.selected_objects[0]
        assert obj.name == id and obj.type == "MESH", obj.name
        bounds = fish_surface(id, obj)
        fish_shape_keys(id, obj, bounds)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.ops.export_scene.gltf(
            filepath=str(FISH_CLIENT / "public/world/fish/models" / path.name), export_format="GLB", use_selection=True,
            use_active_scene=True, export_vertex_color="MATERIAL", export_morph=True, export_morph_normal=False, export_animations=False,
        )
        label = ("Rays and flyers" if id in FISH_FLAT else "Eels and long fish" if id in FISH_EELS
                 else "Crawlers and hoverers" if id in FISH_STILL else "Open-water swimmers" if id in FISH_ROAM
                 else "Reef and coastal")
        for old in list(obj.users_collection):
            old.objects.unlink(obj)
        groups[label].objects.link(obj)
        obj.location = Vector(((n % 8 - 3.5) * 2.6, (n // 8 - 2) * 2.3, 0))
        obj.scale *= 1.83 / max(bounds[2:])
        obj.rotation_euler.x = 0.20 if id in FISH_FLAT else 0
    bpy.data.libraries.write(str(FISH_CLIENT / "art/piano-world/fish-collection.blend"), {scene}, compress=True)
    print("Finished 40 fish GLBs and the isolated editable Blender collection.")
    return scene


if __name__ == "__main__":
    fish_review_scene = fish_collection_scene()
