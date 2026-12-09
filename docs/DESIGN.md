# Design intent

The interface follows five gates: intent, domain, validation, variance and ban list. This page records how the first draft answers each one, so later changes can be checked against it.

## 1. Intent

- **Who:** a brand or visual designer at a desk with a large monitor and Blender or Cinema 4D open in the next window. They flip through seeds the way you scan a contact sheet, hunting for one frame worth keeping. Exploratory, a little impatient, and looking for a happy accident they can then take control of.
- **What:** find a composition (pick a look → reseed → orbit), push its surface, light and lens until it matches a mood, then leave with a 4K PNG or a GLB that opens on the same framing in their 3D app.
- **Feel:** a darkroom console under one ember work lamp, on a black page. Quiet and precise, with nothing competing with the image, and every label readable at arm's length.

## 2. Domain

- **Concepts from the photo studio:** seed, cyclorama (cyc wall), key, rim and fill lights, softboxes and strip lights, gels, contact sheet, registration and crop marks, the graduated scale on a lens ring, film grain, diffusion filters, turntable.
- **Color world.** The panels use the Toolcraft runtime's dark neutrals, where every border and input edge is the foreground mixed down by the component. Formscape adds one warm color and the stage tones:

| Token | Value | Taken from |
| --- | --- | --- |
| `--background` | `oklch(0.145 0 0)` | blackout drape |
| `--popover` (panels) | `oklch(0.205 0 0)` | console panel |
| stage | `oklch(0.17 0 0)` with a dot grid | the cutting mat under a print |
| `--foreground` | `oklch(0.985 0 0)` | paper white |
| `--ember` (also `--link`) | `#e87035` | the orange of Daniel Neath's portfolio (orange-6); 5.4:1 on the panels |
| `--ember-deep` (also `--accent`) | `#ba4a00` | filled selections under white text (5.2:1) |

- **Signature element: ember marks what is live.** The seed digits and the needle on the seed scale, the selected look and generator, the on state of every switch, the active tab and segment, a locked section's padlock, the selected gradient stop, the frame numbers on the contact sheet, the outline on the saved palette in use, the needles on the artboard's rulers that track the pointer while Interact runs, and in the timeline the playhead, the selected keys, a key under the playhead, the ◆ of a setting that has keys, and the Timeline switch while it's open. The artboard keeps its registration corners and edge rulers.
- **Defaults rejected:**
  1. The kit's blue link and accent colors. Instead: ember, so the only warm marks on screen are the ones you can act on.
  2. Inter at 11–12px with labels at 60% opacity. Instead: Instrument Sans for labels and JetBrains Mono for readouts, one size step larger (12, 13 and 14px), with labels at 86%.
  3. Frosted, translucent floating panels over the canvas. Instead: opaque panels docked beside the stage, so the artboard is never seen through glass.
  4. An empty canvas on first load. Instead: the app opens on a finished look derived from a reference wallpaper.
  5. A modal export dialog. Instead: export lives inline in its own tab, and a 4K PNG is one click in the top bar.

## 3. Validation

- **Swap test:** with the kit's blue accent, the console could be any SaaS settings page. With frosted panels over the canvas, the backdrop colors would bleed into the controls and compete with the image.
- **Squint test:** the artboard is the largest and brightest shape. The panels recede into the drape. The only warm marks are the seed, active states and switches. The near-white Shuffle button is the one light control.
- **Signature test:** seed digits and needle, selected look and generator rows, switches, active tabs and segments, locked padlocks, gradient stops, and contact-sheet numbers. That is more than five distinct places.
- **Token test:** the kit's roles (`--background`, `--popover`, `--link`) are kept so its components work unchanged. Formscape's own tokens are named for the studio (`--ember`, `--drape`, `--ink`).

## 4. Variance

No variance history was available in this environment. This draft keeps the **Darkroom instrument** vibe with a **canvas-first, dual-rail** layout, now built from the Toolcraft kit at the user's request. Use a different combination for the next tool.

## 5. Ban list

| Pattern | Status |
| --- | --- |
| Side-stripe borders | None. Selected rows use a full border with a tint. |
| Gradient text | None |
| Glassmorphism | The kit's frosted panel surfaces are overridden: opaque fill, no `backdrop-filter`. |
| Hero-metric template | None |
| Identical card grids | None. Looks are list rows with their own palettes, generators carry distinct glyphs, and contact-sheet frames are the user's own renders. |
| Modal-first | None. Popovers are limited to the shortcut list, menus and the color picker. |
| Generic fonts | Instrument Sans + JetBrains Mono instead of the kit's Inter |
| Spring easing | None. The kit's ease-out curves have no overshoot. |
| Animating non-transform properties | Transitions are limited to `transform` and `opacity` across the app, including the kit's components. Hover color changes are instant. |
| "Clean and modern" | Not used |

## Decisions

- **Toolcraft's UI kit, not its runtime.** The kit (panels, sections, sliders, segmented controls, selects, switches, color and gradient controls, tabs, toasts) is vendored as source in `src/toolcraft/ui` under its MIT license. The Toolcraft runtime is not used: it owns the backdrop and treats product output as a transparent foreground, which conflicts with gradient, image and fog backdrops, and with grain and diffusion applied across the whole frame.
- **Readability over density.** The kit's 11px labels at 60% opacity were the hardest text to read on a large monitor. The theme raises every size one step and labels to near full strength. Each setting with a hint gets the kit's ? tooltip instead of a hover title.
- **Tone mapping lives in the post stack.** Glow and diffusion work on HDR light before it's compressed. Neutral is the default because it keeps picked colors closest to what was chosen.
- **Patterns are procedural, with baking at export.** This keeps them resolution-independent in the viewport while still giving Blender and Cinema 4D real textures.
- **Motion is a loop; moves are a timeline.** Every movement in the scene (ripple, float, drift, wind, pattern flow) completes a whole number of cycles per loop, so any frame can follow the last one. The ripple displaces both faces of a ribbon along one axis so thin forms bend instead of swelling, and tilts their normals so the highlights travel with it. Camera, model and light moves sit on top in the timeline, and the loop follows its playhead, so scrubbing one scrubs both and a timeline video is exact. Videos are rendered frame by frame on that clock, not recorded in real time.
- **The timeline is a drawer, not a mode.** It takes the contact sheet's place under the artboard, the rails stay where they are, and every slider it can animate grows a ◆ beside it. Keys go in where you already work: press ◆, or change a setting that already has keys. The playhead never writes the document while it moves; the frame it rests on is written back, so panels, PNGs and 3D files always match the frame on screen.
- **Water mirrors the sky colors, not the studio rig.** Horizon water reflects a small cube map painted from the backdrop, so a warm studio strip can't tint a dusk lake orange.
