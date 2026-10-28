# Task: a logo as the central element

**Status:** P0–P2 shipped, plus free placement. P3, the expressive integrations, remains (see BACKLOG). **Research:** [Logo in procedural 3D scenes](../research/logo-in-procedural-3d-scenes.md).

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

## What shipped, and what changed from the plan

- Ingestion, placement, the Logo panel, treatments (Flat, Extruded, Light, Glass, plus a Turn to show depth), the brand-exact face pass, and per-look persistence (the logo travels with saved looks and carries across starting looks).
- **Sheets are not dented.** The first build pushed ribbon and cloth points behind the logo along the view ray. In renders it read as a crater with stepped walls. Instead, sheets, ribbons, tubes and blobs keep their shape, and the logo comes forward along the view axis until it is in front of whatever crosses its outline, scaled by distance so its size in the frame is unchanged (`lift` in `src/logo/keepout.ts`).
- Terrain parts in a valley whose width grows with its depth and whose dip eases off with distance behind the logo, so there are no walls. Still-life pieces slide aside within the logo plane.
- The keep-out is computed from the saved camera pose and refreshed when an orbit ends. During a drag or turntable, forms keep the last clearance (reshaping them every frame would stutter) while the logo's lift is re-measured against the live camera about eight times a second (`liftAt`), and eases to it, so it stays in front of whatever crosses it from any angle.
- **Ripple attenuation** is a smooth falloff around the logo's view axis in the motion shader (and its CPU twin for 3D export): full ripple and wobble beyond about twice the logo's radius, none at its edge.
- **The per-seed gate became a contrast check you run.** Retrying seeds automatically fought the look: the composition is what you chose the seed for, and the geometric keep-out already guarantees nothing covers the logo. What remained was legibility. Check contrast photographs the frame and takes the median luminance of a thin ring just outside the outline (from the logo's distance field), then reports the WCAG contrast ratio of the face colors against it; 3:1 is the bar for graphics (WCAG 1.4.11). Find a clearer seed tries the next twelve seeds and moves only for a gain of 0.25 or more; otherwise it says the colors are the limit and suggests a face color, the Light treatment or a different backdrop.
- **Guides** (G) add the title-safe area (90% of the frame) and the logo's clear space to the thirds.
- **Wallpaper pack** renders one logo across your scene or every starting look, in up to five frame shapes, at full quality into a single .zip, then restores your scene without adding undo steps.
- **Free placement.** Position: Centered (the default) or Free. Free adds Across and Up (shares of the frame) and Forward (a share of the camera's distance); Turn, Tilt and Roll work in both. The pose is anchored to the frame, not the world: it is rebuilt from the camera every frame (`logoPose` in `src/logo/place.ts`), so the logo holds its spot while you orbit, and its scale follows its depth so it keeps the same size in the frame. The keep-out projects through the camera for any pose (`project` in `keepout.ts`), so off-center, turned logos still get clear space, and the lift travels along the view ray so the logo never slides on screen.
- **Move logo** (L) shows a pivot gizmo at the logo, drawn in a three-quarter view because squared to the camera its turn and tilt rings were edge-on, on top of the arrows. Each arrow moves only what it names (red Across, green Up, blue Forward), squares move two, rings turn the logo about the axis they show. The drag stays off the document until you let go, so it never rebuilds the clearance mid-drag and makes one undo step. The gizmo is registered as an editing aid and hidden from PNGs, video, snapshots and the contact sheet.
- **Make room** (on by default) can be turned off to tuck the logo behind or among the forms. Then the exact-color face pass first draws the scene as depth only, so the face is laid over only the parts you can see.
- **Robust ingestion (after viewport flicker reports).** Imported logos flickered and their bevels misbehaved. Running every Simple Icons mark and 2,282 multicolor logos through the old path found three causes. Colors stacked in the SVG (a white glyph on a blue disc) were extruded at the same depth, so their faces fought over pixels: 57% of multicolor logos had overlapping colors, and grouping fills by color put a third of them in the wrong paint order. three's extrude moved hairpin turns and near-duplicate points outward into spikes (9 of 174 sampled marks) and folded where a corner was rounder than the bevel. Its flat-shaded bevels also popped from facet to facet as the logo hovered. Now each fill is read as an exact region with polygon booleans: by its own fill rule, in paint order, with later paths cut out of earlier ones. The silhouette is extruded once with a rounded edge that follows the outline's distance field wherever the plain inset would cross itself, and each color is printed on the face as its own region over a plain backing cap. Vertex counts fell about 18× (median 37k → 2k) and a Depth or Bevel drag rebuilds in a few milliseconds (the slowest sampled mark took about a second before). The Your file generator builds SVG paths the same way.
