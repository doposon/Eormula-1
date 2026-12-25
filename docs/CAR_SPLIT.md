# Split car models (Red Bull RB22, Ferrari SF26)

`models/RB22_split.glb` and `models/SF26_split.glb` are the sources of the packed assets `assets/npc_car_glb_deflate_b64.bin` (RB22) and
`assets/ferrari_car_glb_deflate_b64.bin` (SF26). `models/car_split_manifest.json` lists every wheel centre/axis/quaternion/radius and the steering pivot.
Geometry, UVs, materials and textures are identical to the previous models (every triangle was checked one-to-one); the models were not rotated, re-centred or rescaled.

| | forward | left | up |
|---|---|---|---|
| RB22 | +X | -Z | +Y |
| SF26 | -X | +Z | +Y |

## Nodes
* **RB22**: `RB22_2026_GameReady` (body), `Front_Left`, `Front_Right`, `Rear_Left`, `Rear_Right` (unchanged), `STEERING_WHEEL` (new, 25,221 tris), `steeringwheel_axis` (empty).
* **SF26**: the 33 original mesh nodes (the ones that became empty were dropped), `Front_Left` / `Front_Right` / `Rear_Left` / `Rear_Right` (tyre + rim, 16,730 / 16,730 / 16,626 / 16,626 tris),
  `STEERING_WHEEL` (27,987 tris), `steeringwheel_axis`.

## Conventions (same as the RB22 wheel nodes)
* Wheel and steering nodes have LOCAL vertices: `world = R(node.rotation) * v + node.translation` (`transformed()` in the RB22 loader).
* Wheels: translation = axle centre, local +Z = axle axis, camber lives in the rotation. All four axes have a positive Z component in both cars.
  Rolling forward: SF26 positive angle about the axis, RB22 negative angle.
* `STEERING_WHEEL` / `steeringwheel_axis`: same translation and rotation; the origin lies on the steering axis, local +Z = axis pointing towards the driver
  (RB22 world -X, SF26 world +X). Positive angle = counter-clockwise seen by the driver (steer left). Pivot RB22 (0.3623, 0.5090, 0), SF26 (-0.3526, 0.0445, 0).
* Left in the body on purpose: brake discs/ducts/calipers, suspension and the thin steering-column rod (`generics2`). The display digits inside the wheel volume moved with the wheel.

## What had to change in the game
* `loadFerrariCar()` (`silverstone-race.mjs` and `src/game.js`) used to ignore node transforms; it now bakes them like the RB22 loader. It does NOT wire Ferrari wheel groups / steering yet.
* `assets/lab-surface.bin` (per-vertex car visibility / coating) and `assets/lab-lod.bin` (distant-car LOD indices) are baked per render batch, so the entries of these two cars were rebuilt:
  every new vertex carries the old baked bytes and every LOD triangle was reassigned to its new batch (none straddled batches). `lab-casters.bin`, the mirror colours etc. do not depend on batches.
* `tools/pack_assets.py` packs a GLB into the game's asset format (zlib), updates the size table in `silverstone-race.mjs` and bytes/sha256 in `assets/manifest.json`:
  `python3 tools/pack_assets.py --project . --rb22 models/RB22_split.glb --sf26 models/SF26_split.glb`. It refuses to write through symlinks.
  A later re-split of a car also needs the two lab files rebuilt.
* `tools/rb22_wheels_smoke.py` expects 42 RB22 batches (41 + the steering wheel).
