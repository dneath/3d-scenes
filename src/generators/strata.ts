// Strata: clear blocks holding stacked bands of colored gel that ripple in
// parallel waves. Each band is a slab whose top and bottom follow the same
// wave, so bands stay an even thickness. The case is a thin transparent shell
// whose top rides the same wave; the bands are gel glass, so light passes
// through them and their color deepens where they are thick.
import { BoxGeometry, type BufferGeometry } from 'three';
import { createRng } from '../lib/rng';
import { bool, num, range, toggle, type Values } from '../state/params';
import type { GeneratorDef, GenItem, Vec3 } from './types';

/** A wavy band: a segmented box whose footprint is pulled into a rounded rectangle and whose height follows a wave. */
function band(w: number, h: number, d: number, corner: number, wave: (x: number, z: number) => number, ySegments = 1): BufferGeometry {
  const g = new BoxGeometry(w, h, d, 64, ySegments, 32);
  const pos = g.getAttribute('position');
  const hx = w / 2 - corner;
  const hz = d / 2 - corner;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let z = pos.getZ(i);
    // Round the footprint's corners so bands sit inside a rounded casing.
    const qx = Math.abs(x) - hx;
    const qz = Math.abs(z) - hz;
    if (qx > 0 && qz > 0) {
      const l = Math.hypot(qx, qz);
      if (l > corner) {
        x = Math.sign(x) * (hx + (qx / l) * corner);
        z = Math.sign(z) * (hz + (qz / l) * corner);
      }
    }
    pos.setXYZ(i, x, pos.getY(i) + wave(x, z), z);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/**
 * The glass case: the bands' rounded footprint, a flat base, and a top that rides the same
 * wave as the bands inside, so the crest shows on the top face as in the reference.
 */
function casingGeometry(w: number, h: number, d: number, corner: number, wave: (x: number, z: number) => number): BufferGeometry {
  const g = band(w, h, d, corner, () => 0, 12);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const up = Math.min(1, Math.max(0, (pos.getY(i) + h / 2) / h));
    pos.setY(i, pos.getY(i) + wave(x, z) * up * up * (3 - 2 * up));
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export const strata: GeneratorDef = {
  id: 'strata',
  name: 'Strata',
  blurb: 'Layered glass blocks',
  params: [
    range('blocks', 'Blocks', 1, 5, 3, { step: 1, digits: 0, rand: [1, 4] }),
    range('layers', 'Bands', 2, 14, 6, { step: 1, digits: 0, rand: [3, 9] }),
    range('size', 'Size', 0.6, 2.4, 1.4, { step: 0.01, rand: [1, 1.8] }),
    range('height', 'Height', 0.6, 2.5, 1.4, { step: 0.01, rand: [0.9, 1.9], hint: 'Block height relative to its width.' }),
    range('wave', 'Wave', 0, 1, 0.55, { step: 0.01, hint: 'How far the bands rise and fall.' }),
    range('waves', 'Wave count', 0.3, 3, 1, { step: 0.01, rand: [0.5, 1.6] }),
    range('fill', 'Fill', 0.3, 1, 0.82, { step: 0.01, hint: 'How much of each band is color; the rest is clear gap.' }),
    range('roundness', 'Roundness', 0, 1, 0.65, { step: 0.01 }),
    range('spread', 'Spread', 0.5, 2, 1, { step: 0.01 }),
    toggle('casing', 'Glass casing', true, { rand: 0.8, hint: 'A rounded glass block around the bands.' }),
  ],
  build(v: Values, { seed, logo }) {
    const rng = createRng(seed, 'strata');
    const blocks = Math.round(num(v, 'blocks', 3));
    const layers = Math.round(num(v, 'layers', 6));
    const size = num(v, 'size', 1.4);
    const tall = num(v, 'height', 1.4);
    const amp = num(v, 'wave', 0.55);
    const waves = num(v, 'waves', 1);
    const fill = num(v, 'fill', 0.82);
    const roundness = num(v, 'roundness', 0.65);
    const spread = num(v, 'spread', 1);
    const casing = bool(v, 'casing');

    // Blocks stand in a loose row that steps back, the tallest near the middle.
    const order = Array.from({ length: blocks }, (_, i) => i);
    const mid = (blocks - 1) / 2;
    const items: GenItem[] = [];
    let index = 0;
    let x = 0;
    const placed: { x: number; w: number; d: number; h: number; z: number }[] = [];
    for (const i of order) {
      const w = size * rng.range(1.1, 1.6) * (1 - Math.abs(i - mid) * 0.12);
      const d = size * rng.range(1, 1.4);
      const h = w * tall * rng.range(0.85, 1.2) * (1 - Math.abs(i - mid) * 0.15);
      placed.push({ x, w, d, h, z: -Math.abs(i - mid) * size * 0.5 * rng.range(0.6, 1.4) + rng.range(-0.3, 0.3) * size });
      x += w * (0.95 + 0.25 * spread) + size * 0.2 * spread;
    }
    // Center the row; with a logo, open a gap at the middle. With an odd count the middle block
    // steps back behind the logo instead, so the logo stands in front of it, flanked by the others.
    const span = x;
    placed.forEach((p) => (p.x += p.w / 2 - span / 2));
    if (logo && blocks > 1)
      placed.forEach((p, i) => {
        if (blocks % 2 === 1 && i === (blocks - 1) / 2) p.z -= p.d + size * 0.5;
        // With the middle block stepped back, the others only need to clear the logo itself.
        else p.x += Math.sign(p.x || 1) * size * (blocks % 2 === 1 ? 0.25 : 0.9);
      });

    placed.forEach((p, block) => {
      const corner = Math.min(p.w, p.d) * 0.26 * roundness + 0.01;
      const turn = rng.range(-0.35, 0.35);
      const pos: Vec3 = [p.x, 0, p.z];
      const phase = rng.range(0, Math.PI * 2);
      const tilt = rng.range(-0.4, 0.4);
      const inset = casing ? 0.92 : 1;
      const iw = p.w * inset;
      const id = p.d * inset;
      const ih = p.h * (casing ? 0.9 : 1);
      const pitch = ih / layers;
      const A = amp * pitch * 1.1;
      const wave = (bx: number, bz: number) => A * Math.sin((bx / iw) * Math.PI * 2 * waves + bz * tilt + phase);
      for (let k = 0; k < layers; k++) {
        // Each band is one pitch thick less the gap; the outer bands stay inside the casing at the wave's crest.
        const th = pitch * fill;
        const y = -ih / 2 + A + (pitch - th) / 2 + th / 2 + k * ((ih - 2 * A) / layers);
        const g = band(iw, th * (1 - (2 * A) / ih), id, corner * inset, wave);
        g.translate(0, y, 0);
        items.push({
          geometry: g,
          position: pos,
          rotation: [0, turn, 0],
          t: layers > 1 ? k / (layers - 1) : 0.5,
          index: index++,
          uvAspect: iw / id,
          castShadow: true,
          rigid: true,
          group: block,
          finish: casing ? 'gel' : undefined,
          name: `Band ${k + 1}`,
        });
      }
      if (casing) {
        // The case rides the bands' wave, so the top band keeps a constant gap below its top.
        items.push({
          geometry: casingGeometry(p.w, p.h, p.d, corner, (bx, bz) => wave((bx * iw) / p.w, bz)),
          position: pos,
          rotation: [0, turn, 0],
          t: 0,
          index: index++,
          uvAspect: p.w / p.h,
          castShadow: false,
          rigid: true,
          group: block,
          finish: 'shell',
          name: 'Casing',
        });
      }
    });
    return items;
  },
};
