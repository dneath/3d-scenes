// Hand-off kits: everything needed to carry a scene into another tool.
//
// - Blender kit: the animated GLB, the studio light as an HDR, and a script
//   that rebuilds the scene in Blender (frame rate, loop range, camera,
//   world, color management) and makes every curve repeat.
// - Web embed: the <formscape-scene> element (Formscape's own renderer, built by
//   `npm run build:player`), the scene as scene.json, a poster frame, a demo
//   page, a double-click preview and a README with copy-paste snippets.
import { zipSync, strToU8 } from 'fflate';
import type { Doc } from '../state/doc';
import { aspectRatio } from '../state/doc';
import { bool, num, str } from '../state/params';
import { keyCount } from '../state/timeline';
import { exportGLTF, type ExportOptions } from './exporters';
import { environmentHDR } from './envExport';
import { describeInteraction } from './interaction';

export type Kit = { blob: Blob; notes: string[] };

const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function hexLinear(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map(srgbToLinear) as [number, number, number];
}

/** One color that stands for the backdrop (Blender's camera-ray world, poster fallbacks). */
function backdropColor(doc: Doc): string {
  const type = str(doc.background, 'type', 'solid');
  if (type === 'solid') return str(doc.background, 'color', '#e9e4de');
  const stops = doc.stops.length ? doc.stops : [{ color: '#e9e4de', pos: 0 }];
  return stops[Math.floor((stops.length - 1) / 2)].color;
}

/** The backdrop as CSS, for the web element. */
export function backdropCSS(doc: Doc): string {
  const type = str(doc.background, 'type', 'solid');
  if (type === 'transparent') return '';
  if (type === 'solid') return str(doc.background, 'color', '#e9e4de');
  const stops = [...doc.stops].sort((a, b) => a.pos - b.pos).map((s) => `${s.color} ${Math.round(s.pos * 100)}%`).join(', ');
  if (type === 'gradient') {
    const kind = str(doc.background, 'gradType', 'linear');
    if (kind === 'radial') return `radial-gradient(circle at 50% ${Math.round(num(doc.background, 'centerY', 0.5) * 100)}%, ${stops})`;
    if (kind === 'angular') return `conic-gradient(from ${num(doc.background, 'angle', 180)}deg, ${stops})`;
    return `linear-gradient(${num(doc.background, 'angle', 180)}deg, ${stops})`;
  }
  return `linear-gradient(180deg, ${stops})`;
}

const BLENDER_VIEW: Record<string, string[]> = {
  neutral: ['Khronos PBR Neutral', 'Standard'],
  agx: ['AgX', 'Filmic'],
  aces: ['Filmic', 'AgX'],
  cineon: ['Filmic'],
  reinhard: ['Filmic'],
  linear: ['Standard'],
};

