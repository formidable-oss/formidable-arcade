# Formidable Arcade vertical teaser

[Watch the 25-second clip](../press/formidable-arcade-vertical.mp4) · 1080 × 1920 · 30 fps · H.264 High · stereo AAC

## Video description

A gold-helmeted courier dashes past a black hole, recruits flying agents and races above Bucharest. A four-point star closes around a gold tower and opens on a floating island. Tiny robots and colorful workshops connect in glowing triangles. Confetti celebrates a perfect 48 apps. The final screen shows both games beneath the Formidable Arcade logo.

The music shifts from synths and drums to plucked strings and flute. Both games supply their own sound effects. There is no speech.

## Recreate the clip

Place `formidable-arcade`, `formidable-ship-at-dawn` and `formidable-inference-island` side by side. Use Node 22.18 or newer, the locked dependencies in both games, Playwright Chromium with WebGL 2, and FFmpeg with libx264, AAC and ffprobe. Allow 3 GB of scratch space.

Run these commands from the arcade directory.

```sh
node scripts/teaser.mjs --proof
node scripts/teaser.mjs
```

The proof saves sampled portrait frames, a storyboard and the 48 kHz stereo mix under `.qa/teaser/proof/`. The full render captures 750 frames and verifies both streams before replacing the press MP4. Its source frames, event lists, lossless audio, storyboard and decoded contact sheet stay under `.qa/teaser/master/`.

## Capture notes

- **Ship at Dawn** runs the automated 214,525-point replay in Phaser. Each video frame advances four simulation ticks. The score rises into the sunrise fanfare as the tower fills the frame.
- **Inference Island** runs the 18-move solution in Babylon.js. In-game placement, preview and ship events drive the sound. The camera moves through the actual 3D scene, including the two six-triangle moves worth 12 apps each.
- **Formidable Arcade** uses the launcher’s wordmark, fonts, star field and both games’ key art. The final card leaves room above the brand and below the game names for mobile player controls.

The [capture script](../scripts/teaser.mjs) starts private loopback servers on ephemeral ports. [Camera and transition timing](../scripts/teaser-scenes.mjs) and [capture-only styles](../scripts/teaser.css) live here in the arcade. The sibling games and their standalone trailers stay untouched.
