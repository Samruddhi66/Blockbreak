# Blockbreak

A colourful block puzzle game — drag a piece from the tray onto the 8×8 board, clear full rows and columns.

- **10,000 levels** with a rising target score, plus **endless mode**
- Score only from cleared rows and columns — placing a block is worth nothing on its own — saved **high score**
- **Sound effects**: separate sounds for picking up, dropping, clearing a line, combos, clearing a level, and coins being earned or spent
- **Coins** after every game, spent in the **booster shop** (Bomb, Hammer, Shuffle, Undo, Hint)
- **Auto-save**: close the app and your level continues exactly where you left it
- **In-app updates**: a popup appears when a new version ships — in the APK the game downloads the new build and hands it to the Android installer, which installs over the old one: no uninstall, progress kept

## Android APK

Grab the latest APK from the [Releases page](https://github.com/Samruddhi66/Blockbreak/releases/latest).
On the phone: open the downloaded `.apk` → allow "install unknown apps" for your browser → install.

The APK is a thin native wrapper around the same web game: it bundles `index.html`, `styles.css`,
`game.js` and the assets inside the app, works fully offline, and keeps your progress in the app's
local storage. Because the same signing key is used every time, installing a newer APK over the old
one keeps all your levels, coins and high score.

### Updating the installed app

The APK checks `version.json` on GitHub (and every time the app comes back to the front). When a newer
version exists it shows an *Update available* popup; **Update now** downloads the new APK with
Android's DownloadManager and opens the installer. Tapping *Install* updates in place — the app is
never uninstalled, so the save file survives. Only the first install needs "install unknown apps"
allowed for Blockbreak; Android asks once.

### Rebuilding the APK

```bash
# needs JDK 17 and Android SDK platform 34 + build-tools 34.0.0
export JAVA_HOME=/path/to/jdk-17
export ANDROID_SDK_ROOT=/path/to/android-sdk
./android/build.sh          # -> android/build/Blockbreak-v<version>.apk
```

`android/build.sh` compiles the launcher (`android/java`), the resources (`android/res`), copies the
web game into the APK assets, dexes, aligns and signs the package with
`android/blockbreak.keystore.base64` (passwords are `blockbreak` — this is a hobby signing key, not
a secret worth protecting).

Pushing changes that touch the game or the Android project runs
`.github/workflows/android-release.yml`, which rebuilds the APK and attaches it to the GitHub release
for the version in `version.json`.

## Run it in a browser

It is a plain static site — no build step.

```bash
python3 -m http.server 3000
# open http://localhost:3000
```

## Install it as a PWA

Open the site in Chrome / Edge / Safari and choose **Add to Home screen** (or the ⬇️ Install app button in the game). It then runs fullscreen like a native app, and works offline.

## Shipping an update

1. Change the game files.
2. Bump the version in `version.json` **and** `APP_VERSION` in `game.js`, the `CACHE` name in `sw.js`, and `versionCode` in `android/AndroidManifest.xml`.
3. Deploy.

Players who still have the old version open see an "Update available" popup; tapping **Update now** reloads them straight into the new build (browser) or opens the Android installer (APK).

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Screens: home, game, level map, shop |
| `styles.css` | All visuals and animations |
| `game.js` | Game logic, levels, coins, shop, saves, update checks |
| `sw.js` | Service worker (offline support + updates) |
| `manifest.json` | Installable app metadata |
| `version.json` | Current published version, used for update checks |
| `android/` | Native Android wrapper that ships the game as an APK |
