# Working on Playdeck

- Use a descriptive feature branch for each subsystem or change. Integrate after testing.
- Run the catalog with `npm start` on Node 20 or newer. Keep startup dependency-free and use local assets.
- Put each game under `games/<slug>/` and follow [the game guide](docs/adding-a-game.md). Keep game logic out of the shared server and catalog.
- Add service tests under `tests/` and game tests under each game’s `tests/`. Run `npm test` and verify browser changes at narrow and desktop widths.
- Update the README and relevant guides when startup, controls or contracts change. Only contribute original or suitably licensed assets.

## Apex Shift

- Keep the game usable directly from index.html. Use classic scripts in IIFEs and export through globalThis.Racer. Do not require a network connection, bundler or installed packages for play.
- Use metres, seconds, radians, Y up, local forward −Z, local right +X. A positive heading turns right. Track distance wraps, race progress does not.
- Keep game logic deterministic at 120 Hz and separate from the DOM and GPU. Add Node tests under tests/ for new logic. Run npm test with Node 20 or newer.
- For UI or rendering changes, check the garage, circuit and grid selection, countdown, driving, pausing and race results. Check a narrow viewport and a desktop viewport.
- Update the relevant docs/ guide and README when controls, startup or public contracts change. Only contribute original or suitably licensed assets.
