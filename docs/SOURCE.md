# Rebuild Formidable Arcade

To build from GitHub, clone all three repositories into the same directory.

```sh
git clone https://github.com/formidable-oss/formidable-arcade.git
git clone https://github.com/formidable-oss/formidable-ship-at-dawn.git
git clone https://github.com/formidable-oss/formidable-inference-island.git
```

Keep these three directories side by side. From the extracted source package, start in the directory containing all three.

- `formidable-ship-at-dawn` contains the 2D Phaser flight game with four difficulty settings.
- `formidable-inference-island` contains the Babylon.js strategy game.
- `formidable-arcade` contains the selector, the shared challenge, tests and packaging scripts.

The source archive includes the press masters and artwork. Building the game does not require rendering the films again.

## Tools

Use Node 22.18 or newer, npm, ImageMagick 7 with WebP, `zip` and `unzip`. Browser checks use Playwright Chromium with its host libraries. The Inference Island 3D test requires WebGL 2, which can run on a software renderer. The original build used Linux and Node 24.21. Install both games’ locked dependencies before building the collection.

```sh
(cd formidable-ship-at-dawn && npm ci)
(cd formidable-inference-island && npm ci && npx playwright install chromium)
cd formidable-arcade
node release.mjs
```

The release command builds and tests both siblings in sequence. It compiles the selector using the first game's esbuild and imports each game's scoring rules. It makes the four packages, opens the supplied offline file and the contents of the actual web ZIP, and checks their contents and SHA-256 digests. A separate browser check opens both games inside a sandboxed frame. Nothing is published. Intermediate files live under `.qa/`. Each game also writes independent playable builds under its own `release/` directory. For the optional standalone flight source, press ZIPs and checksums, run `npm run kit` from `formidable-ship-at-dawn` with ffprobe installed after building.

## Hosting

For the portable version, distribute the HTML as a file. To publish on a static host, extract the **contents** of the web ZIP. Configure a directory index and keep the trailing slash on directory URLs. The root, `ship-at-dawn/` and `inference-island/` each have their own index. Preserve URL fragments and directory names. Serve the assets using standard JavaScript, WOFF2, SVG, WebP and PNG MIME types. Do not rewrite missing assets to the selector.

The default release uses relative assets. For absolute social image and canonical URLs, set `PUBLIC_ARCADE_URL` to the final HTTPS directory during the build. Supply the actual directory, with no user info, query or fragment. The script passes the matching `PUBLIC_GAME_URL` to each game. A game built independently accepts just `PUBLIC_GAME_URL`.

After publishing, check that each of the three social image URLs is reachable without a login. Open a shared challenge in a separate browser profile. Confirm the flight and city show the indicated targets. The packaging tests run locally and cannot verify public URL previews or social platform caching.

## Day-to-day changes

Run `npm run dev` from either game for that game's own development view. To repack existing releases after a selector change, run the following from the arcade directory.

```sh
node --test tests/*.test.mjs
node pack.mjs
node check.mjs --press
node scripts/check-embed.mjs
node pack.mjs --press --source
node scripts/verify.mjs
```

The first packing step uses the existing sibling release files. If either game's code or assets changed, use `node release.mjs` to rebuild those files first. The selector has no extra npm install. The source reads the two existing lockfiles’ libraries.

For Firefox and WebKit checks, install those Playwright engines and the corresponding system libraries, then run `ENGINE=firefox node check.mjs` and `ENGINE=webkit node check.mjs`. The [playtest notes](PLAYTEST.md) describe two longer runs. See the [vertical teaser guide](TEASER.md) for recording and the two games’ README files for their engine-specific tools.

The original game code, art, names, brand marks and recordings have no blanket open-source grant in this package. Third-party license notices accompany each game. Sharing playable builds and releasing the source under an open-source license are separate decisions.
