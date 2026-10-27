// Fluid: noise-displaced spheres clustered like pebbles or droplets of
// something thick. The Fluid Textures orb and Opaline forms sit here. With a
// core, each form holds a smooth sphere inside, and a glass skin turns the
// form into a membrane around it, like a cell.
import { SphereGeometry, Vector3 } from 'three';
import { createRng } from '../lib/rng';
import { createNoise3, fbm3 } from '../lib/noise';
import { bool, num, range, toggle, type Values } from '../state/params';
import { weldNormalsByPosition } from './geometry-utils';
import type { GeneratorDef, GenItem } from './types';

export const fluid: GeneratorDef = {
  id: 'fluid',
  name: 'Fluid',
  blurb: 'Soft displaced forms',
  params: [
    range('count', 'Forms', 1, 16, 4, { step: 1, digits: 0, rand: [1, 9] }),
    range('size', 'Size', 0.3, 3.5, 1.6, { step: 0.01, rand: [0.8, 2.4] }),
    range('sizeVar', 'Size range', 0, 1, 0.55, { step: 0.01 }),
    range('wobble', 'Wobble', 0, 1, 0.32, { step: 0.01, rand: [0.05, 0.6] }),
    range('frequency', 'Lumps', 0.2, 4, 0.9, { step: 0.01, rand: [0.4, 2] }),
    range('detail', 'Detail', 1, 5, 3, { step: 1, digits: 0, rand: [1, 4] }),
    range('spread', 'Spread', 0, 2, 1, { step: 0.01 }),
    range('squash', 'Squash', -0.7, 0.7, 0, { step: 0.01, bipolar: true, rand: [-0.3, 0.3] }),
    range('merge', 'Overlap', 0, 1, 0.25, { step: 0.01, hint: 'Lets forms press into each other.' }),
    range('core', 'Core', 0, 0.8, 0, { step: 0.01, rand: false, hint: 'A smooth sphere inside each form, as a share of its size.' }),
    toggle('skin', 'Glass skin', false, {
      rand: false,
      when: (v) => Number(v.core) > 0,
      hint: 'Makes each form a glass membrane around its core. Material → Glass frost sets how clear it is.',
    }),
  ],
  build(v: Values, { seed }) {
    const rng = createRng(seed, 'fluid');
    const noise = createNoise3(seed, 'fluid');
    const count = Math.round(num(v, 'count', 4));
    const size = num(v, 'size', 1.6);
    const sizeVar = num(v, 'sizeVar', 0.55);
    const wobble = num(v, 'wobble', 0.32);
    const freq = num(v, 'frequency', 0.9);
    const octaves = Math.round(num(v, 'detail', 3));
    const spread = num(v, 'spread', 1);
    const squash = num(v, 'squash', 0);
    const merge = num(v, 'merge', 0.25);
    const core = num(v, 'core', 0);
    const skin = core > 0 && bool(v, 'skin');

    const radii = Array.from({ length: count }, (_, i) =>
      i === 0 ? size : size * (1 - sizeVar * rng.range(0.3, 0.85)),
    ).sort((a, b) => b - a);
    const placed: { c: Vector3; r: number }[] = [];
    for (const r of radii) {
      let best = new Vector3();
      if (placed.length > 0) {
        let found = false;
        for (let attempt = 0; attempt < 300 && !found; attempt++) {
          const reach = (1.2 + attempt * 0.02) * spread * size * 2.2;
          const c = new Vector3(rng.range(-1, 1) * reach * 1.4, rng.range(-1, 1) * reach * 0.6, rng.range(-1, 1) * reach * 0.8);
          const ok = placed.every((o) => o.c.distanceTo(c) > (o.r + r) * (1 - merge * 0.45));
          if (ok) {
            best = c;
            found = true;
          }
        }
        if (!found) best = new Vector3(rng.range(-6, 6), rng.range(-2, 2), rng.range(-3, 3));
      }
      placed.push({ c: best, r });
    }
    // Center the cluster.
    const centroid = placed.reduce((acc, o) => acc.add(o.c.clone()), new Vector3()).multiplyScalar(1 / placed.length);
    placed.forEach((o) => o.c.sub(centroid));

    const forms = placed.map(({ c, r }, i): GenItem => {
      const segs = Math.round(Math.min(192, 80 + r * 40));
      const geometry = new SphereGeometry(r, segs, Math.round(segs * 0.7));
      const pos = geometry.getAttribute('position');
      const n = new Vector3();
      const off = rng.range(0, 100);
      for (let k = 0; k < pos.count; k++) {
        n.fromBufferAttribute(pos, k).normalize();
        const d = fbm3(noise, n.x * freq * 1.6 + off, n.y * freq * 1.6, n.z * freq * 1.6 + i * 7.3, octaves);
        const rr = r * (1 + wobble * 0.55 * d);
        pos.setXYZ(k, n.x * rr, n.y * rr * (1 - squash * 0.6), n.z * rr);
      }
      pos.needsUpdate = true;
      geometry.computeVertexNormals();
      weldNormalsByPosition(geometry);
      geometry.computeBoundingSphere();
      return {
        geometry,
        position: [c.x, c.y, c.z],
        rotation: [rng.range(0, Math.PI), rng.range(0, Math.PI), 0],
        t: count > 1 ? i / (count - 1) : 0.5,
        index: i,
        uvAspect: 2,
        castShadow: true,
        finish: skin ? 'glass' : undefined,
        name: skin ? `Membrane ${i + 1}` : `Form ${i + 1}`,
      };
    });
    if (core <= 0) return forms;
    // Cores sit a little off center, so the membrane reads as wrapped around them rather than printed on.
    const cores = placed.map(({ c, r }, i): GenItem => {
      const rc = r * core * (1 - wobble * 0.25);
      const nudge = r * (1 - core) * 0.18;
      return {
        geometry: new SphereGeometry(rc, 96, 72),
        position: [c.x + rng.range(-1, 1) * nudge, c.y + rng.range(-1, 1) * nudge, c.z + rng.range(-1, 1) * nudge],
        t: count > 1 ? i / (count - 1) : 0.5,
        index: count + i,
        uvAspect: 2,
        castShadow: !skin,
        name: `Core ${i + 1}`,
      };
    });
    return [...cores, ...forms];
  },
};
