// Folds: stacked ribbons swept along one seeded curve, fanned layer by layer.
// Modeled on the Windows 11 Bloom folds and the Luminous Flow layered sheets.
// With many thin, narrow layers, a stagger and a louver tilt, the same sweep
// becomes a slatted wave of blind-like strips.
import { Vector3 } from 'three';
import { createRng, smoothstep } from '../lib/rng';
import { createNoise3 } from '../lib/noise';
import { num, range, type Values } from '../state/params';
import { ribbonProfile, sweepGeometry, transportFrames } from './sweep';
import type { GeneratorDef, GenItem } from './types';

const SAMPLES = 260;

export const folds: GeneratorDef = {
  id: 'folds',
  name: 'Folds',
  blurb: 'Stacked ribbons',
  params: [
    range('layers', 'Layers', 1, 90, 7, { step: 1, digits: 0, rand: [1, 14] }),
    range('length', 'Length', 4, 34, 18, { step: 0.1, rand: [10, 26] }),
    range('width', 'Width', 0.15, 5, 1.8, { step: 0.01, rand: [0.4, 3.2] }),
    range('thickness', 'Thickness', 0.004, 0.4, 0.035, { step: 0.001, digits: 3, rand: [0.01, 0.12] }),
    range('gap', 'Layer gap', 0, 0.8, 0.09, { step: 0.001, digits: 3, rand: [0.02, 0.3] }),
    range('fan', 'Fan', -25, 25, 3, { step: 0.1, unit: '°', bipolar: true, rand: [-8, 8], hint: 'Rotates each layer a little further around the path.' }),
    range('shift', 'Stagger', -3, 3, 0.12, { step: 0.01, bipolar: true, rand: [-0.4, 0.4], hint: 'Slides each layer sideways across the width. Above 1, layers spread apart into separate slats.' }),
    range('louver', 'Louver', -80, 80, 0, {
      step: 1,
      unit: '°',
      digits: 0,
      bipolar: true,
      rand: false,
      hint: 'Tilts every layer about its own center line, like the blades of a blind. Use many narrow layers and a stagger for a slatted wave.',
    }),
    range('twist', 'Twist turns', 0, 3, 0.55, { step: 0.01, rand: [0, 1.4] }),
    range('curl', 'Curl', 0, 1.5, 0.55, { step: 0.01, rand: [0.2, 1] }),
    range('bends', 'Bends', 0.5, 6, 2.2, { step: 0.01, rand: [1, 4] }),
    range('cup', 'Cup', -1, 1, 0.25, { step: 0.01, bipolar: true, hint: 'Curves the ribbon across its width.' }),
    range('taper', 'Taper', 0, 1, 0.25, { step: 0.01 }),
    range('vary', 'Variation', 0, 1, 0.35, { step: 0.01, hint: 'Per-layer differences in width and length.' }),
  ],
  build(v: Values, { seed }) {
    const rng = createRng(seed, 'folds');
    const noise = createNoise3(seed, 'folds-path');
    const layers = Math.round(num(v, 'layers', 7));
    const length = num(v, 'length', 18);
    const width = num(v, 'width', 1.8);
    const thickness = num(v, 'thickness', 0.035);
    const gap = num(v, 'gap', 0.09);
    const fan = (num(v, 'fan', 3) * Math.PI) / 180;
    const shift = num(v, 'shift', 0.12);
    const twistTurns = num(v, 'twist', 0.55);
    const curl = num(v, 'curl', 0.55);
    const bends = num(v, 'bends', 2.2);
    const cup = num(v, 'cup', 0.25);
    const taper = num(v, 'taper', 0.25);
    const vary = num(v, 'vary', 0.35);
    const louver = (num(v, 'louver', 0) * Math.PI) / 180;
    const cl = Math.cos(louver);
    const sl = Math.sin(louver);
    // Many layers are slats: fewer points across each one keeps the mesh light.
    const across = layers > 24 ? 4 : 14;
    const edgeSegs = layers > 24 ? 3 : 5;

    // Seeded harmonics give the path a hand-drawn S without noise jitter.
    const harmonics = [0, 1, 2].map((k) => ({
      fy: bends * (1 + k * rng.range(0.55, 0.85)),
      fz: bends * (0.7 + k * rng.range(0.5, 0.9)),
      py: rng.range(0, Math.PI * 2),
      pz: rng.range(0, Math.PI * 2),
      a: 1 / (1 + k * 1.6),
    }));
    const yaw = rng.range(-0.45, 0.45);
    const roll = rng.range(-0.55, 0.55);
    const amp = curl * 3.2;
    const cyw = Math.cos(yaw);
    const syw = Math.sin(yaw);
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);

    const points: Vector3[] = [];
    for (let i = 0; i < SAMPLES; i++) {
      const s = i / (SAMPLES - 1);
      let x = (s - 0.5) * length;
      let y = 0;
      let z = 0;
      for (const h of harmonics) {
        y += amp * h.a * Math.sin(h.fy * Math.PI * s + h.py);
        z += amp * 0.8 * h.a * Math.cos(h.fz * Math.PI * s + h.pz);
      }
      y += amp * 0.25 * noise(s * 2.5, 0.3, 0);
      // roll in XY, then yaw around Y
      const xr = x * cr - y * sr;
      const yr = x * sr + y * cr;
      x = xr * cyw + z * syw;
      z = -xr * syw + z * cyw;
      points.push(new Vector3(x, yr, z));
    }
    // Recenter so the bend sits in frame.
    const centroid = points.reduce((acc, p) => acc.add(p), new Vector3()).multiplyScalar(1 / points.length);
    points.forEach((p) => p.sub(centroid));
    const frames = transportFrames(points);

    const twistPhase = rng.range(0, Math.PI * 2);
    const twistWobble = rng.range(0.2, 0.9);
    const baseTwist = (s: number) =>
      twistPhase + twistTurns * Math.PI * 2 * s + twistWobble * Math.sin(s * Math.PI * 2 * (0.5 + bends * 0.3));

    const items: GenItem[] = [];
    const mid = (layers - 1) / 2;
    for (let i = 0; i < layers; i++) {
      const lr = rng.fork(i);
      const k = i - mid;
      const w = width * (1 + lr.range(-0.35, 0.35) * vary);
      const s0 = lr.range(0, 0.18) * vary;
      const s1 = 1 - lr.range(0, 0.18) * vary;
      const layerTwist = (s: number) => baseTwist(s) + k * fan;
      const sliced = sliceFrames(frames, s0, s1);
      const geometry = sweepGeometry({
        frames: sliced,
        profile: (s) => {
          const end = taper > 0 ? smoothstep(0, taper * 0.5, s) * smoothstep(0, taper * 0.5, 1 - s) : 1;
          const ww = Math.max(width * 0.02, w * (0.08 + 0.92 * end));
          return ribbonProfile(ww, thickness, cup, across, edgeSegs);
        },
        twist: (s) => layerTwist(s0 + (s1 - s0) * s) + louver,
        offset: (s, _f, wdir, ddir) => {
          // Stack along the base (unfanned) thickness axis, stagger along the layer's width before the louver tilt.
          const ss = s0 + (s1 - s0) * s;
          const a = baseTwist(ss) - layerTwist(ss) - louver;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const baseD = ddir.clone().multiplyScalar(ca).addScaledVector(wdir, -sa);
          const layerW = wdir.clone().multiplyScalar(cl).addScaledVector(ddir, -sl);
          return baseD.multiplyScalar(k * gap).addScaledVector(layerW, k * shift * width * 0.5);
        },
        caps: true,
      });
      items.push({
        geometry,
        t: layers > 1 ? i / (layers - 1) : 0.5,
        index: i,
        uvAspect: (length * (s1 - s0)) / (2 * w),
        name: `Fold ${i + 1}`,
      });
    }
    return items;
  },
};

function sliceFrames(frames: ReturnType<typeof transportFrames>, s0: number, s1: number) {
  const n = frames.length;
  const a = Math.floor(s0 * (n - 1));
  const b = Math.max(a + 2, Math.ceil(s1 * (n - 1)));
  return frames.slice(a, Math.min(n, b + 1));
}
