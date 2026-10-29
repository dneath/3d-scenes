# Formscape

<img src="public/formscape-mark.svg" width="48" height="48" alt="" align="right">

A browser tool that grows abstract 3D scenes from a seed: generate, style, animate, then take them into Blender, Cinema 4D, Maya or a website.

Pick a shape generator, step through seeds or hit Shuffle until a composition lands, then tune its material, pattern, lighting, backdrop, lens and motion. Add your logo as the centerpiece. Export a wallpaper-sized PNG, a seamless loop video, an animated 3D file with a Blender setup kit, or an interactive web embed that turns toward the pointer, follows phone tilt, and can be dragged or turned by scrolling. The visual targets are the [microsoft.design wallpapers](https://microsoft.design/wallpapers/): folded ribbons, translucent wave sheets, glass, pastel still lifes and dreamy landscapes. The interface is built from the [Toolcraft](https://toolcraft.sh/) UI kit.

![Bloom Fold, the default look](docs/cover.png)

**Live:** [formscape-3d.vercel.app](https://formscape-3d.vercel.app). The old seedbed-mu.vercel.app address redirects there (`vercel.json`). Vercel deploys every push to `main` to the `formscape` project.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
```

Other scripts:

| Script | What it does |
| --- | --- |
| `npm run build` | Typecheck + production build into `dist/` |
| `npm run build:artifact` | Single self-contained HTML page in `dist-artifact/formscape.html` |
| `npm run build:player` | Builds the web embed's player into `embed-dist/formscape-scene.js` (`dev` and both builds run it first) |
| `node scripts/render-look-previews.cjs` | Re-renders the Starting looks previews (needs `npm run dev` running and Playwright) |
| `node scripts/check-export-parity.cjs` | Renders scenes in the app and in their exported web embed and compares them pixel by pixel; fails if any differ (needs `npm run dev` running and Playwright) |
| `npm test` | Unit tests (generators are deterministic, docs merge safely, shuffle respects locks) |
| `npm run typecheck` | TypeScript only |

Needs a browser with WebGL 2.

## What's in it

**Starting looks.** Twenty-one tuned scenes, each shown with a small render: Bloom Fold, Ember, Noir Edge, Prism Sheets, Silk Drift, Halo Glass, Dune Orb, Dusk Lake, Opaline, Fluent Float, Plinth Study, Meadow Loop, Coral Podium, Arch Gallery, Contour Tide, Strata Glass, Silver Slats and Glass Cell, plus three for AI and security software: Agent Loop (a twisted glass loop with pulses of light traveling round it), Cipher Stack (five smoked glass vaults fanned across the frame, holding layers lit from within) and Threat Grid (a wall of graphite blocks standing out in slow swells, a few lit amber like status lights). Pick one, then change anything. Each comes with its own subtle motion loop, and your logo carries over between them.

**Shapes (left rail).** Ten seeded generators, each with its own controls:

| Generator | Builds | After |
| --- | --- | --- |
| Folds | Stacked ribbons swept along one curve, fanned and staggered layer by layer; with many narrow layers and a Louver tilt, a slatted metal wave | Windows 11 Bloom, Luminous Flow, Insider 12th |
| Silk | A thin length of cloth flowing along a curve, gathered so its folds deepen, fork and fade, billowing and turning over; or layered wave sheets | Windows 11 light theme, Immersive Hues, Halo Drift |
| Fluid | Noise-displaced blobs that can press into each other, optionally around a smooth core with a glass skin, like a cell | Fluid Textures, Opaline, glass cell loops |
| Still Life | 21 shapes (arches, doorways, stairs, quarter rounds, urchins, wire cubes, faceted solids and more) on an isometric plinth, in a Fluent-style cluster, piled, floating, towered, or as a wall whose pieces can push out in swells (Push out) | Fluent illustration, Geometric Tales, isometric studies |
| Stage | Product-display sets. Podium: stacked floating discs, arch slabs, a glass panel, a gold wire frame, gold spheres and a glass bubble. Gallery: offset stairs inside a thin glass arch, a niche wall, spheres from the back wall to the lens | Podium and arch-and-stairs renders |
| Strata | Rounded glass blocks holding parallel wavy bands of color, fanned toward the middle and spaced so they never collide | Layered glass blocks |
| Horizon | Rolling hills, dunes or peaks in layers, an orb or moon that can settle into the ground, and still water that mirrors the sky | Shifting Horizons, Fluid Textures dunes |
| Terraces | A field of peaks and pits cut into rounded contour steps | Topographic terrace renders |
| Sweeps | Tubes along seeded splines: round, ribbed, flat or square sections, open or looped | Hues of Nature, the Clippy ribbon |
| Your file | Your SVG extruded and beveled, or your GLB/glTF/OBJ/STL/PLY/FBX model, arranged single, stacked, radial, scattered or in a grid | |

**Seed.** Every generator is deterministic for a seed: the same seed and settings always rebuild the same geometry. Step with ← →, jump with Space, or type a number.

**Shuffle.** Re-rolls everything that isn't locked. Each section has a lock (Shape, Palette, Material, Pattern & fuzz, Light, Backdrop & atmosphere, Effects & grade), so you can keep a palette you like and keep shuffling form.

**My looks.** Name the current scene and press Save to keep it in the left rail, with a thumbnail. Open, update, rename or delete saved looks any time. They stay in this browser on this device; Export → Look writes a file you can move elsewhere.

**Logo.** Turn on Logo (left rail) and add your SVG to make it the scene's centerpiece. By default it sits at the center of the frame, facing the camera, at a set share of the frame's short side, so it looks the same on every seed, look, aspect and motion loop, and it carries over when you switch looks. Set Position to **Free** to put it anywhere: Across and Up place it in the frame, Forward brings it nearer or sends it deeper among the forms (its size in the frame stays put), and Turn, Tilt and Roll angle it in any position. **Move logo** (L) puts a gizmo on it in the viewport: drag the red, green or blue arrow to move it across, up or forward, a square to move it in two directions at once, or a ring to turn it; Esc finishes. Straighten faces it to the camera again. The placement is tied to the frame, so the logo holds its spot while you orbit, shuffle or switch looks. When a visitor turns the scene on a website (see Interaction), the logo moves with the forms around it instead of staying stuck to the frame. The face always keeps the file's exact colors (it's laid over the image after the grade); choose Flat, Extruded, Light (a glow drawn from the logo's outline) or Glass for the rest, or recolor it from the palette. Generated forms make room: ribbons, cloth and blobs pass behind it, hills part in a valley under it, still-life pieces move aside, a wall of blocks opens a window around it, and with three Strata blocks the middle one steps back so the logo stands in front of it. Turn off Make room to tuck the logo behind or among them instead. Still Life's hero and the Horizon orb step back while a logo is on. With Motion on, the logo hovers: it rises and settles once per loop with a slight tilt (Logo → Hover), and the ripple calms near it so nothing writhes against the mark. While you orbit or the turntable runs, the logo keeps clear of the forms from every angle. **Check contrast** measures the logo against what sits right behind it (WCAG's 3:1 bar for graphics) and **Find a clearer seed** tries nearby seeds and keeps one only if it reads meaningfully better; when the colors are the limit, it says so. Guides (G) show the logo's clear space and the title-safe area. The SVG is saved with the look; strokes need outlining first.

**Contact sheet.** Every seed, shuffle and look you try is photographed under the artboard. Click a frame to go back to it exactly. Press P to pin the current frame. Remove frames you don't want with the × on a frame (or Delete while it's focused), or Clear the whole sheet; each can be undone from its message.

**Surface (right rail).**
- Palette: up to 8 colors, 16 reference palettes sampled from the wallpapers. **My palettes** keeps the ones you make: name and save the current colors, click a saved palette to put it on any look, delete it with undo. They stay in this browser. Colors can cycle, scatter, blend in sequence, run along each surface, sweep across space on any axis, or shade each object top to bottom like a Fluent illustration.
- Material: finishes (matte, satin, silk, gloss, glass, frosted, metal, pearl, velvet, neon) as starting points, with roughness, clearcoat, transmission, thickness, IOR, dispersion, iridescence, sheen, anisotropy and self-glow all editable. Edge glow lights the rims (fire, neon, glass). Edge light draws a fine bright line along the rounded edges of Folds ribbons, as in the Noir reference. An accent finish gives the hero object, and a share of the rest, a second material. **See-through** makes any glass clearer to look through, whether it comes from the finish or the piece is glass by design: smoother, thinner and lighter in the body (colored gel keeps its color). Some pieces have a finish by design: Stage bubbles and panels, Strata casings and Fluid skins are glass (Glass frost sets how clear, Glass tint how much palette color they keep; Strata's bands keep Self glow, so they can light up like edge-lit acrylic), and Stage's gold spheres and wire frame always take the accent.
- Pattern: stripes, dots, grid, checker, waves, rings, diamonds, hatch, mottle. Frequency, angle, weight and softness set the pattern itself. It can print color, emboss (relief), shift gloss, glow, or cut through the surface. Coverage decides what share of objects carry it, and On limits it to solid or glass pieces (Strata's ribbed casings use this). Accent objects stay plain.
- Fuzz: grows velvet, moss, grass or fur on the surface with length, density, clumping, droop, flow (combing every strand one way), tip color and speckle, optionally only where the pattern prints. Flat blades grows tapered blades that each curve their own way instead of round strands; the Grass style turns them on and brings its own deep greens (Strand color: Custom), so a lawn reads as grass on any palette. Wind sends gusts across in one direction, blades bend most near the tip and stand lower as they bend, and each flutters on its own. Strand edges blend smoothly, and strands finer than a pixel fade to the pile they average out to instead of sparkling. It shows in the viewport and in PNGs; 3D files keep the bare surface.

**Light.** Six studio rigs rendered into the reflection environment (softbox, rim strips, golden hour, neon gels, overcast, dusk), a gel tint, key light with soft shadows, rim light and fill.

**World.** Backdrop as solid, gradient (linear, radial, angular or diamond, OKLab-blended stops), aurora color fields, your image (blur, brightness), the studio rig itself, or transparent. Fog that matches the backdrop automatically. Stage: floor, seamless cyclorama, or shadow-only. Particles: dust, embers, glass droplets, confetti.

**Motion.** A subtle, seamless loop (4–30 s): a ripple traveling through ribbons, cloth and blobs, a wobble that makes closed forms breathe like a membrane, objects floating on their own rhythm, a slow drift of the whole composition, the logo's hover, wind through grass and particles, and patterns sliding along the surface. Every movement completes a whole number of cycles per loop, so the loop has no seam. Export → Save loop video renders one loop as MP4; 3D files and the web embed carry it too.

**Interaction (Lens tab).** How the scene answers visitors in the web embed. It turns a few degrees to face the pointer (Side to side and Up and down set how far, Settle how quickly it catches up), measured across the whole page or only over the scene, and eases back to your framing when the pointer leaves (Return to rest). Turn away reverses it. On phones and tablets, which have no pointer, tilting the device turns it instead; the angle it's held at becomes the rest. Drag to turn lets visitors grab the scene and turn it further (Drag reach), springing back when let go unless you turn that off; on phones, side-to-side drags turn it and up-and-down drags still scroll the page. Scroll turn turns it as the page scrolls past: one way as it comes into view, your framing when it's centered on screen, the other way as it leaves. With a logo on, In the scene makes the logo turn and shift with the forms (it's anchored to the frame as it was before the visitor's turn), Pinned keeps it in its spot facing the viewer, and Logo drift adds a little extra movement toward the pointer, as if it floated nearer than the forms. **Interact** (I) in the viewport tries all of it: the stage stands in for the page, so move the pointer around it, drag the scene, or scroll over it; ember needles on the rulers show where the scene hears the pointer. Esc or I stops it, and images, video and 3D files always show your own framing, never a visitor's turn. Shuffle leaves these settings alone, and they carry over when you switch looks.

**Lens.** Frame aspect (16:9 to 9:16), perspective or isometric camera, focal length, turntable. Tone mapping (Neutral keeps picked colors closest; AgX and ACES roll off like film), exposure, glow (bloom), diffusion (soft-focus mist), depth of field, fringe, vignette and grain. Depth of field focuses on the composition, not a distance from the camera: Focus 0 is the point the camera orbits, -1 and 1 the front and back of the composition, and Sharp depth is how much of it stays fully sharp, so the subject stays in focus as you zoom, orbit or change looks. Grade: contrast, saturation, temperature, tint, hue, shadows, highlights, fade and split toning.

**Export.**
- PNG at HD, QHD, 4K, 5K or 1080 social sizes in the frame's aspect, optionally with a transparent background.
- **Wallpaper pack**: one .zip of PNGs, your scene or every starting look with your logo, in any of Desktop 16:9, Ultrawide 21:9, Phone 9:16, Square 1:1 and Portrait 4:5, at a 1920, 2560 or 3840 px long edge. The logo keeps its share of the short side in every frame, motion is held on the loop's first frame, and your scene is restored afterwards.
- 3D: **GLB** (recommended), glTF, USDZ, OBJ, STL. GLB, glTF and USDZ keep PBR materials (glass, clearcoat, sheen, iridescence) and include the camera and lights so your DCC app opens on the same framing and light. Procedural patterns are baked into UV textures (1K–4K) so they survive the trip, with relief as a normal map and pattern glow and Folds' edge light as an emissive map. GLB and glTF also carry the **motion loop**: moving objects and the logo's hover as keyframes, ripple and wobble as shape keys (6, 12 or 24 per loop), with the last key repeating the first. Glow (bloom), diffusion, depth of field, the grade, grain, vignette, fog, Edge glow, fuzz, dust and embers belong to Formscape's renderer: other apps draw the geometry with their own, so when the finished look has to match exactly, use PNG, video or the web embed.
- **Blender kit** (on by default for GLB): a .zip with the animated GLB, the studio light as an equirectangular HDR, a README for Cinema 4D and Maya, and `open_in_blender.py`, which imports the scene and sets the frame rate and loop range, the camera, an HDR world that shows your backdrop color to the camera, matching color management, and Cycles modifiers so every curve repeats.
- **Web embed**: the scene exactly as you made it, live on any website. A .zip with `formscape-scene.js`, a `<formscape-scene>` custom element that runs Formscape's own renderer, and `scene.json`, the scene itself (every setting, your logo, any imported file and backdrop image), so the page shows what the editor shows: the same materials, light, backdrop, glow, depth of field, grade, grain, logo and motion loop. It answers visitors as set in Lens → Interaction (pointer, phone tilt, drag, scroll), and the export panel and README.md say in plain words what a visitor can do; `interactive="off"` on the element turns it off for one page. It shows a poster frame until it's ready, pauses off screen, honors reduced motion, and has a `load` event. `preview.html` opens with a double-click; `README.md` has copy-paste snippets for HTML and React. The element is one self-contained module (about 1.9 MB, 460 KB gzipped).
- Loop: one motion loop as an MP4 (H.264) video at 720p to 4K and 24, 30 or 60 fps. Frames are rendered one by one on the loop clock, so the loop is exact and smooth however fast the GPU is. Needs a browser with WebCodecs (Chrome, Edge, Safari 17+).
- Look: every setting (except imported files) as JSON. Drop it back on the canvas to reopen it.

### Opening exports in DCC apps

- **Blender**: use the Blender kit and run `open_in_blender.py` from the Scripting workspace. Or File → Import → glTF 2.0 after setting the scene frame rate. Materials land as Principled BSDF, shape keys and keyframes as actions. Cycles renders glass and frost most faithfully.
- **Cinema 4D 2023+**: File → Merge/Open the .glb directly; shape keys arrive as Pose Morph tags. Older versions: use the OBJ or USDZ.
- **Maya**: enable the USD plug-in and import the .usdz, or use a glTF importer plug-in for .glb (or bring the GLB through Blender and export FBX).
- When Formscape runs as a claude.ai artifact, the viewer's download prompt only allows certain extensions, so 3D files arrive inside a .zip there. Run it locally to get the raw files.

## Keyboard

| Key | Action |
| --- | --- |
| Space | New random seed |
| ← → | Previous / next seed |
| S | Shuffle unlocked settings |
| 1–9, 0 | Switch generator |
| F | Frame the composition |
| T | Turntable |
| G | Guides: thirds, title-safe area and the logo's clear space |
| L | Move logo: arrows move it, rings turn it; Esc to finish |
| I | Interact: try the scene as a website visitor will; Esc to stop |
| P | Pin frame to the contact sheet |
| E | Save 4K PNG |
| H | Hide / show panels (Show panels also sits at the end of the camera bar) |
| ⌘Z / ⇧⌘Z | Undo / redo |

Sliders: drag the track, or click the value to type one (↑ ↓ step it). The ? beside a label explains the setting.

## How it's built

- Vite + React 19 + TypeScript, three.js via @react-three/fiber, drei and pmndrs postprocessing, zustand for state.
- `src/toolcraft/ui/`: the [Toolcraft](https://toolcraft.sh/) UI kit (MIT, from `@pixel-point/toolcraft`), vendored as source and styled with Tailwind v4. `src/styles/app.css` sets its theme: type a step larger than the kit's defaults, full-strength labels, opaque panels, and tungsten for live state.
- `src/generators/`: one module per generator, all built on a shared sweep routine (`sweep.ts`) that keeps UVs consistent (U along the path, V around the section) so patterns land the same way everywhere.
- `src/state/`: the document is plain JSON (`doc.ts`); every control is declared once in `sections.ts` or its generator, and that declaration drives the control, its default, and the range Shuffle may use.
- `src/scene/pattern-glsl.ts`: the pattern function is injected into `MeshPhysicalMaterial` for the live view, and reused by `exporters.ts` to bake textures in UV space, so exports match the viewport.
- `src/scene/effects/`: a single grade pass does exposure → tone map → grade, so glow and diffusion work on unclipped HDR light first. Anti-aliasing is two layers: multisampling smooths geometry as it's drawn (off while depth of field is on), then SMAA on the graded image catches shading edges, fine pattern detail, the logo's exact-color face and every edge under depth of field, before grain. Patterns finer than about two pixels fade to their average tone instead of breaking into moiré.
- `src/scene/loopExport.ts` bakes the loop for 3D files (keyframes sampled from the live scene, shape keys from a CPU twin of the motion shader); `envExport.ts` unwraps the studio cube into an HDR; `handoff.ts` packs the Blender kit and the web embed.
- `src/scene/SceneStack.tsx` is the scene as the renderer draws it; the editor's viewport and the web embed's player (`src/embed/player.tsx`) both mount it with the same canvas settings, and `src/scene/cameraPose.ts` frames both from the saved pose, so an embed renders what the editor renders. `npm run build:player` bundles the player into `embed-dist/formscape-scene.js` (the dev and build scripts run it first); the app packs that file into each web embed. `scripts/check-export-parity.cjs` renders scenes in the app and in their exported embed and compares them pixel by pixel.
- `src/logo/`: SVG ingestion, placement, the contrast check (`legibility.ts`), and the keep-out that clears generated forms around the logo using a signed distance field of its outline (`src/lib/sdf.ts`). `outline.ts` reads the fills as exact regions with polygon booleans ([Clipper](https://www.angusj.com/clipper2/Docs/Overview.htm), via `clipper-lib`): each path by its own fill rule, curves flattened only as finely as they bend, later paths cut out of earlier ones so no two colors ever overlap (stacked colors drawn at one depth would fight over pixels and flicker), hairline slivers dropped. `extrude.ts` extrudes the silhouette as one solid: the rounded edge insets each point along its corner's miter and, where that would cross another part of the outline, follows the outline's distance field and stops at the centerline, so the bevel never spikes or folds through itself; normals come from the bevel's profile (smooth along curves, split at sharp corners), and each color is printed on the face as its own region. The Your file generator builds every SVG path the same way, stacked by the layer gap (flush, as a mosaic, with no gap). `src/scene/effects/BrandFaceEffect.ts` redraws the face in exact color after the grade. `src/logo/solid.test.ts` holds outlines that trip naive bevels.
- `src/scene/effects/SanitizePass.ts` is the lens's first step: every pixel of the rendered scene is made finite and capped before glow, diffusion or depth of field read it. One NaN or infinite pixel (a 0/0 on one GPU, a glint past half-float range) would otherwise be blurred across the glow's whole mip chain and flicker as black blocks. The composer is remounted, not rebuilt in place, when depth of field or the camera changes, so it never draws a frame with a released one.
- `src/scene/RenderBudget.tsx` keeps the viewport smooth without flicker: the canvas resolution never changes because you edited or orbited (resizing clears the canvas and reallocates the lens chain's render targets), only while motion plays, after seconds of slow frames or of headroom, with a cool-down between changes (`src/scene/budget.ts`). When it does change, the canvas is redrawn in the same task, so the browser never shows it cleared, and a lost GPU context is redrawn once restored. Continuous rendering is paced at 60 fps, and glass refraction renders at a share of the canvas set by Quality. Exports always render at full resolution. Heavy modules (3D exporters, model importers, the video encoder, zip) load on first use.
- `src/scene/interaction.ts`: how a scene answers visitors. The embed's element and the viewport's Interact preview write what the visitor is doing (pointer, tilt, drag, scroll) into it, and `SwingCamera.tsx` (mounted by both) eases the response and turns the camera around its target, keeping the unturned camera so the logo can move with the forms. Renders park the camera back on your framing (`bridge.park`).
- `src/scene/motion.ts`: the loop clock. Animated parts register an `update(t)`; the live view drives them from the render clock and `loopVideo.ts` steps them frame by frame, encoding with [Mediabunny](https://mediabunny.dev/) (the encoder Toolcraft uses).

See [BACKLOG.md](BACKLOG.md) for what's next and [docs/DESIGN.md](docs/DESIGN.md) for the design intent behind the interface.
