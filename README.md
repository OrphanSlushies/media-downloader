# Media Downloader

Browser extension that shows every image, thumbnail, logo, video and font on a page and downloads them in original quality.

![Media Downloader in dark mode](screenshots/dark.png)

| Light | Update ready |
| --- | --- |
| ![Light mode](screenshots/light.png) | ![Install update bar](screenshots/update-bar.png) |

- `src/` is the Firefox build. This is the one that auto-updates.
- `chrome/` is the Chrome build (loaded unpacked; Chrome can't auto-update it from here).
- `releases/` holds each packaged Firefox version as `.xpi`.
- `updates.json` is the Firefox update manifest. The add-on's `update_url` points here, so Firefox installs new versions on its own.

## Releasing a new version
1. Bump `version` in `src/manifest.json` and add an entry at the top of `src/changelog.js`.
2. Zip the contents of `src/` (not the folder) to `releases/media-downloader-<version>.xpi`.
3. Add an entry to `updates.json` with the version, its raw GitHub link and `sha256:` hash.
4. Push to `main`.
