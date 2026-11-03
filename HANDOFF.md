# Handoff: Formscape (repo `3d-scenes`)

Formscape is a browser tool that grows abstract 3D scenes from a seed. A designer picks a shape generator and steps through seeds until a composition works. They then tune palette, material, pattern, light, backdrop, lens and a seamless motion loop, and can add their own SVG logo as the centerpiece. The finished scene leaves as a PNG, a wallpaper pack, an MP4 loop, a 3D file (GLB/glTF/USDZ/OBJ/STL) with an optional Blender kit, or a self-contained web embed. It's a client-only React and three.js app with no backend. `README.md` says Vercel deploys every push to `main` to [formscape-3d.vercel.app](https://formscape-3d.vercel.app). It's under active development: 33 commits, one of them a merge, between 2026-10-26 and 2026-10-29, and nothing since.

| | |
|---|---|
| Repo | `dneath/3d-scenes` |
| Default branch | `main` |
| Snapshot | `456cb1d` (2026-10-29) |
| Handoff written | 2026-11-03 |
| Status | Live web tool, version 0.1.0, active development |

## Start here

- The repo has no `AGENTS.md`, `CLAUDE.md` or `.claude/` folder, so the rules live in ordinary docs. Read them in this order:
  1. [`README.md`](README.md) for features, scripts and the "How it's built" architecture notes.
  2. [`docs/DESIGN.md`](docs/DESIGN.md) for the binding visual rules: ember accent, ban list, opaque panels, and only `transform` and `opacity` animate.
  3. [`BACKLOG.md`](BACKLOG.md) for what's next.
- To prove the repo works, run `npm ci && npm test && npm run build`. `build` also builds the embed player and runs the typecheck.
- Don't edit `src/toolcraft/ui/`. It's a vendored copy of the Toolcraft UI kit, kept unedited so it can be refreshed ([`src/toolcraft/README.md`](src/toolcraft/README.md)). Restyle it from [`src/styles/app.css`](src/styles/app.css).
- Don't rename the `seedform.*` localStorage keys (`src/state/store.ts:13`, `src/state/library.ts:9`, `src/state/palettes.ts:6`). They keep users' autosave, saved looks and palettes across the two product renames. `src/embed/sceneFile.ts:12` still reads the old `seedbed-scene` format for the same reason.
- Don't hand-edit `src/assets/looks/*.webp`. `scripts/render-look-previews.cjs` generates them.
- A seed must always rebuild the same geometry. `src/generators/generators.test.ts` holds that, and so do the saved looks.
- The editor and the web embed share one scene. The way to check a render change is `scripts/check-export-parity.cjs`; see Setup.

## What the product is

`docs/DESIGN.md` describes the user as a brand or visual designer at a large monitor, with Blender or Cinema 4D open beside the app. They flip through seeds looking for a frame worth keeping, push its look, and leave with a 4K PNG or a GLB that opens on the same framing. The README names the visual targets as the microsoft.design wallpapers: folded ribbons, wave sheets, glass, still lifes and landscapes.

Main features, all described in detail in `README.md`:

- **Starting looks.** 21 tuned scenes in `src/state/looks.ts`, each with a rendered thumbnail. Picking one keeps your logo and Interaction settings (`src/state/store.ts`, `applyLook`).
- **Ten seeded generators.** Folds, Silk, Fluid, Still Life, Stage, Strata, Horizon, Terraces, Sweeps, and Your file (an SVG extrusion, or a GLB/glTF/OBJ/STL/PLY/FBX import). They're registered in `src/generators/index.ts`.
- **Seed, Shuffle and locks.** Shuffle re-rolls every unlocked section within the ranges its parameter definitions allow (`src/state/shuffle.ts`).
- **My looks and My palettes.** Saved in browser localStorage only (`src/state/library.ts`, `src/state/palettes.ts`).
- **Contact sheet.** Every seed, shuffle or look gets photographed under the artboard. Click a frame to restore it.
- **Logo.** You add an SVG and it becomes the centerpiece. Generated forms make room for it, its face keeps the file's exact colors after the grade, and it has treatments (Flat, Extruded, Light, Glass). It also has a contrast check, a "find a clearer seed" search, free placement with a viewport gizmo, and guides. The code is in `src/logo/`.
- **Surface, Light, World and Lens tabs** in the right rail. Lens includes the Interaction settings for the web embed: pointer follow, phone tilt, drag and scroll.
- **Motion.** A seamless loop of 4 to 30 seconds (`src/scene/motion.ts`).
- **Export tab.** PNG sizes, wallpaper pack (.zip), MP4 loop through WebCodecs (WebM fallback in `src/scene/loopVideo.ts:35`), 3D files with a baked motion loop, the Blender kit, the web embed, and the Look JSON (`src/ui/ExportPanel.tsx`).
- **Keyboard shortcuts.** The list is in `README.md` and `src/ui/Shortcuts.tsx`.

The app runs in three places:

- **The website.** `vercel.json` uses `npm ci` and `npm run build` and serves `dist`. It caches `/assets/*` as immutable and permanently redirects the old `seedbed-mu.vercel.app` host to `formscape-3d.vercel.app`.
- **A single-file claude.ai artifact**, built by `npm run build:artifact`. `src/lib/save.ts` detects `window.claude` and routes downloads through the artifact viewer, which only accepts some file extensions, so 3D files get zipped there.
- **The `<formscape-scene>` web embed**, which users place on their own sites.