function blenderScript(o: { glb: string; hdr: string | null; fps: number; frames: number; backdrop: [number, number, number]; envStrength: number; tone: string; exposure: number; width: number; height: number; transparent: boolean; name: string }) {
  const views = JSON.stringify(BLENDER_VIEW[o.tone] ?? ['Standard']);
  return `"""
Formscape scene kit for Blender 4.2 or newer (3.6+ works with fallbacks).

Open Blender, go to the Scripting workspace, open this file and press
Run Script, or run:  blender --python open_in_blender.py

It imports ${o.glb} from this folder into a new scene called "${o.name}",
then sets the frame rate and loop range, the camera, a world lit by the
studio HDR (the backdrop color shows to the camera), color management
matched to the app, and makes every animation curve repeat, so the loop
plays forever and renders seamlessly from frame 1 to ${o.frames}.
"""
import os
import bpy

GLB = ${JSON.stringify(o.glb)}
HDR = ${JSON.stringify(o.hdr)}
FPS = ${o.fps}
FRAMES = ${o.frames}
BACKDROP = (${o.backdrop.map((v) => v.toFixed(5)).join(', ')}, 1.0)
ENV_STRENGTH = ${o.envStrength.toFixed(3)}
VIEW_TRANSFORMS = ${views}
EXPOSURE = ${o.exposure.toFixed(3)}
RESOLUTION = (${o.width}, ${o.height})
TRANSPARENT = ${o.transparent ? 'True' : 'False'}


def here():
    try:
        path = bpy.context.space_data.text.filepath
        if path:
            return os.path.dirname(bpy.path.abspath(path))
    except Exception:
        pass
    try:
        return os.path.dirname(os.path.abspath(__file__))
    except NameError:
        return os.getcwd()


def fcurves(action):
    """Every F-curve of an action, for both classic and layered (4.4+) actions."""
    try:
        return list(action.fcurves)
    except Exception:
        curves = []
        for layer in getattr(action, "layers", []):
            for strip in layer.strips:
                for bag in getattr(strip, "channelbags", []):
                    curves.extend(bag.fcurves)
        return curves


folder = here()
scene = bpy.data.scenes.new(${JSON.stringify(o.name)})
bpy.context.window.scene = scene
# Set the frame rate before importing: the importer converts seconds to frames with it.
scene.render.fps = FPS
scene.render.fps_base = 1
bpy.ops.import_scene.gltf(filepath=os.path.join(folder, GLB))
scene.frame_start = 1
scene.frame_end = FRAMES

# The loop's last key equals its first; Cycles modifiers repeat it forever.
# The timeline clip plays once, from frame 1 to the end of the range.
for action in bpy.data.actions:
    if "timeline" in action.name.lower():
        continue
    for curve in fcurves(action):
        if not any(m.type == "CYCLES" for m in curve.modifiers):
            curve.modifiers.new("CYCLES")

camera = next((o for o in scene.objects if o.type == "CAMERA"), None)
if camera:
    scene.camera = camera

world = bpy.data.worlds.new(${JSON.stringify(o.name + ' studio')})
scene.world = world
world.use_nodes = True
nodes = world.node_tree.nodes
links = world.node_tree.links
nodes.clear()
out = nodes.new("ShaderNodeOutputWorld")
light = nodes.new("ShaderNodeBackground")
light.inputs["Strength"].default_value = ENV_STRENGTH
if HDR and os.path.exists(os.path.join(folder, HDR)):
    env = nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(os.path.join(folder, HDR), check_existing=True)
    links.new(env.outputs["Color"], light.inputs["Color"])
else:
    light.inputs["Color"].default_value = BACKDROP
backdrop = nodes.new("ShaderNodeBackground")
backdrop.inputs["Color"].default_value = BACKDROP
path = nodes.new("ShaderNodeLightPath")
mix = nodes.new("ShaderNodeMixShader")
links.new(path.outputs["Is Camera Ray"], mix.inputs["Fac"])
links.new(light.outputs["Background"], mix.inputs[1])
links.new(backdrop.outputs["Background"], mix.inputs[2])
links.new(mix.outputs["Shader"], out.inputs["Surface"])

for name in VIEW_TRANSFORMS:
    try:
        scene.view_settings.view_transform = name
        break
    except TypeError:
        continue
scene.view_settings.exposure = EXPOSURE
scene.render.resolution_x, scene.render.resolution_y = RESOLUTION
scene.render.film_transparent = TRANSPARENT
for engine in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
    try:
        scene.render.engine = engine
        break
    except TypeError:
        continue

print("Formscape: scene ready. Frames 1-%d at %d fps loop seamlessly. Use Cycles for the most faithful glass." % (FRAMES, FPS))
`;
}

