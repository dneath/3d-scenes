# Backlog

Ideas parked for after first-pass feedback, grouped by what they unlock. Nothing here is committed to yet.

## Next up

- **Refine Coral Podium, Arch Gallery and Strata Glass.** They work but still read weaker than their references: glass tint and frost, gold and bubble materials, depth layering, the gallery's room and arch, translucent strata bands. Task note: [docs/tasks/refine-podium-gallery-strata.md](docs/tasks/refine-podium-gallery-strata.md).
- **Logo, phase 2.** The logo itself is in (see README). Next: a per-seed check that skips seeds where forms crowd the logo, safe-area guides, the ripple easing off near the logo, keep-out that follows the camera live while orbiting or on turntable, and a wallpaper-pack export (one logo, several looks and aspects in one go). Then the expressive integrations: ribbons that weave through counters, cloth draped over the mark, cut-ins. Task note: [docs/tasks/logo-element.md](docs/tasks/logo-element.md); research: [docs/research/logo-in-procedural-3d-scenes.md](docs/research/logo-in-procedural-3d-scenes.md).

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
- **Material library** of saved finishes, plus subsurface scattering for wax, skin and soap looks.

## Light and world

- **Light rig editor**: drag lightformers around a sphere, add or remove softboxes and strips.
- **HDRI upload** for reflections and backdrop.
- **Screen-space ambient occlusion** (N8AO is already a dependency) and contact shadows.
- **Procedural sky**, height fog, volumetric light shafts.
- **Mesh-gradient backdrops** with draggable color points.
- **Palette from image**: drop a photo or wallpaper and extract its palette the way the reference palettes were built.

## Output

- **Web embed, phase 2.** Optional bloom and grade in the embed (an EffectComposer pass matched to the app's settings), a poster image for slow connections, scroll-linked playback, and a React wrapper package.
- **Blender kit, phase 2.** Rebuild procedural patterns as shader nodes instead of baked textures; map the backdrop gradient onto a camera-facing plane; add a Cinema 4D Python setup script alongside the Blender one.

- **Path-traced final render** (three-gpu-pathtracer) for print-quality stills with real caustics and soft GI.
- **Wallpaper pack export**: desktop, ultrawide, tablet and phone in one click, each with its own framing.
- **Animation, next steps**: render loops offline frame by frame at export resolution (WebCodecs + MP4), seed-to-seed morphs, and moving shadows that follow the ripple.
- **FBX export** (assimp WASM), Draco/Meshopt compression, unit-scale and Y/Z-up options, merge-by-material.
- **Blender add-on** that rebuilds Seedbed materials (including procedural patterns) as node trees instead of baked textures.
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
- **Presets per generator** (e.g. several Folds starting points) alongside the full Looks.

## Quality and performance

- Generate geometry in a Web Worker so heavy settings never block the UI.
- Drop render resolution while orbiting and refine when the camera settles.
- Full keyboard control of the camera, and a text description of the scene for screen readers.
- Visual regression tests that render each Look and compare against stored frames.
