# Blockbreak

A colourful block puzzle game — tap a piece, drop it on the 8×8 board, clear full rows and columns.

- **10,000 levels** with a rising target score, plus **endless mode**
- Score per game, saved **high score**
- **Coins** after every game, spent in the **booster shop** (Bomb, Hammer, Shuffle, Undo, Hint)
- **Auto-save**: close the app and your level continues exactly where you left it
- **In-app updates**: a popup appears when a new version ships — tap *Update now* and the app updates itself, no reinstall

## Run it

It is a plain static site — no build step.

```bash
python3 -m http.server 3000
# open http://localhost:3000
```

## Install it as an app

Open the site in Chrome / Edge / Safari and choose **Add to Home screen** (or the ⬇️ Install app button in the game). It then runs fullscreen like a native app, and works offline.

## Shipping an update

1. Change the game files.
2. Bump the version in `version.json` **and** `APP_VERSION` in `game.js`, and the `CACHE` name in `sw.js`.
3. Deploy.

Players who still have the old version open see an "Update available" popup; tapping **Update now** reloads them straight into the new build.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Screens: home, game, level map, shop |
| `styles.css` | All visuals and animations |
| `game.js` | Game logic, levels, coins, shop, saves, update checks |
| `sw.js` | Service worker (offline support + updates) |
| `manifest.json` | Installable app metadata |
| `version.json` | Current published version, used for update checks |
