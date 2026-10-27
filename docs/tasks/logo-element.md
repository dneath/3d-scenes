# Task: a logo as the central element

**Status:** in progress (P0–P1 first). **Research:** [Logo in procedural 3D scenes](../research/logo-in-procedural-3d-scenes.md).

## Goal

Add your own logo to any scene as its central element, alongside the generated forms rather than in place of them, and have it work across every seed, look and export aspect.

## Principles (from the research)

- **Lock the logo; seed everything around it.** The logo's position (frame center), size (a fixed share of the output's short side), orientation (facing the camera) and outline never depend on the seed, Shuffle or motion.
- **Brand-faithful by default.** The front face renders in the exact SVG colors and skips tone mapping and the grade. Glass, glow and extrusion are opt-in treatments, applied mostly to the sides.
- **One distance field, used everywhere.** A signed distance field of the logo (plus a keep-out cone from the camera through its outline) tells every generator where it may not go. Ribbons and tubes bend around it, clusters and blobs are placed outside it, cloth and terrain frame it, and the ripple fades near it.
- **The generator's own hero steps down.** Horizon's orb and Still Life's hero give way to the logo.

## Phases

| Phase | Scope |
| --- | --- |
| P0 | Logo layer (`doc.logo`, sections, UI), SVG ingestion with exact outline (bevel inset, holes, per-color meshes), logo-centric sizing and camera, brand-exact face through the grade, shared distance field in the generator context |
| P1 | Every generator respects the keep-out: sweep centerline push (Folds, Sweeps), cloth, blobs, still-life placement, Horizon logo-as-orb; ripple attenuation; treatment presets (Flat, Extruded, Light, Glass) |
| P2 | Per-seed gate: CPU view-cone overlap decides retries (hash(seed, attempt)); GPU mask badge for occlusion and contrast; safe-area guides; wallpaper-pack export |
| P3 | Expressive integrations: weaves, through-counter routing, smooth-min merges, cloth drape over the logo, CSG cut-ins, MSDF flat logo |

## Done when

- The logo appears with every generator, at the same pixel size across 16:9, 9:16, 1:1 and 21:9.
- Seeds, Shuffle and motion never move or recolor it.
- A sampled cap pixel matches the brand color under all starting looks.
- No generated geometry sits inside the keep-out for a sample of seeds per look.
