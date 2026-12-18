# Adding a game

Choose a stable, lowercase folder name such as `example-game`. The folder name becomes the URL and the saved-game identifier. The service reads the catalog at startup and sorts titles alphabetically. Directories without a manifest are ignored, so a work in progress can stay outside the catalog.

## Files

Create the following inside `games/example-game/`.

| Path | Purpose |
| --- | --- |
| `game.json` | Listing and launch metadata |
| `media/` | Cover art, thumbnails, screenshots and video, referenced by filename |
| `play/index.html` | Game entry point |
| `play/` | All scripts, styles, models, sounds and other runtime assets, with relative links |
| `tests/` | Logic tests named `*.test.js` for the Node test runner |
| `README.md` and `docs/` | Controls, authoring notes, credits and game-specific contracts |

Only regular files in `play/`, `media/` and the shared `public/` folder are served. Hidden entries and symbolic links are skipped. Keep development files, private data and test fixtures out of those directories. Games run as top-level pages on the same origin. Use a unique prefix for each game's local storage and include only trusted game code.

## Manifest

Copy the [Apex Shift listing](../games/apex-shift/game.json) or start with this example and supply your own files.

```json
{
  "title": "Example Game",
  "summary": "Guide a paper boat through a maze of waterways.",
  "description": "Turn the locks to connect the canals before the tide changes.",
  "genres": ["Puzzle"],
  "players": "Single player",
  "cover": "cover.webp",
  "gallery": [
    {"type": "video", "src": "trailer.webm", "poster": "poster.webp", "label": "Gameplay trailer"},
    {"type": "image", "src": "canal.webp", "label": "A boat approaching the first lock"}
  ]
}
```

Use plain text for the copy and a descriptive label for every gallery item. Supply at least one image or video. Video entries need a poster. Gallery order determines the initial slide. Use simple filenames with letters, digits, underscores or hyphens and one extension. The server checks that every referenced file exists.

Optional fields include a second paragraph in `details`, a landscape thumbnail in `card` (defaults to `cover`), a transparent title image in `logo` (defaults to the title text) and keyboard hints in `controls`, for example `[["Move", "Arrows"], ["Pause", "Esc"]]`. Set `featured` to `true` to promote a game. The home page uses the first featured title alphabetically, falling back to the first title. Its trailer button uses the first video, when present.

A wide cover around 2.7:1 with its focal point on the right leaves room for the title. Use 16:9 thumbnails, video and screenshots. Keep all assets local.

## Routes and checks

Restart with `npm start` after adding files or changing a listing. Visit `/` and select the card. Its page is `/games/example-game/`, and **Start** navigates to `/games/example-game/play/`. A hosted game can link back with `../`. The catalog serves media under `/games/example-game/media/`. Shared files use `/assets/`.

Run `npm run lint`, `npm test` and `npm run build`. Check card and trailer behavior, the detail page, keyboard navigation and gameplay at narrow and desktop widths. Include a new browser smoke test when a game has a different launch flow.

The static build discovers the same manifests and places the catalog under `/car_game/` on GitHub Pages. Use relative paths inside the game so that links work under this prefix and on localhost. The pipeline tests the exported site on every branch and publishes it after checks pass on `main`. No workflow change is needed to add a game.
