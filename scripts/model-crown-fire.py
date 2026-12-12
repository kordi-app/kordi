"""Run in an isolated Blender session from the client root."""
import bpy
from math import cos, sin, tau
from pathlib import Path

root = Path.cwd()
scene = bpy.data.scenes.new("Storm Temple · Hearthfire")
bpy.context.window.scene = scene
vertices, faces, colors = [], [], []


def tongue(rings):
    # Each horizontal section has its own swept centre and elliptical footprint.
    start = len(vertices)
    sides = 10
    for i, (z, x, y, width, rgb) in enumerate(rings):
        for j in range(sides):
            a = j * tau / sides + i * .085
            vertices.append((x + width * cos(a), y + width * .85 * sin(a), z))
            colors.append((*rgb, 1.0))
            if i:
                p = start + (i - 1) * sides + j
                q = start + (i - 1) * sides + (j + 1) % sides
                faces.append((p, q, q + sides, p + sides))
    faces.append(tuple(reversed(range(start, start + sides))))
    faces.append(tuple(range(len(vertices) - sides, len(vertices))))


white = (1, .96, .58)
gold = (1, .59, .046)
orange = (1, .16, .009)
red = (.92, .023, .004)
tongue([(0, 0, 0, .009, orange), (.026, .004, 0, .049, gold),
        (.068, .006, 0, .066, white), (.104, .002, 0, .060, gold),
        (.144, -.019, .004, .044, orange), (.188, -.030, .009, .028, orange),
        (.222, -.022, .006, .017, red), (.272, -.063, 0, .001, red)])
tongue([(.041, .022, 0, .021, white), (.082, .051, 0, .029, gold),
        (.12, .061, 0, .018, orange), (.164, .045, .003, .001, red)])
tongue([(.034, -.026, 0, .018, gold), (.067, -.051, 0, .024, orange),
        (.095, -.073, .004, .014, orange), (.137, -.084, .008, .001, red)])
mesh = bpy.data.meshes.new("Crown fire · three tongues")
mesh.from_pydata(vertices, [], faces)
mesh.update()
attr = mesh.color_attributes.new(name="Heat", type="FLOAT_COLOR", domain="POINT")
for v, color in zip(attr.data, colors):
    v.color = color
fire = bpy.data.objects.new("CrownFire", mesh)
scene.collection.objects.link(fire)
bpy.context.view_layer.objects.active = fire
fire.select_set(True)
mat = bpy.data.materials.new("Amber to vermilion")
mat.use_nodes = True
nodes = mat.node_tree.nodes
paint = nodes.new("ShaderNodeVertexColor")
paint.layer_name = "Heat"
bsdf = nodes.get("Principled BSDF")
mat.node_tree.links.new(paint.outputs["Color"], bsdf.inputs["Base Color"])
mat.node_tree.links.new(paint.outputs["Color"], bsdf.inputs["Emission Color"])
bsdf.inputs["Emission Strength"].default_value = .75
mesh.materials.append(mat)
bpy.ops.export_scene.gltf(filepath=str(root / "public/world/wardrobe/crown-fire.glb"),
                          use_active_scene=True, use_selection=True, export_format="GLB", export_vertex_color="ACTIVE",
                          export_animations=False, export_materials="NONE")
bpy.data.libraries.write(str(root / "art/piano-world/crown-fire.blend"), {scene}, compress=True)
print("CrownFire", len(vertices), len(faces))