function blenderReadme(o: { name: string; glb: string; hdr: string | null; fps: number; frames: number; duration: number; timeline: boolean; notes: string[] }) {
  return `${o.name}: a Formscape scene
${'='.repeat(o.name.length + 18)}

Files
  ${o.glb}  Geometry, PBR materials (glass, clearcoat, sheen, iridescence),
            baked pattern textures, camera, lights and the motion loop.
${o.hdr ? `  ${o.hdr}  The studio light as an equirectangular HDR.\n` : ''}  open_in_blender.py  Sets the scene up in Blender in one step.

${
  o.timeline
    ? `The timeline is ${o.duration.toFixed(2)} s: ${o.frames} frames at ${o.fps} fps, in the clip
"Formscape timeline". The camera, model, logo and lights are keyframed; ripple
and wobble are shape keys whose weights follow the motion loop as it plays.
If the file also holds "Formscape loop", that clip is one seamless loop.`
    : `The loop is ${o.duration.toFixed(2)} s: ${o.frames} frames at ${o.fps} fps. Moving objects are keyframed;
ripple and wobble are shape keys whose weights hand over around the loop.
The last key repeats the first, so it loops without a seam.`
}

Blender (4.2+)
  Scripting workspace > Open > open_in_blender.py > Run Script.
  Or File > Import > glTF 2.0 and set the frame rate to ${o.fps} first.
  Cycles renders glass and frost most faithfully; EEVEE previews fast.

Cinema 4D (2023+)
  File > Merge Project (or Open) > ${o.glb}. Set the project frame rate to
  ${o.fps} before importing. Shape keys arrive as Pose Morph tags. For light,
  add a Sky object with the HDR as its texture.

Maya
  Maya has no built-in glTF importer: use a glTF plug-in, or import the GLB
  into Blender and export FBX (keeps keyframes and shape keys).

Anything else
  Most 3D apps, game engines and web viewers read GLB directly.
${o.notes.length ? `\nNotes\n${o.notes.map((n) => `  - ${n}`).join('\n')}\n` : ''}
Preview-only effects (glow, diffusion, grain, grade, fuzz, dust) live in
Formscape's renderer and are not part of the file.
`;
}

export async function blenderKit(doc: Doc, opts: ExportOptions, base: string, fps: number): Promise<Kit> {
  const { data, notes } = await exportGLTF(opts, true);
  const glb = `${base}.glb`;
  const hdrBytes = environmentHDR(1024, num(doc.lighting, 'envRotation', 0));
  const hdr = hdrBytes ? `${base}-studio.hdr` : null;
  // The timeline sets the range when it is in the file; otherwise one motion loop does.
  const timeline = !!opts.timeline && keyCount(doc.timeline) > 0;
  const duration = timeline ? doc.timeline.duration : (opts.loop?.duration ?? num(doc.motion, 'duration', 12));
  const frames = Math.max(1, Math.round(duration * fps));
  const aspect = aspectRatio(str(doc.view, 'aspect', '16:9'));
  const width = aspect >= 1 ? 1920 : Math.round((1920 * aspect) / 2) * 2;
  const height = aspect >= 1 ? Math.round(1920 / aspect / 2) * 2 : 1920;
  const files: Record<string, Uint8Array> = {
    [glb]: new Uint8Array(data as ArrayBuffer),
    'open_in_blender.py': strToU8(
      blenderScript({
        glb,
        hdr,
        fps,
        frames,
        backdrop: hexLinear(backdropColor(doc)),
        envStrength: num(doc.lighting, 'envIntensity', 1),
        tone: str(doc.effects, 'tone', 'neutral'),
        exposure: num(doc.effects, 'exposure', 0),
        width,
        height,
        transparent: str(doc.background, 'type', 'solid') === 'transparent',
        name: base,
      }),
    ),
    'README.txt': strToU8(blenderReadme({ name: base, glb, hdr, fps, frames, duration, timeline, notes })),
  };
  if (hdrBytes && hdr) files[hdr] = hdrBytes;
  return { blob: new Blob([zipSync(files, { level: 6 }) as BlobPart], { type: 'application/zip' }), notes };
}

/** How the scene answers visitors travels in scene.json (its Interaction settings), not in the tag. */
export type WebOptions = { backdrop: boolean };

