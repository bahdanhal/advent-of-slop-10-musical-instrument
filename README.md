# Trumpet

A browser instrument for [Advent of AI Slop, Day 10](https://advent-of-slop.quesma.com/). Allow microphone access, press your lips lightly together, and blow so they vibrate. The 3D trumpet sways from side to side, and its valves press themselves using the detected note’s B-flat trumpet fingering. The sound follows the pitch and intensity of your buzz. Press the 3D valves, the numbered buttons, or keys 1, 2, and 3 to lower the note by two, one, or three semitones respectively. Hold multiple valves to combine their effects. Release them to return to automatic fingering. Select **Record** to capture the trumpet sound and play it back on the page.

Audio stays in your browser. Use headphones to avoid feedback.

## How it was made

- Codex, using GPT-6.2 Sol. The implementation session logged 979,723 input tokens (955,008 cached) and 10,942 output tokens at the time the original README was written. Image generation usage is excluded.
- Web Audio tracks pitch and intensity and synthesizes the trumpet sound. A low-frequency tracking filter helps recover quiet buzzes, and the detector holds the last clear pitch through brief rough patches. The share preview is a screenshot of the page.

## Sources

- Automatic fingering follows [Yamaha’s trumpet chart](https://www.yamaha.com/en/musical_instrument_guide/trumpet/play/play002.html).
- The bell, tubing, and valves are modeled in code and rendered with [Three.js](https://threejs.org/). The animation responds to microphone input and respects the system reduced-motion setting.
- The fallback image was generated with OpenAI's built-in ImageGen and saved as `public/trumpet.webp`. The app synthesizes the sound in the browser.

  > Photorealistic studio product photograph, isolated single complete classic golden brass B-flat trumpet, viewed from the side and slightly above (camera elevation about 18 degrees so the tops of all three piston valves are visible). Mouthpiece on the left, bell on the right, with a little depth so the lip of the bell is visible. Horizontal composition, all parts visible with breathing room, instrument fills the width; naturally warm amber reflections and fine patina. Genuine transparent background, clean cutout suitable for animating this trumpet in a browser. No person, no hands, no stand, no text, no marks, no floor or cast shadow.

- Based on the [Advent of AI Slop template](https://github.com/QuesmaOrg/advent-of-slop-template).

## Run locally

Run `pnpm install` and `pnpm dev`. Use `pnpm build` to type-check the project and build it for GitHub Pages.
