// Horizon: layered hill silhouettes with an optional orb and still water,
// after Shifting Horizons, Fluid Textures and the Surface dunes.
import { BufferAttribute, BufferGeometry, PlaneGeometry, SphereGeometry } from 'three';
import { gridXZ } from './geometry-utils';
import { createRng } from '../lib/rng';
import { createNoise3, fbm3, ridged3 } from '../lib/noise';
import { bool, num, range, select, str, toggle, type Values } from '../state/params';
import type { GeneratorDef, GenItem } from './types';

const W = 80;
const D = 16;

export const horizon: GeneratorDef = {
  id: 'horizon',
  name: 'Horizon',
  blurb: 'Hills, orb and water',
  params: [
    select(
      'style',
      'Terrain',
      [
        ['rolling', 'Rolling'],
        ['dunes', 'Dunes'],
        ['peaks', 'Peaks'],
      ],
      'rolling',
      { display: 'segmented', hint: 'Rolling gives the broad, smooth mounds of Shifting Horizons; Dunes and Peaks add wind-cut crests.' },
    ),
    range('hills', 'Hill layers', 1, 7, 3, { step: 1, digits: 0, rand: [1, 5] }),
    range('height', 'Height', 0, 5, 1.6, { step: 0.01, rand: [0.6, 2.6] }),
    range('frequency', 'Rolling', 0.03, 0.8, 0.16, { step: 0.001, digits: 3, rand: [0.08, 0.3] }),
    range('sharpness', 'Crest', 0, 1, 0.35, { step: 0.01, hint: 'Rounded hills at 0, knife-edge dunes at 1.' }),
    range('depth', 'Layer depth', 1, 14, 6, { step: 0.1 }),
    range('rise', 'Rise', 0, 1, 0.45, { step: 0.01, hint: 'How much taller far layers stand.' }),
    toggle('orb', 'Orb', true, { rand: 0.7 }),
    range('orbSize', 'Orb size', 0.2, 5, 1.3, { step: 0.01, when: (v) => v.orb === true, rand: [0.6, 2.2] }),
    range('orbX', 'Orb across', -1, 1, 0.35, { step: 0.01, bipolar: true, when: (v) => v.orb === true }),
    range('orbFloat', 'Orb lift', -1, 4, 0, { step: 0.01, when: (v) => v.orb === true, hint: '0 rests the orb on the hill. Raise it into a moon.' }),
    range('orbSink', 'Orb settle', 0, 0.8, 0, {
      step: 0.01,
      when: (v) => v.orb === true && Number(v.orbFloat) < 0.2,
      hint: 'Presses a resting orb into the ground: the surface dips under it and rises in a soft lip around it.',
    }),
    toggle('water', 'Water', false, { rand: 0.3 }),
    range('waterLevel', 'Water level', -1, 1, -0.1, { step: 0.01, bipolar: true, when: (v) => v.water === true }),
  ],
  build(v: Values, { seed, logo }) {
    const rng = createRng(seed, 'horizon');
    const noise = createNoise3(seed, 'horizon');
    const hills = Math.round(num(v, 'hills', 3));
    const height = num(v, 'height', 1.6);
    const freq = num(v, 'frequency', 0.16);
    const sharp = num(v, 'sharpness', 0.35);
    const depth = num(v, 'depth', 6);
    const rise = num(v, 'rise', 0.45);
    const style = str(v, 'style', 'rolling');

    const items: GenItem[] = [];
    const layerZ = (i: number) => 3 - i * depth;
    const offsets = Array.from({ length: hills }, () => rng.range(0, 100));
    // Rolling hills: one or two broad mounds per layer, alternating sides so the layers overlap like stage flats.
    const flip = rng.sign();
    const mounds = Array.from({ length: hills }, (_, i) => {
      const side = (i % 2 === 0 ? -1 : 1) * flip;
      const count = rng.chance(0.4) ? 2 : 1;
      return Array.from({ length: count }, (_, j) => ({
        c: side * rng.range(2, 11) * (j === 0 ? 1 : -0.6),
        w: rng.range(9, 17) * (1 + i * 0.3),
        a: j === 0 ? 1 : rng.range(0.45, 0.75),
      }));
    });
    const rolling = (i: number, x: number, z: number) => {
      const h = height * (1 + i * rise * 1.2);
      const zz = (z - (layerZ(i) - D / 2)) / D; // 0 at the back edge, 1 at the front
      const crest = Math.exp(-(((zz - 0.3) / 0.38) ** 2));
      let m = 0.12;
      for (const md of mounds[i]) m += md.a * Math.exp(-(((x - md.c) / md.w) ** 2));
      const detail = 0.08 * fbm3(noise, x * freq * 0.6 + offsets[i], z * freq * 0.6, i * 2.1, 2);
      return h * (m * crest + detail * (0.4 + sharp)) - h * 0.1;
    };
    const heightAt = (i: number, x: number, z: number) => {
      if (style === 'rolling') return rolling(i, x, z);
      const o = offsets[i];
      const h = height * (1 + i * rise * 1.2);
      const octaves = style === 'peaks' ? 3 + Math.round(sharp * 2) : 2 + Math.round(sharp * 1.5);
      // Fewer octaves for soft hills; crisp dunes earn the extra detail.
      const r = ridged3(noise, x * freq + o, z * freq * (style === 'dunes' ? 1.4 : 0.6), i * 3.3, octaves, sharp);
      const f = 0.5 + 0.5 * fbm3(noise, x * freq * 0.5 + o * 0.3, z * freq * 0.5, i * 1.7 + 9, 2);
      // Fade the near edge flat so each layer reads as a silhouette band.
      const edge = Math.min(1, Math.max(0, (D / 2 - (z - layerZ(i))) / (D * 0.35)));
      return h * (r * (0.35 + sharp * 0.4) + f * (0.65 - sharp * 0.4)) * edge - h * 0.15;
    };

    // Place the orb first so a resting orb can press its hollow into the layer it sits on.
    // A logo takes the orb's role as the centerpiece.
    const orbOn = bool(v, 'orb') && !logo;
    const r = num(v, 'orbSize', 1.3);
    const ox = num(v, 'orbX', 0.35) * 9;
    const orbLayer = Math.min(hills - 1, 1);
    const oz = layerZ(orbLayer) + rng.range(-1, 1);
    const ground = heightAt(orbLayer, ox, oz);
    const lift = num(v, 'orbFloat', 0);
    const sink = orbOn && lift < 0.2 ? num(v, 'orbSink', 0) : 0;
    const hollow = (x: number, z: number) => {
      const d = Math.hypot(x - ox, z - oz) / r;
      return -sink * r * 0.55 * Math.exp(-((d / 0.85) ** 2)) + sink * r * 0.18 * Math.exp(-(((d - 1.15) / 0.32) ** 2));
    };

    for (let i = 0; i < hills; i++) {
      const g = gridXZ(W, D, 400, 96);
      const pos = g.getAttribute('position');
      for (let k = 0; k < pos.count; k++) {
        const x = pos.getX(k);
        const z = pos.getZ(k) + layerZ(i);
        pos.setY(k, heightAt(i, x, z) + (sink > 0 && i === orbLayer ? hollow(x, z) : 0));
        pos.setZ(k, z);
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
      items.push({
        geometry: g,
        t: hills > 1 ? i / (hills - 1) : 0,
        index: i,
        uvAspect: W / D,
        castShadow: true,
        still: true,
        name: `Hills ${i + 1}`,
      });
    }

    if (orbOn) {
      const y = ground + r * (0.92 - sink) + lift * r * 2;
      items.push({
        geometry: new SphereGeometry(r, 96, 72),
        position: [ox, y, oz],
        t: 1,
        index: hills,
        uvAspect: 2,
        role: 'hero',
        castShadow: true,
        name: 'Orb',
      });
    }

    if (bool(v, 'water')) {
      const level = num(v, 'waterLevel', -0.1) * height;
      // Kept in its own XY plane and rotated by the item transform: the mirror reflector reads the plane from the mesh.
      const g = new PlaneGeometry(W * 1.6, depth * hills + D * 3, 1, 1);
      ensureUv(g);
      items.push({
        geometry: g,
        position: [0, level, 3 - (depth * (hills - 1)) / 2],
        rotation: [-Math.PI / 2, 0, 0],
        t: 0,
        index: 999,
        uvAspect: 1,
        role: 'water',
        castShadow: false,
        still: true,
        name: 'Water',
      });
    }

    // Lift the whole landscape so the horizon line sits slightly below center.
    return items.map((it) => ({ ...it, position: [it.position?.[0] ?? 0, (it.position?.[1] ?? 0) - height * 0.6, it.position?.[2] ?? 0] as [number, number, number] }));
  },
};

function ensureUv(g: BufferGeometry) {
  if (!g.getAttribute('uv')) g.setAttribute('uv', new BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
}
