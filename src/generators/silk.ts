// Silk: fabric. "Drape" is a wide length of cloth with diagonal folds that
// rolls over itself, read through an anisotropic satin finish (the white
// ribbon in the Windows 11 light theme). "Sheets" layers translucent wave
// bands in depth (Immersive Hues, Halo Drift). Both render double-sided.
import { BufferAttribute, BufferGeometry } from 'three';
import { createRng, type Rng } from '../lib/rng';
import { createNoise3, fbm3, type Noise3 } from '../lib/noise';
import { num, range, select, str, type Values } from '../state/params';
import type { GeneratorDef, GenItem } from './types';

const drape = (v: Values) => v.form !== 'sheets';
const sheetsForm = (v: Values) => v.form === 'sheets';

export const silk: GeneratorDef = {
  id: 'silk',
  name: 'Silk',
  blurb: 'Draped fabric and sheets',
  params: [
    select(
      'form',
      'Form',
      [
        ['drape', 'Drape'],
        ['sheets', 'Sheets'],
      ],
      'drape',
      { display: 'segmented', hint: 'Drape is one length of cloth folding over itself; Sheets layers wave bands in depth.' },
    ),
    range('sheets', 'Layers', 1, 24, 1, { step: 1, digits: 0, rand: [1, 4] }),
    range('width', 'Width', 4, 32, 20, { step: 0.1, rand: [14, 26] }),
    range('height', 'Height', 0.5, 12, 6, { step: 0.01, rand: [3, 8] }),
    range('amplitude', 'Folds', 0, 3, 1.1, { step: 0.01, rand: [0.5, 1.6], hint: 'Depth of the folds running across the cloth.' }),
    range('frequency', 'Fold count', 0.05, 1.2, 0.34, { step: 0.001, digits: 3, rand: [0.2, 0.55] }),
    range('angle', 'Fold angle', -60, 60, 24, { step: 1, unit: '°', digits: 0, bipolar: true, when: drape }),
    range('fold', 'Roll', 0, 1, 0.55, { step: 0.01, hint: 'How far the cloth curls over on itself.' }),
    range('flow', 'Flow', 0, 2, 0.6, { step: 0.01, hint: 'Warps the folds so they stream instead of repeating.' }),
    range('sway', 'Sway', 0, 2, 0.8, { step: 0.01, hint: 'Lift and fall along the length of the cloth.' }),
    range('gap', 'Layer gap', 0, 1.2, 0.18, { step: 0.001, digits: 3, when: (v) => Number(v.sheets) > 1 }),
    range('drift', 'Drift', 0, 1, 0.3, { step: 0.01, when: (v) => Number(v.sheets) > 1, hint: 'How differently neighboring layers move.' }),
    range('edge', 'Edge wave', 0, 1, 0.3, { step: 0.01, when: sheetsForm }),
  ],
  build(v: Values, { seed }) {
    const rng = createRng(seed, 'silk');
    const noise = createNoise3(seed, 'silk');
    const sheets = Math.round(num(v, 'sheets', 1));
    const items: GenItem[] = [];
    const mid = (sheets - 1) / 2;
    for (let i = 0; i < sheets; i++) {
      const lr = rng.fork(i);
      const geometry = str(v, 'form', 'drape') === 'sheets' ? waveSheet(v, lr, noise, i, mid) : clothDrape(v, lr, noise, i, mid);
      items.push({
        geometry,
        t: sheets > 1 ? i / (sheets - 1) : 0.5,
        index: i,
        uvAspect: num(v, 'width', 20) / num(v, 'height', 6),
        doubleSided: true,
        castShadow: true,
        name: `Cloth ${i + 1}`,
      });
    }
    return items;
  },
};

