// How well the logo stands out from what is behind it. The current frame is
// photographed, and a thin ring just outside the logo's outline is sampled
// with the logo's own distance field. The face colors are compared with the
// median of that ring using the WCAG contrast ratio; 3:1 is the bar WCAG sets
// for graphics (1.4.11). "Find a clearer seed" tries nearby seeds and keeps
// the most legible one.
import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import { bridge } from '../scene/bridge';
import { useStore } from '../state/store';
import type { Doc } from '../state/doc';
import { str } from '../state/params';
import { parseLogo } from './ingest';
import { SAMPLE_LOGO } from './sample';

export type Legibility = { ratio: number; ring: string };

/** WCAG 3:1 for graphics; below it the logo needs help. */
export const CLEAR_RATIO = 3;

const channel = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (r: number, g: number, b: number) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const hexRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
export const contrastRatio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** The colors the logo's face shows, as the Logo panel sets them. */
function faceColors(doc: Doc, layerColors: string[]): string[] {
  const from = str(doc.logo, 'colorFrom', 'brand');
  if (from === 'custom') return [str(doc.logo, 'color', '#ffffff')];
  if (from === 'palette') return layerColors.map((_, i) => doc.colors[i % doc.colors.length]);
  return layerColors;
}

export async function measureLegibility(): Promise<Legibility | null> {
  const doc = useStore.getState().doc;
  const logo = parseLogo(doc.logoFile?.text ?? SAMPLE_LOGO);
  if (!logo || logo.strokeOnly) return null;
  const url = await bridge.snapshot(480);
  const group = bridge.logo;
  const camera = bridge.camera;
  if (!url || !group || !camera) return null;
  const img = new Image();
  img.src = url;
  await img.decode();
  const W = img.width;
  const H = img.height;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, W, H).data;

  // The logo may sit anywhere and be turned, so each pixel is traced back onto the logo's plane
  // and read in logo units there. The ring: between 2% and 10% of the logo's size outside its outline.
  group.updateMatrixWorld();
  camera.updateMatrixWorld();
  const toLogo = group.matrixWorld.clone().invert();
  const origin = new Vector3().setFromMatrixPosition(group.matrixWorld);
  const facing = new Vector3(0, 0, 1).transformDirection(group.matrixWorld);
  const plane = new Plane().setFromNormalAndCoplanarPoint(facing, origin);
  const reachX = logo.width / 2 + 0.12;
  const reachY = logo.height / 2 + 0.12;
  let x0 = W;
  let x1 = 0;
  let y0 = H;
  let y1 = 0;
  for (const [lx, ly] of [
    [-reachX, -reachY],
    [reachX, -reachY],
    [-reachX, reachY],
    [reachX, reachY],
  ]) {
    const p = new Vector3(lx, ly, 0).applyMatrix4(group.matrixWorld).project(camera);
    x0 = Math.min(x0, ((p.x + 1) / 2) * W);
    x1 = Math.max(x1, ((p.x + 1) / 2) * W);
    y0 = Math.min(y0, ((1 - p.y) / 2) * H);
    y1 = Math.max(y1, ((1 - p.y) / 2) * H);
  }
  const ray = new Raycaster();
  const ndc = new Vector2();
  const hit = new Vector3();
  const ring: number[] = [];
  let r = 0;
  let g = 0;
  let b = 0;
  for (let py = Math.max(0, Math.floor(y0)); py < Math.min(H, Math.ceil(y1)); py++)
    for (let px = Math.max(0, Math.floor(x0)); px < Math.min(W, Math.ceil(x1)); px++) {
      ndc.set(((px + 0.5) / W) * 2 - 1, 1 - ((py + 0.5) / H) * 2);
      ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectPlane(plane, hit)) continue;
      hit.applyMatrix4(toLogo);
      const d = logo.field.sample(hit.x, hit.y);
      if (d < 0.02 || d > 0.1) continue;
      const k = (py * W + px) * 4;
      ring.push(luminance(data[k] / 255, data[k + 1] / 255, data[k + 2] / 255));
      r += data[k];
      g += data[k + 1];
      b += data[k + 2];
    }
  if (!ring.length) return null;
  ring.sort((a, b2) => a - b2);
  const ringLum = ring[Math.floor(ring.length / 2)];
  const faces = faceColors(doc, logo.layers.map((l) => l.color));
  const ratio = Math.max(...faces.map((hex) => contrastRatio(luminance(...hexRgb(hex)), ringLum)));
  const n = ring.length;
  const hex = `#${[r, g, b].map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('')}`;
  return { ratio, ring: hex };
}

/** Lets the scene rebuild and draw a couple of frames before it is measured. */
async function settle() {
  await new Promise((res) => setTimeout(res, 160));
  await bridge.snapshot(16);
  await bridge.snapshot(16);
}

/** How much better a seed has to read before it is worth leaving the one you had. */
const WORTH_MOVING = 0.25;

/**
 * Tries the next `tries` seeds and settles on the one where the logo reads best, stopping early
 * once one reaches 4.5:1. Stays on the starting seed unless another reads meaningfully better
 * (the palette, not the composition, is often what limits contrast). Returns where it landed.
 */
export async function findClearerSeed(
  tries = 12,
  onTry?: (n: number) => void,
): Promise<{ seed: number; legibility: Legibility; moved: boolean } | null> {
  const start = useStore.getState().doc.seed;
  const current = await measureLegibility();
  let best: { seed: number; legibility: Legibility } | null = current ? { seed: start, legibility: current } : null;
  for (let k = 1; k <= tries && !(best && best.legibility.ratio >= 4.5); k++) {
    onTry?.(k);
    const seed = (start + k) % 1_000_000;
    useStore.getState().setSeed(seed);
    await settle();
    const l = await measureLegibility();
    if (l && (!best || l.ratio > best.legibility.ratio)) best = { seed, legibility: l };
  }
  if (best && current && best.legibility.ratio < current.ratio + WORTH_MOVING) best = { seed: start, legibility: current };
  if (best) {
    useStore.getState().setSeed(best.seed);
    await settle();
  } else useStore.getState().setSeed(start);
  return best && { ...best, moved: best.seed !== start };
}
