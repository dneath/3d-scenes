// Terraces: a seeded field of peaks and pits cut into stepped contour
// levels, like a topographic model milled from soft material. Each level is
// a flat shelf; between levels the surface rises in a rounded riser, so tops
// catch a soft highlight and the foot of each step keeps a small fillet.
import { PlaneGeometry } from 'three';
import { createRng } from '../lib/rng';
import { createNoise3, fbm3 } from '../lib/noise';
import { num, range, select, str, type Values } from '../state/params';
import type { GeneratorDef, GenItem } from './types';

export const terraces: GeneratorDef = {
  id: 'terraces',
  name: 'Terraces',
  blurb: 'Stepped contours',
  params: [
    select(
      'form',
      'Form',
      [
        ['mixed', 'Peaks and pits'],
        ['peaks', 'Peaks'],
        ['pits', 'Pits'],
        ['ridges', 'Ridges'],
      ],
      'mixed',
    ),
    range('levels', 'Levels', 3, 40, 14, { step: 1, digits: 0, rand: [8, 22] }),
    range('step', 'Step height', 0.04, 0.6, 0.2, { step: 0.01, rand: [0.1, 0.35] }),
    range('features', 'Features', 1, 6, 2, { step: 1, digits: 0, rand: [1, 4], hint: 'How many peaks or pits shape the field.' }),
    range('scale', 'Feature size', 0.3, 3, 1, { step: 0.01, rand: [0.6, 1.6] }),
    range('round', 'Rounding', 0, 1, 0.45, { step: 0.01, hint: 'How soft each step’s edges are. Low values give sharp, nearly vertical walls.' }),
    range('wander', 'Wander', 0, 1, 0.35, { step: 0.01, hint: 'Lets contours drift from perfect rings into organic shapes.' }),
    range('extent', 'Extent', 8, 36, 22, { step: 0.1, rand: false, hint: 'Size of the field. Widen it if the camera sees its edge.' }),
  ],
  build(v: Values, { seed }) {
    const rng = createRng(seed, 'terraces');
    const noise = createNoise3(seed, 'terraces');
    const form = str(v, 'form', 'mixed');
    const levels = Math.round(num(v, 'levels', 14));
    const step = num(v, 'step', 0.2);
    const features = Math.round(num(v, 'features', 2));
    const scale = num(v, 'scale', 1);
    const round = num(v, 'round', 0.45);
    const wander = num(v, 'wander', 0.35);
    const extent = num(v, 'extent', 22);

    const first = rng.sign();
    const bumps = Array.from({ length: features }, (_, i) => ({
      x: rng.range(-1, 1) * extent * 0.28,
      z: rng.range(-1, 1) * extent * 0.22,
      s: scale * rng.range(2.6, 4.6),
      a: rng.range(0.7, 1),
      sign: form === 'peaks' ? 1 : form === 'pits' ? -1 : i % 2 === 0 ? first : -first,
    }));
    const ridgeAngle = rng.range(0, Math.PI);
    const rx = Math.cos(ridgeAngle);
    const rz = Math.sin(ridgeAngle);
    const field = (x: number, z: number) => {
      // Warp the coordinates a little so rings become organic contours.
      const wx = x + wander * 2.2 * scale * noise(x * 0.12 / scale, z * 0.12 / scale, 1.7);
      const wz = z + wander * 2.2 * scale * noise(x * 0.12 / scale + 9.1, z * 0.12 / scale, 4.2);
      let f = 0;
      for (const b of bumps) f += b.sign * b.a * Math.exp(-(((wx - b.x) ** 2 + (wz - b.z) ** 2) / (b.s * b.s)));
      if (form === 'ridges') f += 0.6 * Math.sin(((wx * rx + wz * rz) / (scale * 3.2)) * Math.PI);
      f += wander * 0.25 * fbm3(noise, x * 0.18 / scale, z * 0.18 / scale, 7.7, 3);
      return f;
    };

    const N = 420;
    const g = new PlaneGeometry(extent, extent * 0.8, N, Math.round(N * 0.8));
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute('position');
    const raw = new Float32Array(pos.count);
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const f = field(pos.getX(i), pos.getZ(i));
      raw[i] = f;
      lo = Math.min(lo, f);
      hi = Math.max(hi, f);
    }
    // Each level is a shelf; the riser takes the last share of the interval as a soft S.
    const riser = 0.1 + round * 0.4;
    const shape = (u: number) => {
      const t = Math.min(1, Math.max(0, (u - (1 - riser)) / riser));
      return t * t * (3 - 2 * t);
    };
    for (let i = 0; i < pos.count; i++) {
      const vv = ((raw[i] - lo) / Math.max(1e-6, hi - lo)) * levels;
      const k = Math.min(levels - 1, Math.floor(vv));
      pos.setY(i, step * (k + shape(vv - k)) - (step * levels) / 2);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const item: GenItem = {
      geometry: g,
      t: 0.5,
      index: 0,
      uvAspect: 1.25,
      castShadow: true,
      still: true,
      name: 'Terraces',
    };
    return [item];
  },
};