function grid(segX: number, segY: number, fill: (u: number, v: number, out: [number, number, number]) => void) {
  const positions = new Float32Array((segX + 1) * (segY + 1) * 3);
  const uvs = new Float32Array((segX + 1) * (segY + 1) * 2);
  const p: [number, number, number] = [0, 0, 0];
  let a = 0;
  let b = 0;
  for (let iy = 0; iy <= segY; iy++) {
    const vv = iy / segY;
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      fill(u, vv, p);
      positions[a++] = p[0];
      positions[a++] = p[1];
      positions[a++] = p[2];
      uvs[b++] = u;
      uvs[b++] = vv;
    }
  }
  const indices: number[] = [];
  const row = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const i0 = iy * row + ix;
      const i1 = i0 + row;
      indices.push(i0, i0 + 1, i1, i1, i0 + 1, i1 + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

/** Cloth: diagonal folds with soft crests and tighter troughs, rolled around the horizontal axis. */
function clothDrape(v: Values, rng: Rng, noise: Noise3, i: number, mid: number) {
  const W = num(v, 'width', 20);
  const H = num(v, 'height', 6);
  const amp = num(v, 'amplitude', 1.1);
  const freq = num(v, 'frequency', 0.34);
  const angle = (num(v, 'angle', 24) * Math.PI) / 180;
  const roll = num(v, 'fold', 0.55);
  const flow = num(v, 'flow', 0.6);
  const sway = num(v, 'sway', 0.8);
  const gap = num(v, 'gap', 0.18);
  const drift = num(v, 'drift', 0.3);
  const phase = i * drift * 1.9 + rng.range(0, 6);
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const harmonics = [0, 1, 2].map((k) => ({ f: freq * (1 + k * rng.range(0.6, 1.1)), p: rng.range(0, 6.28), a: 1 / (1 + k * 1.7) }));
  // Rolling: the cloth bends around a horizontal axis by up to ~3/4 of a turn.
  const curl = roll * Math.PI * 1.5;
  const R = curl > 0.01 ? H / curl : Infinity;
  return grid(300, 140, (u, vv, out) => {
    const x = (u - 0.5) * W;
    const y = (vv - 0.5) * H;
    const a = x * ca + y * sa;
    const warp = flow * fbm3(noise, x * 0.08, y * 0.12, phase, 2);
    let f = 0;
    for (const h of harmonics) {
      const s = Math.sin(a * h.f + h.p + warp * 2.2 + phase);
      // Broad crests, tighter troughs: the asymmetry reads as fabric rather than a sine wave.
      f += h.a * (s > 0 ? Math.pow(s, 0.75) : -Math.pow(-s, 1.6));
    }
    f *= amp * (0.55 + 0.45 * Math.sin(u * Math.PI));
    const lift = sway * Math.sin(u * Math.PI * 1.3 + phase * 0.7) * 1.2;
    // Roll around the horizontal axis, then add the folds along the bent normal.
    let py = y;
    let pz = f;
    if (R !== Infinity) {
      const th = (vv - 0.5) * curl;
      const ny = Math.sin(th);
      const nz = Math.cos(th);
      py = Math.sin(th) * R + ny * f;
      pz = (1 - Math.cos(th)) * R * -1 + nz * f;
    }
    out[0] = x;
    out[1] = py + lift;
    out[2] = pz + (i - mid) * gap;
  });
}

/** Translucent wave band, displaced in depth; layered for the Immersive Hues look. */
function waveSheet(v: Values, rng: Rng, noise: Noise3, i: number, mid: number) {
  const W = num(v, 'width', 17);
  const H = num(v, 'height', 2.6);
  const amp = num(v, 'amplitude', 1.1);
  const freq = num(v, 'frequency', 0.32);
  const flow = num(v, 'flow', 0.8);
  const sway = num(v, 'sway', 0.7);
  const gap = num(v, 'gap', 0.22);
  const drift = num(v, 'drift', 0.3);
  const edge = num(v, 'edge', 0.45);
  const fold = num(v, 'fold', 0.25);
  const phase = i * drift * 1.7 + rng.range(0, 0.4);
  const yBase = rng.range(-0.5, 0.5) * H * 0.6;
  const hScale = 1 + rng.range(-0.3, 0.3);
  return grid(220, 44, (u, vv, out) => {
    const x = (u - 0.5) * W;
    const warp = flow * noise(x * freq * 0.35, phase, 3.1);
    const swayY = sway * fbm3(noise, x * freq * 0.25 + 11, phase * 0.6, 0.5, 2);
    const edgeOff = edge * 0.6 * H * noise(x * freq * 0.6, phase + (vv < 0.5 ? 0 : 5), 7.7) * (vv - 0.5) * 2;
    const y0 = (vv - 0.5) * H * hScale + yBase + swayY + edgeOff;
    out[0] = x;
    out[1] = y0;
    out[2] =
      amp * fbm3(noise, x * freq + warp, y0 * freq * 0.6, phase, 3) +
      fold * Math.sin((vv - 0.5) * Math.PI * (1 + fold) + x * freq * 0.5 + phase) * H * 0.35 +
      (i - mid) * gap;
  });
}
