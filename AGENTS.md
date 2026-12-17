# Working on Apex Shift

- Use a descriptive feature branch for each subsystem or change. Integrate after testing.
- Keep the game usable directly from index.html. Use classic scripts in IIFEs and export through globalThis.Racer. Do not require a network connection, bundler or installed packages for play.
- Use metres, seconds, radians, Y up, local forward −Z, local right +X. A positive heading turns right. Track distance wraps, race progress does not.
- Keep game logic deterministic at 120 Hz and separate from the DOM and GPU. Add Node tests under tests/ for new logic. Run npm test with Node 20 or newer.
- For UI or rendering changes, check the garage, circuit and grid selection, countdown, driving, pausing and race results. Check a narrow viewport and a desktop viewport.
- Update the relevant docs/ guide and README when controls, startup or public contracts change. Only contribute original or suitably licensed assets.
