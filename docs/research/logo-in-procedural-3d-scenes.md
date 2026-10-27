# Lock the logo, seed everything around it

Seedform should treat the brand logo as the one element no seed can touch. It sits at frame center, at a fixed share of the output's short side, facing the camera, with its exact SVG silhouette and exact brand color. The seed varies only the forms, palette, light and motion around it. One signed distance field (SDF) of the logo, which Seedform's existing `src/lib/sdf.ts` can already build, then tells every generator where it may not go: ribbons and tubes bend around the mark, clusters and blobs are placed outside it, and cloth and terrain frame it. The durable precedents all follow this "fixed skeleton, variable skin" rule. Microsoft's Windows 10 "Hero" wallpaper kept the logo's cut silhouette exact and let projected light and haze supply the depth. MIT Media Lab replaced a logo that generated over 40,000 permutations with one fixed monogram. Even owners who render their marks in 3D (Meta, Apple, Google) keep the outline canonical. Brand guidelines written for third parties ban most of what a 3D renderer does by default (bevels, glow, reflections, gradients, angles, recoloring). The default treatment should therefore be brand-faithful, with glass, chrome and iridescence offered as opt-in finishes applied mostly to the logo's sides. Generator rules alone will not catch every bad layout, so each seed should also pass an automatic gate that measures occlusion, contrast, size and salience on every export aspect and across the motion loop, and retries on a derived sub-seed when it fails. Seedform already has most of the parts. The concrete gaps are that its grade pass recolors anything on screen, including the logo, Float and Drift move every object, the camera frames the whole composition rather than the logo, and the SVG bevel makes the silhouette larger.

## Durable branded scenes fix one invariant and vary the rest

