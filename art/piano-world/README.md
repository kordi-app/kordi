# Piano tabby

`piano-tabby.blend` is the editable Blender 4.5 source. The main coat is
one skinned volume fused in Blender, with painted tabby markings, separate
eyes/lids/whiskers, and a 29-joint rig with articulated hocks. The exported animations are
`Idle`, `Walk`, `Sit`, and `Pet`.

`public/world/models/piano-tabby.glb` is the runtime export for the game and
the standalone inspector. Keep the origin at ground level, front towards
Blender -Y (glTF +Z), and the root of all animation clips in place. The game
owns navigation, movement across keys, petting, and the secret route. It
advances the walk cycle by distance over a 0.84-unit stride. The same-side
hind paw touches down 72% of a cycle after the forepaw, in the same print.
Keep the stride in sync with `engine/cat-walk.ts`. The `Blink` shape keys
on the irises and lids are driven independently of the four clips.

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

## Hall ravine and pipe forest

`hall-falls.blend` is the editable Blender source for two grass and shrub
detail levels, dry and wet stones, the cave cliff, the waterfall and pool
surfaces, and the patinated organ pipes with their bronze mouths. The GLB
uses named meshes so the Hall can instance plants and pipes without changing
navigation or instrument triggers. The game applies animated water and foam
materials to the exported surfaces.

Rebuild the source and GLB with
`blender -b -t 4 --python-exit-code 1 --python scripts/model-hall-falls.py`.
Set `KORDI_FALLS_PREVIEW` or `KORDI_PIPES_PREVIEW` to render a model sheet.

The Hall kit also includes water-worn creek boulders and cobbles, coastal
stones, a scallop, a sea star, and washed-up wood. The small surf rocks off
the piano pier use three `Piano_Surfrock_*` profiles with sculpted bedding,
wet-foot vertex colors, and smooth normals split along selected fractures.
Use `KORDI_SHORE_PREVIEW` with the Hall script to render a study of those meshes.

`travel-stones.blend` and `travel-stones.glb` hold the carved warp monument,
its animated inlays and rune, and the openwork frame around visible portals.
Rebuild both with `blender -b -t 4 --python-exit-code 1 --python scripts/model-travel-stones.py`.
Use `KORDI_TRAVEL_PREVIEW` to render a model sheet.

## Music venues and route scenery

`music-venues.blend` contains the neon sidewalk sequencer casing and pixel
wall, cathedral columns, bells and resonator, and the lounge's instruments,
record crates, lamps and counter. The game supplies the live colors and notes,
and instances the repetitive columns and lamps. Run
`blender -b -t 4 --python-exit-code 1 --python scripts/model-music-venues.py`
to regenerate the source and the three room-specific GLBs. Set `KORDI_VENUE_PREVIEW` for a model sheet.

`world-waypoints.blend` contains the Hall milepost, three course ornaments,
the dream coral, cave geode and Music Box relief. These sit off the authored
walkable routes and introduce no new gameplay blockers. Rebuild with
`blender -b -t 4 --python-exit-code 1 --python scripts/model-world-waypoints.py`.

## Giant fishing catches

`giant-catches.blend` is the editable source of the hammerhead, manta ray,
and whale shark models shown when Kordi pulls them out of the water. The source
includes their vertex paint and two relative shape keys, `TailSweep` and
`FinFlex`. The game blends these shapes as the fish comes off the line, then
settles while Kordi supports the catch with both hands. The original forty smaller fish can
be edited in `fish-collection.blend`. Their glTF shape keys follow their fins
and body type rather than using a rigid rotation of the whole fish.

To regenerate the initial Blender scene and GLBs from the catalogue bases:

```sh
node scripts/export-fish-models.mjs --blender-bases /tmp/kordi-giant-catch-bases
blender -b --factory-startup --python-exit-code 1 --python scripts/model-giant-catches.py
```

To keep hand edits, export each selected species directly from the .blend at
its authoring origin with the vertex colors and shape keys enabled. The
scene spreads the fish apart for review, so reset the display offsets and
rotations before exporting.

## Fish collection and Kordi's wardrobe

`fish-collection.blend` contains the original forty fish outside the giant-catch
workshop, grouped by how they move. The catch sequence and live field guide
both load the selected species from `public/world/fish/models`.

`kordi-wardrobe.blend` contains the avatar, eight outfits, thirteen hats and
headpieces, and eleven accessories. It preserves the live walk/reel pivots;
cloth sleeves belong to the moving arm, not the jacket. Crown filigree
layers over the reward crowns so their glow and movement stay in the game.
Individual exports live in `public/world/wardrobe` and load only when worn.

To rebuild from the original catalogue, run from `client`:

```sh
node scripts/export-fish-models.mjs
blender -b --factory-startup --python-exit-code 1 --python scripts/model-fish-collection.py
node scripts/export-wardrobe-bases.mjs
blender -b --factory-startup --python-exit-code 1 --python scripts/model-wardrobe.py
```

The Blender files are the editable finished models. Use these commands to
redo the base sculpting pass, or export an individual item directly from the
workshop to keep hand edits. Reset the review display offsets before exporting.

## Creek and coastal expansion

Open `fish-expansion.blend` to inspect the nine additional models, including
the bell trout. Each model includes vertex colors and the TailSweep and FinFlex
shape keys. From the client root, use a fresh Blender 4.5 session to regenerate
the expansion scene, GLBs and transparent guide posters.

```sh
node scripts/export-fish-models.mjs
blender -b --factory-startup --python-exit-code 1 --python scripts/model-fish-expansion.py
```

The other guide batches use the same lighting. Run these from the client
after generating the bases and the three giant-catch GLBs. The giants pass
only renders posters from those rigged GLBs. Finish by updating the lip
positions and the relief atlas used on the water.

```sh
for batch in residents collection giants; do
  blender -b --factory-startup --python-exit-code 1 --python-expr "import runpy; runpy.run_path('scripts/model-fish-expansion.py', init_globals=dict(batch='$batch'))"
done
blender -b --factory-startup --python-exit-code 1 --python scripts/measure-fish.py
node scripts/bake-fish-relief.mjs
```
