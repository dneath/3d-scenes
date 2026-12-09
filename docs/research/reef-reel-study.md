# Reef reel: what makes those renders work

Notes from a reel of procedural coral, anemone and nudibranch renders (about 2:45, shared as a video). The forms change shot to shot but the craft stays the same, and most of it is light and material, not geometry. Below is what I saw, what Formscape did about it, and what's still open.

## What's on screen

- **Subjects.** Snaking tubes, lumpy balls and branching corals, packed with thousands of small growths that touch: fat round-tipped fingers, open cups, beads, overlapping scales, thin stalks ending in bulbs, spikes, bristles. Some tubes carry a ruffled crest. Bands, spirals and patches of a second growth in a second color are common.
- **Density with order.** Growths pack edge to edge, sized to the room they have, and often lean the same way, as if a current combed them. The body only shows as dark gaps.
- **Color.** Each part has its own colors (white cups with a violet crown, orange and green bands, lime beads with lilac stalks), often running root to tip within a part: deep at the base, pale at the tips.

## Light

- **Gray paper sweep.** Most shots sit on a seamless gray or charcoal backdrop with one large soft source overhead and broad fill. No hard highlights. Forms read by gentle gradients.
- **Dark variants** keep the same soft key and add a strong rim from behind, so silhouettes glow.
- **Contact shade is everywhere.** The roots of crowded polyps are dark, the body under them is darker still, and there's soft shade where a form meets another or the floor. This is most of what makes the density readable.

## Material

- **Waxy, not plastic.** Surfaces look like wax, soap or soft rubber: medium roughness, a little coat, and light that sinks in. The terminator is soft and warm, not a gray cutoff.
- **Thin parts glow.** Tentacle tips and frill edges light up when the key or rim is behind them.
- **Glossy accents.** Bulb tips and beads are often glossier than the stalks, which makes them pop.

## Lens and motion

- **Macro framing, shallow focus.** Many shots are close-ups with a short depth of field on the nearest polyps; the rest falls off into soft blur.
- **Gentle motion.** Polyps sway a little, roots still. Camera moves are slow push-ins and arcs. Cuts alternate wide and macro, sometimes with a picture-in-picture inset.
- **Variation as the point.** The reel ends on grids of hundreds of variations, then zooms out until they turn into texture. The system is the product, not one render.

## What changed in Formscape

The first pass (a body with a lawn of thin polyps, gradient color) didn't look like the reel. Looking again, frame by frame, at full size, the gap came down to five things, and the generator was rewritten around them.

1. **Packing, not scattering.** In the reel the growths touch. Every growth is now sized to the gap its nearest neighbor leaves (Packing about 1 means they touch), so the coat closes up and the body only shows as dark gaps.
2. **The shapes.** Fat rounded fingers, open cups you can see down into, packed beads, overlapping scales, stalks with a ball, spikes, fine hairs. Each is lathed from a profile with normals taken from the profile's own slope, so cup lips, throats and balls shade correctly.
3. **Faces pointing the wrong way.** Every polyp, and the tube body, had its triangles wound inward, so the renderer drew the inside back wall of each one. That was most of the dull, muddy look. Fixed, with tests that check winding and closed volume.
4. **Color by part, not one gradient.** Each part keeps its own colors: body, coat root to tip, second coat root to tip. A second coat takes bands, a spiral, patches or the ends.
5. **Close and shallow.** The looks frame the form so it fills the shot, with shallow focus, Neutral tone (AgX was washing the color out), and baked crevice shade that holds the key light back too, since shadow maps can't resolve gaps this fine.

| Seen in the reel | In the app now |
| --- | --- |
| Packed cups, fingers, beads, scales, bristles | **Reef** coat: seven growth kinds, sized to their neighbors |
| Two kinds of growth on one form, in two colors | **Second coat** in bands, a spiral, patches or the ends |
| Urchins and sponges grown together | **Lobes**: up to seven balls side by side, nothing grows where they overlap |
| Coral trees and fans | **Branch**: forks up to six times, children grow out of the parent's rounded end, twigs can end in balls |
| Dark gaps between growths | **Crevices**: baked shade at roots, down cup throats and on the body under the coat |
| Waxy light, thin tips glowing | **Translucency** and the **Wax** finish, with a custom glow tint for cool whites |
| Gray paper sweep, charcoal backdrops | **Seamless** rig with Stage → cyclorama; radial charcoal gradients |
| Growths swaying, roots still | Wind sways fingers, cups, stalks, spikes and hairs; beads and scales stay put |

New looks, each modeled on shots in the reel: **Bone Cups**, **Bubble Tip**, **Coral Tree**, **Urchin Row**, **Tide Band**, **Lilac Fern**.

## Performance

- The default Reef (2,200 growths) is about 250k vertices and 410k triangles, built in about 0.7 s. The 6,000 maximum is about 660k vertices and 1.1M triangles, built in about 1.6 s.
- Each coat is one draw call. Sway, occlusion and translucency cost a few shader operations; with Translucency at 0, each light adds one early-out check.
- Contact shade is the one real per-frame cost, so it's opt-in. Like depth of field it turns off MSAA (SMAA still runs).

## Still open

- **Open bowls and trumpets** (the flared cups with a fringed rim) as a body.
- **A tentacle fringe on the frill's edge**, and ribbons.
- **Separate finishes per coat**, e.g. glossy beads on a waxy body.
- **True subsurface** (thickness-aware) would make thick bodies glow less than thin tips without the per-vertex trick.
- **A variations wall**: render a grid of seeds as a contact-sheet export, like the reel's ending.
