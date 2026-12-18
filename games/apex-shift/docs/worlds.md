# Racing worlds

The course selector and the race use the same scenery. The chequered strip under the Apex Shift gantry marks the timing line. Arrow boards stand on the outside of tighter corners and point in the direction of travel. Alternating kerbs and reflectors make the road edges visible at speed.

## Landmarks

| Setting | Sights along the route |
| --- | --- |
| City | Look for the harbour tower on Solstice Bay, cyan skywalks on Neon Switch, stepped rooftops in Jade District and a corridor of illuminated bridges on Violet Mile. |
| Forest | Mosslight Run winds through green conifers. Amber Canopy has broad autumn crowns. Frostpine has white treetops and snowy peaks. Shadow Vale has luminous roadside markers. |
| Space | Lunar Halo passes through blue rings, Helix Gate pairs opposing tilted rings, Ember Orbit has volcanic debris and Event Horizon has a sequence of octagonal gates. |
| Desert | Copper Mesa cuts past layered sandstone. Saffron Dunes crosses a field of pyramids. Look for balancing rocks in Mirage Basin and stone arches in Scorpion Pass. |
| Coast | Pelican Cove crosses a suspension bridge. Stormglass passes offshore turbines. Coral Keys runs between palms and turquoise islands. Sunbreak Cliffs follows a high shoreline at dawn. |

See the [circuit guide](circuits.md) for distances, grades, difficulty and driving advice.

## How a world is drawn

[world.js](../play/src/world.js) adds two functions to the shared Racer object.

- `themeFor(track)` supplies hex colours for the sky, horizon, fog, sun, directional light, ambient light and racing accents. Its `night` flag switches on stars and brighter edge markings.
- `buildWorld(track)` returns one static [Mesh](../play/src/engine.js). Build it once when the selected circuit changes. The route ID seeds a local random generator, so a rematch restores the same buildings, trees and rocks without affecting the simulation.

The centreline is sampled at intervals of at most 3.5 metres. Neighbouring road sections share the exact same end points, including at the lap seam. The kerbs, lane dashes and barrier faces use adjoining strips. Grid marks and the finish line sit slightly above the flat starting straight. The gantry lettering is built from quads.

Forest and desert terrain use a triangular height grid. Hills rise away from the closest road segment. Barycentric interpolation places trees and rock bases on the same triangles. Towers, trees, large rocks and islands use route clearance checks to protect nearby bends. Water sits five metres below the route's minimum elevation. The city skyline and all roadside objects are static. The race simulation handles collisions against other cars and the road edges.

[The renderer](../play/src/renderer.js) shades the surfaces. Material 3 is luminous, 6 adds asphalt grain, 7 shades water and 8 adds facade windows. The sky, stars and planetary disc are drawn by the sky shader. No textures or model downloads are needed.

## Adding scenery

1. Keep track IDs stable. Match each route to a palette in `world.js`. The current groups of five use `Math.floor(id / 5)` to choose one of four biome variants. Supply a corresponding variant or reuse an existing one when extending the catalogue.
2. Use local road frames for roadside objects. In `at(frame, lateral, up, forward)`, positive lateral points right and positive forward follows the route. Leave the full road width clear and allow room for the chase camera.
3. Reuse the seeded generator. Check nearby hairpins with `clear(x, z, radius)` when placing large objects.
4. Run `node --test games/apex-shift/tests/world.test.js`. The tests check palette coverage, repeatability, triangle counts, vertex data, material usage and clearance up to four metres above the driving surface. The 145,000-triangle budget covers the static world alone.
5. Inspect the grid, approaches to corners and the rear of the starting gantry in a browser. A vertex clearance test cannot detect every possible triangle intersection or judge sight lines.
