# Solitude Script — Gemini background prompts

Most themes (poster, editorial, highlighter, handwritten, dusk) draw their own paper, colour and
landscape, so they need no images. Two themes use your Gemini images:

| Theme | File name must start with | What it needs |
|---|---|---|
| **cinematic** | `photo-` | Dark, moody vertical photo. The quote sits over the upper half. |
| **sun** | `ink-` | Black ink-wash landscape on a plain **white** background (white turns into the cream paper). |

Send the images to Claude in chat (a zip is fine) or upload them to
`solitude-autopilot/public/backgrounds/`. Each new video takes the next file of its type.
Images (`.jpg`/`.png`/`.webp`), GIFs (`.gif`) and short clips (`.mp4`) all work.
Right now there is one: `photo-serengeti-acacia-01.jpg`, so every cinematic video uses it until more arrive.

**Rules for every image**
- **No text, no letters, no logos, no watermarks.** The quote goes on top.
- Name files by type and mood, e.g. `photo-ocean-dusk-02.jpg`, `ink-kilimanjaro-01.png`.

---

## `photo-` images (cinematic theme)

End every prompt with:

> Vertical 9:16 portrait, cinematic, low-key light, deep shadows, soft film grain. Keep the top half calm and empty (dark sky or shadow); put the subject in the lower half. No text, no letters, no logos. Photorealistic, 4K.

1. **Serengeti acacia at dusk.** A lone acacia on the Serengeti at last light, thin gold line on the horizon, dark violet sky above.
2. **Indian Ocean, blue hour.** An empty wooden dhow resting on wet sand at blue hour, calm water, faint orange horizon.
3. **Kilimanjaro before dawn.** Kilimanjaro's silhouette low in the frame before sunrise, deep indigo sky, mist in the valley.
4. **Lamu alley at night.** A narrow stone alley in Lamu at night, one warm lantern at the far end, carved wooden door in shadow.
5. **Tea at dawn.** Dark-skinned hands around a steaming cup of chai at the bottom of the frame, soft window light, dark room above.
6. **Rain on a window.** Raindrops on a dark window at night, blurred warm city lights of Dar es Salaam in the lower third.
7. **Road into fog.** An empty red-earth road disappearing into fog at night, one streetlight glowing low in the frame.
8. **Candle in the dark.** A single candle at the bottom of a black frame, thin smoke rising into darkness.

**Moving backgrounds (choose GIF or video in Gemini)**: add *"seamless loop, slow subtle motion only, camera locked, 4 seconds."*
Ideas: rain on glass, night ocean waves, candle flicker, stars over an acacia.

## `ink-` images (sun theme)

End every prompt with:

> Traditional black ink-wash painting (sumi-e style) on plain pure white paper, square 1:1, landscape fills only the bottom half, top half completely empty white, soft gradients from black to light grey, no colour, no text, no signature, no seal.

1. **Kilimanjaro ridges.** Layered ridges of Kilimanjaro's foothills, nearest ridge darkest, distant ones fading to pale grey.
2. **Usambara mountains.** Steep misty hills with tiny trees on the ridgeline.
3. **Baobab plain.** A wide plain with two baobab trees and low hills behind them.
4. **Lake shore.** Gentle hills reflected in a still lake, a small fishing boat.
5. **Acacia ridge.** A single flat-topped acacia on a rocky ridge, mist below.
