import { describe, expect, it } from 'vitest';
import { GENERATORS, GENERATOR_ORDER } from '.';
import { defaultsOf } from '../state/params';
import { SAMPLE_SVG } from './sample-svg';
import type { BufferGeometry } from 'three';

const assets = { source: { kind: 'svg' as const, name: 'Sample', text: SAMPLE_SVG, sample: true }, version: 0 };

function finite(g: BufferGeometry) {
  const pos = g.getAttribute('position').array as ArrayLike<number>;
  for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) return false;
  return true;
}

describe('generators', () => {
  for (const id of GENERATOR_ORDER) {
    it(`${id} builds finite, UV-mapped geometry`, () => {
      const g = GENERATORS[id];
      const items = g.build(defaultsOf(g.params), { seed: 4817, assets });
      expect(items.length).toBeGreaterThan(0);
      for (const it of items) {
        expect(finite(it.geometry)).toBe(true);
        expect(it.geometry.getAttribute('uv')).toBeTruthy();
        expect(it.t).toBeGreaterThanOrEqual(0);
        expect(it.t).toBeLessThanOrEqual(1);
      }
    });

    it(`${id} is deterministic for a seed`, () => {
      const g = GENERATORS[id];
      const v = defaultsOf(g.params);
      const a = g.build(v, { seed: 31, assets });
      const b = g.build(v, { seed: 31, assets });
      expect(a.length).toBe(b.length);
      const pa = a[0].geometry.getAttribute('position').array;
      const pb = b[0].geometry.getAttribute('position').array;
      expect(Array.from(pa.slice(0, 60))).toEqual(Array.from(pb.slice(0, 60)));
      expect(a[0].position).toEqual(b[0].position);
    });
  }

  it('different seeds give different folds', () => {
    const g = GENERATORS.folds;
    const v = defaultsOf(g.params);
    const a = g.build(v, { seed: 1, assets })[0].geometry.getAttribute('position').array;
    const b = g.build(v, { seed: 2, assets })[0].geometry.getAttribute('position').array;
    expect(Array.from(a.slice(0, 30))).not.toEqual(Array.from(b.slice(0, 30)));
  });

  it('ribbon sweep normals point outward', () => {
    const g = GENERATORS.sweeps;
    const v = { ...defaultsOf(g.params), count: 1, pinch: 0, closed: false };
    const [item] = g.build(v, { seed: 5, assets });
    const geo = item.geometry;
    geo.computeBoundingSphere();
    const pos = geo.getAttribute('position');
    const nrm = geo.getAttribute('normal');
    // Sample the middle ring of the first sweep: normal should face away from the ring centroid.
    const stride = 41;
    const ring = Math.floor(pos.count / stride / 2) * stride;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let k = 0; k < 40; k++) {
      cx += pos.getX(ring + k);
      cy += pos.getY(ring + k);
      cz += pos.getZ(ring + k);
    }
    cx /= 40;
    cy /= 40;
    cz /= 40;
    let outward = 0;
    for (let k = 0; k < 40; k++) {
      const dx = pos.getX(ring + k) - cx;
      const dy = pos.getY(ring + k) - cy;
      const dz = pos.getZ(ring + k) - cz;
      if (dx * nrm.getX(ring + k) + dy * nrm.getY(ring + k) + dz * nrm.getZ(ring + k) > 0) outward++;
    }
    expect(outward).toBeGreaterThan(36);
  });
});

describe('layouts', () => {
  it('strata blocks never run into each other, at any spread', () => {
    const g = GENERATORS.strata;
    for (const blocks of [3, 5])
      for (let seed = 1; seed <= 6; seed++) {
        const items = g.build({ ...defaultsOf(g.params), blocks, layers: 2, spread: 0.5 }, { seed, assets });
        const spans = items
          .filter((it) => it.name === 'Casing')
          .map((it) => {
            it.geometry.computeBoundingBox();
            const box = it.geometry.boundingBox!;
            const w = box.max.x - box.min.x;
            const d = box.max.z - box.min.z;
            const turn = it.rotation?.[1] ?? 0;
            const half = (Math.abs(w * Math.cos(turn)) + Math.abs(d * Math.sin(turn))) / 2;
            const x = it.position?.[0] ?? 0;
            return [x - half, x + half];
          })
          .sort((a, b) => a[0] - b[0]);
        for (let i = 1; i < spans.length; i++) expect(spans[i][0]).toBeGreaterThan(spans[i - 1][1]);
      }
  }, 30000);

  it('a wall pushes its pieces out only when Push out asks', () => {
    const g = GENERATORS.stilllife;
    const v = { ...defaultsOf(g.params), arrange: 'grid', kit: 'boxes', count: 60, size: 0.6, tumble: 0 };
    const depth = (relief: number) => g.build({ ...v, relief }, { seed: 9, assets }).map((it) => it.position?.[2] ?? 0);
    const flat = depth(0);
    const pushed = depth(0.8);
    const cell = 0.6 * 1.25;
    const range = (z: number[]) => Math.max(...z) - Math.min(...z);
    expect(range(flat)).toBeLessThanOrEqual(0.3 * cell + 1e-9);
    expect(range(pushed)).toBeGreaterThan(cell);
  });
});

describe('wall relief', () => {
  it('raising Push out lifts the same wall instead of dealing a new one', () => {
    const g = GENERATORS.stilllife;
    const v = { ...defaultsOf(g.params), arrange: 'grid', kit: 'boxes', count: 40, size: 0.6, tumble: 0 };
    const at = (relief: number) => g.build({ ...v, relief }, { seed: 12, assets }).map((it) => [it.position?.[0], it.position?.[1], it.name]);
    expect(at(0.3)).toEqual(at(0));
  });
});
