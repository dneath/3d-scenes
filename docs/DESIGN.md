# Design intent

The interface follows five gates: intent, domain, validation, variance and ban list. This page records how the first pass answers each one, so later changes can be checked against it.

## 1. Intent

- **Who:** a brand or visual designer at a desk with a large monitor and Blender or Cinema 4D open in the next window. They flip through seeds the way you scan a contact sheet, hunting for one frame worth keeping. Exploratory, a little impatient, and looking for a happy accident they can then take control of.
- **What:** find a composition (generate → reseed → orbit), push its surface, light and lens until it matches a mood, then leave with a 4K PNG or a GLB that opens on the same framing in their 3D app.
- **Feel:** a darkroom console under one tungsten work lamp. Quiet and precise, with nothing competing with the image.

## 2. Domain

- **Concepts from the photo studio:** seed, cyclorama (cyc wall), key, rim and fill lights, softboxes and strip lights, gels, contact sheet, registration and crop marks, the graduated scale on a lens ring, film grain, diffusion filters, turntable.
- **Color world:**

| Token | Value (dark / light) | Taken from |
| --- | --- | --- |
| `--drape` | `#111112` / `#dedbd5` | blackout drape / cyc-wall grey |
| `--rail` | `#18181a` / `#f3f1ed` | console panel / print paper |
| `--ink` | `#ece7df` / `#1c1b19` | paper white / developer black |
| `--tungsten` | `#f0a85a` / `#a85a14` | tungsten work lamp |
| `--rule-strong` | `#3d3d43` / `#c2bcb3` | darkroom steel |

- **Signature element: the engraved tick scale with a tungsten needle.** It appears on every slider (about seventy across the sections), the seed scale under the seed counter, the rulers along the top and left of the artboard, the four registration corners, and the edge printing on contact-sheet frames.
- **Defaults rejected:**
  1. A floating dat.gui or Leva panel. Instead: docked console rails, engraved-scale sliders, and labels you can scrub.
  2. Default blue accent with Inter or Roboto. Instead: tungsten amber with Instrument Sans for labels and JetBrains Mono for readouts.
  3. An empty canvas or grey cube on first load. Instead: the app opens on a finished Look derived from a reference wallpaper.
  4. A modal export dialog. Instead: export lives inline in its own tab, and a 4K PNG is one click in the top bar.

## 3. Validation

- **Swap test:** with stock range inputs instead of the tick-scale sliders, the console reads as a generic settings page. With a blue accent instead of tungsten, it could be any SaaS tool.
- **Squint test:** the artboard is the largest and brightest shape. The rails recede into the drape, and the only warm marks are the Shuffle button, active states and needles.
- **Signature test:** sliders, seed scale, both artboard rulers, the registration corners, and contact-sheet edge printing. That is five or more distinct places.
- **Token test:** every token is named for the studio (`drape`, `rail`, `tungsten`, `ink`), and none for a generic role like `primary-500`.

## 4. Variance

No variance history was available in this environment. This pass uses the **Darkroom instrument** vibe with a **canvas-first, dual-rail** layout. Use a different combination for the next tool.

## 5. Ban list

| Pattern | Status |
| --- | --- |
| Side-stripe borders | None. Active rows use a fill. Tabs use a bottom underline. |
| Gradient text | None |
| Glassmorphism | None (no `backdrop-filter`) |
| Hero-metric template | None |
| Identical card grids | None. Looks and generators are list rows with distinct content. Contact-sheet frames are the user's own renders. |
| Modal-first | None. The only popover is the shortcut list. |
| Generic fonts | Instrument Sans + JetBrains Mono |
| Spring easing | None. A single ease-out curve. |
| Animating non-transform properties | Only `transform` and `opacity` are transitioned. |
| "Clean and modern" | Not used |

## Decisions

- **Standalone app, not a Toolcraft template.** Toolcraft's runtime owns the backdrop and treats product output as a transparent foreground. That conflicts with gradient, image and fog backdrops, and with grain and diffusion applied across the whole frame. Seedform borrows Toolcraft's control vocabulary (labeled sliders with live readouts, a gradient editor with stops, segmented controls) but owns its renderer and layout.
- **Tone mapping lives in the post stack.** Glow and diffusion work on HDR light before it's compressed. Neutral is the default because it keeps picked colors closest to what was chosen.
- **Patterns are procedural, with baking at export.** This keeps them resolution-independent in the viewport while still giving Blender and Cinema 4D real textures.
