# Floodlight 27

Play an 11-a-side friendly against the computer. From the repository root, run `npm start`, open [Playdeck](http://127.0.0.1:3000/), choose **Floodlight 27** and select **Start**. The game needs WebGL 2 and has no package or external network dependencies.

Pick either shirt or team name to search clubs or countries. You control the home team. Use the swap button to reverse the fixture. Choose Rookie, Amateur, Professional, Elite or Legendary and a 3, 5 or 10 minute match. Select **Kick off** and tap **L** to make the first pass with the default controls. Each half represents 45 minutes plus stoppage time. Teams change ends at half-time. Draws stand.

![A free kick in Floodlight 27](media/freekick.webp)

## Player positions and ratings

Open **Squad** under either team before kick-off or **Pause → Squad** for your team during the match. Select a name to see the player's natural position, overall rating (OVR) and individual skills. Use the arrows to compare players and **Squad** to go back. During play, the name panel shows the selected player's current position.

Each 23-player squad covers all 12 positions in the [FC Ratings position and attribute guide](https://www.fcratings.com/articles/ea-sports-fc-26-attributes-explained). Floodlight generates its own fictional ratings. The same player has the same skills every match.

| Primary position | Natural positions | What to look for |
| --- | --- | --- |
| Forward | Striker (ST), right wing (RW), left wing (LW) | Acceleration on the flank, finishing and composure in the box |
| Midfielder | Center attacking midfielder (CAM), center midfielder (CM), center defensive midfielder (CDM), right midfielder (RM), left midfielder (LM) | Vision for through balls, short passing in traffic, stamina out wide |
| Defender | Center back (CB), right back (RB), left back (LB) | Awareness to track runners, strength in duels and recovery speed out wide |
| Goalkeeper | Goalkeeper (GK) | Positioning to narrow the angle, reflexes up close and handling to avoid rebounds |

Every profile has **34 skills scored from 0 to 100**. Pace, Shooting, Passing, Dribbling, Defending, Physicality and Goalkeeping show the rounded averages of their individual skills. The two Positioning scores describe attacking runs and goalkeeping respectively. OVR sets a baseline for a player's skills. Two players with the same OVR can have very different strengths.

Skills affect both teams. Acceleration matters in the first few steps, while sprint speed matters on a longer run. The Stamina rating affects how quickly a player tires and recovers between sprints. The green and blue bars show the energy left right now. A defender with good awareness anticipates runs, while standing and sliding tackles each use their own skill. Aim, distance, pressure and fatigue still matter. A skilled finisher can miss, and a well-timed tackle can still draw a foul.

## Team tactics

Select **Team tactics** before kick-off or while paused. Pick a **Build-up style** and a **Defensive style**, then select **Apply tactics**. Closing the dialog discards the draft. The pitch preview uses the current shirt numbers and illustrates each shape attacking from left to right. Your choices apply to your team, take effect when play resumes and persist in this browser when local storage is available. Both styles start on **Balanced**.

**Watch for a raised hand.** A teammate who sees a clear passing lane can signal briefly. Aim towards them and tap **L** for a ground pass with the default controls. You decide whether to play it. A defender can still close the gap. You can also send a runner, call someone short or use player lock. Those instructions take priority.

The 4-3-3 gives teammates starting positions. As you carry the ball they look for different passing angles, step away from markers and sometimes stop in open space so you can move past them. Vision helps a player anticipate where defenders will move. Positioning influences runs between defenders and the margin a runner leaves to stay onside. Reactions affect how quickly players recognize an opening. Pace and remaining energy influence who can make a burst.

| Build-up style | What to expect |
| --- | --- |
| Balanced | Look for two nearby options and a run ahead. Cut inside with a winger to open the flank for a fullback. |
| Short passing | Up to three teammates come closer and stagger their runs to form triangles. |
| Counter | For six seconds after a regain, forwards break into space and fullbacks stay deeper. A midfielder offers a shorter pass if the first route closes. |
| Fast build-up | Midfielders and fullbacks push forward early. A second player can check back if the carrier comes under pressure. |
| Slow build-up | Players hold open positions and offer return passes, letting you switch sides before going forward. |

| Defensive style | What to expect |
| --- | --- |
| Balanced | The back four shift together to cover the ball. |
| High line | Defenders step up and press earlier, leaving space for through balls behind them. |
| Deep / conservative shape | The back line narrows and the wingers drop to help protect the box. |
| Role-driven coverage | Fullbacks track wide runners, centre-backs mark central threats and a midfielder screens the defence. |

## Sprinting and physical challenges

Every player has two bars overhead. **Green** tracks stamina for the match. **Blue** tracks the current sprint reserve. Check the bottom left panel or pause and open **Squad** for percentages.

Spending blue energy also drains a little green stamina, including during speed bursts. Repeated sprints leave a player more tired even after the blue bar refills. A fresh player can sprint for about six seconds before slowing to a jog. Release R2 or stop moving to recharge the blue bar. Recovery is faster at rest. An exhausted player needs roughly a third of the blue bar before sprinting again. Half-time restores the sprint reserve and some stamina. Substitutes start fresh.

Hold **L2** (Slash on WASD, C on Arrows) to jockey. Run shoulder to shoulder with a ball carrier to jostle them, then time a standing tackle as they lose balance. Sustained contact can force a heavy touch that either player can chase. Trying to reach through the carrier from behind risks a foul. On the ball, hold the same key to shield against pressure. On touchscreens, hold **Shield** or **Jostle**. Use the **Close** camera for a better view of shoulder contact and footwork.

## Set up your keyboard

Open **Controls** before kick-off or from the pause menu. Choose a keyboard layout and a controller scheme independently. The starting layouts follow [EA's FC 27 PC keyboard guide](https://help.ea.com/en/articles/ea-sports-fc/mouse-keyboard/). Floodlight adds a separate virtual right stick, a goalkeeper lock and its own tactical shortcuts.

Select **Buttons**, **Directions** or **Shortcuts**, choose a binding and press the new key. If another button uses that key, choose **Swap keys** to trade their assignments. **Esc** cancels a change and stays reserved for pause. Press a mapped key to test it on the controller diagram. **Moves** and **Goalkeeper** show combinations using your current keys.

Each layout keeps its own custom keys. Changes save automatically in this browser when local storage is available. To restore just the active layout, select **Reset layout** and confirm with **Reset keys**.

| Virtual control | WASD (default) | Arrows | Classic action in attack / defence |
| --- | --- | --- | --- |
| Left stick (L) | W A S D | ↑ ← ↓ → | Move relative to the camera |
| Right stick (R) | ↑ ← ↓ → | I J K L | Skill move / directional player switch |
| X | L | S | Ground pass / contain |
| Triangle | O | W | Through ball / rush keeper |
| Circle | Semicolon | D | Shoot / standing tackle |
| Square | K | A | Cross or lob / slide tackle |
| L1 | I | Q | Send a runner / switch defender |
| R1 | Comma | Z | Call a teammate short / teammate pressure |
| L2 | Slash | C | Shield / jockey and jostle |
| R2 | P | E | Sprint |
| L3 | G | G | Toggle goalkeeper lock |
| R3 | Space | Space | Flick the ball up / position keeper |
| D-pad up, left, right, down | F1 F2 F3 F4 | F1 F2 F3 F4 | Adjust tactics |

**Alternate** swaps Circle and Square. With WASD, **K** shoots or tackles and **Semicolon** crosses or slides. With Arrows, **A** shoots or tackles and **D** crosses or slides. Combinations using those buttons follow the selected scheme. In the instructions below, **X** refers to the controller's cross button, mapped to **L** or **S**. The physical X key is a separate shortcut.

## Playing

The examples below use **WASD + Classic**. Hold a pass or shot to build power and release to kick. Point toward a teammate for a directed pass. On touchscreens, use the stick and labeled buttons in landscape.

- **Change pace.** Move with WASD and hold P to sprint. Hold Comma for a controlled dribble, then press P while moving to accelerate past a defender. Bursts cost stamina. Hold I to strafe or Slash to protect the ball.
- **Create space.** Tap I to send a teammate forward or tap Comma to bring one short. Use O to lead a runner, I + O to lift the pass over defenders, Comma + O for a precision through ball, I + L for a one-two or Comma + L for a driven pass.
- **Play off the ball.** Press M (V on Arrows) or L3 + R3 to toggle player lock. Flick the right stick toward a teammate, move into space and tap X to ask for a pass.
- **Finish.** Hold I, Comma, Slash or J while shooting for a chip, finesse shot, flair shot or power shot. The power modifier is F on Arrows. For a fake shot, press X while charging the shot. Period (X key on Arrows) cancels a kick.
- **Defend.** Tap I to switch or flick the right stick toward a specific defender. Hold L to contain, Slash to jockey or Period to sprint jockey. Hold Comma to bring a second defender or combine it with a tackle for a harder challenge.
- **Adjust tactics.** F1 and F4 raise and lower attacking intent. F2 toggles width and F3 toggles team press. Keys 1–5 directly select a mentality from all-out defence to all-out attack, with 3 balanced.
- **Change view.** U (R on Arrows) cycles through broadcast, wide, end line and close views. N toggles audio and Esc pauses.

### Skill moves

Keep moving with the left stick and perform tricks with the right stick. You can also hold Right Shift + arrows on WASD or Left Shift + arrows on Arrows. Directions below follow the ball carrier's facing direction when the sequence starts. For example, if the player is running to the right of the screen, forward is → and the player's right is ↓.

| Move | Right-stick gesture |
| --- | --- |
| Body feint | Tap either side or back |
| Ball roll | Hold either side for about a fifth of a second |
| Stepover | Forward, then either side |
| Heel flick | Forward then back, or back then forward |
| Rainbow | Back, forward, release, forward again |
| Elastico | Left, back, right or the reverse |
| Roulette | Back, left, forward, right or back, right, forward, left |
| Knock-on | Flick a direction while sprinting or holding Left Ctrl |
| Ball flick | Tap R3 or the equals key (backquote on Arrows) |

Roll through the sequence quickly, then release the stick before starting another. With the Arrows layout, Left Ctrl + arrows also works for a knock-on.

### Goalkeeping

Hold Triangle to rush out, or double-tap it to cover the centre. Hold Space to cover the far post and add movement or right-stick directions to steer the keeper. Release Space to return to automatic positioning.

Press G to stay in goal. Move with the left stick, hold L1 for automatic positioning and use the right stick to dive. In Classic, Square requests a catch and Circle a punch. Press G again to return to the outfield.

Press R1 for a pickup where handling is allowed. With the ball in hand, X throws, Circle or Square punts and Triangle drops the ball at your feet. Hold R1 with a throw or punt for a driven release. A keeper who has released the ball cannot pick it up again until another player touches it.

### Restarts and substitutions

The camera stays on the play as it ends. You can see the tackle connect, a loose ball roll over the line or a shot stretch the net. A short caption gives the decision and any card. When the referee allows advantage, you keep playing. After a goal, select **Continue** to return to the centre circle. You can pause and resume during the action.

Wait for the restart prompt. Aim left or right and adjust height with up or down on the left stick. Try Square for a corner and Circle for a free kick or penalty in Classic. Changing the camera preserves your aim. Releasing the button commits the taker to the approach. The camera follows the strike before returning to your normal view. When facing a penalty, flick the right stick left or right to choose the keeper's dive. You can change sides until the taker strikes the ball. On touchscreens, steer with the stick.

The team picks an available outfield specialist for corners, penalties and direct free kicks within 35 metres of goal. Crossing and curve help on corners, free kick skill and curve matter on direct strikes, and penalties and composure matter from the spot. Fatigue also affects the choice. A substitution can change the taker.

Open **Pause → Squad** during a stoppage or **Squad** at half-time. Choose **Sub out**, then **Sub in**. You can inspect a replacement's profile before confirming. The incoming player takes over the same slot in the 4-3-3 and keeps their natural position and skills. For example, a left back replacing the striker will show **Playing at ST** and still have the left back's finishing ability. International fixtures allow eight changes and other friendlies allow six. You can use up to three substitution windows plus half-time. The visiting coach can replace tired or cautioned players at second-half stoppages.

## Scope

The roster contains 48 invented clubs, 24 clubs identified by name and 64 national teams. Each has 11 starters and 12 substitutes. All player identities, ratings, kit designs and badges are original or fictional. There is no official season database, likeness data or endorsement.

The referee handles goal lines and touchlines, offside at the pass, fouls and advantage, handball, cards, goalkeeper restrictions, corners, goal kicks, throw-ins, dropped balls, direct and indirect free kicks, penalties and added time. See the [IFAB Laws of the Game](https://www.theifab.com/laws/latest/) for the real rules. Contact, intent, offside involvement and stoppage time are simulation estimates. The game does not model VAR, injuries, off-ball misconduct or all encroachment and retake scenarios. Graphics are procedural 3D. Difficulty is calibrated with scripted matches.

## Code and tests

- `play/teams.js` defines the roster and deterministic appearance, crest and kit generation.
- `play/ratings.js` defines the positions and skill groups. Each player's `primaryPosition` and `position` identify their natural role. The `ratings` object holds the group averages and `attributes` holds the skills. The match tracks `assignedPosition` and `role` separately. Profile generation uses a separate random sequence from match decisions.
- `play/match.js`, `play/ai.js`, `play/keeper.js` and `play/rules.js` run a seeded 60 Hz simulation independent of rendering. Coordinates are metres with Y up and a 105 × 68 m pitch. Home attacks positive X in the first half.
- `play/support.js` coordinates off-ball movement. It scores passing lanes and space at the receiving end, accounting for the spots other runners have chosen. A preference taken from the match seed breaks close decisions without consuming the random numbers for kicks and tackles. The design draws on the attacking movement goals in [EA's FC 26 gameplay notes](https://www.ea.com/games/ea-sports-fc/fc-26/news/pitch-notes-fc26-gameplay-deep-dive). Floodlight uses its own movement rules and weights.
- `play/transitions.js` captures the last live positions before the referee places the ball or removes a player. `play/reactions.js` animates the players and `play/aftermath.js` advances the ball and net on these copies. During this sequence the match clock, restart countdown and live ball stay fixed. The same presentation clock runs the set-piece approach before play resumes.
- `play/renderer.js` and `play/models.js` render the stadium and animated players in WebGL 2. The free-kick wall times its jump to the predicted flight across the wall. Both keepers use the same dive movement and reach on penalties.
- `play/menus.js` renders the controls editor. `play/keymap.js` maps physical keyboard codes to virtual buttons and stores custom layouts and the active scheme in `floodlight.controls.v1`. `play/input.js` resolves context, holds, combinations and camera-relative aim. `play/gestures.js` interprets right-stick sequences in the player's local frame.
- `play/ui.js`, `play/menus.js`, `play/hud.js` and `play/audio.js` handle the browser session.
- `game.json` and `media/` supply Playdeck's listing, artwork and captures. The silent trailer is a montage of rendered match sequences.

Run `node --test games/floodlight-27/tests/*.test.js` from the repository root for game-only checks. [Session tests](tests/session.test.js) run the menus, controls, HUD and match loop with a manual clock, including kick-off at four display refresh rates, goals, half-time and rematches. [Renderer tests](tests/renderer.test.js) check camera projections and draw calls. [Audio tests](tests/audio.test.js) check crowd and event scheduling without speakers.

[Roster tests](tests/ratings.test.js) check every player. [Pitch drills](tests/attribute-play.test.js) compare sprint distances across teams and use the same seeds to measure how a single skill changes shooting and tackling outcomes. The AI and goalkeeper suites check decisions and saves at equal overall ratings.

[Support tests](tests/support.test.js) cover passing angles, signals, runs, manual instructions and replay consistency. Run `node games/floodlight-27/tests/support-drill.cjs` to compare all five styles. Pass another checkout's root path as an argument to run the same drill against it. The drill samples 320 situations per style across both halves, with tackles withheld during the carry. It tries directional ground passes of 3–19 metres using normal match physics and counts clean receptions with at least 1.8 metres of space. The results measure how many passing options the carrier has in those situations.

[Transition tests](tests/transitions.test.js) follow each restart from the incident to the next delivery, including disallowed direct goals, red cards and recalled advantage. [Ball and net tests](tests/aftermath.test.js) check impacts and rebounds. [Reaction tests](tests/reactions.test.js) check tackle timing, celebrations and player poses.

See [local verification](../../README.md#local-verification) for coverage and browser commands. The shared Chromium suite runs [the football checks](tests/browser.cjs) against the Node server or the exported site.
