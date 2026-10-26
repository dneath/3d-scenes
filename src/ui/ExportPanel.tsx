// Output: still images at wallpaper sizes, 3D files for DCC apps, and the
// look itself as JSON so it can be reopened or shared.
import { useState } from 'react';
import { useStore } from '../state/store';
import { aspectRatio } from '../state/doc';
import { renderImage, exportModel, type ModelFormat } from '../scene/exporters';
import { insideArtifact, saveFile } from '../lib/save';
import { GENERATORS } from '../generators';
import { Section } from './Section';
import { Menu, Segmented, Switch } from './controls/Fields';
import { IconCopy, IconDownload, IconUpload } from './icons';
import { toast } from './toast';
import { intakeFile } from '../lib/intake';
import styles from './panels.module.css';

const SIZES: [string, string][] = [
  ['1920', 'HD · 1920'],
  ['2560', 'QHD · 2560'],
  ['3840', '4K · 3840'],
  ['5120', '5K · 5120'],
  ['1080', 'Social · 1080'],
];

const FORMATS: { value: ModelFormat; label: string; note: string }[] = [
  { value: 'glb', label: 'GLB · recommended', note: 'Best for Blender, Cinema 4D 2023+, Maya (glTF plug-in) and web. Keeps materials, baked patterns, colors and the camera.' },
  { value: 'gltf', label: 'glTF · JSON', note: 'Same as GLB but as editable JSON with embedded buffers.' },
  { value: 'usdz', label: 'USDZ · Universal Scene', note: 'For Maya, Cinema 4D and Apple tools that read USD. Keeps PBR materials and textures.' },
  { value: 'obj', label: 'OBJ · geometry', note: 'Geometry and vertex colors only. Opens anywhere; materials need rebuilding.' },
  { value: 'stl', label: 'STL · print', note: 'Geometry only, for 3D printing and CAD.' },
];

export function slug(doc: { generator: string; seed: number }) {
  return `seedform-${GENERATORS[doc.generator as keyof typeof GENERATORS]?.name.toLowerCase().replace(/\s+/g, '-') ?? 'scene'}-${String(doc.seed).padStart(6, '0')}`;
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
  const [withLights, setWithLights] = useState(false);
  const [withStage, setWithStage] = useState(true);
  const [withParticles, setWithParticles] = useState(true);
  const [bake, setBake] = useState(true);
  const [bakeSize, setBakeSize] = useState('1024');
  const [busy, setBusy] = useState<string | null>(null);
  const [w, h] = imageSize(String(doc.view.aspect), Number(size));
  const formatNote = FORMATS.find((f) => f.value === format)?.note;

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

  const lookJson = () => JSON.stringify({ app: 'Seedform', version: 1, doc }, null, 2);

  return (
    <>
      <Section title="Image">
        <Menu label="Size" value={size} options={SIZES.map(([value, label]) => ({ value, label }))} onChange={setSize} />
        <p className={styles.meta}>
          {w} × {h} px · {String(doc.view.aspect)} · PNG
        </p>
        <Switch label="Transparent" value={transparent} onChange={setTransparent} hint="Leaves the backdrop out so the image has an alpha channel." />
        <button
          type="button"
          className={styles.primary}
          disabled={!!busy}
          onClick={() => run('png', () => exportPng(Number(size), transparent))}
        >
          <IconDownload /> {busy === 'png' ? 'Rendering…' : 'Save PNG'}
        </button>
      </Section>

      <Section title="3D file">
        <Menu label="Format" value={format} options={FORMATS.map((f) => ({ value: f.value, label: f.label }))} onChange={(v) => setFormat(v as ModelFormat)} />
        <p className={styles.meta}>{formatNote}</p>
        {format === 'glb' || format === 'gltf' || format === 'usdz' ? (
          <>
            <Switch label="Bake patterns" value={bake} onChange={setBake} hint="Renders each pattern into a texture so it survives the trip into other apps." />
            {bake ? (
              <Segmented
                label="Texture size"
                value={bakeSize}
                options={[
                  { value: '1024', label: '1K' },
                  { value: '2048', label: '2K' },
                  { value: '4096', label: '4K' },
                ]}
                onChange={setBakeSize}
              />
            ) : null}
            <Switch label="Camera" value={withCamera} onChange={setWithCamera} hint="Includes the current camera so the DCC app opens on the same framing." />
            <Switch label="Lights" value={withLights} onChange={setWithLights} hint="Adds the key and rim lights. Most artists relight in their renderer." />
          </>
        ) : null}
        <Switch label="Stage" value={withStage} onChange={setWithStage} />
        <Switch label="Particles" value={withParticles} onChange={setWithParticles} hint="Droplets and confetti. Dust is preview-only." />
        <button
          type="button"
          className={styles.primary}
          disabled={!!busy}
          onClick={() =>
            run('model', async () => {
              toast(`Building ${format.toUpperCase()}…`);
              await new Promise((r) => setTimeout(r, 30));
              const blob = await exportModel(format, {
                camera: withCamera,
                lights: withLights,
                stage: withStage,
                particles: withParticles,
                bake,
                bakeSize: Number(bakeSize),
              });
              const result = await saveFile(`${slug(doc)}.${format}`, blob);
              if (result === 'saved') toast(`Saved ${format.toUpperCase()} · ${(blob.size / 1024 / 1024).toFixed(1)} MB`);
            })
          }
        >
          <IconDownload /> {busy === 'model' ? 'Exporting…' : `Save ${format.toUpperCase()}`}
        </button>
        {insideArtifact() ? <p className={styles.meta}>In this preview, 3D files arrive inside a .zip.</p> : null}
      </Section>

      <Section title="Look">
        <p className={styles.meta}>Every setting except imported files, as JSON. Open it again by dropping it on the canvas.</p>
        <div className={styles.buttonRow}>
          <button
            type="button"
            className={styles.secondary}
            onClick={() =>
              run('look', async () => {
                const r = await saveFile(`${slug(doc)}.json`, new Blob([lookJson()], { type: 'application/json' }));
                if (r === 'saved') toast('Saved look');
              })
            }
          >
            <IconDownload /> Save look
          </button>
          <button
            type="button"
            className={styles.secondary}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(lookJson());
                toast('Copied look JSON');
              } catch {
                toast('Copy was blocked here. Use Save look instead.', 'error');
              }
            }}
          >
            <IconCopy /> Copy JSON
          </button>
          <label className={styles.secondary}>
            <input
              type="file"
              accept=".json,application/json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) await intakeFile(f);
              }}
            />
            <IconUpload /> Open look
          </label>
        </div>
      </Section>
    </>
  );
}
