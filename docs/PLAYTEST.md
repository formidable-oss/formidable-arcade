# Playtest and verification

## A five-minute tryout

1. Open the offline arcade. Start **Ship at Dawn** and drag the bike up and down. Try Hard for one roadblock per leg. Dash as the brackets appear or follow the blue detour. Pick an upgrade by flying high or low. After sunrise, save a scorecard.
2. Return with **‹ Arcade** and choose **Inference Island**. Use **Daily island**. Place one workshop next to the tower. Finish a triangle with a different workshop touching both. Undo and look for a higher payout.
3. At the end, choose **Replay** and jump to **Best**. Return to the selector and choose **Share daily double**. Save the PNG and GIF. Open the code in another browser profile using **Daily double → Enter a challenge**.
4. For a shorter demonstration, choose **Challenge → Watch a perfect run** on the island. Pause on **Best +12**. Use the previous and next buttons to see the move that completes six triangles.

## Release evidence

Testing used local production artifacts, the Playwright browser engines on Linux and emulated touch input. Phone sizes, hardware graphics and audio behavior can vary on physical devices.

| Check | Result |
| --- | --- |
| Rules, audio and exports | 29 Ship tests, 22 Island tests and 15 Arcade tests passed. Both games passed strict TypeScript checks. |
| Complete paired playthroughs | On the 3 April 2027 seed, the offline Hard touch run scored 72,300 and built five levels. The intercepted HTTPS Nightmare mouse run scored 228,200 and built six levels. Both completed the island at 48 apps. |
| Difficulty | Normal is the default. Keyboard and touch checks covered the Dash brackets, cooldown, early retry, mode persistence, incoming rivals, matching personal bests and a return to the original Easy ghost. |
| Exports | Both runs downloaded three 1200 × 630 PNGs and a 720 × 900 GIF. The combined challenge decoded to the same verified flight and all 18 island moves. The share sheet test double checked the two individual challenges and the pair in each run. |
| Embedded edition | The portable game was opened inside a sandboxed frame with scripting enabled and local storage blocked. Tested a flight, the HACK27 island, building and returning from each game. |
| Graphics paths | Babylon 3D using software WebGL and the illustrated fallback with WebGL disabled each completed the same 48-app puzzle, including a 12-app placement. |
| Selector | Chromium, Firefox and WebKit opened both games in the offline edition and in the extracted ZIP under a nested URL. Checked the trailer race, return navigation, a saved move, undo, a built-in rival and paired replay imports. |
| Small screens | The selector was checked from 320 × 568 to 1440 × 900, including landscape, tablet and 1200 × 630. Island replay stepping, restart and the timeline were exercised at 320 × 568, 390 × 844, 568 × 320 and 1440 × 860. |
| Calibration | Ship ran 23,424 simulated flights across four modes and 366 daily seeds. The practiced steering policy won 209 out of 366 Hard runs. Two clean paths through Nightmare are covered, one with timed dashes and one with blue detours. Island compared three automated placement strategies on 1,000 daily deals. These are repeatable simulations. |
| Media | The Easy, Nightmare, Island and Arcade films contain 1,260, 540, 1,075 and 750 H.264 frames respectively, with 48 kHz stereo AAC. The render scripts decoded the complete files. Chromium, Firefox and WebKit exported looping Daily Double GIFs with 120 frames over eight seconds. |
| Source | A fresh extraction with both locked installs built successfully with a test HTTPS address under two directory levels. All three canonical and preview paths were checked locally. |

The full runs are automated browser playthroughs using ordinary controls and a fixed date. The short selector checks seed valid saved games solely for testing the result interface. The full runs begin with empty browser storage. Scores can differ between runs because pointer timing, frame rate and screenshots affect live play. The games run locally. Replays are deterministic once recorded.

## Repeat the checks

After a release build, run these from `formidable-arcade`.

```sh
node --test tests/*.test.mjs
node check.mjs
node scripts/check-embed.mjs
ENGINE=firefox node check.mjs
ENGINE=webkit node check.mjs
node scripts/play-both.mjs --phone
node scripts/play-both.mjs --web
node scripts/play-both.mjs --phone --mode=hard --share
node scripts/play-both.mjs --web --mode=nightmare --share
node scripts/verify.mjs
```

The paired playthroughs take a full game night each. Screenshots, downloaded cards and the input code go under `.qa/play-*/`. The browser scripts run in new profiles and report unexpected requests. The verification script checks the ZIP integrity, checksums, poster dimensions, preview paths, asset references and licenses. No test posts a public result.

The `--share` variant replaces the operating system share sheet with a test double that cancels, rejects and accepts each invitation in sequence. For `--web --share`, the browser loads the extracted ZIP at an intercepted HTTPS test origin. This checks the actual nested link paths and payloads locally. It does not send anything to an app, a device or a public host.
