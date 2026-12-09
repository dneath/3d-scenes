// Output: still images at wallpaper sizes, 3D files for DCC apps, and the
// look itself as JSON so it can be reopened or shared.
import { useRef, useState } from 'react';
import { useStore } from '../state/store';
import { aspectRatio } from '../state/doc';
import { renderImage } from '../scene/renderImage';
import type { ExportOptions, ModelFormat } from '../scene/exporters';
import { insideArtifact, saveFile } from '../lib/save';
import { GENERATORS } from '../generators';
import { BrowserIcon, CopyIcon, CubeIcon, DownloadSimpleIcon, FilmStripIcon, FolderOpenIcon, HandPointingIcon, ImagesIcon } from '@phosphor-icons/react';
import { Button, ControlFieldLabelHelpProvider, SegmentedControl, SelectControl, SwitchControl } from '../toolcraft/ui';
import { Note, Row, Section } from './Section';
import { toast } from './toast';
import { intakeFile } from '../lib/intake';
import { canEncodeVideoHere } from '../lib/capabilities';
import { LOOKS } from '../state/looks';
import { PACK_FRAMES } from '../scene/packFrames';
import { useInteractPreview } from '../scene/bridge';
import { describeInteraction } from '../scene/interaction';
import { bool, num } from '../state/params';
import { keyCount } from '../state/timeline';

const SIZES: [string, string][] = [
  ['1920', 'HD · 1920'],
  ['2560', 'QHD · 2560'],
  ['3840', '4K · 3840'],
  ['5120', '5K · 5120'],
  ['1080', 'Social · 1080'],
];

const FORMATS: { value: ModelFormat; label: string; note: string }[] = [
  { value: 'glb', label: 'GLB · recommended', note: 'Best for Blender, Cinema 4D 2023+, Maya (glTF plug-in) and web. Keeps materials, baked patterns, colors, camera, lights, the motion loop and the timeline.' },
  { value: 'gltf', label: 'glTF · JSON', note: 'Same as GLB but as editable JSON with embedded buffers.' },
  { value: 'usdz', label: 'USDZ · Universal Scene', note: 'For Maya, Cinema 4D and Apple tools that read USD. Keeps PBR materials and textures; no animation.' },
  { value: 'obj', label: 'OBJ · geometry', note: 'Geometry and vertex colors only. Opens anywhere; materials need rebuilding.' },
  { value: 'stl', label: 'STL · print', note: 'Geometry only, for 3D printing and CAD.' },
];

export function slug(doc: { generator: string; seed: number }) {
  return `formscape-${GENERATORS[doc.generator as keyof typeof GENERATORS]?.name.toLowerCase().replace(/\s+/g, '-') ?? 'scene'}-${String(doc.seed).padStart(6, '0')}`;
}

export function imageSize(aspect: string, longEdge: number): [number, number] {
  const r = aspectRatio(aspect);
  return r >= 1 ? [longEdge, Math.round(longEdge / r)] : [Math.round(longEdge * r), longEdge];
}

export async function exportPng(longEdge: number, transparent = false) {
  const doc = useStore.getState().doc;
  const [w, h] = imageSize(String(doc.view.aspect), longEdge);
  toast(`Rendering ${w} × ${h}…`);
  await new Promise((r) => setTimeout(r, 30));
  const blob = await renderImage(w, h, { transparent });
  const result = await saveFile(`${slug(doc)}-${w}x${h}.png`, blob);
  if (result === 'saved') toast(`Saved ${w} × ${h} PNG`);
}

