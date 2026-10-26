// Sweeps: tubes along seeded splines with a pinching radius — the yellow
// band in the Clippy room and the mossy loop in Hues of Nature.
import { CatmullRomCurve3, Vector3 } from 'three';
import { createRng } from '../lib/rng';
import { createNoise3 } from '../lib/noise';
import { bool, num, range, select, str, toggle, type Values } from '../state/params';
import { circleProfile, sweepGeometry, transportFrames } from './sweep';
import type { GeneratorDef, GenItem } from './types';

export const sweeps: GeneratorDef = {
  id: 'sweeps',
  name: 'Sweeps',
  blurb: 'Tubes along curves',
  params: [
    range('count', 'Strands', 1, 14, 2, { step: 1, digits: 0, rand: [1, 6] }),
    select(
      'profile',
      'Section',
      [
        ['round', 'Round'],
        ['ribbed', 'Ribbed'],
        ['flat', 'Flat'],
        ['square', 'Square'],
      ],
      'round',
      { display: 'segmented' },
    ),
    range('radius', 'Radius', 0.03, 2, 0.5, { step: 0.001, digits: 3, rand: [0.12, 0.9] }),
    range('pinch', 'Pinch', 0, 1, 0.3, { step: 0.01, hint: 'Swells and narrows the radius along the length.' }),
    range('length', 'Reach', 3, 24, 11, { step: 0.1 }),
    range('loops', 'Loops', 0, 5, 1.5, { step: 0.01, rand: [0.5, 3] }),
    range('curl', 'Curl', 0, 1, 0.6, { step: 0.01 }),
    range('twist', 'Twist turns', 0, 6, 1, { step: 0.01, when: (v) => v.profile !== 'round' }),
    toggle('closed', 'Closed loop', false, { rand: 0.35 }),
    range('bundle', 'Bundle', 0, 1, 0.4, { step: 0.01, hint: 'How closely strands follow each other.', when: (v) => Number(v.count) > 1 }),
  ],
  build(v: Values, { seed }) {
    const rng = createRng(seed, 'sweeps');
    const noise = createNoise3(seed, 'sweeps');
    const count = Math.round(num(v, 'count', 2));
    const profile = str(v, 'profile', 'round');
    const radius = num(v, 'radius', 0.5);
    const pinch = num(v, 'pinch', 0.3);
    const length = num(v, 'length', 11);
    const loops = num(v, 'loops', 1.5);
    const curl = num(v, 'curl', 0.6);
    const twistTurns = num(v, 'twist', 1);
    const closed = bool(v, 'closed');
    const bundle = num(v, 'bundle', 0.4);

    const ctrlCount = Math.max(4, Math.round(4 + loops * 3));
    const base = Array.from({ length: ctrlCount }, (_, i) => {
      const s = i / (ctrlCount - 1);
      if (closed) {
        const a = (i / ctrlCount) * Math.PI * 2;
        const rr = length * 0.3 * (1 + curl * 0.5 * rng.range(-1, 1));
        return new Vector3(Math.cos(a) * rr, rng.range(-1, 1) * curl * length * 0.15, Math.sin(a) * rr * 0.75);
      }
      return new Vector3(
        (s - 0.5) * length + rng.range(-1, 1) * curl * length * 0.12,
        rng.range(-1, 1) * curl * length * 0.2,
        rng.range(-1, 1) * curl * length * 0.18,
      );
    });

    const items: GenItem[] = [];
    for (let i = 0; i < count; i++) {
      const lr = rng.fork(i);
      const ctrl = base.map((p) =>
        p.clone().add(new Vector3(lr.range(-1, 1), lr.range(-1, 1), lr.range(-1, 1)).multiplyScalar((1 - bundle) * length * 0.18 + radius * 1.6 * (i > 0 ? 1 : 0))),
      );
      const curve = new CatmullRomCurve3(ctrl, closed, 'centripetal', 0.5);
      const samples = Math.round(200 + loops * 60);
      const pts = curve.getSpacedPoints(closed ? samples : samples - 1);
      if (closed) pts.pop();
      const frames = transportFrames(pts, closed);
      const r0 = radius * (1 + lr.range(-0.25, 0.25) * (count > 1 ? 1 : 0));
      const phase = lr.range(0, 10);
      const twist = (s: number) => twistTurns * Math.PI * 2 * s;
      const geometry = sweepGeometry({
        frames,
        closedPath: closed,
        caps: !closed,
        twist: profile === 'round' ? undefined : twist,
        profile: (s) => {
          const pinchMul = 1 + pinch * 0.75 * noise(s * (2 + loops * 2), phase, 0);
          const ends = closed ? 1 : Math.min(1, Math.sin(Math.PI * Math.min(1, Math.max(0, s))) * 6 + 0.15);
          return circleProfile(Math.max(0.005, r0 * pinchMul * Math.min(1, ends)), 40, profile, 10, 0.12);
        },
      });
      const approxLength = curve.getLength();
      items.push({
        geometry,
        t: count > 1 ? i / (count - 1) : 0.5,
        index: i,
        uvAspect: approxLength / (Math.PI * 2 * r0),
        castShadow: true,
        name: `Strand ${i + 1}`,
      });
    }
    return items;
  },
};
