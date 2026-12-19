# Playdeck

[Play online](https://medric49.github.io/car_game/) · [Apex Shift](https://medric49.github.io/car_game/games/apex-shift/play/) · [Floodlight 27](https://medric49.github.io/car_game/games/floodlight-27/play/)

Playdeck is a self-hosted catalog for original browser games. Browse the games, search by title or genre, save favorites in your browser and open a game's page to watch footage, view screenshots or play.

| Game | Play |
| --- | --- |
| [Apex Shift](games/apex-shift/README.md) | Race AI drivers or chase a personal best across 20 circuits. |
| [Floodlight 27](games/floodlight-27/README.md) | Compare player skills in **Squad**, then play an 11-a-side friendly with clubs or national teams against five levels of AI. |

## Start the service

Use Node.js 20 or newer. From the repository root run

```sh
npm start
```

Open **[http://127.0.0.1:3000/](http://127.0.0.1:3000/)**. Select a game card and press **Start**. The game opens in the same tab. Use the back arrow in its setup screen to return to its page. Press Ctrl+C in the terminal to stop the service.

The server uses only built-in Node modules. There is no install step, build, database, account or external asset request. If npm is unavailable, `node server/index.js` starts the same service. Use `PORT=4000 npm start` for a different port on macOS or Linux. The default host is loopback. Override `HOST` only when you intend to make the service accessible on another interface.

Favorites, catalog layout, lap records, key bindings and team tactics use local storage in the current browser. Clearing site data removes those preferences. The hosted site and localhost have separate storage. No account, database or synchronization service is needed. Both games require WebGL 2 and can also run directly from their own `play/index.html` files.

## Project layout

| Location | Responsibility |
| --- | --- |
| [server](server/) | Game discovery, page rendering and HTTP delivery, including video seeking |
| [public](public/) | Shared catalog styles, icons and browser interactions |
| [games](games/) | One directory per game, including its listing, media, playable files, docs and tests |
| [tests](tests/) | Catalog and end-to-end checks |

Follow [Adding a game](docs/adding-a-game.md) to publish another title. Create its folder, write its manifest and restart the service. The catalog and detail pages use the same data.

## Continuous integration and deployment

The [GitHub Actions workflow](.github/workflows/test.yml) runs on every branch push and pull request. Check its progress in [Actions](https://github.com/medric49/car_game/actions/workflows/test.yml).

1. `npm run lint` checks JavaScript syntax, JSON, whitespace and merge conflict markers.
2. `npm test` runs unit and integration tests for both games, the HTTP service and the static export.
3. `npm run build` regenerates `dist/`. CI runs the Chromium suite against these exact files under `/car_game/`, including narrow and desktop layouts, trailers, a complete race and football controls.
4. Only a successful push to `main`, including a merged pull request, uploads the tested site and starts the deploy job. GitHub Pages publishes the artifact, then the job verifies the [live commit](https://medric49.github.io/car_game/revision.txt), catalog, saved games and both launch pages. A failed check prevents publication.

In [Pages settings](https://github.com/medric49/car_game/settings/pages), keep **Source** set to **GitHub Actions**. Only the deploy job receives Pages write and identity token permissions. No personal token is needed. To roll back, revert the relevant change through a pull request to `main`. The same checks run before the revert goes live.

## Local verification

Use Node 20 or newer for `npm run lint`, `npm test` and `npm run build`. The export defaults to `/car_game/`. For a host that serves the site at the domain root, run `SITE_BASE=/ npm run build`. Keep source files outside `dist/` because each build replaces it.

Run `node --test --experimental-test-coverage` for coverage of the scripts the Node tests load. To count untested JavaScript files too, use the following command from the repository root with Node 24.24 or another version that supports `--test-coverage-include-all`.

```sh
node --test --experimental-test-coverage --test-coverage-include-all \
  --test-coverage-include="games/*/play/**/*.js" --test-coverage-include="public/*.js" \
  --test-coverage-include="server/*.js" --test-coverage-include="scripts/*.js"
```

The Node suites use controlled clocks and stand-ins for browser APIs. Run the Chromium checks as well to exercise layout, native events, media playback and WebGL shaders.

With [Playwright and Chromium installed](games/apex-shift/docs/testing.md), use `npm run test:browser` for the Node server or `PLAYDECK_STATIC=1 npm run test:browser` for an existing build. Set the same `SITE_BASE` for the build and its browser test.

Read [AGENTS.md](AGENTS.md) before contributing. Use only original or suitably licensed content.
