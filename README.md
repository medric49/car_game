# Playdeck

Playdeck is a self-hosted catalog for original browser games. Browse the games, search by title or genre, save favorites in your browser and open a game's page to watch footage, view screenshots or play. [Apex Shift](games/apex-shift/README.md) is the first game.

![Apex Shift cover illustration](games/apex-shift/media/cover.webp)

## Start the service

Use Node.js 20 or newer. From the repository root run

```sh
npm start
```

Open **[http://127.0.0.1:3000/](http://127.0.0.1:3000/)**. Select the **Apex Shift** card and press **Start**. The game opens in the same tab. The arrow in the garage takes you back to its page. Press Ctrl+C in the terminal to stop the service.

The server uses only built-in Node modules. There is no install step, build, database, account or external asset request. If npm is unavailable, `node server/index.js` starts the same service. Use `PORT=4000 npm start` for a different port on macOS or Linux. The default host is loopback. Override `HOST` only when you intend to make the service accessible on another interface.

Saved games, layout preferences and lap records use browser storage for the current origin. Changing the hostname, port or browser profile gives you different storage. Apex Shift requires WebGL 2. Its [standalone entry point](games/apex-shift/play/index.html) also works directly from disk.

## Project layout

| Location | Responsibility |
| --- | --- |
| [server](server/) | Game discovery, page rendering and HTTP delivery, including video seeking |
| [public](public/) | Shared catalog styles, icons and browser interactions |
| [games](games/) | One directory per game, including its listing, media, playable files, docs and tests |
| [tests](tests/) | Catalog and end-to-end checks |

Follow [Adding a game](docs/adding-a-game.md) to publish another title. Create its folder, write its manifest and restart the service. The catalog and detail pages use the same data.

## Verification

Run `npm test` to check the service and all games. GitHub Actions also runs `npm run test:browser` with Playwright and Chromium. It uses the production server on a temporary loopback port, tests the catalog at desktop and mobile widths, plays the trailer and completes a race through results and rematch. The [verification guide](games/apex-shift/docs/testing.md) includes the isolated browser test setup.

Read [AGENTS.md](AGENTS.md) before contributing. Use only original or suitably licensed content.
