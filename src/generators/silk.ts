// Silk: translucent wave sheets layered in depth, after the Waves and Halo
// Drift wallpapers. Each sheet is a displaced grid rendered double-sided.
import { BufferAttribute, BufferGeometry } from 'three';
import { createRng } from '../lib/rng';
import { createNoise3, fbm3 } from '../lib/noise';
import { num, range, type Values } from '../state/params';
import type { GeneratorDef, GenItem } from './types';

const SEG_X = 220;
const SEG_Y = 44;

export const silk: GeneratorDef = {
  id: 'silk',
  name: 'Silk',
  blurb: 'Layered wave sheets',
  params: [
    range('sheets', 'Sheets', 1, 24, 9, { step: 1, digits: 0, rand: [3, 14] }),
    range('width', 'Width', 4, 28, 17, { step: 0.1, rand: [12, 22] }),
    range('height', 'Height', 0.5, 8, 2.6, { step: 0.01, rand: [1.2, 4] }),
    range('amplitude', 'Swell', 0, 3, 1.1, { step: 0.01, rand: [0.4, 1.8] }),
    range('frequency', 'Ripple', 0.05, 1.2, 0.32, { step: 0.001, digits: 3, rand: [0.15, 0.6] }),
    range('flow', 'Flow', 0, 2, 0.8, { step: 0.01, hint: 'Warps the ripples so they stream instead of repeating.' }),
    range('sway', 'Sway', 0, 2, 0.7, { step: 0.01, hint: 'Vertical drift of each sheet along its length.' }),
    range('gap', 'Depth gap', 0, 1.2, 0.22, { step: 0.001, digits: 3 }),
    range('drift', 'Drift', 0, 1, 0.3, { step: 0.01, hint: 'How differently neighboring sheets move.' }),
    range('edge', 'Edge wave', 0, 1, 0.45, { step: 0.01 }),
    range('fold', 'Fold', 0, 1, 0.25, { step: 0.01, hint: 'Rolls sheets over themselves along the vertical.' }),
  ],
  build(v: Values, { seed }) {
    const rng = createRng(seed, 'silk');
    const noise = createNoise3(seed, 'silk');
    const sheets = Math.round(num(v, 'sheets', 9));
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

    const items: GenItem[] = [];
    const mid = (sheets - 1) / 2;
    for (let i = 0; i < sheets; i++) {
      const lr = rng.fork(i);
      const phase = i * drift * 1.7 + lr.range(0, 0.4);
      const yBase = lr.range(-0.5, 0.5) * H * 0.6;
      const hScale = 1 + lr.range(-0.3, 0.3);
      const positions = new Float32Array((SEG_X + 1) * (SEG_Y + 1) * 3);
      const uvs = new Float32Array((SEG_X + 1) * (SEG_Y + 1) * 2);
      let p = 0;
      let q = 0;
      for (let iy = 0; iy <= SEG_Y; iy++) {
        const vv = iy / SEG_Y;
        for (let ix = 0; ix <= SEG_X; ix++) {
          const u = ix / SEG_X;
          const x = (u - 0.5) * W;
          const warp = flow * noise(x * freq * 0.35, phase, 3.1);
          const swayY = sway * fbm3(noise, x * freq * 0.25 + 11, phase * 0.6, 0.5, 2);
          const edgeOff = edge * 0.6 * H * noise(x * freq * 0.6, phase + (vv < 0.5 ? 0 : 5), 7.7) * (vv - 0.5) * 2;
          const y0 = (vv - 0.5) * H * hScale + yBase + swayY + edgeOff;
          const z0 =
            amp * fbm3(noise, x * freq + warp, y0 * freq * 0.6, phase, 3) +
            fold * Math.sin((vv - 0.5) * Math.PI * (1 + fold) + x * freq * 0.5 + phase) * H * 0.35 +
            (i - mid) * gap;
          positions[p++] = x;
          positions[p++] = y0;
          positions[p++] = z0;
          uvs[q++] = u;
          uvs[q++] = vv;
        }
      }
      const indices: number[] = [];
      const row = SEG_X + 1;
      for (let iy = 0; iy < SEG_Y; iy++) {
        for (let ix = 0; ix < SEG_X; ix++) {
          const a = iy * row + ix;
          const b = a + row;
          indices.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      items.push({
        geometry,
        t: sheets > 1 ? i / (sheets - 1) : 0.5,
        index: i,
        uvAspect: W / (H * hScale),
        doubleSided: true,
        name: `Sheet ${i + 1}`,
      });
    }
    return items;
  },
};
