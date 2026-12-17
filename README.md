# Formidable Arcade

[Play Formidable Arcade](https://formidable-oss.github.io/formidable-arcade/) · [Download the offline edition](https://github.com/formidable-oss/formidable-arcade/releases/latest) · [Play the launch challenge](https://formidable-oss.github.io/formidable-arcade/#double=HACK27)

Two original games from the world of [Formidable Builders](https://formidable.builders/). Finish both daily runs to unlock one scorecard with your city, flight, and a challenge a friend can play back.

![A gold courier flying over Bucharest and a floating island of AI workshops](press/arcade.png)

[25-second vertical trailer](press/formidable-arcade-vertical.mp4) · [Launch kit](press/LAUNCH.md) · [Playtest notes](docs/PLAYTEST.md) · [Build guide](docs/SOURCE.md)

## Play

**Open `release/Formidable-Arcade.html` in a current desktop browser.** It contains the two games, artwork, fonts and music. No installation, accounts, API requests or internet connection are required to play. For phones and in-app browsers, use the static web build. Some file-preview apps disable JavaScript.

Choose **1** or **2**, use the arrow keys and Enter, or tap a cover. Select **‹ Arcade** on either title screen to return. The offline edition also accepts Alt + Esc.

**Play the launch challenge** from **Daily double → Play Formidable Hack ’27**. You can also enter **HACK27** under **Enter a challenge**. The first day of the Bucharest hackathon supplies the shared route and island. Chase the 208,650-point Easy ghost and try to match the perfect city in the [launch GIF](press/daily-double.gif). A hosted arcade can link directly to this pair with `#double=HACK27`.

| Game | First objective | Try this next |
| --- | --- | --- |
| [Ship at Dawn](https://github.com/formidable-oss/formidable-ship-at-dawn) | Collect tokens and build four levels in 96 seconds on Normal. | Try Hard with one roadblock per leg or race the [264,950-point Nightmare ghost](https://github.com/formidable-oss/formidable-ship-at-dawn/blob/main/press/nightmare.mp4). |
| [Inference Island](https://github.com/formidable-oss/formidable-inference-island) | Build three different workshops in a triangle. Reach 18 apps in 18 moves. | Open Challenge and beat the Overnight Swarm. Its replay shows the scoring moves. |

Choose **Easy**, **Normal**, **Hard** or **Nightmare** beside Start flight. Each mode keeps a separate personal best. Easy preserves the original 2D game. Hard requires five deliveries and Nightmare requires all six. Follow the blue arc around each red gate or use Dash when the white brackets appear.

## Daily double

Both games draw from the same UTC date. Each game keeps its own score. Finish one to light its star, then finish the other before midnight UTC. You can try as often as you want. Return to the selector and choose **Share daily double**.

- If you finish flights at several difficulties on the same day, pick the one to share. A rival’s invitation automatically selects its own difficulty. Only matching flights are compared.
- **Save PNG** keeps a 1200 × 630 scorecard showing your actual city.
- **Save GIF** makes an [eight-second highlight](press/daily-double.gif) in the browser. The rider follows your recorded controls while all 18 of your buildings land in order. The animation holds your biggest scoring move. Leave the dialog open until the download starts.
- **Copy link** or **Copy code** puts a playable challenge on your clipboard to send to a friend. A personal PNG or GIF shows your results without embedding the input tapes.
- **Share…** opens the share sheet on supported devices. Choose an app or cancel and use Copy. Offline sharing sends just the challenge code, keeping local file paths private.

![Two scores on a Daily Double card, with all 18 buildings arranged from the recorded moves](press/daily-double.png)

A hosted challenge link includes a ghost flight and the full island. Offline players exchange the same data as a code under **Daily double → Enter a challenge**. A challenge remains playable after that day ends. It does not contain a player name, account, model usage or a trusted score. Both games recompute the results and show separate winning margins. Splitting the two games is a draw.

Best runs and settings live in the browser. File paths and private browsing can affect persistence. Use the same browser and origin for both games. An isolated file opened at a different path may have separate saves.

## Deliverables

| File in `release/` | Purpose |
| --- | --- |
| `Formidable-Arcade.html` | Single offline edition. Open as a file. |
| `Formidable-Arcade-web.zip` | Static site with a selector and two independent game directories. Extract into a directory served over HTTPS. |
| `Formidable-Arcade-press.zip` | Arcade teaser, three game trailers, screenshots, example scorecards, launch copy and video descriptions. |
| `Formidable-Arcade-source.zip` | Rebuildable sibling projects with original artwork, locked dependencies, tests, capture tools and press masters. |
| `SHA256SUMS` | Integrity checks for all four releases. |

The games have their own Git repositories and ship independently. The selector is a third, small distribution project. Follow [the source guide](docs/SOURCE.md) to build any edition. For a real domain, set `PUBLIC_ARCADE_URL` before the final build so link previews point to absolute image URLs. No public host is hard-coded.

## Direction

The challenge in tokenburnmarket is to read a community’s habits. Here, everyone gets identical inputs and the stories come from how differently people use them. One player swerves into an upgrade. Another leaves a hole for six turns to finish six triangles at once. The shared ritual is sending a replay worth trying to beat.

The identity follows Formidable’s gold column, red spark, deep blue skies, terminal detail and Geist Pixel lettering. The model drops and posts are game fiction. The scripts use the two original soundtracks and real game renders. See [the video notes](docs/TEASER.md) and each game's art and credits pages for production details.
