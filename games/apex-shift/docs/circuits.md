# Circuit guide

Start on **Solstice Bay** for its wide lane and gradual right turns. **Lunar Halo** has the most forgiving curves for testing top speed. For braking practice, take on the narrow final right at **Shadow Vale**.

Distance is measured along the centre of the road in the horizontal plane. Relief is the height difference between the lowest and highest points. Corner distances below are approximate distances from the starting line.

| Circuit | Setting | Difficulty | Lap | Width | Relief | Driving note |
| --- | --- | --- | ---: | ---: | ---: | --- |
| Solstice Bay | City | Easy | 2.39 km | 21 m | 7 m | Keep a smooth right steering input and watch for a tighter turn near 1.93 km. |
| Mosslight Run | Forest | Easy | 2.74 km | 20 m | 18 m | Leave room to turn left at the far end of the forest. |
| Lunar Halo | Space | Easy | 2.77 km | 21 m | 15 m | Use the width of the orbital arc to carry speed. |
| Copper Mesa | Desert | Easy | 2.75 km | 19 m | 20 m | Save your hardest braking for the left at 2.30 km. |
| Pelican Cove | Coast | Easy | 2.54 km | 20 m | 17 m | Set up wide for the left at 1.24 km, then ease back right. |
| Neon Switch | City | Medium | 2.57 km | 18 m | 10 m | Slow early for the right at 1.91 km followed by a sharp left. |
| Amber Canopy | Forest | Medium | 3.27 km | 18 m | 22 m | Approach the right at 1.44 km from the left side. |
| Helix Gate | Space | Medium | 3.27 km | 19 m | 28 m | Watch for a tightening right between the two wide lobes. |
| Saffron Dunes | Desert | Medium | 3.20 km | 18 m | 26 m | Leave the left at 2.43 km ready to brake for a much tighter right. |
| Stormglass | Coast | Medium | 3.05 km | 17 m | 26 m | Give yourself room on the left before the right at 1.82 km. |
| Jade District | City | Medium | 3.16 km | 17 m | 11 m | The first two rights lead to an abrupt left at 1.16 km. |
| Frostpine | Forest | Medium | 3.70 km | 18 m | 36 m | Let the car settle between the long bends of the valley. |
| Ember Orbit | Space | Hard | 3.56 km | 17 m | 32 m | Expect sharp lefts at 1.24 km and 2.51 km. |
| Mirage Basin | Desert | Medium | 3.52 km | 18 m | 28 m | Keep some grip in reserve for the tightening left at 2.91 km. |
| Coral Keys | Coast | Hard | 3.58 km | 16 m | 19 m | Stay near the middle through the back-to-back changes of direction. |
| Violet Mile | City | Hard | 3.73 km | 16 m | 16 m | Brake for a narrow left at 3.21 km before accelerating onto the boulevard. |
| Shadow Vale | Forest | Hard | 3.59 km | 15 m | 39 m | The right at 3.26 km has the smallest radius in the game. |
| Event Horizon | Space | Hard | 3.77 km | 16 m | 41 m | Balance the car through the spiral as the sustained left turns into a right. |
| Scorpion Pass | Desert | Hard | 3.83 km | 15 m | 38 m | Brake for the hook at 2.41 km and prepare for one last right at 3.51 km. |
| Sunbreak Cliffs | Coast | Hard | 3.85 km | 16 m | 33 m | Link the sharp right at 2.96 km to the final left at 3.32 km. |

## How the road works

The game builds each circuit from hand-authored coordinates in [tracks.js](../play/src/tracks.js). The same sampled centreline drives the world mesh, the minimap and the cars. Periodic cubic B-splines join the corners with continuous curvature. A lookup table stores cumulative distances and continuous bearings at 256 intervals per segment. A binary search converts distance to a spline parameter. Elevation uses a separate spline spaced evenly over the lap.

`Racer.tracks[id].sample(s)` accepts signed progress in metres. Negative progress covers the grid behind the line. Position wraps by lap length. Heading changes by a full revolution on each lap so the camera can interpolate across the line. The grid runs along negative Z through the origin. Positive curvature means a right turn.

| Field | Meaning |
| --- | --- |
| `x, y, z` | Centreline coordinates in metres, with Y up |
| `heading` | Continuous yaw in radians. The horizontal forward vector is `[sin(heading), 0, -cos(heading)]` |
| `curvature` | Change in heading per metre in radians |
| `slope` | Vertical rise per horizontal metre |
| `track.width` | Full road width in metres |
| `track.bounds` | Approximate centreline bounds on each axis with 1 cm of padding |

## Add or tune a circuit

1. Keep existing track IDs stable. Each row in the `plans` array contains the name, biome, difficulty, full width, description, route anchors and height controls.
2. Plot route anchors as `[right, forward]` in 10 m units. The first four anchors are supplied automatically for the grid. The curve approximates the anchors, so leave space inside a bend.
3. Supply elevation controls in metres. Four leading zeros keep the start flat. Aim for grades below 7% and bend radii over 38 m, or 90 m on Easy.
4. Match the circuit ID to a lighting palette and scenery in [world.js](../play/src/world.js). Update the guide and any catalogue size checks when adding routes.
5. Run `node --test games/apex-shift/tests/tracks.test.js` from the project root, then `npm test`. The route suite checks the grid, lap continuity, derivatives, elevation, road clearance and layout variety. Inspect the minimap and drive a lap to check visibility and overtaking room.