function page(title: string, aspect: number, body: string) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  html, body { margin: 0; min-height: 100%; background: #000; }
  body { display: grid; place-items: center; min-height: 100vh; }
  /* The scene's own frame shape, as large as the window allows. */
  formscape-scene { width: min(100vw, calc(100vh * ${aspect.toFixed(4)})); }
</style>
</head>
<body>
${body}
</body>
</html>
`;
}

function elementTag(poster: string, inline?: string) {
  const attrs = [inline ? null : 'src="scene.json"', `poster="${poster}"`].filter(Boolean).join(' ');
  return inline ? `<formscape-scene ${attrs}>\n<script type="application/json">${inline}</script>\n</formscape-scene>` : `<formscape-scene ${attrs}></formscape-scene>`;
}

function webReadme(o: { name: string; tag: string; aspect: string; sizeKB: number; interaction: string[]; notes: string[] }) {
  return `# ${o.name}: a Formscape web embed

The scene exactly as you made it, live on any website. \`<formscape-scene>\` runs
Formscape's own renderer (the same materials, light, backdrop, glow, depth of
field, grade, grain and logo) and rebuilds the scene from \`scene.json\`, so the
page shows what the editor showed. The loop plays seamlessly (a timeline, if
the scene has one, plays on repeat with it), and the scene answers visitors the
way you set it in Formscape (Lens → Interaction).

## How it answers visitors

${o.interaction.map((l) => `- ${l}`).join('\n')}

To change this, open the scene in Formscape, adjust Lens → Interaction (Interact in
the viewport tries it) and export again: it lives in \`scene.json\`.

| File | What it is |
| --- | --- |
| \`formscape-scene.js\` | The \`<formscape-scene>\` element: one self-contained module, no dependencies (${o.sizeKB} KB, about a quarter of that gzipped) |
| \`scene.json\` | The scene: every setting, your logo and any imported file |
| \`poster.*\` | The first frame, shown until the scene is ready |
| \`index.html\` | Demo page; serve the folder to view it |
| \`preview.html\` | Same page with everything inlined; opens with a double-click |

## Try it

Double-click \`preview.html\`, or serve the folder (\`npx serve .\`) and open \`index.html\`.

## Plain HTML

Copy \`formscape-scene.js\`, \`scene.json\` and the poster next to your page, then:

\`\`\`html
<script type="module" src="./formscape-scene.js"></script>
${o.tag}
\`\`\`

The element is as wide as its container and keeps the scene's ${o.aspect} frame. Give it
a width, or a width and a height, in CSS; another shape shows more or less of the scene
around the same center, as resizing the frame does in Formscape.

## React / Next.js / Vite

Put \`formscape-scene.js\` in your source and \`scene.json\` and the poster in \`public/\`:

\`\`\`jsx
import { useEffect } from 'react';

export function Hero() {
  useEffect(() => {
    import('./formscape-scene.js'); // registers <formscape-scene> in the browser only
  }, []);
  return (
${o.tag
  .replace('src="scene.json"', 'src="/scene.json"')
  .replace(/poster="([^"]+)"/, 'poster="/$1"')
  .split('\n')
  .map((l) => `    ${l}`)
  .join('\n')
  .replace('></formscape-scene>', ' style={{ display: "block", width: "100%" }}\n    ></formscape-scene>')}
  );
}
\`\`\`

## Attributes

| Attribute | Default | |
| --- | --- | --- |
| \`src\` | scene.json | Scene to load (or put the JSON in a \`<script type="application/json">\` inside the element) |
| \`poster\` | none | Image shown until the first frame is ready |
| \`paused\` | off | Holds the loop and the timeline on their first frame |
| \`interactive\` | as set | \`off\` ignores the pointer, tilt, drags and scrolling |
| \`follow\` | as set | \`window\` measures the pointer across the whole page, \`element\` only over the scene |
| \`parallax\` | as set | Older snippets: 0–1 sets the pointer turn (1 is 10° side to side, 6° up and down) |

The element respects \`prefers-reduced-motion\` (holds still and ignores the visitor),
pauses while off screen or in a background tab, and fires a \`load\` event once the
first frame is drawn. Its renderer state is shared, so use one per page.

It reads as an image to screen readers, labeled "Animated 3D scene". Give it an
\`aria-label\` that says what it shows, or \`aria-hidden="true"\` if it's decoration.
${o.notes.length ? `\n## Notes\n\n${o.notes.map((n) => `- ${n}`).join('\n')}\n` : ''}`;
}

