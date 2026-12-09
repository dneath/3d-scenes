# Backlog

Ideas parked for after first-pass feedback, grouped by what they unlock. Nothing here is committed to yet.

## Next up

- **Logo, expressive integrations.** Phase 2 shipped (contrast check and clearer-seed search, guides, ripple calm, live keep-out, wallpaper pack). Next: ribbons that weave through the logo's counters, cloth draped over the mark, cut-ins where the logo is carved out of a form, and a sharper flat logo from a multi-channel distance field. Task note: [docs/tasks/logo-element.md](docs/tasks/logo-element.md); research: [docs/research/logo-in-procedural-3d-scenes.md](docs/research/logo-in-procedural-3d-scenes.md).
- **Exact bevels at tapered tips.** Where an outline narrows below twice the bevel (crescent tips, needle points), the rounded edge follows a distance field sampled at about 1/640 of the mark, so it meets the centerline within a pixel or so of where it should. A straight skeleton would make those tips exact too.
- **Logo placement follow-ups.** Snap the gizmo to thirds and the title-safe edge, a scale handle tied to Size, and an option to pin the logo to the world (so orbiting reveals it from the side) as well as to the frame.
- **Interaction follow-ups.** Forms that answer the pointer where it passes (a local ripple or lean), a tap that sends a pulse through the scene, scroll that scrubs the motion loop or dollies the camera as well as turning it, and an option to limit how far an In the scene logo may turn away from the viewer on large drags.
- **Reef follow-ups.** Open bowls and trumpets as a body (the reel's flared cups with a fringed rim), a tentacle fringe along the frill's edge, ribbons, separate finishes per coat (glossy beads on a waxy body), webbing between coral forks, and a seed wall export like the reel's ending. Faster builds at high counts: write growths straight into typed arrays instead of growing number arrays. Notes: [docs/research/reef-reel-study.md](docs/research/reef-reel-study.md).
- **Editing by hand.** Click to focus, drag the highlight, single-control locks, a seed wall, then piece selection with overrides. The timeline (K) covers the loop scrubber and camera moves. Ordered plan: [docs/research/scene-editing-ideas.md](docs/research/scene-editing-ideas.md).
- **Wallpaper pack follow-ups.** Pick which looks go in (not just one or all), add per-device presets (exact phone and monitor sizes), and reframe per aspect so wide frames don't crop the composition's base.

## Make it feel more like Spline

- **Select and override objects.** Click an object in the viewport to give it its own color, finish or pattern, or exclude it from the palette. Add a small outliner listing the generated objects.
- **Transform gizmo** for moving, rotating and scaling single objects or the whole composition directly on the canvas.
- **Modifier stack** that works on every generator, imported models included: twist, bend, taper, noise displace, subdivide, mirror, array.
- **Multiple generators in one scene**, e.g. Horizon hills with a Folds ribbon floating above.
- **3D text** with a font picker, extruded and beveled like SVGs (for "Design → Code"-style pieces).

## Materials and surfaces

- **Fuzz in 3D exports**: write fur and grass as hair curves (USD) or alpha cards (GLB) so they survive the trip into Blender and Cinema 4D.
- **Image and SVG stamps as patterns** (e.g. the repeating "11" glyph on the Insider wallpaper), plus triplanar mapping for imported models with poor UVs.
- **Per-channel patterns**: a different pattern for color, relief and gloss at once.
- **Material library** of saved finishes. Translucency and the Wax finish shipped; thickness-aware subsurface (thick bodies glow less than thin tips without per-vertex hints) is still open.

## Light and world

- **Light rig editor**: drag lightformers around a sphere, add or remove softboxes and strips.
- **HDRI upload** for reflections and backdrop.
- **Contact shade follow-ups.** N8AO shipped as an opt-in Light control. Next: keep MSAA with it on (render depth in a separate pre-pass), and a planar contact shadow under forms for Stage floors.
- **Procedural sky**, height fog, volumetric light shafts.
- **Mesh-gradient backdrops** with draggable color points.
- **Palette from image**: drop a photo or wallpaper and extract its palette the way the reference palettes were built.

## Output

- **Web embed, phase 2.** Several scenes on one page (the renderer's state is shared today), scroll-linked playback, a smaller player that leaves out generators a scene doesn't use, and a React wrapper package.
- **Blender kit, phase 2.** Rebuild procedural patterns as shader nodes instead of baked textures; map the backdrop gradient onto a camera-facing plane; add a Cinema 4D Python setup script alongside the Blender one.

- **Path-traced final render** (three-gpu-pathtracer) for print-quality stills with real caustics and soft GI.
- **Wallpaper pack export**: desktop, ultrawide, tablet and phone in one click, each with its own framing.
- **Animation, next steps**: render loops offline frame by frame at export resolution (WebCodecs + MP4), seed-to-seed morphs, and moving shadows that follow the ripple.
- **Timeline follow-ups.** Key colors, exposure and the backdrop; a speed curve you can draw per key; markers and a work area; keys on the logo; a scroll-scrubbed timeline in the web embed; and animating the lens in GLB files through KHR_animation_pointer.
- **FBX export** (assimp WASM), Draco/Meshopt compression, unit-scale and Y/Z-up options, merge-by-material.
- **Blender add-on** that rebuilds Formscape materials (including procedural patterns) as node trees instead of baked textures.
- **LUT (.cube) import**, a curves editor, and halation tint for diffusion.

## Exploration and workflow

- **Cloud library for My looks.** Today saved looks live in each browser (`src/state/library.ts`). Next: sign-in and sync, so a library follows you across devices and can be shared with a team. Each look is small (a JSON document of a few KB plus a ~20 KB thumbnail), so any of these fits; compare price, auth and effort before choosing:
  - Supabase: hosted Postgres with auth, row-level security and file storage in one service.
  - Neon (serverless Postgres) with Cloudflare R2 for thumbnails: Postgres with a generous free tier, R2 has no egress fees.
  - Cloudflare D1 + R2: SQLite at the edge, likely the cheapest at this scale.
  - PocketBase: one self-hosted binary (SQLite, auth, files), cheapest if you already run a small server.
  - Data model sketch: `looks (id, owner_id, name, doc jsonb, thumb_url, created_at, updated_at, shared bool)`, plus a public share slug. The local library can stay as an offline cache that syncs up.

- **Look thumbnails** in the Starting looks list, rendered once and cached, instead of palette chips.
- **Toolcraft file drop** for imports, with a preview of the SVG or model before it replaces the scene.
- **Light theme** for the panels (the Toolcraft kit ships dark first).

- **Seed grid**: render 9 or 16 seeds side by side and pick one, instead of stepping one at a time.
- **Shareable links** with the look compressed into the URL, and a shared look library for a team.
- **History panel** that names each undo step.
- **Favorites** on the contact sheet, kept between sessions.
- **My palettes follow-ups**: rename and reorder saved palettes, and let Shuffle draw from them as well as the reference palettes.
- **Presets per generator** (e.g. several Folds starting points) alongside the full Looks.

## Quality and performance

- Generate geometry in a Web Worker so heavy settings never block the UI.
- Full keyboard control of the camera, and a text description of the scene for screen readers.
- Visual regression tests that render each Look and compare against stored frames.
