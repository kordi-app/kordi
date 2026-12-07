# Piano tabby

`piano-tabby.blend` is the editable Blender 4.5 source. The main coat is
one skinned volume fused in Blender, with painted tabby markings, separate
eyes/lids/whiskers, and a 27-joint rig. The exported animations are
`Idle`, `Walk`, `Sit`, and `Pet`.

`public/world/models/piano-tabby.glb` is the runtime export for the game and
the standalone inspector. Keep the origin at ground level, front towards
Blender -Y (glTF +Z), and the root of all animation clips in place. The game
owns navigation, movement across keys, petting, and the secret route. It
advances the walk cycle by distance over a 0.54-unit stride.

To rebuild the initial sculpt and rig from the checked-in Python authoring
script, run `blender -b -t 2 --python scripts/model-piano-cat.py` from the
client root. The script regenerates both files, so export the GLB directly
from Blender if you want to keep hand edits to the source scene.

## Neon street

`neon-street.blend` is the editable Blender 4.5 source for the DJ booth,
CRT arcade cabinet, noodle stall, record kiosk, and harbor locker. In the
source the props are spread out along X so they can be inspected together.
The game positions the named roots at the existing street stops and keeps
their collision and interaction data independent of the imported meshes.

Run `blender -b -t 2 --python-exit-code 1 --python scripts/model-neon-street.py`
from the client root to regenerate the source and its runtime GLB.

## Grand Hall trees

`hall-trees.blend` contains rooted oak and pine sculpts. Bark and canopy are
separate meshes with baked vertex shading, so the world can vary the tree and
blossom colors per instance and still apply its wind animation. The world uses
folded individual oak leaves and tapered pine sprays near the camera, with
lighter versions of the same crowns farther out and in minimal graphics mode.

Rebuild the editable scene and `public/world/models/hall-trees.glb` with
`blender -b -t 4 --python scripts/model-piano-trees.py`. Pass an absolute PNG
path via `KORDI_TREE_PREVIEW` to also render a model sheet.
