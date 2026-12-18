# Architecture

## Runtime and screens

Apex Shift is a static game. [index.html](../play/index.html) loads classic scripts in dependency order so the browser can play directly from a folder. Each script keeps private definitions in a function scope and exposes its small public API on `globalThis.Racer`. The same scripts can be loaded by Node tests.

| File | Responsibility |
| --- | --- |
| [engine.js](../play/src/engine.js) | Triangle buffers, primitives, camera axes and car transforms |
| [tracks.js](../play/src/tracks.js) | Closed splines, distance lookup and elevation |
| [sim.js](../play/src/sim.js) | Vehicle ratings, driver state, AI plans, fixed-step movement, finishing order |
| [vehicles.js](../play/src/vehicles.js) | Model construction and wheel ranges |
| [world.js](../play/src/world.js) | One seeded scenery mesh and colour palette per course |
| [renderer.js](../play/src/renderer.js) | Shader programs, GPU resources, cameras and preview thumbnails |
| [audio.js](../play/src/audio.js) | Music scheduler, synthesizers, mix buses and effects |
| [menu.js](../play/src/menu.js) | Selection, stats, SVG circuit outlines, settings and control help |
| [game.js](../play/src/game.js) | Input events, game clock, UI transitions, pause, HUD and records |
| [style.css](../play/style.css) | Overlay layout, narrow-screen alternatives and touch controls |

**Setup** has three pages. Garage renders the selected vehicle against the skyline. The circuit page builds the selected course, draws its preview and changes the song to the biome theme. Grid creates a stationary preview race. Confirming starts a fresh race from the selected configuration.

**Driving** uses one 120 Hz clock for the three-second countdown and the race. The frame handler samples keyboard, pointer or gamepad input and accumulates elapsed time. The first 360 ticks run the countdown. The remaining ticks advance the cars, including any ticks left in the frame that displays GO. A pause preserves the partial tick and a restart clears it. Frame time is limited to 100 ms to avoid an extended catch-up after a stall. A consistently slow machine can therefore experience slower game time. The rendered frame uses the latest completed step. Camera shake, wheel rotation, lamp intensity, audio and HUD all read that state.

**Paused** stops progression, clears held inputs and parks the motor. A settings dialog can replace the pause menu. Closing settings returns to pause. Window blur suspends the audio clock. Resuming resets the frame timestamp to avoid advancing through the pause.

**Finished** stops progression and shows the classification as of the player's finish time. Rematch uses the same selection. Returning to the garage leaves the selected car, circuit and field settings available for editing.

## Coordinates and graphics

Use metres and seconds, positive Y up and local forward along negative Z. The XZ projection of the road heading is `[sin(heading), -cos(heading)]`. Positive lateral offsets move right. An unwrapped distance distinguishes successive laps. The circuit sampler wraps that distance for rendering, including the negative starting-grid positions.

Each mesh vertex stores ten 32-bit floats, in order XYZ position, XYZ normal, RGB colour and material number. `Mesh.tri` computes flat face normals. The fragment shader flips a normal when necessary for a double-sided surface. `Mesh.quad` splits a quad on its first-to-third diagonal. The current primitives include boxes and tapered cylinders.

The renderer draws a full-screen sky triangle, opaque world geometry, blended contact shadows and lit vehicles. Its perspective camera uses a 0.4 m near plane and a 1,250 m far plane. Fog reduces distant contrast. The garage uses a mirrored vehicle pass on a procedural rooftop. The sky and terrain materials are computed in shaders. No external textures are loaded.

| Material | Treatment |
| ---: | --- |
| 0 | Matte with ambient and directional light |
| 1 | Gloss paint with sky, rim and strip highlights |
| 2 | Tinted reflective glass |
| 3 | Unlit lamps and luminous markings |
| 4 | Tyre rubber |
| 5 | Reflective metal |
| 6 | Asphalt grain |
| 7 | Water with reflected sky and highlights |
| 8 | Building facade with procedural windows |
| 9 | Blended car shadow |

When uploading a vehicle, the renderer adds 10 to the material of vertices tagged for wheel rotation. The vertex shader removes this offset and turns the wheel about its local axle. The caliper ranges remain fixed. A brake input brightens the rear lights. Car buffers are cached by ID. Loading a different circuit deletes the previous world buffer and vertex array. The maximum framebuffer size is 2,304 × 1,500 with a device scale cap of 1.8.

The mini-map uses the same samples as the road. It scales the horizontal bounds into an SVG viewport and draws each live driver at the corresponding distance. The orange timing mark stays fixed.

## Storage and compatibility

The game writes a fastest lap in seconds under `apex-shift-best-v1-<track id>-<car id>`. It does not store account information. Storage failures leave racing usable. The soundtrack uses the browser's audio clock and starts on a gesture. A browser without Web Audio runs silently. Without WebGL 2 the startup message explains how to enable graphics support.

## Branches and extension points

| Branch | Change |
| --- | --- |
| `feature/foundation` | Plan, contributor conventions and test entry point |
| `feature/circuits` | Authoring, sampling and validating routes |
| `feature/race-simulation` | Car roster, dynamics, AI and race rules |
| `feature/renderer` | Mesh primitives and WebGL renderer |
| `feature/worlds` | Scenery, road and landmarks |
| `feature/vehicles` | Body geometry and details |
| `feature/audio` | Original music and game sound |
| `feature/garage` | Combine the assets with the setup screens |
| `feature/race-presentation` | Race loop, player controls and race screens |
| `feature/browser-tests` | GitHub Actions, browser run and full-session tests |
| `feature/vehicle-motion` | Wheel rotation, braking feedback and compact layout adjustments |
| `feature/verification` | Final checks, README and technical guides |
| `feature/consistent-race-start` | Fixed-step countdown, launch timing and full-race verification |

For a new car, add a contiguous numeric ID in the simulation roster and a design at the same index in the model generator. For a circuit, add a route plan, palette, scenery variant and biome mapping. Update tests and the relevant [guides](../README.md#development-and-testing) together. Run tests from the repository root before integration.
