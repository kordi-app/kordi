"""Run from kordi-client in Blender. Record the rest-pose lip and its atlas projection."""
import bpy
import json
from pathlib import Path

# The longest point belongs to the bill, claws or cephalofoil on these meshes.
lips = {"hammerhead": (.80, -.086, 0), "swordfish": (.92, .01, 0),
        "sailfish": (.86, .012, 0), "crayfish": (.62, -.04, 0)}
measures = {}
lib = Path("src/widgets/piano-world/lib")
for name in sorted(json.loads((lib / "fishing-encounters.json").read_text())["species"]):
    path = Path("public/world/fish/models", name + ".glb")
    bpy.ops.import_scene.gltf(filepath=str(path.resolve()))
    obj, = bpy.context.selected_objects
    mesh = obj.data
    points = [(v.co.x, v.co.z, -v.co.y) for v in mesh.vertices]
    tip = max(x for x,y,z in points)
    lip = lips.get(name) or tuple((min(a)+max(a))/2 for a in zip(*(p for p in points if p[0] >= tip-.025)))
    # Match the bank and padding in bake-fish-relief.mjs.
    def project(x,y,z):
        return (x,y) if name == "seahorse" else (.97*z+.24*y,x)
    across, along = zip(*(project(*p) for p in points))
    width, length = max(across)-min(across), max(along)-min(along)
    span = min(.81, max(.25, 1.75*.81*width/length))
    reach = min(.81, max(.49, span/1.75*length/width))*1.12
    u,v = project(*lip)
    side = ((u-min(across))/width-.5)*span*.62
    if name in ("morayEel","oarfish"):
        side = 0  # straightened spine in the atlas
    forward = ((v-min(along))/length-.5)*reach
    measures[name] = [round(a,5) for a in (*lip, side, forward, reach)]
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(mesh)
(lib / "fish-measurements.json").write_text("{\n"+",\n".join(
    f'  "{name}": {row}' for name,row in measures.items())+"\n}\n")
print(len(measures), measures["hammerhead"])
