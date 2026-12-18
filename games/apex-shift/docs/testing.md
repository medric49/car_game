# Verification

## Node suite

From the repository root with Node 20 or newer, run `npm test`. There are no runtime packages to install. Run one suite with, for example, `node --test games/apex-shift/tests/sim.test.js`.

| File | Checks |
| --- | --- |
| [engine.test.js](../tests/engine.test.js) | Vertex buffer growth, colour encoding, camera and model axes |
| [tracks.test.js](../tests/tracks.test.js) | Twenty distinct plans, derivatives, seam continuity, start straights and route clearance |
| [world.test.js](../tests/world.test.js) | Determinism, world budgets, palette coverage, valid faces and absence of obstacles in the driving lane |
| [vehicles.test.js](../tests/vehicles.test.js) | Geometry, silhouettes, tyre contact, lamps, rotating wheel ranges and fixed calipers |
| [sim.test.js](../tests/sim.test.js) | Performance, handling, collision resolution, recovery, progress, AI, timing, wheel travel, braking and solo laps with all 160 car and circuit combinations |
| [audio.test.js](../tests/audio.test.js) | All six arrangements with simulated Web Audio time, effects and volume changes |
| [game.test.js](../tests/game.test.js) | Screen and race handlers with a controlled frame clock, launches at seven frame rates, keyboard, touch and gamepad input, audio settings, pause, restart, full race, solo trial, records, graphics loss and replay |
| [renderer.test.js](../tests/renderer.test.js) | WebGL calls for the garage, previews and race cameras, wheel animation, reflections, resource cleanup and graphics startup errors |

The full-grid simulation test runs all 11 AI drivers on every course against a stationary player. The session suite uses a minimal in-memory document and renderer. These tests are deterministic and do not need a graphics card.

## Chromium integration

[The workflow](../../../.github/workflows/test.yml) runs both the Node suite and [browser.cjs](../../../tests/browser.cjs) on GitHub Actions. The browser check uses the real game and a temporary loopback server. It checks WebGL startup, a car change, song selection, a space circuit, a narrow viewport, grid options, movement, camera input, recovery and pause. After restarting, it drives one full lap, compares the finish time with the HUD and standings, checks the results at two viewport sizes and starts a rematch before returning to the garage. It reports page exceptions as failures and closes the server and browser when done.

To run the same browser check on a supported macOS or Linux development machine with npm and network access for the initial tool installation, use a temporary folder outside the repository.

```sh
test_tools="$(mktemp -d)"
npm install --prefix "$test_tools" --no-audit --no-fund playwright@1.56.1
"$test_tools/node_modules/.bin/playwright" install chromium --only-shell
NODE_PATH="$test_tools/node_modules" node tests/browser.cjs
```

The Chromium test uses a software WebGL backend. Its running time depends on the CPU. It is a functional check, not a frame-rate benchmark.

## Manual checks for releases

1. Open the extracted game with networking disabled. Rotate each vehicle and confirm the selected thumbnail, colour and ratings match.
2. Inspect one circuit per world. Compare the map to the driving route. Look for gaps at crests, colour artifacts, scenery in the road and camera clipping.
3. Start a race with 11 rivals. Brake into a turn, slide, touch a barrier and recover. Verify that timing continues through recovery.
4. Change cameras, pause, switch windows and return. Resume without a clock jump. Check keyboard, touch and controller input on available hardware.
5. Listen to the garage and race songs. Mute each bus independently. Listen for changing engine pitch, countdown tones, impacts, skids and the finish cue.
6. Finish, inspect the results, repeat the event, then change the circuit and try a solo lap. Reopen the same location to check the car record if storage is enabled.
7. Resize between desktop, short landscape and portrait views. Check that the selected card, confirmation button and HUD stay legible.

A successful automated run does not verify perceived handling, audio quality, physical controllers or the performance of a particular device.
