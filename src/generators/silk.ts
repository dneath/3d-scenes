// Silk: fabric. "Drape" is a length of thin cloth flowing along a curve,
// gathered into folds and turning over itself, read through an anisotropic
// silk finish (the white ribbon in the Windows 11 light theme). "Sheets"
// layers translucent wave bands in depth (Immersive Hues, Halo Drift). Both
// render double-sided.
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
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
    range('width', 'Length', 4, 32, 20, { step: 0.1, rand: [14, 26] }),
    range('height', 'Width', 0.5, 12, 6, { step: 0.01, rand: [3, 8] }),
    range('amplitude', 'Folds', 0, 3, 1.1, { step: 0.01, rand: [0.5, 1.6], hint: 'Depth of the folds running across the cloth.' }),
    range('frequency', 'Fold count', 0.05, 1.2, 0.34, { step: 0.001, digits: 3, rand: [0.2, 0.55] }),
    range('angle', 'Fold angle', -60, 60, 24, { step: 1, unit: '°', digits: 0, bipolar: true, when: drape }),
    range('fold', 'Turn', 0, 1, 0.55, { step: 0.01, hint: 'How far the cloth turns over along its length, showing its back.' }),
    range('gather', 'Gather', 0, 1, 0.6, { step: 0.01, when: drape, hint: 'Pinches the cloth at one or two points; the spare fabric falls into deeper folds.' }),
    range('billow', 'Billow', 0, 1, 0.5, { step: 0.01, when: drape, hint: 'How much the cloth bows across its width, as if caught by air.' }),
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

/**
 * Cloth: one length of thin fabric flowing along a gentle curve. Where it is
 * gathered, its width narrows and the spare cloth goes into deeper folds, so
 * folds run lengthwise, fork and fade the way draped silk does. The sheet
 * billows across its width, turns over along its length to show both faces,
 * and the free edges ripple.
 */
function clothDrape(v: Values, rng: Rng, noise: Noise3, i: number, mid: number) {
  const L = num(v, 'width', 20);
  const H = num(v, 'height', 6);
  const amp = num(v, 'amplitude', 1.1);
  const freq = num(v, 'frequency', 0.34);
  const skew = Math.tan((num(v, 'angle', 24) * Math.PI) / 180) * 0.35;
  const turn = num(v, 'fold', 0.55);
  const flow = num(v, 'flow', 0.6);
  const sway = num(v, 'sway', 0.8);
  const gather = num(v, 'gather', 0.6);
  const billow = num(v, 'billow', 0.5);
  const gap = num(v, 'gap', 0.18);
  const drift = num(v, 'drift', 0.3);
  const phase = i * drift * 1.9 + rng.range(0, 6);
  // Folds across the width: more of them on wider cloth.
  const folds = Math.max(1.5, freq * H * 1.6);
  // One or two gather points along the length, where the cloth is pinched.
  const pinches = Array.from({ length: rng.chance(0.5) ? 2 : 1 }, (_, k) => ({ at: rng.range(0.2, 0.8) * (k === 0 ? 1 : 0.9), w: rng.range(0.1, 0.2) }));
  const pinch = (u: number) => Math.min(1, pinches.reduce((acc, p) => acc + Math.exp(-(((u - p.at) / p.w) ** 2)), 0));
  // The path: a long S that lifts and falls, with a little depth.
  const ph1 = rng.range(0, 6.28);
  const ph2 = rng.range(0, 6.28);
  const path = (u: number, out: Vector3) =>
    out.set((u - 0.5) * L, sway * H * 0.32 * Math.sin(u * Math.PI * 1.25 + ph1), sway * H * 0.22 * Math.sin(u * Math.PI * 0.9 + ph2));
  const p0 = new Vector3();
  const p1 = new Vector3();
  const T = new Vector3();
  const S = new Vector3();
  const N = new Vector3();
  const up = new Vector3(0, 1, 0);
  return grid(360, 120, (u, vv, out) => {
    path(Math.max(0, u - 0.002), p0);
    path(Math.min(1, u + 0.002), p1);
    T.subVectors(p1, p0).normalize();
    // Width axis starts roughly vertical, then the sheet turns over along its length.
    S.copy(up).addScaledVector(T, -up.dot(T)).normalize();
    N.crossVectors(T, S).normalize();
    const tw = turn * Math.PI * 0.85 * Math.sin((u - 0.5) * Math.PI) + turn * 0.35 * Math.sin(u * 5.1 + phase);
    const ct = Math.cos(tw);
    const st = Math.sin(tw);
    const sx = S.x * ct + N.x * st;
    const sy = S.y * ct + N.y * st;
    const sz = S.z * ct + N.z * st;
    const nx = N.x * ct - S.x * st;
    const ny = N.y * ct - S.y * st;
    const nz = N.z * ct - S.z * st;

    // Gathering: the projected width shrinks and the spare cloth deepens the folds.
    const g = gather * pinch(u);
    const width = H * (1 - 0.72 * g);
    const spare = Math.sqrt(Math.max(0, 1 - (width / H) ** 2));
    const across = (vv - 0.5) * width;
    // Folds run lengthwise; their phase wanders so they fork, merge and fade.
    const warp = flow * 2 * fbm3(noise, u * 1.8 + phase, vv * 1.1, i * 1.7, 2);
    const theta = (vv * folds + u * skew * L * 0.05 + warp) * Math.PI * 2;
    // A second, broader set of folds at another rhythm keeps them from reading as corrugation.
    const theta2 = (vv * folds * 0.47 + u * 0.9 + warp * 0.6 + 0.3) * Math.PI * 2;
    // Each fold swells and fades along the length.
    const n01 = 0.5 + 0.5 * noise(u * 2.4 + phase, vv * 1.7, 4.4);
    const life = 0.2 + 0.8 * n01 * n01 * (3 - 2 * n01);
    let f = Math.sin(theta) * life + 0.55 * Math.sin(theta2) + 0.2 * Math.sin(2 * theta + 1.1 + warp);
    // Soft crests and slightly tighter valleys, like fabric hanging under its own weight.
    f = f > 0 ? Math.pow(f / 1.75, 0.85) * 1.75 : -Math.pow(-f / 1.75, 1.25) * 1.75;
    // Deeper where gathered, but never steeper than the fold spacing allows (that is where silk sparkles).
    const spacing = width / folds;
    const depth = Math.min(amp * (0.22 + 1.5 * spare) * (H / 6) * 0.4, spacing * 0.22);
    // Billow: the sheet bows across its width, alternating along the length.
    const bow = billow * H * 0.2 * Math.sin(Math.PI * vv) * Math.sin(u * Math.PI * 1.6 + phase * 0.5);
    // The free edges ripple.
    const hem = Math.max(0, Math.abs(vv - 0.5) * 2 - 0.82) / 0.18;
    const ripple = hem * hem * H * 0.035 * Math.sin(u * L * 1.1 + phase * 3 + (vv > 0.5 ? 1.7 : 0));
    const off = f * depth + bow + ripple;
    path(u, p0);
    out[0] = p0.x + sx * across + nx * off;
    out[1] = p0.y + sy * across + ny * off;
    out[2] = p0.z + sz * across + nz * off + (i - mid) * gap;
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
