// A wallpaper pack: one logo, several looks and frame shapes, rendered in one
// go. Each look keeps your logo; each frame shape re-frames the scene (the
// logo keeps its share of the short side, so it reads the same everywhere).
// The viewport steps through every combination and renders it at full
// quality, with motion held on the loop's first frame so stills are
// consistent. PNGs stream into the zip as they finish, so memory stays flat.
import { Zip, ZipPassThrough } from 'fflate';
import { lookDoc, useStore } from '../state/store';
import { LOOKS } from '../state/looks';
import { aspectRatio } from '../state/doc';
import { bridge } from './bridge';
import { renderImage } from './renderImage';
import { applyMotion, holdMotion } from './motion';
import { PACK_FRAMES } from './packFrames';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function frameSize(aspect: string, longEdge: number): [number, number] {
  const a = aspectRatio(aspect);
  const w = a >= 1 ? longEdge : Math.round(longEdge * a);
  const h = a >= 1 ? Math.round(longEdge / a) : longEdge;
  return [Math.round(w / 2) * 2, Math.round(h / 2) * 2];
}

/** Lets the viewport re-lay out, the scene rebuild and a few frames draw. */
async function settle() {
  await new Promise((res) => setTimeout(res, 250));
  for (let i = 0; i < 3; i++) await bridge.snapshot(16);
}

export async function renderWallpaperPack(opts: {
  /** Starting-look ids, or null for the current scene only. */
  looks: string[] | null;
  aspects: string[];
  longEdge: number;
  onProgress?: (done: number, total: number, label: string) => void;
}): Promise<Blob> {
  const original = useStore.getState().doc;
  const activeLook = useStore.getState().activeLook;
  const scenes = opts.looks
    ? opts.looks.map((id) => {
        const look = LOOKS.find((l) => l.id === id)!;
        return { name: look.name, doc: { ...lookDoc(id), logo: original.logo, logoFile: original.logoFile } };
      })
    : [{ name: 'This scene', doc: original }];
  const frames = PACK_FRAMES.filter((f) => opts.aspects.includes(f.aspect));
  const total = scenes.length * frames.length;
  if (!total) throw new Error('Pick at least one frame shape.');

  const chunks: Uint8Array[] = [];
  let failure: Error | null = null;
  const zip = new Zip((err, chunk) => {
    if (err) failure = err;
    else chunks.push(chunk);
  });

  let done = 0;
  try {
    for (const scene of scenes) {
      for (const frame of frames) {
        const label = `${scene.name} · ${frame.label}`;
        opts.onProgress?.(done, total, label);
        useStore.setState((s) => ({ doc: { ...scene.doc, view: { ...scene.doc.view, aspect: frame.aspect } }, cameraRequest: s.cameraRequest + 1 }));
        await settle();
        holdMotion(true);
        applyMotion(0);
        const [w, h] = frameSize(frame.aspect, opts.longEdge);
        const png = new Uint8Array(await (await renderImage(w, h)).arrayBuffer());
        holdMotion(false);
        const file = new ZipPassThrough(`${slug(scene.name)}/${slug(scene.name)}-${slug(frame.label)}-${w}x${h}.png`);
        zip.add(file);
        file.push(png, true);
        done++;
        opts.onProgress?.(done, total, label);
      }
    }
    zip.end();
  } finally {
    holdMotion(false);
    useStore.setState((s) => ({ doc: original, activeLook, cameraRequest: s.cameraRequest + 1 }));
    bridge.invalidate();
  }
  if (failure) throw failure;
  return new Blob(chunks as BlobPart[], { type: 'application/zip' });
}
