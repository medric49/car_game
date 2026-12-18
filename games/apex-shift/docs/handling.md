# Driving and race rules

For a first race, choose the **Vanta GT** on **Solstice Bay**. Use short steering inputs through the sweeping right turns. Brake before the late tightening bend and get back on the power as the road opens. For a calmer ride, take the **Atlas 4X**. The **Aether X** has the highest top speed and takes much more work to keep off the barriers.

## Choosing a car

Top speed is in km/h. The four other handling ratings run to 100. Higher means stronger performance in that category.

| Car | Top speed | Acceleration | Grip | Braking | Stability | Best use |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Vanta GT | 312 | 83 | 81 | 78 | 79 | Balanced pace on mixed layouts |
| Kairo RS | 276 | 94 | 86 | 80 | 88 | Quick launches and forgiving exits |
| Aether X | 368 | 90 | 57 | 66 | 40 | Long straights with early braking |
| Pico R | 258 | 98 | 99 | 96 | 71 | Short straights and repeated tight bends |
| Brutus V8 | 324 | 86 | 58 | 60 | 54 | Fast starts and wide turns |
| Vector 77 | 340 | 69 | 69 | 77 | 58 | Long sweeping sections that reward momentum |
| Atlas 4X | 238 | 57 | 92 | 87 | 99 | Staying planted through corners and contact |
| Ion LM | 352 | 75 | 84 | 94 | 51 | Fast approaches and late braking with precise steering |

**Top speed** caps straight-line velocity. **Acceleration** sets engine thrust, which tapers with speed. **Grip** limits cornering force and affects steering response. **Braking** controls how quickly the foot brake slows the car. **Stability** helps the car follow a bend, settle after steering and retain speed after barrier contact. Vehicle mass in kilograms is separate from the five ratings and determines momentum transfer on contact.

## Racing

- Choose zero opponents for solo laps or up to eleven for a staggered grid. The player starts near the middle of the pack. Races last one to five laps.
- The clock starts at the launch signal. The initial drive from the grid to the timing line counts toward elapsed time. Each completed circuit earns one lap. The first crossing from behind the grid earns none.
- Steering assistance follows gentle bends. At speed, the car drifts outward. Brake **before** a tight corner, then steer toward the inside. The foot brake takes priority over throttle. The handbrake slows the car, reduces available grip and increases rotation for a slide. Cars move forward only.
- Hitting a barrier costs speed and causes a rebound. Side contact pushes cars apart. Rear impacts transfer speed to the car ahead. The recovery action stops the player near the centre of the road while keeping the clock, lap count and progress.
- Finishers rank by crossing time. Other drivers rank by total distance. The race ends when the player finishes, even if some rivals are still driving.

## Simulation details

[sim.js](../play/src/sim.js) exposes `Racer.cars` and `Racer.Race` without a rendering dependency. Construct a race with `new Racer.Race({track, car, opponents, laps})` using objects from `Racer.tracks` and `Racer.cars`. Advance with `race.step(1 / 120, {gas, brake, handbrake, steer})`. The pedals and handbrake are booleans. Steering ranges from −1 for full left to +1 for full right. Call `race.resetPlayer()` for recovery. The caller owns the countdown, pause and accumulator.

Each driver has absolute distance `s` in metres, rightward `offset` in metres, `speed` in m/s and relative `yaw` in radians. In the road frame, lateral demand is speed squared times signed curvature. Tyres provide a limited opposing force. Any remaining demand moves the car outward. The progress calculation accounts for lateral motion and the shorter path on the inside of a turn. The collision model approximates each car with the same road-aligned footprint of 4.65 × 2.15 m. Barriers constrain the centre to 1.1 m inside each road edge.

AI drivers use the same throttle, steering, brakes, grip and contact physics as the player. At the grid each builds a speed plan from roughly five-metre samples. A backward pass carries braking limits across the lap seam. A fixed skill value sets the pace and a vehicle-class cap keeps the fastest rivals within reach of a slower car. The cap stays fixed throughout the race. Each driver periodically scores five possible lanes for traffic, line through the next corner and distance from its current target. Blocked cars can steer around a stopped vehicle under power.

`race.drivers[0]` is always `race.player`. Read `race.standings` for current order. Driver `lap` is one-based. Crossing times are interpolated within the physics step. Driver `lapTimes`, `finishTime` and `race.time` are in seconds. A null finish time means still racing. Finished drivers leave the collision simulation. `impact` and `skid` range from zero to one for camera and sound feedback.

Run `node --test games/apex-shift/tests/sim.test.js` from the project root. The suite checks grid limits, all car speeds, independent handling effects, collisions, lap timing, finishing order, recovery, deterministic driving and full-grid AI laps on every circuit.
