# Apex Shift

Drive eight original cars on 20 closed circuits, from a sunset harbour to an orbital station. Run a solo time trial or race up to 11 computer-controlled drivers. The game uses JavaScript, WebGL 2 and Web Audio. The models, tracks and six songs are generated locally.

![Starting grid on Solstice Bay, rendered with the game engine before the HUD is drawn](docs/solstice-bay.jpg)

## Start playing

1. Download the repository as a ZIP and extract it, or clone it with the commands below.
2. Open **[index.html](index.html)** from the extracted folder in a current desktop browser with WebGL 2 enabled. Keep the `src` folder and `style.css` beside the HTML file. The game needs no installation, build or network connection.
3. In **Garage**, click a car or use the arrow keys. Drag across the car to inspect it. Pick **Continue**.
4. In **Circuit**, choose a course and review its map, distance and difficulty. Pick **Continue**.
5. In **Grid**, choose **0–11 AI opponents** and **1–5 laps**. Select **Start race** and hold **W** or **↑** for the green light.

On macOS, the following commands clone and launch the game.

```sh
git clone https://github.com/medric49/car_game.git
cd car_game
open index.html
```

If a browser restricts local files, serve the folder using Python 3 and open [the local game](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

**First race** — Try the Vanta GT on Solstice Bay with five rivals. Accelerate through the first gentle right, then brake before the tighter bends. Watch the arrow boards and the corner prompt. Steering assistance follows the road at low speed. At high speed, excess cornering force pushes the car toward the outside barrier.

## Controls

| Action | Keyboard |
| --- | --- |
| Browse cars and circuits | ← / → for one, ↑ / ↓ for five |
| Select a grid setting and change its value | ↑ / ↓ then ← / → |
| Confirm or go back | Enter or Esc |
| Accelerate and brake | W / S or ↑ / ↓ |
| Steer | A / D or ← / → |
| Handbrake and slide | Space |
| Toggle close chase, far chase and nose cameras | C |
| Recover near the centre of the track | R |
| Pause or resume | Esc or P |
| Mute or restore audio | M |

Use the sliders icon to change the song or set music and effects levels separately. Sound starts after the first key press or click. During a race, open **Pause → Settings & controls**. Losing window focus pauses play. Restart or return to the garage from the pause menu.

Touch devices show steering, brake and gas buttons. A standard-mapped controller can steer with the left stick, accelerate with the right trigger or bottom face button, brake with the left trigger, slide with the right face button and pause with Start. The menus support a pointer and keyboard.

## Cars and handling

The five performance dimensions affect the simulation. **Top speed** sets the velocity ceiling. **Acceleration** governs launch and pickup. **Grip** limits cornering force. **Braking** determines how rapidly speed falls under the foot brake. **Stability** controls how quickly the car settles and how much speed it retains after a wall strike. The last four are ratings out of 100. Mass separately affects impacts.

| Car | Top speed (km/h) | Acceleration | Grip | Braking | Stability |
| --- | ---: | ---: | ---: | ---: | ---: |
| Vanta GT | 312 | 83 | 81 | 78 | 79 |
| Kairo RS | 276 | 94 | 86 | 80 | 88 |
| Aether X | 368 | 90 | 57 | 66 | 40 |
| Pico R | 258 | 98 | 99 | 96 | 71 |
| Brutus V8 | 324 | 86 | 58 | 60 | 54 |
| Vector 77 | 340 | 69 | 69 | 77 | 58 |
| Atlas 4X | 238 | 57 | 92 | 87 | 99 |
| Ion LM | 352 | 75 | 84 | 94 | 51 |

The Aether X is fastest on the straight and demands early braking. The 2,210 kg Atlas 4X is forgiving in traffic. The Pico R gets away quickly and carries speed through successive corners.

## Circuits and music

| World | Four circuits | Race theme |
| --- | --- | --- |
| City | Solstice Bay, Neon Switch, Jade District, Violet Mile | Voltage Run |
| Forest | Mosslight Run, Amber Canopy, Frostpine, Shadow Vale | Canopy Echo |
| Space | Lunar Halo, Helix Gate, Ember Orbit, Event Horizon | Zero Periapsis |
| Desert | Copper Mesa, Saffron Dunes, Mirage Basin, Scorpion Pass | Dust Signal |
| Coast | Pelican Cove, Stormglass, Coral Keys, Sunbreak Cliffs | Tidal Light |

*After Hours* plays in the garage. Each world has four distinct routes with independent elevation profiles and scenery. The [circuit guide](docs/circuits.md) lists lap lengths and corner-specific advice.

## Race rules and records

The three-second countdown and the race share a 120 Hz clock. Hold the accelerator during the countdown to launch at GO, when race timing starts. Crossing the starting line from the grid does not complete a lap. The first lap includes the launch. A wall hit or collision costs speed. Recovery stops the vehicle and preserves its progress and elapsed time. The orange dot on the mini-map is your car.

The race ends at your finish. Rivals already across the line show times, and the remaining rivals show their current laps in distance order. **Race again** repeats the same event. **Car record** is your fastest lap with this car on this circuit. It is saved in local browser storage when allowed. Changing browser, profile or launch location can give you a separate record history.

This is a single-player arcade game. Cars travel forward within the course boundaries. The handling model includes steering assistance and tyre limits. There is no reverse gear, persistent vehicle damage or online multiplayer.

## Development and testing

Node.js 20 or newer runs the automated tests. There are no npm dependencies for normal play or the Node suite.

```sh
npm test
```

GitHub Actions runs the Node suite and a separate Chromium test on pushes and pull requests. See [verification](docs/testing.md) to reproduce the checks. The [development plan](PLAN.md) and [contributor guide](AGENTS.md) describe the branch workflow.

| Guide | Content |
| --- | --- |
| [Architecture](docs/architecture.md) | Rendering, frame timing, input, screen flow and integration |
| [Handling](docs/handling.md) | Car tuning, controls, AI, collisions and timing |
| [Vehicles](docs/vehicles.md) | Geometry, materials and model changes |
| [Circuits](docs/circuits.md) | All 20 routes, measurements and spline authoring |
| [Worlds](docs/worlds.md) | Road construction, landmarks, palettes and scenery budgets |
| [Music](docs/music.md) | Songs, instruments, effects, scheduling and mixing |
| [Tests](docs/testing.md) | Test commands, coverage, diagnostics and manual checks |

### Troubleshooting

- **Blank scene or a WebGL warning** — Use a current browser with hardware acceleration enabled. Reload after a graphics context loss. Check that the complete repository was extracted.
- **Low frame rate** — Reduce the browser window size and the number of opponents. Close other GPU-heavy applications.
- **Silent game** — Click the page, check the speaker icon, music and effect sliders, and the browser's tab mute setting.
- **No saved record** — Allow site storage and use the same launch location each time. A local HTTP server gives the browser a stable origin.
