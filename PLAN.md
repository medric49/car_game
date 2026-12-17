# Apex Shift development plan

Build an offline arcade racing game that opens directly in a desktop browser. Keep rendering, input, simulation, sound and authored content independent so they can be tested and changed separately.

## Delivery sequence

1. **Foundation** — define contracts and workflow, establish the test command.
2. **Parallel content and systems** — implement a WebGL 2 renderer, eight car meshes, 20 closed circuits, five families of scenery, race simulation with rival drivers, and the soundtrack on separate feature branches.
3. **Garage and event setup** — select a vehicle and circuit, set the field size and lap count, and preview the course before starting.
4. **Race presentation** — integrate controls, chase camera, HUD, audio, timing, pause, restart and results.
5. **Verification and handoff** — exercise all courses and vehicles, run the tests, check startup and a race in a browser, and document controls, limitations, and extension points. Integrate the tested revision into the original GitHub repository.

## Acceptance criteria

- Start from a usable garage, with eight distinct vehicle silhouettes and five measured performance dimensions.
- Drive closed loops in three dimensions, with curbs, barriers, collisions and elevation. Cover cities, forests, space, deserts and coasts with four circuits each.
- Offer solo time trials and races against 1–11 AI drivers with overtaking and finish order.
- Include original music, engine sounds, independent volume controls, recovery and repeat play.
- Require no sign-in, remote assets or build step. Keep tests runnable with Node alone.