Seedform's visual targets are the microsoft.design wallpapers, and those wallpapers rarely contain a logo. Windows 11's Bloom (2021) is a separate abstract "symbol", made digitally in 3D by the Barcelona studio Six N Five from Microsoft's guidelines and sketches. It carries the brand through color, with Microsoft "purposely using its electric blue color as a creative through line." It also carries it through a **centered composition designed to sit with the centered Start menu and taskbar while leaving negative space for desktop files**. Six N Five's founder called this coexistence the hardest part of the job ([Windows Experience Blog](https://blogs.windows.com/windowsexperience/2021/10/06/windows-11-blossoms-with-bloom-a-new-symbol-for-a-new-operating-system/)). The current gallery lists 33 collections of glass blocks, silk, ribbons and spheres over hills, and none of its alt text describes a Microsoft logo as a central 3D object ([Microsoft Design](https://microsoft.design/wallpapers/)). Microsoft did put the literal logo in a dimensional scene for the 2015 Windows 10 "Hero" wallpaper. GMUNK's team "built and shot it practically": light was projected through a physical window-shaped cutout into haze and photographed, not rendered ([GMUNK](https://gmunk.com/Windows-10-Desktop); [Tom's Hardware](https://www.tomshardware.com/software/windows/microsoft-shot-real-lasers-through-a-window-to-make-windows-10s-wallpaper-surprisingly-the-iconic-art-wasnt-computer-generated)). The logo appears as an aperture whose **2D outline is never deformed**, and light and atmosphere carry all the dimensionality. That is the most transferable lesson for a seeded generator: the scene can change completely around the mark as long as the outline stays fixed.

Dynamic identities that lasted share that structure. MIT Media Lab's 2011 identity could "algorithmically generate over 40,000 permutations." In 2014 Pentagram kept its 7×7 grid but drew one fixed "ML" monogram, "a fixed identity for the Media Lab" that still "celebrates the diversity of activity" ([Pentagram](https://pentagram.com/news/mit-media-lab)). The change came after the shifting form "did not sufficiently distinguish and unify" the Lab's departments ([Gizmodo](https://gizmodo.com/why-mit-media-lab-scrapped-its-old-logo-after-just-thre-1651927638)). Casa da Música keeps the building's facet outline and fills its 17 planes with colors sampled from an image ([Cooper Hewitt](https://www-4.collection.cooperhewitt.org/objects/18794271)). Google's Dots move only "along geometric arcs with a standard set of easing curves." Google also raised the vibrancy of its red, green and yellow so they still read correctly where they blend optically ([Google Design](https://design.google/library/evolving-google-identity)). Meta designed its 2021 symbol "to live in motion and 3D" with "infinite textures, colors and movement," while the loop path itself stays fixed ([Meta Design](https://www.meta.com/design-at-meta/blog/designing-our-new-company-brand-meta/)). Apple's recent event invitations render its logo as glow and as liquid color that swirls when swiped ([AppleInsider](https://appleinsider.com/articles/25/08/26/new-liquid-apple-event-logo-moves-and-changes-color-when-swiped)). Visit Nordkyn, whose logo shape follows live wind and temperature data, is the rare counter-example that deforms the mark itself ([Neue](https://neue.no/work/visit-nordkyn/)).

Guidelines written for third parties are stricter than what owners do with their own marks. Autodesk's are the most explicit. They say "DO NOT apply bevel or emboss effects," ban glow, gradients, reflections, drop shadows, textures and unapproved colors, say "DO NOT place the logo at an angle," and require "a high enough contrast to its background" ([Autodesk](https://brand.autodesk.com/visual-system/logo/)). Spotify forbids rotating, filling or reshaping the logo, using it "to make new objects or shapes," and placing it "in a busy area, or in low-contrast areas where legibility is compromised" ([Spotify](https://developer.spotify.com/documentation/design)). Microsoft tells third parties not to "alter, animate, distort, or misappropriate" its brand assets ([Microsoft](https://www.microsoft.com/en-us/legal/intellectualproperty/trademarks)). Google forbids modifying the G "in any way, including changing the color" ([Google Partner Marketing Hub](https://partnermarketinghub.withgoogle.com/brands/google/branding-guidelines/how-to-show-googles-brand/)). **No published guideline found permits third-party extrusion, glass or metal renders.** Clear space is always defined from the mark's own geometry: half the icon height for Spotify, the width of the G for Google, the symbol's height for Vercel ([Vercel](https://vercel.com/geist/brands)), and the crossbar height for Autodesk. Seedform users upload their own logos, so they are the owners and may choose dimensional treatments. Their own guidelines likely read like these, though, so the tool should default to the strictest common denominator and make 3D finishes a deliberate choice.

The table below ranks the integration patterns by precedent and by how reliably each stays legible under random seeds. The ranking is my assessment, built from the precedents and bans above.

| Pattern | Precedent | Legible across seeds | Guideline risk |
|---|---|---|---|
| Front-facing hero, exact silhouette, brand-exact face, clear-space keep-out, scene varies around it | Windows 10 Hero silhouette; clear-space rules | **Highest** | Lowest |
| Logo as aperture or light source: emissive silhouette, glow or beams behind it, never on the face | Windows 10 Hero | High | Low to medium |
| Shallow extrusion: brand-exact front cap, stylized sides | Meta, Apple, Microsoft 365 icons (all owner-made) | Medium to high | Medium (bevel and gradient bans) |
| Logo volume filled with the scene's palette or material | Casa da Música; Apple invites | Depends on contrast | High ("fill the lines," "knock out images") |
| Glass logo, or logo refracted in glass forms | Liquid Glass-era Apple invites | Low (silhouette breaks with the background) | High |
| Ribbons or forms wrapping across the mark | None found for a logo | **Lowest** | High (cropping, busy-area bans) |
| Brand color-world with no logo | Bloom | n/a | Lowest |

## Ingestion has to reproduce the SVG outline exactly

Every later stage inherits ingestion errors: the mesh, the SDF, the keep-out zone and the QA mask. Seedform's logo path therefore needs to be stricter than its current "Your file" generator.

### three.js r185 changed hole resolution, and Seedform still calls the deprecated path

In three.js r185, `SVGLoader.createShapes()` became a deprecated wrapper that logs a warning and returns `shapePath.toShapes()` ([SVGLoader.js](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/loaders/SVGLoader.js)). `ShapePath.toShapes()` was rewritten at the same time. It resolves holes with winding numbers ported from paper.js and honors the SVG `fill-rule` (`nonzero` by default, `evenodd` supported). It also skips degenerate subpaths and turns solids nested inside holes into new top-level shapes ([ShapePath.js r185](https://github.com/mrdoob/three.js/blob/r185/src/extras/core/ShapePath.js)). The old `toShapes(isCCW)` heuristic is what historically turned donut-shaped compound paths inside out ([three.js forum](https://discourse.threejs.org/t/svgloader-compound-shape-circle-with-hole-loads-inverted/25303)). Seedform pins three 0.186.1, and `src/generators/imported.ts` still calls `SVGLoader.createShapes(path)`. It gets the new algorithm plus a deprecation warning on every parse, so switching to `path.toShapes()` is a one-line fix.

The new code's point-in-polygon test is documented as valid only for non-self-intersecting polygons. Earcut triangulation removes only a duplicated closing point ([ShapeUtils.js](https://github.com/mrdoob/three.js/blob/dev/src/extras/ShapeUtils.js)). Self-intersections, duplicate points mid-contour and holes that touch the outline therefore still need cleaning. Ingestion should dedupe points within about 1e-6 of the logo's size and weld vertices with `mergeVertices` after extrusion. Users should be told to outline strokes and flatten compound paths before exporting. Spline gives the same advice for its "partial" SVG support: no duplicate points or open paths, and SVG 1.1 or a file flattened in Figma ([Spline docs](https://docs.spline.design/importing-content/how-to-import-content)). drei's `<Svg>` is the wrong tool for the logo. It builds flat `ShapeGeometry` through three-stdlib's loader with the deprecated call ([drei Svg.tsx](https://github.com/pmndrs/drei/blob/master/src/core/Svg.tsx)).

### Bevels and strokes are where silhouettes break

ExtrudeGeometry bevels by moving each contour vertex along its corner bisector. Each ring is offset by `bevelSize·sin(t·π/2) + bevelOffset`, and **no intersection test runs** ([ExtrudeGeometry.js](https://github.com/mrdoob/three.js/blob/dev/src/geometries/ExtrudeGeometry.js)). With the default `bevelOffset` of 0, the bevel grows the outline outward by `bevelSize`, which fattens thin strokes and closes small counters. That is Seedform's current behavior: bevel size is capped at 5% of logo size, with no offset. Setting **`bevelOffset = −bevelSize`** puts the outermost ring exactly on the SVG outline and insets the front cap instead, so the silhouette the viewer sees matches the brand file. The inward offset breaks once `bevelSize` exceeds roughly half the thinnest stroke or the smallest counter radius. The logo's 2D SDF measures this directly, because the interior distance along a stroke's centerline is half the stroke width, so the bevel slider can clamp itself per logo.

ExtrudeGeometry's defaults (depth 1, bevelThickness 0.2) are absolute units, so normalization has to come first. Seedform already scales the logo to a world size before extruding. Its mirror-then-flip-winding orientation fix is correct. A `rotateX(π)` after extrusion gives the same result without a negative determinant, which is slightly safer for BVH and CSG work, but that is cleanup rather than a fix.

Strokes cannot be extruded. `SVGLoader.pointsToStroke` produces a flat ribbon ([SVGLoader.js](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/loaders/SVGLoader.js)). Blender's SVG importer has the same limit: it ignores fills, strokes and gradients and imports outline curves only ([Blender Manual](https://docs.blender.org/manual/en/dev/files/import_export/svg_curve.html)). Seedform already detects stroke-only files (`strokeOnly`) but has nothing to do with them. It should ask for outlined strokes, or offer a flat emissive stroke mode.

### Multi-color logos need per-color merges and a single shared field

Ingestion should bucket SVG paths by fill color, extrude them, and merge per color, so an N-color logo costs N draw calls. It should also keep ExtrudeGeometry's built-in material groups: caps in group 0 and sides in group 1 ([ExtrudeGeometry.js](https://github.com/mrdoob/three.js/blob/dev/src/geometries/ExtrudeGeometry.js)). That split gives every color a `[capMaterial, sideMaterial]` pair, which is how the face stays brand-exact while the sides take a finish. SVG fills are sRGB, and SVGLoader parses them with `SRGBColorSpace`, so materials should be built from `path.color` rather than raw numbers. Colors that overlap in painter's order z-fight when extruded at the same depth. Seedform's per-path `layerGap` z-offset avoids that but shows visible steps from the side. Subtracting upper shapes from lower ones in 2D before extrusion is the clean alternative.

The SDF should be built once per logo, in 2D, and extruded analytically with `d3 = min(max(d2, w), 0) + length(max(d2, 0), max(w, 0))`, where `w = |z| − halfDepth` ([DDFEM](https://ddfem.readthedocs.io/en/latest/geometry_nb.html)). z should be clamped so very thin shapes do not produce a broken field ([incoherency.co.uk](https://incoherency.co.uk/notes/20250313.html)). Seedform's `src/lib/sdf.ts` already does this on the CPU. It uses an even-odd scanline fill, an exact Felzenszwalb–Huttenlocher distance transform on a 256-cell grid, bilinear sampling and the same extrusion operator. That is cheap enough to deform tens of thousands of vertices at build time.

One mismatch needs fixing. The mesh now follows the SVG's fill rule (nonzero by default), while the field fills raw contours with even-odd. A logo whose subpaths overlap in the same direction would get holes in the field where the mesh is solid. Building the field from the resolved shapes that `toShapes()` returns, each outer contour with its holes and unioned, removes the discrepancy. A GPU jump-flood build, whose cost depends on texture size rather than contour count ([demofox](https://blog.demofox.org/2016/02/29/fast-voronoi-diagrams-and-distance-dield-textures-on-the-gpu-with-the-jump-flooding-algorithm/)), is only worth adding if shaders need the field. Uploading the existing CPU grid as a float `DataTexture` serves the same purpose. Mesh-based SDFs built with three-mesh-bvh's `closestPointToPoint` ([three-mesh-bvh API](https://github.com/gkjohnson/three-mesh-bvh/blob/master/API.md)) are only needed for non-prismatic logos such as an uploaded GLB. For a crisp flat logo, msdfgen produces a multi-channel SDF from SVG offline. It reads only the last path in the file, so multi-path logos must be merged first ([msdfgen](https://github.com/Chlumsky/msdfgen)).

## Brand color survives only if the logo skips the grade pass

Physically based shading changes perceived color, which is exactly what bans on gradients, reflections and glow guard against. Holding the face color exact is the core technical requirement of a brand-faithful mode.

### Neutral tone mapping preserves color, but Seedform's grade stage changes it

Tone mapping alone is a solved problem. Khronos PBR Neutral maps `c_out = c_in − 0.04` for channels between 0.08 and 0.8 with **no hue shift**, so "any baseColor with R, G, and B values below 231 will be faithfully reproduced under even, white lighting." ACES and AgX lose saturation, the main complaint from e-commerce users ([Khronos PBR Neutral](https://github.com/KhronosGroup/ToneMapping/blob/main/PBR_Neutral/README.md); [model-viewer](https://modelviewer.dev/examples/tone-mapping)). Seedform's `GradeEffect` implements Neutral, AgX, ACES and Cineon in one post pass.

The remaining problem is specific to Seedform. The same pass goes on to apply contrast, saturation, hue rotation, shadows and highlights, split toning and fade. Grain, vignette, fringe and diffusion also run as post effects. Any look that grades the image therefore recolors the logo. Setting `toneMapped = false` on the logo material does not help. three.js applies renderer tone mapping only when drawing to the screen, and pmndrs postprocessing expects `NoToneMapping` with tone mapping done in an effect ([WebGLRenderer.js](https://github.com/mrdoob/three.js/blob/dev/src/renderers/WebGLRenderer.js); [postprocessing README](https://github.com/pmndrs/postprocessing)).

The fix is to give the post chain an anti-aliased logo mask. Inside the mask, the grade pass outputs the brand color directly, skipping tone mapping and grading for an unlit cap, or adds back Neutral's 0.04 offset for a lit one. Diffusion, grain, fringe and vignette are suppressed there too. Outside the mask, everything grades as before. A post-grade composite of a logo-only render achieves the same thing at the cost of an extra pass. The mask also feeds the QA gate described below.

### Offer four curated treatments, applied through the cap and side split

Seedform's material panel already exposes transmission, IOR, dispersion, iridescence and self-glow, so the open question is which combinations to offer for the logo. Four presets cover the precedents.

**Flat** is the default. The cap is an unlit material in the exact brand sRGB, and the sides use a darker shade of the same color. This is the treatment a strict guideline would accept.

**Extruded** adds a shallow depth with a brand-exact cap, physically shaded sides and a rim. The cap can be lit only under Neutral tone mapping with a neutral environment at exposure 1. Seedform's gel tints and neon rigs shift hue, so outside that setup the cap must stay unlit.

**Light** is the Windows 10 Hero analogue. The cap is emissive above 1.0, and bloom comes from the threshold. With `luminanceThreshold` near 1, emissive intensity of 2–6, `toneMapped={false}` and HalfFloat frame buffers, nothing else glows by accident ([react-postprocessing Bloom](https://react-postprocessing.docs.pmnd.rs/effects/bloom); [postprocessing README](https://github.com/pmndrs/postprocessing)). Bloom should be masked off the face so the glow sits around the mark rather than on it, which respects Autodesk's ban on logo glow. Seedform's fog, particles and a light-shaft pass (already on its backlog) supply the haze.

**Glass** is the expressive option, and it carries real costs. Built-in transmission renders every opaque object a second time per frame into a target of at least 4× MSAA HalfFloat, regenerates mipmaps each frame, and **cannot see other transmissive objects** ([WebGLRenderer.js](https://github.com/mrdoob/three.js/blob/dev/src/renderers/WebGLRenderer.js)). In looks like Prism Sheets or Halo Glass, the glass ribbons would therefore vanish from the logo's refraction. Setting `transmissionResolutionScale` to 0.5 (r172+) is the main cost lever. drei's `MeshTransmissionMaterial` can see other glass, but it adds a render pass per material unless the buffer is shared ([drei docs](https://github.com/pmndrs/drei/blob/master/docs/shaders/mesh-transmission-material.mdx)). Glass legibility depends on whatever sits behind it, so this preset should keep a brand-colored cap and put glass on the sides and bevel. Iridescence costs only shader math, but its hue shifts with view angle ([MeshPhysicalMaterial.js](https://github.com/mrdoob/three.js/blob/dev/src/materials/MeshPhysicalMaterial.js)), so it belongs on sides only.

Palette matching should run from the brand to the scene, not the other way. Bloom does not recolor the Windows mark to suit the scene; it derives the scene from Windows blue. Seedform's palette generator already picks analogous, complementary, triad, mono or split schemes from a seed (`src/lib/color.ts`). Anchoring that scheme on the brand color, then rejecting palettes whose surround color near the logo fails the contrast gate, gives seed variety that still reads as on-brand.

Export behaves differently per format. GLB keeps the logo's physical materials through KHR extensions for transmission, volume, IOR, dispersion, iridescence and emissive strength ([GLTFExporter.js](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/exporters/GLTFExporter.js)). USDZExporter has no transmission output ([USDZExporter.js](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/exporters/USDZExporter.js)), so a glass logo needs an opaque USDZ variant. Seedform's generators build geometry on the CPU, so any SDF deformation done at build time exports with no extra work.

### Light the logo as its own subject

Product photography separates a hero with a rim or back light that draws a crisp edge against the background ([Visual Education](https://visualeducation.com/class/rim-lighting-product-photography/comment-page-1/)). Blender's light linking makes this explicit. A light can be restricted to chosen objects, and the manual's own example is a rim light that lights only a character while nothing casts shadows from it ([Blender Manual](https://docs.blender.org/manual/en/4.5/render/lights/light_linking.html)). three.js has no per-light include lists. The equivalent is a hero-only Fresnel rim term in the logo's side material, which Seedform's existing edge-glow code can supply, plus a radial backdrop gradient centered behind the logo for figure-ground separation. In faithful mode, the cap should not receive shadows from generated forms, because a shadow across the face is a recolor.

## Center the logo, size it by the short side, and fix the camera

### Composition research favors the center for symmetric marks

Palmer, Gardner and Wickens found a robust center bias in where people prefer forward-facing, symmetric objects to sit. The rule of thirds held mainly for objects with a facing direction, and even then people preferred them offset so they face into the frame ([Palmer Lab](https://palmerlab.berkeley.edu/spatial.html)). Logos are almost always forward-facing and often near-symmetric, so the default should be **exact frame center for every aspect ratio**. The inward bias then applies to the surround: ribbon flow, tube sweeps and the heavier mass of a cluster should point into the center or wrap around it. Asymmetry belongs in the surround, for example a heavier diagonal, which keeps a centered image from feeling static. Broadcast practice also keeps the center fixed: EBU R 95 says the image center "retains its position throughout all production processes" ([EBU R 95](https://tech.ebu.ch/docs/r/r095.pdf)). Tyler Hobbs's Fidenza treats a margin of negative space as an explicit, randomizable feature ([Tyler Hobbs](https://www.tylerxhobbs.com/words/fidenza)). Seedform should treat the logo's clear zone the same way, with a seeded radius that never drops below the brand's clear-space rule.

### A centered logo clears every overlay band

EBU R 95 sets action safe at 3.5% and graphics safe at 5% per edge; action safe is 67 px on a 1920-pixel-wide frame ([EBU R 95](https://tech.ebu.ch/docs/r/r095.pdf)). Wallpaper overlays have no official specifications, only third-party figures:

- The iPhone clock and Dynamic Island take roughly the top 200 px, and the home indicator the bottom 100 px, of a 1170 × 2532 screen ([wallpapers.com](https://wallpapers.com/article/iphone-wallpaper-sizing-guide/)).
- The default Windows 11 taskbar is 48 px tall at 1080p ([Tom's Hardware](https://www.tomshardware.com/uk/how-to/change-taskbar-icon-size-windows-11)).
- Stories and Reels UI covers about 14% at the top, 35% at the bottom and 6% at each side. Sources disagree on the bottom figure ([Socialync](https://www.socialync.io/tools/safe-zones/instagram-stories); [AdNabu](https://blog.adnabu.com/meta-ads/meta-safe-zones/)).

A centered logo clears all of these. Only a Reels-style export argues for moving it: there the clear zone's center sits 39.5% from the top, so a social-video preset should raise the logo by about 10% of frame height. Seedform's thirds-guide overlay (the G key) is the natural place to add these bands as toggleable guides.

### Fix the camera position per seed and solve FOV per aspect

The logo should be sized against the output's **short side**. With that rule, 1920 × 1080, 1080 × 1920, 2560 × 1080 and 1080 × 1080 all show the logo at the same pixel size. I propose a maximum logo dimension of 15–35% of the short side, defaulting to about 22%. No source gives a number, so this is a starting point to tune. Cropping one 16:9 master instead of re-rendering would be far more limiting: only a central box about 0.56 H wide and 0.76 H tall survives both a 9:16 and a 21:9 crop (0.5 H tall if 32:9 is included). Those figures are hard ceilings, not targets.

Seedform's camera currently frames the composition. The Frame command fits the generated scene's bounding sphere to the smaller of the vertical and horizontal FOV, and looks store a fixed camera pose. With a logo in the scene, the logo's on-screen size would then depend on how far each seed's forms spread. In three.js the vertical FOV is the fixed one, so the horizontal FOV shrinks in portrait, `hfov = 2·atan(aspect·tan(vfov/2))`, and usually becomes the binding constraint ([three.js forum](https://discourse.threejs.org/t/functions-to-calculate-the-visible-width-height-at-a-given-z-depth-from-a-perspective-camera/269)). The better rule is to **fix the camera position for a seed and solve the FOV per aspect** so the logo hits its target share of the short side:

```ts
// Vertical FOV (degrees) that makes the logo's largest side span `frac` of the short side.
function logoFov(logoMax: number, dist: number, aspect: number, frac = 0.22) {
  const span = logoMax / frac;                          // world length of the short side at the logo plane
  const visibleH = aspect >= 1 ? span : span / aspect;  // portrait: the short side is the width
  return THREE.MathUtils.radToDeg(2 * Math.atan(visibleH / (2 * dist)));
}
```

This fixed-distance approach has a property that matters more than preserving parallax: **the view rays from the camera through the logo do not depend on FOV**. Which forms sit in front of the logo, and how much of it they cover, is therefore identical at 16:9, 9:16 and 21:9. The research notes flag that a world-space exclusion tuned at 16:9 can fail at 9:16 when the camera re-frames. That failure cannot happen here, because only the frame edges change.

The user's focal-length control becomes a dolly zoom: a longer lens moves the camera back and narrows the FOV, which flattens perspective on the silhouette while the logo's size stays put. Isometric mode sets orthographic zoom from the logo's height in the same way. For the Reels preset, `camera.setViewOffset` can shift the logo on screen without moving the camera, which keeps occlusion unchanged too; this API's behavior should be verified on r186. In faithful mode, orbit and turntable should be limited to a few degrees, because Autodesk bans angled marks and Spotify bans rotated ones.

### The scene moves and the mark stays still

Microsoft tells third parties not to animate its marks, and Google's Dots move only along fixed arcs with standard easing ([Microsoft](https://www.microsoft.com/en-us/legal/intellectualproperty/trademarks); [Google Design](https://design.google/library/evolving-google-identity)). Bloom's team wanted ambient morphing, but in a symbol, not a logo ([Windows Experience Blog](https://blogs.windows.com/windowsexperience/2021/10/06/windows-11-blossoms-with-bloom-a-new-symbol-for-a-new-operating-system/)). Seedform's motion currently applies Float to every non-still item and slightly rotates a whole-scene Drift group. The logo must live outside that group and be flagged `still`, with at most a 1–2% breathing scale over the full loop (my suggestion).

Seedform's motion includes a ripple that travels through ribbons, cloth and blobs, and it can carry geometry into the keep-out mid-loop. Its amplitude should be multiplied by a smoothstep of the SDF distance, and the keep-out check must cover the union of all sampled loop frames. WCAG 2.2 requires a pause mechanism for auto-playing motion that lasts more than five seconds alongside other content, and caps flashing at three per second ([WCAG 2.2](https://www.w3.org/TR/WCAG22/)). The live preview should honor `prefers-reduced-motion`. Specular glints that sweep across the logo's surround should stay slow and be included in the per-frame contrast check.

## One logo distance field drives avoidance in all six generators

### Every DCC tool solves this with a falloff plus a push

Every DCC tool builds "forms around a hero" from the same two parts: a falloff around the hero, plus a push away from it.

- **Cinema 4D** has no single avoid effector.
  - Push Apart separates clones from each other, not from the logo. It "is not always able to find a suitable solution" and gets jumpy when animated, so Maxon recommends following it with a Delay effector ([Maxon Push Apart](https://help.maxon.net/c4d/2027/en-us/Content/html/OEPUSHAPART.html)).
  - A Volume effector or Point Object field layer gives an influence region shaped like a closed mesh ([Maxon Volume](https://help.maxon.net/c4d/s22/us/html/OEVOLUME.html)).
  - A Spline Field in Radius mode makes a tube of influence that falls to zero at the radius ([Maxon Spline Field](https://help.maxon.net/c4d/2027/en-us/Content/html/FLSPLINE.html)).
  - The Collision deformer dents or bulges geometry where a collider touches it, "without a full simulation" ([Maxon Collision](https://help.maxon.net/c4d/2027/en-us/Content/html/OCACOLLISIONDEFORMER.html)).
  - A real drape needs a Cloth tag plus a Collider tag, or the cloth "won't know what surface to drape onto" ([Maxon Cloth](https://help.maxon.net/c4d/2027/en-us/Content/html/5954.html)).
- **Houdini** converts the logo to an SDF volume, positive outside and negative inside, and pushes points along its gradient ([SideFX docs](https://sidefx.com/docs/houdini/nodes/dop/volume.html)).
  - Adding "the sdf's gradient multiplied by the absolute value of the sdf value" moves interior points to the surface ([SideFX forum](https://www.sidefx.com/forum/topic/50572)).
  - Pushing points along volume gradients is a common way to make curves flow around objects ([SideFX forum](https://www.sidefx.com/forum/post/331604)).
  - For flowing paths, artists advect through curl noise. It is divergence-free and can be shaped to respect solid boundaries ([Bridson et al. 2007](https://www.dneg.com/wp-content/uploads/2022/11/2007.pdf)).
  - Vellum Drape settles cloth over a shape offline ([SideFX](https://www.sidefx.com/docs/houdini/examples/nodes/sop/vellumdrape/CorrectOverlapDrape.html)).
- **Blender Geometry Nodes** uses Geometry Proximity with Map Range "to create a falloff with a maximum distance" ([Blender Manual](https://docs.blender.org/manual/es/3.6/modeling/geometry_nodes/geometry/sample/geometry_proximity.html)).
  - The same pair bends curves around a collider ([Blender Artists](https://blenderartists.org/t/geonodes-bending/1535311)).
  - Poisson Disk scattering takes Distance Min and per-face Density inputs, and a proximity-driven density turns those into exclusion zones ([Blender Manual](https://www.blender.org/manual/en/modeling/geometry_nodes/point/distribute_points_on_faces.html)).
- **Spline** (spline.design) shows the user-facing baseline: import the SVG, extrude it, apply a material (glass is common), combine with booleans and animate with states. It has no procedural avoidance at all ([Spline docs](https://docs.spline.design/importing-content/how-to-import-content); [Splinetime3D](https://splinetime3d.substack.com/p/how-to-create-a-3d-logo)).

Seedform's advantage over Spline is that avoidance can be automatic.

In real time, the shared primitive is a short CPU loop that runs at build time, which keeps it deterministic and exportable:

```ts
// Push points out of the keep-out, then smooth so the detour reads as designed.
for (let it = 0; it < 3; it++) {
  for (const p of points) {
    const d = keepOut(p);                                   // signed distance incl. clearance
    if (d < 0) p.addScaledVector(gradient(keepOut, p), -d); // central differences, 6 taps
  }
  laplacianSmooth(points, 0.5);
}
resampleByArcLength(points);
rebuildFrames(points); // parallel transport, so ribbon twist does not snap
```

Seedform's generators already share one sweep routine (`src/generators/sweep.ts`). Applying this push to the centerline before sweeping covers Folds, Sweeps and the Silk ribbon in one place.

Two refinements matter. First, curl noise modulated by plain distance kinks near concave obstacles, which is why Ding and Batty developed a differentiable variant ([Ding & Batty 2023](https://cs.uwaterloo.ca/~c2batty/papers/Ding2023/Differentiable_Curl_Noise.pdf)). Letters with counters are exactly that case. Flow fields should use a blurred SDF or a convex proxy, such as a rounded rectangle or ellipse fitted to the logo; a sphere is too loose for wide wordmarks. The exact SDF then does only the final push. Second, for blob merges, Inigo Quilez's polynomial smooth minimum is the fastest variant, and its `k` maps directly to the width of the fillet ([Inigo Quilez](https://iquilezles.org/articles/smin)).

### The keep-out region is a view cone, not a sphere

A shell around the logo is not enough, because legibility is decided along the camera's view rays. The keep-out should be the union of two regions:

- a 3D shell of clearance R around the extruded logo (the SDF);
- a cone running from the camera through the logo's silhouette, widened by a screen-space margin, covering everything in front of the logo plane.

The cone test is cheap: project the point onto the logo plane through the camera center and sample the 2D field there. A point inside the cone is either pushed sideways out of it or pushed back behind the logo plane, where it reads as depth rather than occlusion. The camera position is fixed per seed, so this cone is the same for every export aspect. Forms behind the logo may pass behind its silhouette freely, which creates depth layering. The contrast gate catches the case where a form behind the logo matches its color.

### Recipes per generator

When a logo is present, generators should give up their own hero. Horizon's orb and Still Life's accent object compete with the logo for attention, and the salience check will fail seeds where they win.

| Generator | Faithful default | Expressive options | DCC analogue | Real-time cost |
|---|---|---|---|---|
| **Folds** (stacked ribbons on one spine) | Push the shared spine out of the keep-out, smooth and re-sample. Every ribbon inherits the detour, so the stack parts around the logo. Flow points toward center | Lens split: ribbons above center pushed up, those below pushed down. Weave: alternating z-bumps whose front passes stay in the edge band. Spine grown as a streamline of SDF-aware curl noise | C4D Volume/Point Object field with a push; Spline Wrap with a rail | One CPU pass per build |
| **Silk** (cloth, wave sheets) | Cloth flows behind the logo plane and drapes over an invisible proxy, so its folds frame the mark, or a fold is pinned to open at center | Heightfield drape over the logo itself for reveal stills (raycast or extruded 2D SDF, then a blur clamped above the collider). Short seeded position-based dynamics (PBD) run once, then frozen. Collision-deformer dent | C4D Cloth + Collider tags; Houdini Vellum Drape; C4D Collision deformer | Heightfield: one pass. PBD on a 64²–96² grid: estimated tens of ms, not benchmarked |
| **Fluid** (noise blobs) | Blob centers placed where SDF ≥ blob radius + margin, then a vertex push so blobs bulge away from the logo | Smooth-min merge, with fillet width `k` and the blend factor driving a material mix. Merge only behind the logo so the face stays clean | C4D Smooth Minimum node; Collision deformer | Push: trivial. Merge: needs raymarching or marching cubes |
| **Still Life** (primitive clusters) | Variable-radius Poisson placement with SDF(c) ≥ r + gap, push-apart relaxation with the logo as a fixed obstacle, then gravity settle. Crescent or ring layout leaves the camera-facing sector open. Pareto size mix | Logo as the plinth's hero, with primitives resting on its top | C4D Push Apart; Blender Poisson Disk with proximity-driven density | Once per seed |
| **Horizon** (hills, orb, water) | Logo takes the orb's place at center ("Orb across" locked to 0), flat or emissive, and the water mirrors it. Front hill layers stay below the logo's base in screen space | Logo as a monolith rising from the terrain via smooth-max, or standing on a flattened mesa. Logo slotted between hill layers so fog tints it consistently | None found; standard compositing | Trivial |
| **Sweeps** (tubes on splines) | Torus-knot or Lissajous orbits whose major radius clears an ellipse fitted to the logo, then the SDF push for the exact shape | Over-under weave with front passes kept in the edge band. Helices on an enclosing cylinder. Routing through letter counters (needs hole detection from the SDF) | C4D Wrap and Spline Wrap; Blender proximity bending; Houdini gradient push | One CPU pass per build |

### Depth and occlusion rules

Foreground forms may cross the logo only through an outer edge band of its silhouette, measured with the screen-space 2D SDF, and never across its interior. Forms behind the logo plane are unrestricted. Three depth layers give the image depth: a far background, a midground plane holding the logo, and optional foreground framers near the edges. Depth of field focused at the logo's camera distance softens the framers without touching the mark.

Rendering the logo last with `depthTest = false` forces it to be visible, but it breaks depth of field, ambient occlusion and transmission. It is a last resort, not a design tool.

Booleans that cut the logo into a slab or a sheet of cloth (Spline's subtract mode) belong in a one-shot step with three-bvh-csg. That library is fast but marked experimental, and it requires two-manifold input ([three-bvh-csg](https://github.com/gkjohnson/three-bvh-csg)). Never run CSG per frame.

## Seeds vary the surround while a measured gate catches the misses

### Shape the distributions so bad seeds are rare by construction

Long-form generative art has Seedform's exact problem. Every output goes straight to a collector with no curation, so bad results must be "extremely rare" and good ones must come "dependably" ([Tyler Hobbs, long-form](https://www.tylerxhobbs.com/words/the-rise-of-long-form-generative-art)). Hobbs's method is to render large batches, find the weakest outputs, and fix or remove the parameter regions behind them, judging the program by its best, worst and average results. His tools are:

- Gaussian distributions for values that should cluster with some outliers, bounded because a Gaussian is not;
- Pareto-like distributions for "a balance of different sized objects";
- weighted discrete features ([Hobbs, distributions](https://www.tylerxhobbs.com/words/probability-distributions-for-algorithmic-artists)).

Fidenza is built in layers: flow field, then shapes, then color, then variations. It assigns per-palette color probabilities and tiered scale rarities, and exposes collision checking as a feature with No Overlap as the default ([Fidenza](https://www.tylerxhobbs.com/words/fidenza)).

For Seedform, that becomes a seed hierarchy:

1. **Logo transform:** draws on no seed at all.
2. **Global composition:** drawn first from the main seed. This covers mass placement and its diagonal, the camera angle within a bounded cone around the front view, a palette within brand bounds, and a clear-zone radius above the brand minimum.
3. **Details:** drawn from sub-streams such as `createRng(seed, 'folds:detail')`. Seedform's labeled RNG already supports this. Changing a detail never moves the layout, and a retry can re-roll details while keeping the composition.

Parameters that push mass toward the center, such as spread, scale and density, should come from Gaussians clamped near ±2σ. Cluster sizes should come from a Pareto mix, so a few large forms frame the center and many small ones fill the edges. If the user unlocks the logo treatment for Shuffle, it should be a weighted pick from the curated presets and never a continuous parameter. MIT Media Lab's lesson is that unbounded variation of the mark itself stops it from unifying anything.

### What the seed may and may not touch

| Rule | Faithful default | Expressive opt-in | Basis |
|---|---|---|---|
| Silhouette | Exact SVG outline, bevel inset, never deformed by seed or motion | Same | Autodesk, Spotify and MIT bans; MIT Media Lab history |
| Face color | Exact sRGB, bypasses tone mapping and grade | Lit, glass or iridescent sides; cap stays exact unless the user overrides it | Autodesk and Google color rules |
| Orientation | Screen-parallel; orbit and turntable limited to a few degrees | Small yaw for depth | Autodesk "angle," Spotify "rotate" |
| Clear space | Keep-out ≥ 0.5× logo height in screen space, editable to the brand's own rule | Edge-band crossings for weaves | Spotify, Google, Vercel, Autodesk |
| Occlusion | Nothing in front of the logo | Edge band only, within budget | Spotify busy-area ban; cropping bans |
| Effects on face | No glow, reflection, shadow, texture or pattern | Glow behind, rim on sides | Autodesk |
| Contrast | Gate at WCAG 3:1 or APCA Lc 45 against the surround | Same gate | WCAG 1.4.11 by analogy; Spotify, Google |
| Motion | Static | ≤ 1–2% breathing | Microsoft, Google |

### Five measurements from one logo mask

Every check needs a logo mask, and a 3D renderer can produce one exactly. In WebGL, render a 128 × 128 target twice:

1. Only the logo layer, in white. This gives the total logo pixel count.
2. The full scene with `scene.overrideMaterial` set to black and the logo in white. This gives the visible logo pixel count.

The override also skips the transmission pass, which keeps the check cheap ([WebGLRenderer.js](https://github.com/mrdoob/three.js/blob/dev/src/renderers/WebGLRenderer.js)), and `readRenderTargetPixelsAsync` avoids GPU stalls. WebGPU occlusion queries are binary per object, so they cannot measure partial coverage ([three.js webgpu_occlusion](https://github.com/mrdoob/three.js/blob/dev/examples/webgpu_occlusion.html)). CPU raycasts against a BVH miss geometry that shaders displace.

No published source ties any of the following thresholds to logo legibility, so every value is a proposal to calibrate.

| Metric | How | Proposed pass |
|---|---|---|
| Occlusion | 1 − visible ÷ total logo pixels; weight translucent occluders by alpha | ≤ 2% with a wordmark, ≤ 5% symbol-only |
| Contrast | Median logo luminance vs 10th/90th percentile of a ring (mask dilated by 8–15% of logo height). WCAG ratio is (L1 + 0.05) / (L2 + 0.05). Logos are exempt from SC 1.4.3, but SC 1.4.11 asks 3:1 for essential graphics ([WCAG 2.2](https://www.w3.org/TR/WCAG22/)). APCA's draft guidance puts large text at Lc 45, and Bridge-PCA sets Lc 60 for logotypes ([APCA](https://github.com/Myndex/apca-introduction); [bridge-pca](https://classic.yarnpkg.com/en/package/bridge-pca)) | ≥ 3:1 or Lc 45, Lc 60 preferred; also check the worst 10% of ring pixels |
| Size | Logo bounding box ÷ short side; box inside the 5% graphics-safe inset | 0.15–0.35 |
| Salience | Spectral-residual saliency ([OpenCV](https://docs.opencv.org/3.3.0/df/d37/classcv_1_1saliency_1_1StaticSaliencySpectralResidual.html)) or UMSI, a model trained on posters, UIs, infographics and photos ([arXiv](https://arxiv.org/pdf/2008.02912)); neither is validated on abstract 3D renders | Saliency share in the logo box ≥ 2× its area share; global peak inside the box |
| Clutter | Feature Congestion, built on a model of how hard it is to add an attention-grabbing item to a display, which is exactly the "can the logo pop" question ([MIT DSpace](https://dspace.mit.edu/handle/1721.1/37593); Python port on [PyPI](https://pypi.org/project/visual-clutter/1.0.6)) | Ring clutter below frame clutter; below the 90th percentile of human-approved seeds |

Every metric runs on each export aspect and on 8–16 frames sampled across the loop, and the worst case decides. Calibration means rendering 200–500 seeds per look, having a person mark each pass or fail, and setting thresholds to reach about 95% precision on "pass."

### Retries must stay reproducible across devices

When a seed fails, the gate retries on `hash(seed, attempt)` up to about eight times, then falls back to a known-safe parameter subset such as lower density or a larger clear radius. A retry rate above roughly 5% for a look means its parameter ranges need retuning, not more retries.

One trap is specific to a browser tool. GPU-measured metrics differ slightly across devices and drivers, so a borderline seed could accept attempt 0 on one laptop and attempt 1 on another. The "same seed" would then produce different scenes. The accept/reject decision should therefore rest on deterministic CPU geometry: the overlap of every generated vertex with the view cone, sampled over the loop. The GPU mask metrics then serve as an on-screen legibility badge and as offline calibration data. The resolved attempt number should be written into the look document and the contact-sheet frame, so a saved look never depends on re-running the gate.

A headless batch makes Hobbs's manual QA loop repeatable. It renders 200–1000 seeds per look at all four aspects, sorts them by each metric, and shows the worst 2–5% as a contact sheet. This extends the visual-regression and seed-grid ideas already on Seedform's backlog.

## Conclusion

The research turns a rendering problem into a question of restraint. Seedform's references come from a company that, with one photographed exception, kept its own logo out of its wallpapers and carried the brand through color and a centered form instead. Adding a logo to that style works only if the generator treats the mark as an immovable, unshaded fact and spends all of its variety on the frame around it. Three engineering choices follow from combining the findings, though no single source states them. Fixing the camera position per seed makes occlusion independent of aspect ratio, so one keep-out serves every export. Placing the brand-color guarantee in the post chain rather than in materials is the only way it survives Seedform's grade stage. Gating seeds on CPU geometry rather than GPU pixels keeps "same seed, same scene" true across machines.

What remains unknown is quantitative. No source gives a logo-to-frame ratio, an occlusion budget, a contrast floor for logos on imagery, or a maximum yaw before recognition drops, so every threshold here is a starting value. The QA harness's first deliverable should therefore be calibration data: a few hundred human-labeled seeds per look. That data will show where the thresholds actually sit and which generators need narrower parameter ranges.

## A prioritized build plan for Seedform

The plan is ordered so each phase ships something usable and later phases build on shared pieces. P0 makes the logo a correct, invariant hero. P1 makes every generator respect it. P2 adds the automatic gate and calibration. P3 adds the expressive integrations, which carry the most risk to legibility. File paths refer to the current repository.

| # | Priority | Work | Where | Done when |
|---|---|---|---|---|
| 1 | P0 | Make the logo a scene layer independent of generators. Add `doc.logo` (SVG text, size fraction, treatment, clear space, brand colors), which Shuffle never touches. Render it outside the Drift group, flagged `still`, with role `hero` and no received shadows. Generators' own heroes (orb, accent) step down when a logo is present | new `src/logo/`; `src/state/doc.ts`, `sections.ts`; `src/scene/SceneContents.tsx` | The logo appears with every generator, and seeds, Shuffle and motion never change its transform |
| 2 | P0 | Fix ingestion: `path.toShapes()`; `bevelOffset = −bevelSize` with a per-logo clamp from SDF thickness; bucket and merge by color; cap/side material groups; dedupe plus `mergeVertices`; a clear message for stroke-only files | shared `src/logo/ingest.ts`, reused by `src/generators/imported.ts` | Test SVGs with holes, nested solids, multiple colors and thin strokes match a rasterized SVG silhouette (IoU ≥ 0.99) |
| 3 | P0 | Logo-centric camera: fixed position per seed, FOV solved per aspect for the short-side fraction, orthographic zoom from logo height, orbit and turntable limits in faithful mode | `src/scene/CameraRig.tsx`, `bridge.ts` | The logo's pixel size is identical across 16:9, 9:16, 1:1 and 21:9 exports |
| 4 | P0 | Brand-exact face: pass an anti-aliased logo mask into the grade pass; inside it, bypass tone mapping, grade, grain, fringe, diffusion and vignette | `src/scene/effects/GradeEffect.ts`, `Effects.tsx` | A sampled cap pixel matches the brand sRGB within one code value under all 12 starting looks |
| 5 | P0 | Shared field: build the `sdf.ts` field from resolved shapes, and expose the logo transform, 2D field, extruded SDF, clearance and view-cone keep-out in `GenContext` | `src/lib/sdf.ts`, `src/generators/types.ts` | A unit test shows no false holes for a nonzero-overlap logo; the cone test agrees with the projected mask |
| 6 | P1 | Centerline push, smoothing and frame rebuild in the shared sweep, adopted by Folds, Sweeps and the Silk ribbon; ripple amplitude attenuated by the SDF | `sweep.ts`, `folds.ts`, `sweeps.ts`, `silk.ts`, motion code | Zero vertices inside the keep-out across 16 loop frames for 500 seeds per look |
| 7 | P1 | Placement generators: Still Life Poisson exclusion, relaxation and crescent layout; Fluid center push and vertex bulge; Horizon logo-as-orb at center with water reflection and front hills below its base; Silk draped over a framing proxy | `stilllife.ts`, `fluid.ts`, `horizon.ts`, `silk.ts` | Same as #6, and the salience check passes on ≥ 95% of seeds |
| 8 | P1 | Treatment presets (Flat default, Extruded, Light with bloom masked off the face, Glass with brand cap and glass sides at `transmissionResolutionScale` 0.5), a hero-only rim term, and a brand-anchored palette mode | `src/scene/materials.ts`, `Lighting.tsx`, `src/lib/color.ts` | Each preset passes the gate on all 12 starting looks |
| 9 | P2 | Runtime gate: a CPU view-cone overlap check decides retries (`hash(seed, attempt)`, ≤ 8, then a safe fallback); a GPU 128² mask pass feeds a legibility badge; the resolved attempt is stored in the look JSON and contact sheet | new `src/logo/gate.ts`; `src/scene/Capture.tsx`; `doc.ts` | The same seed resolves to the same scene on two different GPUs |
| 10 | P2 | Offline QA harness: headless batch over seeds × aspects × loop frames, worst-percentile contact sheets, retry rate per look, human labels for calibration | `scripts/`, vitest | Thresholds calibrated on ≥ 200 labeled seeds per look, with retry rate < 5% |
| 11 | P2 | Safe-area guides (EBU 5%, phone clock and dock, taskbar, Reels) on the G overlay; a wallpaper-pack export using per-aspect FOV; a Reels preset that raises the logo about 10% | `src/scene/Viewport.tsx`, `src/ui/ExportPanel.tsx` | One click exports every aspect with an identical logo size |
| 12 | P3 | Expressive integrations: Folds weave and lens split; Sweeps over-under and through counters; Fluid smooth-min merge; Silk seeded PBD drape; SDF-aware curl-noise spines; a CSG cut-in mode; an MSDF flat logo; saliency and clutter metrics; an opaque USDZ variant for glass logos | the generators, `exporters.ts` | Each ships behind the gate with its own occlusion budget |
