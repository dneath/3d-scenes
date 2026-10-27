// Hand-off kits: everything needed to carry a scene into another tool.
//
// - Blender kit: the animated GLB, the studio light as an HDR, and a script
//   that rebuilds the scene in Blender (frame rate, loop range, camera,
//   world, color management) and makes every curve repeat.
// - Web embed: the animated GLB, the HDR, the <seedbed-scene> element, a
//   demo page, a double-click preview and a README with copy-paste snippets.
import { zipSync, strToU8 } from 'fflate';
import type { Doc } from '../state/doc';
import { aspectRatio } from '../state/doc';
import { bool, num, str } from '../state/params';
import { exportGLTF, type ExportOptions } from './exporters';
import { environmentHDR } from './envExport';
import embedSource from '../embed/seedbed-scene.js?raw';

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
Seedbed scene kit for Blender 4.2 or newer (3.6+ works with fallbacks).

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
for action in bpy.data.actions:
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

print("Seedbed: scene ready. Frames 1-%d at %d fps loop seamlessly. Use Cycles for the most faithful glass." % (FRAMES, FPS))
`;
}

function blenderReadme(o: { name: string; glb: string; hdr: string | null; fps: number; frames: number; duration: number; notes: string[] }) {
  return `${o.name}: a Seedbed scene
${'='.repeat(o.name.length + 18)}

Files
  ${o.glb}  Geometry, PBR materials (glass, clearcoat, sheen, iridescence),
            baked pattern textures, camera, lights and the motion loop.
${o.hdr ? `  ${o.hdr}  The studio light as an equirectangular HDR.\n` : ''}  open_in_blender.py  Sets the scene up in Blender in one step.

The loop is ${o.duration.toFixed(2)} s: ${o.frames} frames at ${o.fps} fps. Moving objects are keyframed;
ripple and wobble are shape keys whose weights hand over around the loop.
The last key repeats the first, so it loops without a seam.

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
Seedbed's renderer and are not part of the file.
`;
}

export async function blenderKit(doc: Doc, opts: ExportOptions, base: string, fps: number): Promise<Kit> {
  const { data, notes } = await exportGLTF(opts, true);
  const glb = `${base}.glb`;
  const hdrBytes = environmentHDR(1024, num(doc.lighting, 'envRotation', 0));
  const hdr = hdrBytes ? `${base}-studio.hdr` : null;
  const duration = opts.loop?.duration ?? num(doc.motion, 'duration', 12);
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
    'README.txt': strToU8(blenderReadme({ name: base, glb, hdr, fps, frames, duration, notes })),
  };
  if (hdrBytes && hdr) files[hdr] = hdrBytes;
  return { blob: new Blob([zipSync(files, { level: 6 }) as BlobPart], { type: 'application/zip' }), notes };
}

export type WebOptions = { parallax: number; backdrop: boolean; shadows: boolean };

function elementTag(doc: Doc, web: WebOptions, src: string, env: string | null) {
  const attrs: [string, string | null][] = [
    ['src', src],
    ['environment', env],
    ['env-intensity', String(num(doc.lighting, 'envIntensity', 1))],
    ['tone', str(doc.effects, 'tone', 'neutral')],
    ['exposure', String(num(doc.effects, 'exposure', 0))],
    ['target', doc.camera.target.map((v) => +v.toFixed(4)).join(' ')],
    ['parallax', String(web.parallax)],
    ['backdrop', web.backdrop ? backdropCSS(doc) || null : null],
  ];
  const parts = attrs.filter(([, v]) => v !== null && v !== '').map(([k, v]) => `${k}="${String(v).replace(/"/g, '&quot;')}"`);
  if (web.shadows) parts.push('shadows');
  return `<seedbed-scene\n  ${parts.join('\n  ')}\n></seedbed-scene>`;
}

const IMPORT_MAP = `<script type="importmap">
  {
    "imports": {
      "three": "https://cdn.jsdelivr.net/npm/three@0.186.1/build/three.module.js",
      "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.186.1/examples/jsm/"
    }
  }
</script>`;

