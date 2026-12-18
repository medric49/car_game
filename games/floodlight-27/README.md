# Floodlight 27

Play an 11-a-side friendly against the computer. From the repository root, run `npm start`, open [Playdeck](http://127.0.0.1:3000/), choose **Floodlight 27** and select **Start**. The game needs WebGL 2 and has no package or external network dependencies.

Pick either shirt or team name to search clubs or countries. You control the home team. Use the swap button to reverse the fixture. Choose Rookie, Amateur, Professional, Elite or Legendary and a 3, 5 or 10 minute match. Select **Kick off** and tap **J** to make the first pass. Each half represents 45 minutes plus stoppage time. Teams change ends at half-time. Draws stand.

![A free kick in Floodlight 27](media/freekick.webp)

## Playing

| Action | Keyboard |
| --- | --- |
| Move relative to the camera | WASD or arrows |
| Sprint | Shift |
| Short pass / long aerial pass | J / I |
| Through ball / lofted through ball | L / O |
| Shoot / chip | K / U |
| Call for a pass off the ball / trigger a run in possession | H |
| Change controlled player, including while in possession | Q |
| Stepover / ball roll / body feint | E / R / F |
| Standing tackle / slide | Space / X |
| Cycle broadcast, wide, end line and close views | C |
| Pause / mute | Esc or P / M |

Hold a pass or shot to charge power and release it to kick. Point toward a teammate for a directed pass. A through ball leads the runner. The marked player automatically attempts to collect an incoming pass. To play off the ball, switch away from the carrier with Q, run into space and use H to call for a pass. On touchscreens, use the stick and the labeled buttons in landscape orientation.

The camera moves closer for set pieces. Aim left or right and adjust height with up or down. Try I to cross a corner and K to strike a free kick or penalty. C changes the angle without moving the aim. The camera follows the strike before returning to your normal view. On an opposing penalty, hold left or right to commit the goalkeeper to a side. The computer handles normal keeper positioning and distribution.

Open **Pause → Squad** during a stoppage or **Squad** at half-time. Pick the outgoing player and then their replacement. They take the same position. International fixtures allow eight changes and other friendlies allow six. You can use up to three substitution windows plus half-time. The visiting coach can replace tired or cautioned players at second-half stoppages.

## Scope

The roster contains 48 invented clubs, 24 clubs identified by name and 64 national teams. Each has 11 starters and 12 substitutes. All player identities, ratings, kit designs and badges are original or fictional. There is no official season database, likeness data or endorsement.

The referee handles goal lines and touchlines, offside at the pass, fouls and advantage, handball, cards, goalkeeper restrictions, corners, goal kicks, throw-ins, dropped balls, direct and indirect free kicks, penalties and added time. See the [IFAB Laws of the Game](https://www.theifab.com/laws/latest/) for the real rules. Contact, intent, offside involvement and stoppage time are simulation estimates. The game does not model VAR, injuries, off-ball misconduct or all encroachment and retake scenarios. Graphics are procedural 3D. Difficulty is calibrated with scripted matches.

## Code and tests

- `play/teams.js` defines the roster and deterministic appearance, crest and kit generation.
- `play/match.js`, `play/ai.js` and `play/rules.js` run a seeded 60 Hz simulation independent of rendering. Coordinates are metres with Y up and a 105 × 68 m pitch. Home attacks positive X in the first half.
- `play/renderer.js` and `play/models.js` render the stadium and animated players in WebGL 2.
- `play/input.js` maps camera-relative controls and set-piece aim. `play/ui.js`, `play/menus.js`, `play/hud.js` and `play/audio.js` handle the browser session.
- `game.json` and `media/` supply Playdeck's listing, artwork and captures. The silent trailer is a montage of rendered match sequences.

Run `node --test games/floodlight-27/tests/*.test.js` from the repository root for game-only checks. The shared browser suite runs `tests/browser.cjs` for the selection and in-match flows.