/** The scene's first frame, at the frame's shape: JPEG over a backdrop, PNG when the scene is transparent. */
async function posterImage(doc: Doc, transparent: boolean): Promise<{ name: string; bytes: Uint8Array }> {
  const { renderImage } = await import('./renderImage');
  const { applyMotion, holdMotion } = await import('./motion');
  const aspect = aspectRatio(str(doc.view, 'aspect', '16:9'));
  const w = aspect >= 1 ? 1600 : Math.round((1600 * aspect) / 2) * 2;
  const h = aspect >= 1 ? Math.round(1600 / aspect / 2) * 2 : 1600;
  holdMotion(true);
  applyMotion(0);
  try {
    const png = await renderImage(w, h, { transparent });
    if (transparent) return { name: 'poster.png', bytes: new Uint8Array(await png.arrayBuffer()) };
    const bmp = await createImageBitmap(png);
    const c = document.createElement('canvas');
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext('2d')?.drawImage(bmp, 0, 0);
    const jpeg = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.88));
    return { name: 'poster.jpg', bytes: new Uint8Array(await (jpeg ?? png).arrayBuffer()) };
  } finally {
    holdMotion(false);
  }
}

export async function webEmbed(doc: Doc, web: WebOptions, base: string): Promise<Kit> {
  const notes: string[] = [];
  const [{ default: player }, { writeSceneFile }, { useAssets }] = await Promise.all([
    import('../../embed-dist/formscape-scene.js?raw'),
    import('../embed/sceneFile'),
    import('../state/assets'),
  ]);
  const transparent = !web.backdrop || str(doc.background, 'type', 'solid') === 'transparent';
  const sceneDoc: Doc = transparent ? { ...doc, background: { ...doc.background, type: 'transparent' } } : doc;
  // The preview's width in pixels: the embed sizes grain and blur against it, as PNG exports do.
  const { bridge } = await import('./bridge');
  const frameWidth = bridge.gl ? bridge.gl.domElement.width : undefined;
  const scene = JSON.stringify(writeSceneFile(sceneDoc, useAssets.getState(), frameWidth));
  const poster = await posterImage(doc, transparent);
  const aspect = aspectRatio(str(doc.view, 'aspect', '16:9'));
  const tag = elementTag(poster.name);
  const moduleTag = '<script type="module" src="./formscape-scene.js"></script>';
  // The preview inlines the scene and the element, so it opens straight from disk.
  const previewTag = elementTag(poster.name, scene.replace(/</g, '\\u003c'));
  const inlineModule = `<script type="module">\n${player.replace(/<\/script/gi, '<\\/script')}\n</script>`;
  const interactive = bool(doc.interact, 'enabled');
  if (transparent) notes.push('The backdrop is left out, so the scene sits on your page.');
  if (bool(doc.motion, 'enabled') === false)
    notes.push(interactive ? 'Motion is off, so the embed holds still until a visitor turns it.' : 'Motion and interaction are off, so the embed holds still.');
  const files: Record<string, Uint8Array> = {
    'formscape-scene.js': strToU8(player),
    'scene.json': strToU8(scene),
    [poster.name]: poster.bytes,
    'index.html': strToU8(page(base, aspect, `${tag}\n${moduleTag}`)),
    'preview.html': strToU8(page(base, aspect, `${previewTag}\n${inlineModule}`)),
    'README.md': strToU8(
      webReadme({
        name: base,
        tag,
        aspect: str(doc.view, 'aspect', '16:9'),
        sizeKB: Math.round(player.length / 1024),
        interaction: describeInteraction(doc.interact, bool(doc.logo, 'enabled')),
        notes,
      }),
    ),
  };
  return { blob: new Blob([zipSync(files, { level: 6 }) as BlobPart], { type: 'application/zip' }), notes };
}
