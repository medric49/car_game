# Playdeck review before the next Floodlight 27 changes

This review covers the 23 commits through `68fb5ed`. All 19 remote branch tips were reachable from that revision. The follow-up test branches leave both games and the service behavior unchanged.

## Floodlight 27 findings

### 1. The same free kick can score in one half and miss in the other

[Match.kick](../games/floodlight-27/play/match.js#L406) derives ordinary free-kick spin from the world Z component of the aim. Rotating the entire play 180° changes the sign of that spin. The nearby finesse and flair calculations also account for the attacking direction.

To isolate the difference, use the same two teams and take a home free kick from (22, 14) in the first half and (−22, −14) in the second. Use the default centre aim from `Controls.sample`, power 0.6 and lift 0.45. Set `m.rng = () => 0.5` to remove scatter. After the strike, update `prevBall`, run `freeBall()` and call `rules.out()` each tick to exclude player contacts.

| Half | Initial curl | Ball Z on the first tick over the line | Decision |
| --- | ---: | ---: | --- |
| First | +0.21 | +3.37 m | Goal |
| Second | −0.21 | +4.27 m | Goal kick |

Start with a regression test comparing the two flights. After rotating the second flight back, horizontal positions and velocities should match within tolerance, with the same height and decision. Repeat on both flanks before tuning power or accuracy.

### 2. Resuming during graphics loss can stop the match clock

In Chromium, start play, use the WebGL `WEBGL_lose_context` extension to lose the field context, press **Resume**, then restore it. [The loss handler](../games/floodlight-27/play/ui.js#L232) clears the renderer. [Resume](../games/floodlight-27/play/ui.js#L91) closes the dialog and calls [paint](../games/floodlight-27/play/ui.js#L57) before scheduling a frame. Drawing on the missing renderer throws. Restoration paints once and the clock stays frozen with the dialog closed. Keep the match paused until the renderer is ready and verify exactly one frame loop starts on resume.

### 3. Temporary keeper control can lose sight of the ball

[The rush and manual movement camera](../games/floodlight-27/play/renderer.js#L431) sizes its view from the distance between keeper and ball. At 390 × 844, put the keeper at (−45, −3) and the ball at midfield. The projected keeper and ball land at approximately −26 and 421 pixels horizontally. At 1280 × 720, a ball at (−22, 34) lands at about 748 pixels vertically. Test both temporary modes, both ends and both touchlines separately from keeper lock.

### 4. The HUD can suggest the wrong action

During a visiting-team pass with no current owner, [input](../games/floodlight-27/play/input.js#L14) infers possession from the target or last touch. [Touch labels](../games/floodlight-27/play/hud.js#L116) and [keyboard hints](../games/floodlight-27/play/hud.js#L157) check only the owner. A defender can see **Shield** or attacking prompts while the controls are already defensive. Share the possession decision across those displays and test the transition from release to reception.

The [camera tooltip](../games/floodlight-27/play/index.html#L63) also says **C**. The [active mapping](../games/floodlight-27/play/keymap.js#L15) starts at **U** on WASD or **R** on Arrows and can change during a match.

### 5. Substituting after a goal replaces the scorer text

Score, open **Squad** on the goal summary, make a home substitution and close the squad. [Substitution](../games/floodlight-27/play/match.js#L328) overwrites the same notice that [the summary](../games/floodlight-27/play/ui.js#L148) uses for the scorer. Capture the scoring player's name and own-goal status when the referee awards the goal. A substitute can occupy that same player slot before the next kick-off.

## Where gameplay changes belong

The [browser session](../games/floodlight-27/play/ui.js#L102) samples camera-relative input for each 60 Hz tick. [Match.step](../games/floodlight-27/play/match.js#L1011) advances timers, snapshots the ball, updates AI decisions, runs the restart or open play, then lets the referee resolve the tick. The clock that shows 90 match minutes advances separately from simulation seconds. Home attacks positive X before half-time and negative X afterward.

| Change | Start with | Check against |
| --- | --- | --- |
| A pass, shot, touch or collision | `match.js` | `outfield.test.js`, `match.test.js`, `duels.test.js` and `rules.test.js` |
| Pressing, support and difficulty | `ai.js` | `ai.test.js`, `style-ai.test.js`, `tactics.test.js` and `fitness.test.js` |
| Keeper decisions and handling | `keeper.js`, `rules.js` | `keeper.test.js` and `rules.test.js` |
| Controls and feedback | `keymap.js`, `gestures.js`, `input.js`, `hud.js` | Input suites, `session.test.js` and Chromium |
| Cameras and poses | `renderer.js`, `models.js` | Projection tests, pose tests and Chromium at narrow and desktop widths |

Keep simulation decisions independent of browser timing. Use the same seed, teams, controls and difficulty when comparing gameplay changes. Replay both halves, with and without opponents where a shot or pass needs isolation.

## Other findings

- **Apex Shift.** [AI lane scoring](../games/apex-shift/play/src/sim.js#L75) updates the reference lane while it is still scoring candidates. On the first circuit with two rivals at driver distances [100, 0, −49] m, the first rival starts at −2.35 m and selects the centre. Scoring all candidates against the original lane favors −2.65 m. Apply the winning lane after the loop.
- **Playdeck.** [Saved games](../public/store.js#L6) use an in-memory fallback when storage reads throw. With reads available and writes rejected by a quota error, clicking Save immediately returns to the old state. This was reproduced in Chromium by making only `Storage.setItem` throw. Preserve unsaved changes for that page or tell the player the save failed.

## Commit history

| Commits | Changes relevant to the current code |
| --- | --- |
| `7299113`, `f944593` | Initial repository, offline racer plan and contributor contracts |
| `2e42415`, `9cb037f`, `0a19b3b` | Web Audio music, circuits and race simulation |
| `39b7af8`, `ae06144`, `ec301d0` | WebGL renderer, track scenery and eight car models |
| `cc753ef`, `68f81bc` | Garage integration, setup, driving and results |
| `7951284`, `3a04092`, `55ecf64`, `af78ce1`, `1de661e` | Chromium and CI, rematch checks, wheel motion, layout, documentation and the unified 120 Hz race clock |
| `d917f54`, `d7f270b` | Playdeck manifests and HTTP service, Apex Shift package move and browser checks against the production server |
| `704043d` | Floodlight 27 friendlies, teams, referee, 3D rendering and five AI levels |
| `e5f0ea9` | Camera tracking through set-piece strikes and second-half substitutions by the visiting coach |
| `753b4f3`, `f6eea08` | Control profiles, gestures, keeper play, sprint reserves, physical challenges and tactics, merged in PR 1 |
| `e21dcc6`, `68fb5ed` | Shared static export, browser checks under the Pages prefix and deployment, merged in PR 2 |

## Verification

The [coverage command](../README.md#local-verification) on Node 24.24 counted all 29 JavaScript files in the games, catalog, service and scripts. At the reviewed revision it reported 75.94% line coverage. Three Apex Shift files already ran in a virtual machine under relative names, which the report missed. The new tests use absolute filenames. The change in measured coverage includes that correction.

The expanded suite passes 248 checks on Node 20, 22 and 24, up from 185. They comprise 174 Floodlight checks, 50 Apex Shift checks and 24 catalog, server and tooling checks. Node reported 100% lines, 100% functions and about 97.3% branches. A line can contain multiple outcomes, and the findings above remain open. Chromium separately checked the Node server and static export. Hardware controllers, GPU performance and perceived gameplay quality still need hands-on evaluation.
