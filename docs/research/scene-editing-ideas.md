# Editing a scene by hand: ideas

Suggestions only, nothing here is built. Today a scene is shaped almost entirely through sliders: seed, shape controls, material, light, lens. The canvas lets you orbit, move the logo, and try visitor interaction. That gets you to "close" fast. Getting from close to exactly right is where the app makes you hunt.

**Who this is for.** A brand or product designer at a desk, making a hero loop for a launch page between Figma reviews. They've found a seed they like and have maybe ten minutes to finish it. They think in "that highlight should sit here" and "push that piece back", not in azimuth and elevation.

**What they're doing.** Taking a generated scene the last 10%: placing light, focus and individual pieces where they want them, then locking that in while still exploring.

**How it should feel.** Like arranging a still-life on a set: reach in, move the thing, step back. Calm, physical, reversible.

## 1. Point at it instead of finding its slider

Small changes, high value. Each one is a single click or drag on the canvas that writes to controls that already exist.

- **Click to focus.** With depth of field on, click a point in the scene and Focus moves there (raycast the hit, convert its depth to the -1…1 Focus scale `focus.ts` already uses). The reel's macro shots live on this.
- **Drag the highlight.** Hold a key and drag on a surface; the key light moves so its highlight lands under the pointer. From the hit normal and the view direction, the reflected direction gives Key around and Key height directly. Much faster than two sliders.
- **Drag the shadow.** Drag on the floor (Stage on) to set where the shadow falls; same math from the other end.
- **Current arrow.** A small arrow gizmo on the canvas for Ripple direction, which now also steers how wind combs Reef polyps.

All four write normal doc values, so undo, shuffle locks and exports keep working with no new state.

## 2. Pick a piece and give it its own settings

The biggest gap. Every generator already returns named pieces (Reef: Body, Polyps, Beads, Frill; Stage: arches, panel, spheres…).

- **Click to select** a piece in the viewport; hover outlines it. Esc clears.
- **Outliner**: a short list of the pieces under Shape, so small or hidden pieces can be picked too, and with the keyboard.
- **Per-piece overrides**: color (or a palette point), finish, hide, and "keep out of shuffle". Store them in the doc keyed by piece name (`overrides: { Frill: { finish: 'gloss' } }`), so they survive reseeding whenever the generator still makes that piece. Where a seed no longer has it, show the override as unused rather than dropping it.
- **Reef specifically**: give polyps and body separate finishes, e.g. glossy bulbs on a waxy body, which the reel does all the time.

## 3. Move pieces, not just the camera

- **Composition gizmo**: reuse the logo gizmo (arrows, rings) on a selected piece or the whole composition. Store offsets as overrides like above.
- **Snapping**: to the floor, to thirds and the title-safe edge, and 15° steps on rings. Shift for free.
- **Nudge with the keyboard**: arrow keys move the selection a small step, Shift for larger. This also covers WCAG 2.2's dragging rule (2.5.7): every drag needs a single-pointer or keyboard way to do the same thing.

## 4. Explore more, decide faster

- **Seed wall.** A 3×3 (or 4×4) grid of nearby seeds, or of shuffles that respect your locks, rendered small; click one to adopt it. This is the reel's ending as a working tool, and it uses the contact sheet's thumbnail path.
- **Lock single controls**, not only whole sections. Right-click a slider to lock it, so you can keep Reach and Count while Shuffle explores the rest of Shape.
- **A/B hold**: hold a key to flip to the previous state, release to come back. Cheaper than undo to compare one change.
- **Named history**: the contact sheet already keeps every frame; let a frame carry a short name ("before frill") and show the diff of settings on hover.

## 5. Direct the motion

- **Loop scrubber** under the viewport: drag to any point of the loop, pause there, and export a still from that moment instead of frame 0.
- **Camera moves in the loop**: slow push-in, arc, or rise, each completing once per loop so it stays seamless (the motion clock already guarantees whole cycles). The reel leans on slow push-ins.
- **Per-piece motion**: once pieces can be selected, let one hold still (Still) while the rest floats.

## 6. Shape by painting (Reef and Fuzz)

- **Density brush**: paint where polyps (or fuzz) grow and where the body stays bare. Store a small mask in body UV space; the scatter's keep function already takes a density.
- **Length and comb brushes**: paint longer polyps in one area, or stroke a direction for them to lean.
- **Keep it optional**: without paint, generation stays fully seeded, so shuffle and seed stepping work as now.

## Suggested order

| Step | Why first | Size |
| --- | --- | --- |
| Click to focus, drag the highlight | Writes existing controls; no new doc state | Small |
| Lock single controls, A/B hold | Small UI changes, speed up every session | Small |
| Seed wall | Big exploration gain, reuses thumbnails | Medium |
| Select, outliner, per-piece overrides | New doc field and UI, unlocks most of the rest | Medium–large |
| Loop scrubber, camera moves | Motion clock is ready for it | Medium |
| Piece gizmo with snapping | Builds on selection and the logo gizmo | Medium |
| Reef and Fuzz brushes | Most new code (painting, masks in the doc) | Large |

## Accessibility notes

- Every canvas gesture needs a panel or keyboard equivalent (WCAG 2.2, 2.5.7 Dragging Movements).
- Gizmo handles and canvas hit areas at least 24×24 px (2.5.8 Target Size).
- Selection has to be visible as more than a color change: an outline plus the piece's name in the outliner.
- Respect reduced motion: pause the loop preview by default when the OS asks for it.