function page(title: string, tag: string, script: string) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
${IMPORT_MAP}
<style>
  html, body { margin: 0; height: 100%; background: #000; }
  seedbed-scene { display: block; width: 100vw; height: 100vh; }
</style>
</head>
<body>
${tag}
${script}
</body>
</html>
`;
}

function webReadme(o: { name: string; tag: string; aspect: string; notes: string[] }) {
  return `# ${o.name}: a Seedbed web embed

A live, looping 3D scene for any website. The camera eases a few degrees
toward the pointer. Everything is in this folder:

| File | What it is |
| --- | --- |
| \`scene.glb\` | Geometry, PBR materials, camera, lights and the motion loop |
| \`studio.hdr\` | The studio light, for reflections |
| \`seedbed-scene.js\` | The \`<seedbed-scene>\` element (needs three.js 0.180+) |
| \`index.html\` | Demo page; serve the folder to view it |
| \`preview.html\` | Same scene with the files inlined; opens with a double-click |

## Try it

Double-click \`preview.html\`, or serve the folder (\`npx serve .\`) and open \`index.html\`.

## Plain HTML

Copy \`scene.glb\`, \`studio.hdr\` and \`seedbed-scene.js\` next to your page, add the
import map from \`index.html\` (skip it if your bundler provides \`three\`), then:

\`\`\`html
<script type="module" src="./seedbed-scene.js"></script>
${o.tag}
\`\`\`

Give the element a size in CSS; it fills whatever box you give it. The scene was framed at ${o.aspect}.

## React / Next.js / Vite

\`npm i three\`, copy \`seedbed-scene.js\` into your source, and put \`scene.glb\` and
\`studio.hdr\` in \`public/\`:

\`\`\`jsx
import { useEffect } from 'react';

export function Hero() {
  useEffect(() => {
    import('./seedbed-scene.js'); // registers <seedbed-scene> in the browser only
  }, []);
  return (
${o.tag
  .replace('src="scene.glb"', 'src="/scene.glb"')
  .replace('environment="studio.hdr"', 'environment="/studio.hdr"')
  .split('\n')
  .map((l) => `    ${l}`)
  .join('\n')
  .replace('></seedbed-scene>', ' style={{ display: "block", width: "100%", height: "70vh" }}\n    ></seedbed-scene>')}
  );
}
\`\`\`

## Attributes

| Attribute | Default | |
| --- | --- | --- |
| \`src\` | | GLB to play |
| \`environment\` | | Equirectangular .hdr for light and reflections |
| \`env-intensity\` | 1 | Environment strength |
| \`tone\` | neutral | neutral, agx, aces, reinhard, cineon, linear |
| \`exposure\` | 0 | Stops |
| \`target\` | 15 units ahead | "x y z" the camera looks at |
| \`parallax\` | 0.5 | 0–1; how far the camera follows the pointer, 0 turns it off |
| \`follow\` | window | \`element\` measures the pointer against the element instead |
| \`backdrop\` | none | Any CSS background; leave it out for a transparent canvas |
| \`shadows\` | off | Soft shadows from the key light |
| \`paused\` | off | Holds the loop on its first frame |

The element respects \`prefers-reduced-motion\` (no loop, no pointer follow), pauses
while off screen, and fires a \`load\` event when the scene is ready.
${o.notes.length ? `\n## Notes\n\n${o.notes.map((n) => `- ${n}`).join('\n')}\n` : ''}
Glow, diffusion, grain, the grade, fuzz and dust are Seedbed-only effects and are not in the embed.
`;
}

function base64(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function webEmbed(doc: Doc, opts: ExportOptions, web: WebOptions, base: string): Promise<Kit> {
  const { data, notes } = await exportGLTF(opts, true);
  const glb = new Uint8Array(data as ArrayBuffer);
  const hdr = environmentHDR(1024, num(doc.lighting, 'envRotation', 0));
  const moduleTag = '<script type="module" src="./seedbed-scene.js"></script>';
  const tag = elementTag(doc, web, 'scene.glb', hdr ? 'studio.hdr' : null);
  // The preview inlines the files as data URLs and the element as a module, so it opens from disk.
  const previewTag = elementTag(doc, web, `data:model/gltf-binary;base64,${base64(glb)}`, hdr ? `data:image/vnd.radiance;base64,${base64(hdr)}` : null);
  const files: Record<string, Uint8Array> = {
    'scene.glb': glb,
    'seedbed-scene.js': strToU8(embedSource),
    'index.html': strToU8(page(base, tag, moduleTag)),
    'preview.html': strToU8(page(base, previewTag, `<script type="module">\n${embedSource.replace(/<\/script/gi, '<\\/script')}\n</script>`)),
    'README.md': strToU8(webReadme({ name: base, tag, aspect: str(doc.view, 'aspect', '16:9'), notes })),
  };
  if (hdr) files['studio.hdr'] = hdr;
  if (bool(doc.motion, 'enabled') === false) notes.push('Motion is off, so the embed holds still apart from the pointer follow.');
  return { blob: new Blob([zipSync(files, { level: 6 }) as BlobPart], { type: 'application/zip' }), notes };
}