## Tech stack

| Layer | Choice | Version | Notes |
|---|---|---|---|
| Language | TypeScript | 6.0.3 | `strict`, `noUnusedLocals`, `noUnusedParameters` (`tsconfig.json`). `vite.player.config.ts` isn't in `include`. |
| UI framework | React, react-dom | 19.2.9 | Rendered in `StrictMode` (`src/main.tsx`) |
| Build | Vite, @vitejs/plugin-react | 8.3.4, 6.0.1 | Two configs: the app (`vite.config.ts`) and the embed player (`vite.player.config.ts`) |
| 3D | three | 0.186.1 | `@types/three` 0.186.0 |
| React 3D | @react-three/fiber, @react-three/drei | 9.8.1, 10.7.9 | |
| Post effects | postprocessing, @react-three/postprocessing | 6.39.5, 3.1.3 | Custom effects in `src/scene/effects/` |
| State | zustand | 5.0.15 | Document store, library, assets, bridge stores |
| Styling | Tailwind CSS, @tailwindcss/vite, tw-animate-css | 4.3.3, 4.3.3, 1.4.0 | Theme in `src/styles/app.css`, stage tokens in `src/styles/tokens.css` |
| UI kit | Toolcraft UI kit, vendored source | from `@pixel-point/toolcraft` 0.0.26 (MIT) | `src/toolcraft/ui/`. Pulls in @base-ui/react 1.9.0, class-variance-authority 0.7.1, clsx 2.1.1, tailwind-merge 3.7.0, sonner 2.0.8, @dnd-kit/* (6.3.1, 10.0.0, 3.2.2; kit file-drop only) and react-resizable-panels 4.15.0 (kit only) |
| Icons | @phosphor-icons/react | 2.1.10 | |
| Fonts | Instrument Sans, JetBrains Mono | n/a | Loaded from Google Fonts in `index.html` and `scripts/build-artifact.mjs`. `@fontsource-variable/inter` 5.3.0 is a dependency but nothing imports it. |
| Polygon booleans | clipper-lib | 6.4.2 | Exact logo regions in `src/logo/outline.ts` |
| Zip | fflate | 0.8.3 | Kits, packs, embeds |
| Video encode | mediabunny | ^1.52.2 (lock 1.52.2) | The only caret range in `package.json` |
| Tests | vitest, jsdom | 5.0.3, 27.0.0 | `test` block in `vite.config.ts`, environment `jsdom` |
| Browser automation | Playwright | not a dependency | `scripts/*.cjs` use whatever Playwright is installed globally |
| Hosting | Vercel | n/a | `vercel.json` |

## Setup and commands

- **Node.** No `engines` field or `.nvmrc`. The checks below were verified with Node 22.23.4 and npm 10.9.9.
- **Package manager.** npm, with `package-lock.json` (lockfileVersion 3). `.npmrc` sets `legacy-peer-deps=true`.
- **Env vars.** None. The only environment check is `import.meta.env.DEV`, which exposes a `window.__formscape` debug hook in dev builds only (`src/main.tsx:11`). The scripts drive the app through that hook, so they need the dev server, not `vite preview`.
- **Browser.** WebGL 2 is required. Loop video also needs WebCodecs (`src/lib/capabilities.ts`).

| Task | Command | Verified on 2026-11-03 |
|---|---|---|
| Install | `npm ci` | Pass: 196 packages in about 12 s. Only a deprecation notice for `whatwg-encoding`. |
| Dev server | `npm run dev` (builds the player, then `vite` on :5173) | Not run as written. I ran `npx vite --port 5173` briefly after a build had produced `embed-dist/`. The app loaded in headless Chromium (SwiftShader) with no console errors and one warning, `THREE.Clock: This module has been deprecated`, which comes from @react-three/fiber. |
| Typecheck | `npm run typecheck` | Pass |
| Unit tests | `npm test` | Pass: 10 files, 96 tests, about 19 s |
| Production build | `npm run build` | Pass, with warning `inlineDynamicImports option is deprecated`. Main chunk 2,040 KB (561 KB gzip); `embed-dist/formscape-scene.js` 2,136 KB (561 KB gzip). |
| Single-file artifact | `npm run build:artifact` | Pass: `dist-artifact/formscape.html` is 5.36 MB, with a chunk-size warning |
| Embed player only | `npm run build:player` | Pass (runs inside `build`) |
| Preview build | `npm run preview` | Not run. It only serves `dist/`. |
| Screenshots | `npm run shots` | Fail: `MODULE_NOT_FOUND`, because `scripts/screenshots.mjs` doesn't exist (see Known issues #2) |
| Export parity | `node scripts/check-export-parity.cjs bloom-fold,silver-slats+916+logo --out <dir>` (dev server running) | Pass: 2 of 2 scenes match (mean 0.1/255, 0.0% of pixels off). It took about 9 minutes under SwiftShader. The default list of 11 scenes would take much longer. |
| Look previews | `node scripts/render-look-previews.cjs` | Not run, because it rewrites the tracked `src/assets/looks/*.webp` |
| Lint / format | none | No ESLint or Prettier config, no script |
| CI | none | No `.github/`. Vercel's build of `main` is the only automated gate. |

## Repository map

```
.
├── README.md                 Product docs, scripts, architecture notes ("How it's built")
├── BACKLOG.md                Parked ideas, grouped by theme; "Nothing here is committed to yet"
├── docs/
│   ├── DESIGN.md             Design intent: user, color tokens, ember signature, ban list, decisions
│   ├── cover.png             README hero image (560 KB)
│   ├── tasks/                Task notes: logo-element.md (P0–P2 shipped, P3 open), refine-podium-gallery-strata.md (done)
│   └── research/             logo-in-procedural-3d-scenes.md: long research report, written when the app was "Seedform" (historical)
├── index.html                Vite entry; Google Fonts links
├── vite.config.ts            App build (dist/, or dist-artifact/ in --mode artifact) and vitest config
├── vite.player.config.ts     Embed player library build into embed-dist/formscape-scene.js
├── vercel.json               Vercel build, cache headers, old-domain redirects
├── .npmrc                    legacy-peer-deps=true
├── public/formscape-mark.svg Favicon / mark
├── scripts/
│   ├── build-artifact.mjs        Inlines dist-artifact/ into one HTML page for claude.ai
│   ├── check-export-parity.cjs   Editor vs web-embed pixel comparison (dev server + Playwright)
│   └── render-look-previews.cjs  Writes src/assets/looks/<id>.webp (dev server + Playwright)
└── src/
    ├── main.tsx, App.tsx     Entry, DEV-only debug hook, three-column layout
    ├── state/                Document model and stores
    │   ├── doc.ts            The Doc type, defaults, mergeDoc (validates any incoming JSON)
    │   ├── params.ts         Declarative param defs (range/toggle/select/color) with Shuffle ranges
    │   ├── sections.ts       Every styling section's params, finishes, fuzz styles (720 lines)
    │   ├── looks.ts          Reference palettes and the 21 starting looks (content lives here)
    │   ├── store.ts          Zustand store: doc, undo/redo, locks, contact sheet, autosave
    │   ├── shuffle.ts        Shuffle within locks
    │   ├── library.ts        My looks (localStorage)
    │   ├── palettes.ts       My palettes (localStorage)
    │   └── assets.ts         Imported SVG/model and backdrop image, in memory only
    ├── generators/           One module per generator plus shared sweep.ts, geometry-utils.ts, types.ts
    ├── scene/                Everything inside or driving the WebGL canvas
    │   ├── Viewport.tsx      Stage, artboard, camera bar, G/L/I keys, drag-and-drop intake
    │   ├── SceneStack.tsx    Lighting + Atmosphere + SceneContents + LogoLayer + Effects (shared with the embed)
    │   ├── SceneContents.tsx Runs the generator, paints materials, motion, logo keep-out
    │   ├── Effects.tsx       Lens chain (see How it works)
    │   ├── effects/          GradeEffect, GrainEffect, BrandFaceEffect, SanitizePass
    │   ├── bridge.ts         Shared handle on renderer/camera for UI outside the canvas
    │   ├── motion.ts         Loop clock
    │   ├── exporters.ts, loopExport.ts, envExport.ts, handoff.ts   3D export, baked loop, HDR, Blender kit and web embed
    │   ├── renderImage.ts, loopVideo.ts, wallpaperPack.ts          PNG, video, pack
    │   ├── interaction.ts, SwingCamera.tsx   Visitor pointer/tilt/drag/scroll response
    │   └── RenderBudget.tsx, budget.ts       Adaptive resolution while motion plays
    ├── logo/                 SVG ingest, outline (Clipper), extrude, keep-out, placement, legibility
    ├── lib/                  rng, noise, sdf, color, importers, intake, modelImport, save, capabilities
    ├── embed/                player.tsx (<formscape-scene> custom element), sceneFile.ts (scene.json)
    ├── ui/                   Rails, sections, top bar, export panel, my looks, contact sheet, shortcuts
    ├── styles/               app.css (Tailwind theme and kit overrides), tokens.css (stage tokens)
    ├── assets/looks/         21 generated .webp look previews
    └── toolcraft/            VENDORED Toolcraft UI kit (206 files, ~1.8 MB incl. a 408 KB font catalog JSON)
```

Generated and ignored (`.gitignore`): `node_modules`, `dist`, `dist-artifact`, `embed-dist`, `research_notes/`, `reports/`. None of them existed at the snapshot. `embed-dist/formscape-scene.js` has to exist before the app can export a web embed, because `src/scene/handoff.ts:385` imports it as `?raw`. `npm run dev` and both builds create it first.

## How it works

```mermaid
flowchart LR
  UI[Rails, shortcuts, file drop] -->|edit / setParam| Store[(zustand store: Doc + undo)]
  Store -->|useDoc selectors| Stack[SceneStack]
  Assets[(assets store: SVG / model / image)] --> Stack
  Stack --> Gen[generators/*.build]
  Stack --> Logo[LogoLayer + logo/*]
  Stack --> Lens[Effects lens chain]
  Lens --> Canvas[WebGL canvas]
  UI -->|bridge.*| Export[renderImage / loopVideo / exporters / handoff]
  Export --> Canvas
  Player[embed/player.tsx] -->|scene.json → useStore.setState| Store
```

- **Entry.** `src/main.tsx` mounts `App`. `src/App.tsx` lays out the TopBar, LeftRail, Viewport and RightRail in a grid, and `H` hides the rails. Below 900 px it falls back to one column.
- **Document.** `Doc` (`src/state/doc.ts`) is plain JSON. It holds the seed, the generator, per-generator shape values, colors, gradient stops, the camera pose, the logo SVG text (up to 400 KB) and 14 section objects.
  - Every control is declared once as a `ParamDef` in `src/state/sections.ts` or in its generator file. That definition drives the control, its default, its reset and its Shuffle range.
  - `mergeDoc` is the only way outside JSON gets in: autosave, Look files, saved looks and `scene.json`. It drops unknown keys, wrong types and non-finite numbers.
- **Store.** `src/state/store.ts` handles a few things:
  - **Undo.** Each edit pushes history (up to 120 steps), and edits within 450 ms merge into one step. Undo and redo keep the current camera.
  - **Autosave.** The doc is written to localStorage 500 ms after an edit.
  - **Capture requests.** Seed, shuffle, look and pin actions ask for a contact-sheet photo, which `src/scene/Capture.tsx` takes a few frames later.
- **Generators.** Each module exports `{ id, name, params, build(values, ctx) }` and returns `GenItem[]` (geometry plus role, finish, group and so on; see `src/generators/types.ts`).
  - Randomness comes from `createRng(seed, salt)` (`src/lib/rng.ts`, mulberry32 with FNV-1a salts), so one generator's parameters never reshuffle another.
  - Ribbon, tube and cloth forms share `src/generators/sweep.ts`, which keeps UVs consistent so patterns line up.
  - `src/scene/SceneContents.tsx` runs `build` inside `useMemo`, with deferred values so slider drags stay responsive. It then applies materials (`src/scene/materials.ts`, with the pattern GLSL injected from `src/scene/pattern-glsl.ts`), fuzz (`src/scene/fuzz.ts`) and motion.
- **Logo.**
  - `src/logo/ingest.ts` → `src/logo/outline.ts`: the SVG becomes exact regions via Clipper booleans.
  - `src/logo/extrude.ts` builds one beveled solid.
  - `src/logo/keepout.ts` holds the signed distance field from `src/lib/sdf.ts`. Generators use it to make room. Sheets aren't dented; instead the logo is lifted forward along the view ray.
  - `src/logo/place.ts` holds the frame-anchored pose, and `src/logo/legibility.ts` does the WCAG 3:1 contrast check.
  - `src/scene/effects/BrandFaceEffect.ts` redraws the logo face in exact file colors after the grade.
- **Lens chain.** `src/scene/Effects.tsx:176-188` runs these in order: SanitizePass, depth of field, bloom, diffusion, GradeEffect (exposure, then tone map, then grade), BrandFace, SMAA, fringe, vignette, grain.
  - Effect instances are created once and updated in place.
  - The composer remounts when depth of field toggles or the camera changes. MSAA is off while depth of field is on.
- **Rendering cadence.** Both canvases use `frameloop="demand"` (`src/scene/Viewport.tsx:314`, `src/embed/player.tsx:67`). `src/scene/Capture.tsx` invalidates on any store change, and `src/scene/RenderBudget.tsx` only changes resolution while motion plays.
- **Bridge.** `src/scene/bridge.ts` is a mutable module-level handle (gl, scene, camera, composer, `frame`, `snapshot`, `park`, and so on). It's how the UI outside the canvas drives renders and exports.
- **Exports.** Everything is under `src/scene/`. Per the README, the heavy modules (3D exporters, model importers, the video encoder, zip) load on first use. In the build they're separate chunks: `exporters`, `loopVideo`, `handoff`, `wallpaperPack`, `modelImport`, `fflate`.
  - `renderImage.ts` (PNG), `wallpaperPack.ts` (loops over looks and aspects, then restores the doc).
  - `loopVideo.ts` steps the loop clock frame by frame and encodes with mediabunny.
  - `exporters.ts` and `loopExport.ts` write 3D files with baked UV textures, keyframes and shape keys.
  - `envExport.ts` writes the studio HDR.
  - `handoff.ts` packs the Blender kit and the web embed .zip.
- **Web embed.** `src/embed/player.tsx` defines `<formscape-scene>`.
  - It loads `scene.json` (from `src` or an inline `<script type="application/json">`), sets the shared store, and mounts the same `SceneStack` with `src/scene/SwingCamera.tsx` for visitor interaction.
  - It respects `prefers-reduced-motion`, pauses off screen, and fires a `load` event.
  - Only one element per page renders (`src/embed/player.tsx:248-251`).
  - `vite.player.config.ts` bundles it into one ES module, which `src/scene/handoff.ts` packs into each embed export.
- **Deploy.** A push to `main` triggers Vercel's `npm ci` and `npm run build`, and Vercel serves `dist/`. Relative `base: './'` lets the same build run from any folder.

## What's been done

All dates are 2026, from `git log`. Commits after the first are authored by Claude Code sessions. The initial commit is Dan's.

- **10-26: first pass ("Seedform").** Seeded generator app (`fae253a`); looks retuned against references, plus fuzz, rim glow, water and the isometric camera (`4a9adc4`); interface rebuilt on the Toolcraft kit (`5dfdf70`).
- **10-27: feature burst.**
  - Looping motion and loop video (`2882e74`) and My looks (`b2877ff`).
  - Logo research and task note (`c6f733f`), then the logo as the central element (`c507c67`, `e2afc36`).
  - Stage, Strata and Terraces generators with six looks (`62aec50`).
  - Renamed to **Seedbed** (`dc67754`). Rendered look previews (`ae59025`).
  - Animated 3D export, the Blender kit and the web embed (`c845d22`).
  - Vercel config (`76e5ebb`), lighter load (`d925455`), and the three looks refined (`58b33a1`).
  - Logo phase 2: contrast check, guides, live keep-out, wallpaper pack (`86bff40`). Logo gizmo (`2d6c1ea`).
  - Agent Loop, Cipher Stack and Threat Grid looks (`bbf631d`), and embed/editor parity (`749cd15`).
  - Renamed to **Formscape**, with old-domain redirects (`9e7a592`, `d778124`, `630a51b`).
  - Viewport flicker fix and depth of field focused on the subject (`9253c5f`, `1982a47`; branch `claude/viewport-flicker-dof`).
- **10-28.** Interaction controls and the Interact preview (`6ff7602`; branch `interaction-controls`). Logo outline and extrusion rewrite on Clipper, plus the lens NaN guard (`f3cb558`; branch `claude/seedform-first-pass`).
- **10-29: quality pass (branch `quality-pass`).**
  - `2253e49`: SMAA after the grade, fine-pattern fade, smoother fuzz and grass, a See-through glass control, five looks recomposed, My palettes, removing and clearing contact-sheet frames with undo, and the camera bar collapsing to icons.
  - `8796cc0`: the Still Life wall layout stays put when Push out rises from zero.
  - `456cb1d` "Merge main into quality-pass" brought in `f3cb558`, with two side-by-side conflicts resolved (`src/scene/Effects.tsx`, `src/scene/pattern-glsl.ts`). `main` now points at this merge.

**Most recent work and loose ends.** The quality pass is complete and fully on `main`. All four remote branches (`claude/seedform-first-pass`, `claude/viewport-flicker-dof`, `interaction-controls`, `quality-pass`) point at commits already in `main`, so nothing is unmerged. The branches still exist on the remote. No uncommitted or half-finished code was found, and there are no TODO/FIXME markers in the source. The open threads are the backlog items, especially logo phase P3 (see Planned and slated work).

## Conventions and rules

None of these come from `CLAUDE.md` or `.claude/`, because the repo has neither. They're collected here from the files cited.

- **Design rules** ([`docs/DESIGN.md`](docs/DESIGN.md)):
  - Ember (`#e87035`, deep `#ba4a00`) marks only what is live.
  - Panels are opaque, with no glassmorphism.
  - Fonts are Instrument Sans and JetBrains Mono, one size step above the kit's defaults, with labels at 86% opacity.
  - Export happens inline, never in a modal. Popovers are limited to the shortcut list, menus and the color picker.
  - No spring easing, gradient text, side-stripe borders or identical card grids.
  - Only `transform` and `opacity` animate. `src/styles/app.css` enforces this with `transition-property: transform, opacity !important` on every element.
- **Vendored kit** ([`src/toolcraft/README.md`](src/toolcraft/README.md)): don't edit `src/toolcraft/ui/`. Style it through `src/styles/app.css`. Its MIT license is in `src/toolcraft/LICENSE.md`. The Toolcraft *runtime* is deliberately not used (`docs/DESIGN.md`, Decisions).
- **One declaration per control** (`README.md`, "How it's built"): add a parameter as a `ParamDef` in `src/state/sections.ts` or in the generator's `params`, never as ad-hoc UI state. Set `rand: false` to keep Shuffle away from it.
- **Determinism.** The same seed and settings must rebuild the same geometry (`README.md`, Seed; `src/generators/generators.test.ts`). Draw randomness for geometry from `createRng(seed, salt)`, never `Math.random`. Today `Math.random` appears only in `randomSeed` (`src/lib/rng.ts:54`, which picks the next seed) and in the ID helpers in `src/state/library.ts:57` and `src/state/palettes.ts:49`.
- **Seamless motion.** Every movement completes a whole number of cycles per loop (`docs/DESIGN.md`, Decisions; `src/scene/motion.ts`).
- **The editor equals the embed.** Both mount `SceneStack` with the same canvas settings and `src/scene/cameraPose.ts` (`README.md`). Any change to scene or lens code should pass `scripts/check-export-parity.cjs`.
- **Untrusted JSON.** Anything loaded from outside (Look files, autosave, the library, `scene.json`) must go through `mergeDoc` (`src/state/doc.ts`).
- **Backward compatibility.** Keep the `seedform.*` storage keys and the `seedbed-scene` file format readable (see Start here).
- **Code style.**
  - Each file opens with a plain-language comment explaining its purpose. Comments explain why, often in user-facing terms.
  - App code uses 2-space indents, single quotes and semicolons. The vendored kit uses double quotes.
  - Exact dependency versions, except `mediabunny`.
  - No linter. Strict TypeScript is the only static gate.
- **User-facing copy.** Plain, specific sentences about what the user sees, as in the README and the error messages in `src/lib/save.ts` and `src/state/library.ts`.
- **Commit messages.** A sentence-case imperative subject that describes the visible outcome, sometimes two clauses joined by a semicolon (e.g. "Fix logo flicker and broken bevels; guard the lens against NaN frames"). The body is prose or bullets explaining causes and effects. Commits end with `Co-Authored-By` and `Claude-Session` trailers.
- **Branch names.** `claude/<topic>` (`claude/seedform-first-pass`, `claude/viewport-flicker-dof`) or a bare topic (`interaction-controls`, `quality-pass`). Work merges into `main`, which deploys.
- **Claude-specific tooling.** None in this repo: no skills, commands, hooks or settings. The only Claude-related code is product behavior: `npm run build:artifact` and the claude.ai download handling in `src/lib/save.ts`.

## Known issues and potential bugs

| # | Severity | Status | Location | What happens | Suggested fix |
|---|---|---|---|---|---|
| 1 | High | Verified | `src/styles/app.css:30`; `src/toolcraft/ui/components/primitives/button.tsx:142` | **Keyboard focus is invisible on kit controls.** The `focus-visible` variant is redefined to match only inside `[data-focus-visible-mode="keyboard"]`, and nothing in `src/` sets that attribute (the Toolcraft runtime that would set it isn't used). Kit buttons also use `outline-none`. I tabbed through the first 14 controls in headless Chromium: every one had `outline-style: none` and no box-shadow, and `<html>` had no such attribute. This fails WCAG 2.4.7. | Set `data-focus-visible-mode="keyboard"` on `<html>` from app code (e.g. in `src/main.tsx`, switching on keydown/pointerdown as the runtime would), or redefine the variant in `src/styles/app.css` as a plain `&:focus-visible`. Don't edit the vendored kit. |
| 2 | Medium | Verified | `package.json:14` | `npm run shots` runs `node scripts/screenshots.mjs`, a file that has never been in git history (the script dates from `fae253a`). It fails with `MODULE_NOT_FOUND`. | Remove the script, or commit the file. |
| 3 | Medium | Verified | `src/toolcraft/ui/components/controls/font-picker/font-catalog.json` → `dist/assets/index-*.js` | **About 320 KB of the 2,040 KB main chunk is the kit's font catalog**, which the app never uses (no FontPicker in `src/ui`). I found it by searching the built chunk for the catalog's `nextImport` key. It's most likely pulled in through the barrel `src/toolcraft/ui/index.ts`; that cause is inferred. | Import kit components by file path in app code, or add a small local barrel that re-exports only what's used. Then check the chunk size again. |
| 4 | Medium | Suspected | `src/ui/Shortcuts.tsx:25-97`, `src/scene/Viewport.tsx:170-183` | **Single-key shortcuts with no off switch.** Space, S, E, F, T, G, L, I, P, H and 0–9 fire globally whenever focus isn't in a text field, and there's no way to turn them off or remap them (WCAG 2.1.4). `E` starts a 4K PNG render. Found by reading the code; not tested with assistive technology. | Add a setting to turn off single-key shortcuts, or scope them to when the stage has focus. |
| 5 | Low | Suspected | `src/scene/Viewport.tsx:173-178` | G, L and I only match lowercase `e.key`, so they do nothing with Caps Lock or Shift. The other shortcuts handle both cases. This handler also ignores `altKey`, unlike `src/ui/Shortcuts.tsx`. | Compare against `e.key.toLowerCase()` and skip when `altKey` is down. |
| 6 | Low | Verified | `README.md:84` | The README says the embed module is "about 1.9 MB, 460 KB gzipped". Today's build produced 2,136 KB (561 KB gzip). | Update the figure, or drop the absolute numbers. |
| 7 | Low | Verified | `vite.player.config.ts:17`, `vite.config.ts:16` | Vite 8 warns `inlineDynamicImports option is deprecated, please use codeSplitting: false`. | Switch to the new option, then confirm the single-file outputs still inline everything. |
| 8 | Low | Verified | runtime console | Loading the app logs `THREE.Clock: This module has been deprecated`. The source is `node_modules/@react-three/fiber` 9.8.1 running against three 0.186.1, not app code. | Upgrade @react-three/fiber once a release uses `THREE.Timer`. |
| 9 | Low | Verified (by reading) | `BACKLOG.md:32, 43, 44, 46, 58` | **The backlog lists shipped work and one wrong premise.** Look thumbnails (`ae59025`, `src/ui/LeftRail.tsx:105`), the wallpaper pack (`86bff40`) and frame-by-frame loop rendering (`src/scene/loopVideo.ts`) have all shipped. "N8AO is already a dependency" is only true transitively, via @react-three/postprocessing (`package-lock.json:585`). "Blender add-on" duplicates "Blender kit, phase 2". | Prune or mark these items done, and keep the real follow-ups ("Wallpaper pack follow-ups" already covers per-aspect reframing). |
| 10 | Low | Verified (by reading) | `src/styles/tokens.css:7, 13, 14, 27-30`; `package.json:22` | **Dead code.** `--rail-hover`, `--ember-soft`, `--danger`, `--rail-left` (288px), `--rail-right`, `--bar-h` and `--ease-out` are never used; the real rail widths are 300/340 px in `src/App.tsx:17`. `@fontsource-variable/inter` is never imported. Class and attribute names `seedform-app` and `data-seedform-gradient` are leftovers of the first name; they're harmless. | Remove the unused tokens and the dependency. |
| 11 | Low | Suspected | `src/state/assets.ts:1-2`, `src/state/store.ts` (autosave) | **Imported files don't survive a reload.** A Your file SVG or model and an image backdrop stay in memory only, but the doc that refers to them is autosaved and saved to My looks. After a reload, a Your file scene shows the sample SVG and an image backdrop has no image, with no message. The README says Look exports leave imported files out. | Show a notice when the doc expects an imported asset that isn't loaded, or keep small SVGs in the doc the way `logoFile` is kept. |
| 12 | Low | Verified (by reading) | `src/embed/player.tsx:248-251` | Only one `<formscape-scene>` renders per page; any others log a warning and stay blank. This is a known limitation (BACKLOG, "Web embed, phase 2"). | Tracked in the backlog. Until then, document it prominently in the embed README. |
| 13 | Low | Suspected | `scripts/check-export-parity.cjs`, `scripts/render-look-previews.cjs` | Both scripts `require('playwright')`, which isn't in `package.json`. They work only where Playwright is installed globally (it was in this environment). Both also need the dev server, because they use the DEV-only `window.__formscape` hook. | Add Playwright as a pinned devDependency and npm scripts for both. |

## Planned and slated work

GitHub check (read-only, 2026-11-03): `dneath/3d-scenes` has **no open issues** and **no pull requests** (open or closed). All remote branches are merged into `main`.

Everything below comes from `BACKLOG.md` ("Ideas parked for after first-pass feedback ... Nothing here is committed to yet") and `docs/tasks/`. It's grouped as the backlog groups it.

**Next up** (`BACKLOG.md`, "Next up")
- **Logo expressive integrations (phase P3).** Ribbons weaving through the logo's counters, cloth draped over the mark, CSG cut-ins, and an MSDF flat logo. Sources: `BACKLOG.md`, and `docs/tasks/logo-element.md` ("P3, the expressive integrations, remains"). The detailed plan is item 12 of the build-plan table in `docs/research/logo-in-procedural-3d-scenes.md`, which also lists the P2 offline QA harness (item 10). That harness wasn't built: P2 "became a contrast check you run" (`docs/tasks/logo-element.md`).
- **Exact bevels at tapered tips**, using a straight skeleton.
- **Logo placement follow-ups.** Snap to thirds and title-safe, a scale handle, and an option to pin the logo to the world.
- **Interaction follow-ups.** A local ripple or lean under the pointer, a tap that sends a pulse, scroll that scrubs or dollies, and a turn limit for an In the scene logo.
- **Wallpaper pack follow-ups.** Choose which looks to include, per-device presets, and per-aspect reframing.

**Make it feel more like Spline:** select and override objects (with an outliner), a transform gizmo, a modifier stack, multiple generators in one scene, and 3D text.

**Materials and surfaces:** fuzz in 3D exports, image and SVG stamps as patterns plus triplanar mapping, per-channel patterns, a material library with subsurface scattering.

**Light and world:** a light rig editor, HDRI upload, SSAO and contact shadows, a procedural sky with height fog and light shafts, mesh-gradient backdrops, and palette from image.

**Output:**
- Web embed phase 2: several scenes per page, scroll-linked playback, a smaller player, a React wrapper.
- Blender kit phase 2: shader-node patterns, the backdrop gradient on a plane, a Cinema 4D script.
- A path-traced final render, FBX export and compression options, LUT import, a curves editor and halation.
- Already shipped, per issue #9: wallpaper pack export and offline loop rendering.

**Exploration and workflow:**
- A cloud library for My looks. The backlog compares Supabase, Neon with R2, Cloudflare D1 with R2, and PocketBase, and sketches a `looks` table.
- Toolcraft file drop for imports, a light theme, a seed grid, shareable links, a history panel, favorites, My palettes follow-ups, and presets per generator.

**Quality and performance:** geometry generation in a Web Worker, full keyboard camera control plus a screen-reader text description of the scene, and visual regression tests that render each look.

**Done task notes (for context):** `docs/tasks/refine-podium-gallery-strata.md` is marked done.

## Suggested improvements

These are the handoff author's recommendations, not Dan's plans. They're in priority order.

1. **Fix the focus ring (issue #1).** Set `data-focus-visible-mode` from app code, not inside the kit, and check every rail, the contact sheet and the export panel by keyboard. This is the one change with real accessibility impact.
2. **Add CI.** Today the only gate is Vercel's build of `main`. Add a GitHub Actions workflow that runs `npm ci`, `npm test` and `npm run build` (the build includes the typecheck) on every push and PR, so branches get checked before they merge.
3. **Make the browser scripts reproducible.**
   - Add Playwright as a pinned devDependency.
   - Add `npm run parity` (for `scripts/check-export-parity.cjs`) and `npm run previews` (for `scripts/render-look-previews.cjs`).
   - Remove or restore `shots` (issue #2).
   - Note in the README that parity takes about 4 to 5 minutes per scene under software WebGL.
4. **Trim the main chunk.** Stop pulling the font catalog in through the kit barrel (issue #3), then look at what else makes up the 2 MB main chunk. Exporters and importers are already lazy-loaded.
5. **Pin the toolchain.** Add `"engines": { "node": ">=22" }` or an `.nvmrc` (verified on 22.23.4). Check whether `.npmrc`'s `legacy-peer-deps=true` is still needed; `npm ls` showed no invalid peers with the current lockfile.
6. **Add a linter** (ESLint with `react-hooks`) and run it in CI. Hook dependency mistakes are a real risk in `src/scene/Viewport.tsx`, `src/scene/SceneContents.tsx` and `src/scene/Effects.tsx`, which coordinate memoized three.js objects.
7. **Shortcut accessibility.** Add a "single-key shortcuts" toggle, and make G, L and I case-insensitive (issues #4 and #5).
8. **Tidy the docs.**
   - Prune shipped items from `BACKLOG.md` (issue #9) and update the embed size in the README (issue #6).
   - Add a one-line note at the top of `docs/research/logo-in-procedural-3d-scenes.md` saying it describes the codebase as it was under the "Seedform" name. Several claims there are now out of date, e.g. "`imported.ts` still calls `SVGLoader.createShapes`" and "12 starting looks".
9. **Tell users about missing imported files** after a reload (issue #11).
10. **Delete the four merged remote branches** if Dan agrees (see Open questions).

## Review checklist

- [ ] `npm ci`, `npm test` and `npm run build` pass. The build covers the player bundle and the typecheck.
- [ ] No files changed under `src/toolcraft/ui/`. Kit styling changes belong in `src/styles/app.css`.
- [ ] New settings are `ParamDef`s in `src/state/sections.ts` or a generator's `params`, with a sensible `rand` range (or `rand: false`).
- [ ] Generators still give the same output for the same seed. Add or extend a case in `src/generators/generators.test.ts` when touching a generator.
- [ ] Motion changes still complete whole cycles per loop. Loop video and GLB keyframes should still close seamlessly.
- [ ] Any new path for outside JSON goes through `mergeDoc`. Storage keys `seedform.*` and the `seedbed-scene` format are untouched.
- [ ] Animations only use `transform` and `opacity`, and new UI follows the ember and opaque-panel rules in `docs/DESIGN.md`.
- [ ] High-risk areas, which need a visual check in the browser:
  - `src/scene/Effects.tsx` and `src/scene/effects/*` (black frames, NaN, MSAA versus depth of field).
  - `src/scene/RenderBudget.tsx` (flicker).
  - `src/logo/*` (bevels, keep-out).
  - `src/scene/SceneStack.tsx`, `src/scene/cameraPose.ts` and `src/embed/player.tsx` (editor-to-embed parity).
  - `vercel.json` (redirects).
- [ ] Scene or lens changes: with `npm run dev` running, run `node scripts/check-export-parity.cjs` and expect every scene to report `ok`. A subset such as `bloom-fold,glass-cell+free,silver-slats+916+logo` keeps the run shorter.
- [ ] Look changes: rerun `node scripts/render-look-previews.cjs <url> <id>` for the affected look IDs, and commit the regenerated `.webp`.
- [ ] Manual smoke test in a WebGL 2 browser:
  - Load the app, step seeds (← →), Shuffle (S), switch generators (1–0) and apply a few starting looks.
  - Turn on Logo and try Move logo (L).
  - Save a 4K PNG (E) and save a web embed. Open its `preview.html` and compare it with the editor.
- [ ] Keyboard pass: every control reachable by Tab, with a visible focus indicator (currently failing; issue #1).
- [ ] The README and BACKLOG are updated when a feature ships or changes. The README is the user manual.

## Open questions

1. Was `npm run shots` (`scripts/screenshots.mjs`) meant to be committed, or should the script go?
2. Can the merged remote branches (`claude/seedform-first-pass`, `claude/viewport-flicker-dof`, `interaction-controls`, `quality-pass`) be deleted, or are they kept as a record?
3. The backlog says nothing is committed to yet. Is "Next up" the real priority order, and is logo P3 the next thing to build?
4. Is keyboard and screen-reader accessibility a target for the editor? `docs/DESIGN.md` records contrast ratios, and the backlog mentions keyboard camera control, but no standard is stated.
5. Is the claude.ai single-file artifact (`npm run build:artifact`) still published or used anywhere, and does it need to stay in step with the website?
6. Which Node version does the Vercel project use? Nothing in the repo pins it.
7. The repo is `3d-scenes`, while the product, the package and the Vercel project are "formscape". Is a repo rename planned, and do any links depend on the current name?
8. Is the layout under 900 px (single column, `src/App.tsx:17`) meant to support editing on tablets or phones, or only to keep the page from breaking?