export function ExportPanel() {
  const doc = useStore((s) => s.doc);
  const [size, setSize] = useState('3840');
  const [transparent, setTransparent] = useState(doc.background.type === 'transparent');
  const [format, setFormat] = useState<ModelFormat>('glb');
  const [withCamera, setWithCamera] = useState(true);
  const [withLights, setWithLights] = useState(true);
  const [withStage, setWithStage] = useState(true);
  const [withParticles, setWithParticles] = useState(true);
  const [bake, setBake] = useState(true);
  const [bakeSize, setBakeSize] = useState('1024');
  const [busy, setBusy] = useState<string | null>(null);
  const moving = bool(doc.motion, 'enabled');
  const surfaceMotion = moving && (num(doc.motion, 'ripple', 0) > 0 || num(doc.motion, 'wobble', 0) > 0);
  const [animate, setAnimate] = useState(true);
  const [shapeKeys, setShapeKeys] = useState('12');
  const [kit, setKit] = useState(true);
  const [kitFps, setKitFps] = useState('30');
  const [webBackdrop, setWebBackdrop] = useState(doc.background.type !== 'transparent');
  const previewing = useInteractPreview((s) => s.on);
  const setPreviewing = useInteractPreview((s) => s.setOn);
  const [packLooks, setPackLooks] = useState<'current' | 'all'>('current');
  const [packAspects, setPackAspects] = useState<string[]>(['16:9', '9:16']);
  const [packEdge, setPackEdge] = useState('2560');
  const [packProgress, setPackProgress] = useState<string | null>(null);
  const packCount = (packLooks === 'all' ? LOOKS.length : 1) * packAspects.length;
  const loopFor = (on: boolean) => (on && moving ? { duration: num(doc.motion, 'duration', 12), shapeKeys: Number(shapeKeys) } : null);
  const report = (what: string, blob: Blob, notes: string[]) => {
    toast(`Saved ${what} · ${(blob.size / 1024 / 1024).toFixed(1)} MB`);
    notes.forEach((n) => toast(n));
  };
  const openLook = useRef<HTMLInputElement>(null);
  const [loopSize, setLoopSize] = useState('1920');
  const [pickedFps, setLoopFps] = useState<string | null>(null);
  const [loopProgress, setLoopProgress] = useState<string | null>(null);
  // A video is either one motion loop or the timeline; with both on hand, the timeline is the default.
  const hasTimeline = keyCount(doc.timeline) > 0;
  const [pickedSource, setVideoSource] = useState<'timeline' | 'loop' | null>(null);
  const videoSource = moving && (pickedSource === 'loop' || !hasTimeline) ? 'loop' : hasTimeline ? 'timeline' : null;
  const loopFps = pickedFps ?? String(videoSource === 'timeline' ? doc.timeline.fps : 30);
  const loopDuration = videoSource === 'timeline' ? doc.timeline.duration : num(doc.motion, 'duration', 12);
  const [lw, lh] = imageSize(String(doc.view.aspect), Number(loopSize)).map((x) => Math.round(x / 2) * 2);
  const [w, h] = imageSize(String(doc.view.aspect), Number(size));
  const formatNote = FORMATS.find((f) => f.value === format)?.note;
  const rich = format === 'glb' || format === 'gltf' || format === 'usdz';
  const gltfLike = format === 'glb' || format === 'gltf';

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try {
      await fn();
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(null);
    }
  };

  const lookJson = () => JSON.stringify({ app: 'Formscape', version: 1, doc }, null, 2);

  return (
    <>
      <Section title="Image">
        <Row>
          <SelectControl name="Size" value={size} options={SIZES.map(([value, label]) => ({ value, label }))} onValueChange={setSize} />
        </Row>
        <Note>
          {w} × {h} px · {String(doc.view.aspect)} · PNG
        </Note>
        <Toggle label="Transparent" checked={transparent} onChange={setTransparent} hint="Leaves the backdrop out so the image has an alpha channel." />
        <Row>
          <Button type="button" className="w-full" loading={busy === 'png'} disabled={!!busy} onClick={() => run('png', () => exportPng(Number(size), transparent))}>
            <DownloadSimpleIcon /> Save PNG
          </Button>
        </Row>
      </Section>

      <Section title="Video">
        {videoSource ? (
          <>
            {moving && hasTimeline ? (
              <Row>
                <SegmentedControl
                  name="Source"
                  value={videoSource}
                  options={[
                    { value: 'timeline', label: 'Timeline' },
                    { value: 'loop', label: 'Motion loop' },
                  ]}
                  onValueChange={(v) => setVideoSource(v as 'timeline' | 'loop')}
                />
              </Row>
            ) : null}
            <Row>
              <SegmentedControl
                name="Video size"
                value={loopSize}
                options={[
                  { value: '1280', label: '720p' },
                  { value: '1920', label: '1080p' },
                  { value: '2560', label: '1440p' },
                  { value: '3840', label: '4K' },
                ]}
                onValueChange={setLoopSize}
              />
            </Row>
            <Row>
              <SegmentedControl
                name="Frame rate"
                value={loopFps}
                options={[
                  { value: '24', label: '24 fps' },
                  { value: '30', label: '30 fps' },
                  { value: '60', label: '60 fps' },
                ]}
                onValueChange={setLoopFps}
              />
            </Row>
            <Note>
              {lw} × {lh} px · {loopDuration.toFixed(1)} s · {Math.round(loopDuration * Number(loopFps))} frames,{' '}
              {videoSource === 'timeline' ? 'rendered one by one from the timeline.' : 'rendered one by one so the loop is exact.'}
              {loopProgress ? ` Frame ${loopProgress}.` : ''}
            </Note>
            <Row>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                loading={busy === 'loop'}
                disabled={!!busy || !canEncodeVideoHere()}
                onClick={() =>
                  run('loop', async () => {
                    toast(`Rendering ${Math.round(loopDuration * Number(loopFps))} frames…`);
                    await new Promise((r) => setTimeout(r, 30));
                    // The encoder loads on first use, so it never weighs on start-up.
                    const { renderLoopVideo, renderTimelineVideo } = await import('../scene/loopVideo');
                    const onProgress = (done: number, total: number) => setLoopProgress(`${done} / ${total}`);
                    const fps = Number(loopFps);
                    const { blob, ext } =
                      videoSource === 'timeline'
                        ? await renderTimelineVideo({ width: lw, height: lh, fps, onProgress })
                        : await renderLoopVideo({ width: lw, height: lh, fps, duration: loopDuration, onProgress });
                    setLoopProgress(null);
                    const kind = videoSource === 'timeline' ? 'timeline' : 'loop';
                    const r = await saveFile(`${slug(doc)}-${kind}-${lw}x${lh}.${ext}`, blob);
                    if (r === 'saved') toast(`Saved ${ext.toUpperCase()} ${kind} · ${(blob.size / 1024 / 1024).toFixed(1)} MB`);
                  }).finally(() => setLoopProgress(null))
                }
              >
                <FilmStripIcon /> {videoSource === 'timeline' ? 'Save timeline video' : 'Save loop video'}
              </Button>
            </Row>
            {canEncodeVideoHere() ? null : <Note>This browser can’t encode video. Chrome, Edge and Safari 17+ can.</Note>}
          </>
        ) : (
          <Note>Add keys in the timeline (K), or turn on Motion in the Lens tab, to save a video.</Note>
        )}
      </Section>

      <Section title="3D file">
        <Row>
          <SelectControl name="Format" value={format} options={FORMATS.map((f) => ({ value: f.value, label: f.label }))} onValueChange={(v) => setFormat(v as ModelFormat)} />
        </Row>
        <Note>{formatNote}</Note>
        <Note>
          Other apps draw the geometry, materials, light and camera with their own renderer. Formscape's lens (glow, depth of field, grade, grain), fog
          and edge glow stay here, so for the finished look use PNG, video or the web embed.
        </Note>
        {rich ? <Toggle label="Bake patterns" checked={bake} onChange={setBake} hint="Renders each pattern into a texture so it survives the trip into other apps." /> : null}
        {rich && bake ? (
          <Row>
            <SegmentedControl
              name="Texture size"
              value={bakeSize}
              options={[
                { value: '1024', label: '1K' },
                { value: '2048', label: '2K' },
                { value: '4096', label: '4K' },
              ]}
              onValueChange={setBakeSize}
            />
          </Row>
        ) : null}
        {rich ? <Toggle label="Camera" checked={withCamera} onChange={setWithCamera} hint="Includes the current camera so the 3D app opens on the same framing." /> : null}
        {rich ? <Toggle label="Lights" checked={withLights} onChange={setWithLights} hint="Adds the key and rim lights as real lights, so the file is lit like the app. Turn off to relight from scratch." /> : null}
        <Toggle label="Stage" checked={withStage} onChange={setWithStage} />
        <Toggle label="Particles" checked={withParticles} onChange={setWithParticles} hint="Droplets and confetti. Dust, embers and fuzz are preview-only." />
        {gltfLike && (moving || hasTimeline) ? (
          <Toggle
            label="Animation"
            checked={animate}
            onChange={setAnimate}
            hint={[
              hasTimeline
                ? `Bakes the ${doc.timeline.duration.toFixed(1)} s timeline as its own clip: the camera, model, logo and lights as keyframes.`
                : null,
              moving
                ? `${hasTimeline ? 'Adds' : 'Bakes'} one ${num(doc.motion, 'duration', 12).toFixed(1)} s motion loop: moving objects and the logo's hover as keyframes, ripple and wobble as shape keys. The last key repeats the first, so it loops without a seam.`
                : null,
            ]
              .filter(Boolean)
              .join(' ')}
          />
        ) : null}
        {gltfLike && animate && surfaceMotion ? (
          <Row>
            <SegmentedControl
              name="Shape keys"
              value={shapeKeys}
              options={[
                { value: '6', label: '6' },
                { value: '12', label: '12' },
                { value: '24', label: '24' },
              ]}
              onValueChange={setShapeKeys}
            />
          </Row>
        ) : null}
        {format === 'glb' ? (
          <Toggle
            label="Blender kit"
            checked={kit}
            onChange={setKit}
            hint="Saves a .zip with the GLB, the studio light as an HDR, a README for Cinema 4D and Maya, and a script that sets the scene up in Blender: frame rate, loop range, camera, world and color management."
          />
        ) : null}
        {format === 'glb' && kit ? (
          <Row>
            <SegmentedControl
              name="Kit frame rate"
              value={kitFps}
              options={[
                { value: '24', label: '24 fps' },
                { value: '30', label: '30 fps' },
                { value: '60', label: '60 fps' },
              ]}
              onValueChange={setKitFps}
            />
          </Row>
        ) : null}
        <Row>
          <Button
            type="button"
            className="w-full"
            loading={busy === 'model'}
            disabled={!!busy}
            onClick={() =>
              run('model', async () => {
                toast(format === 'glb' && kit ? 'Building the Blender kit…' : `Building ${format.toUpperCase()}…`);
                await new Promise((r) => setTimeout(r, 30));
                const opts: ExportOptions = {
                  camera: withCamera,
                  lights: withLights,
                  stage: withStage,
                  particles: withParticles,
                  bake,
                  bakeSize: Number(bakeSize),
                  loop: gltfLike ? loopFor(animate) : null,
                  timeline: gltfLike && animate && hasTimeline,
                };
                if (format === 'glb' && kit) {
                  const { blenderKit } = await import('../scene/handoff');
                  const { blob, notes } = await blenderKit(doc, opts, slug(doc), Number(kitFps));
                  if ((await saveFile(`${slug(doc)}-blender-kit.zip`, blob)) === 'saved') report('Blender kit', blob, notes);
                  return;
                }
                const { exportModel } = await import('../scene/exporters');
                const { blob, notes } = await exportModel(format, opts);
                if ((await saveFile(`${slug(doc)}.${format}`, blob)) === 'saved') report(format.toUpperCase(), blob, notes);
              })
            }
          >
            {format === 'glb' && kit ? <CubeIcon /> : <DownloadSimpleIcon />} {format === 'glb' && kit ? 'Save Blender kit' : `Save ${format.toUpperCase()}`}
          </Button>
        </Row>
        {insideArtifact() ? <Note>In this preview, 3D files arrive inside a .zip.</Note> : null}
      </Section>

      <Section title="Web embed">
        <Note>
          This {moving ? 'looping ' : ''}scene, live on any website and drawn by Formscape's own renderer, so it looks exactly as it does here. A{' '}
          {'<formscape-scene>'} element, the scene file and copy-paste snippets for HTML and React.
        </Note>
        <Note>
          {describeInteraction(doc.interact, bool(doc.logo, 'enabled')).join(' ')} Set it in Lens → Interaction.
        </Note>
        {bool(doc.interact, 'enabled') ? (
          <Row>
            <Button type="button" variant="outline" size="sm" aria-pressed={previewing} onClick={() => setPreviewing(!previewing)} title="Try it in the viewport (I)">
              <HandPointingIcon /> {previewing ? 'Stop interacting' : 'Try it in the viewport'}
            </Button>
          </Row>
        ) : null}
        <Toggle label="Backdrop" checked={webBackdrop} onChange={setWebBackdrop} hint="Keeps the scene's backdrop. Off leaves the canvas transparent, so the scene sits on your page." />
        <Row>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            loading={busy === 'web'}
            disabled={!!busy}
            onClick={() =>
              run('web', async () => {
                toast('Building the web embed…');
                await new Promise((r) => setTimeout(r, 30));
                const { webEmbed } = await import('../scene/handoff');
                const { blob, notes } = await webEmbed(doc, { backdrop: webBackdrop }, slug(doc));
                if ((await saveFile(`${slug(doc)}-web.zip`, blob)) === 'saved') report('web embed', blob, notes);
              })
            }
          >
            <BrowserIcon /> Save web embed
          </Button>
        </Row>
        <Note>Open preview.html from the .zip to try it; README.md shows how to drop it into a site.</Note>
      </Section>

      <Section title="Wallpaper pack">
        <Note>Your scene, or every starting look with your logo, in several frame shapes at once. The viewport steps through each one as it renders.</Note>
        <Row>
          <SegmentedControl
            name="Looks"
            value={packLooks}
            options={[
              { value: 'current', label: 'This scene' },
              { value: 'all', label: `All ${LOOKS.length} looks` },
            ]}
            onValueChange={(v) => setPackLooks(v as 'current' | 'all')}
          />
        </Row>
        {PACK_FRAMES.map((f) => (
          <Toggle
            key={f.aspect}
            label={`${f.label} ${f.aspect}`}
            checked={packAspects.includes(f.aspect)}
            onChange={(on) => setPackAspects((a) => (on ? [...a, f.aspect] : a.filter((x) => x !== f.aspect)))}
          />
        ))}
        <Row>
          <SegmentedControl
            name="Long edge"
            value={packEdge}
            options={[
              { value: '1920', label: '1920' },
              { value: '2560', label: '2560' },
              { value: '3840', label: '3840' },
            ]}
            onValueChange={setPackEdge}
          />
        </Row>
        <Note>
          {packProgress ?? `${packCount} ${packCount === 1 ? 'image' : 'images'} as PNG in a .zip, held on the loop's first frame.`}
        </Note>
        <Row>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            loading={busy === 'pack'}
            disabled={!!busy || packCount === 0}
            onClick={() =>
              run('pack', async () => {
                const { renderWallpaperPack } = await import('../scene/wallpaperPack');
                const blob = await renderWallpaperPack({
                  looks: packLooks === 'all' ? LOOKS.map((l) => l.id) : null,
                  aspects: packAspects,
                  longEdge: Number(packEdge),
                  onProgress: (done, total, label) => setPackProgress(`Rendering ${Math.min(done + 1, total)} of ${total}: ${label}`),
                });
                setPackProgress(null);
                if ((await saveFile(`${slug(doc)}-wallpapers.zip`, blob)) === 'saved') toast(`Saved wallpaper pack · ${(blob.size / 1024 / 1024).toFixed(1)} MB`);
              }).finally(() => setPackProgress(null))
            }
          >
            <ImagesIcon /> Save wallpaper pack
          </Button>
        </Row>
      </Section>

      <Section title="Look">
        <Note>Every setting except imported files, as JSON. Open it again here or by dropping it on the canvas.</Note>
        <Row>
          <div className="grid grid-cols-3 gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                run('look', async () => {
                  const r = await saveFile(`${slug(doc)}.json`, new Blob([lookJson()], { type: 'application/json' }));
                  if (r === 'saved') toast('Saved look');
                })
              }
            >
              <DownloadSimpleIcon /> Save
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(lookJson());
                  toast('Copied look JSON');
                } catch {
                  toast('Copy was blocked here. Use Save instead.', 'error');
                }
              }}
            >
              <CopyIcon /> Copy
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => openLook.current?.click()}>
              <FolderOpenIcon /> Open
            </Button>
          </div>
          <input
            ref={openLook}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) await intakeFile(f);
            }}
          />
        </Row>
      </Section>
    </>
  );
}

function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const control = <SwitchControl name={label} checked={checked} onCheckedChange={onChange} />;
  return (
    <Row>
      {hint ? (
        <ControlFieldLabelHelpProvider label={label} help={hint}>
          {control}
        </ControlFieldLabelHelpProvider>
      ) : (
        control
      )}
    </Row>
  );
}
