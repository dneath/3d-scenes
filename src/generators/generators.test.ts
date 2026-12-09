import { describe, expect, it } from 'vitest';
import { GENERATORS, GENERATOR_ORDER } from '.';
import { defaultsOf } from '../state/params';
import { SAMPLE_SVG } from './sample-svg';
import { Vector3, type BufferGeometry } from 'three';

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

  it('reef builds every body, coat and second coat cleanly', () => {
    const g = GENERATORS.reef;
    const base = { ...defaultsOf(g.params), count: 240 };
    const kinds = ['none', 'finger', 'cup', 'bead', 'disc', 'bulb', 'spike', 'hair'];
    const zones = ['bands', 'spiral', 'patches', 'ends'];
    const check = (items: ReturnType<typeof g.build>) => {
      for (const it of items) {
        expect(finite(it.geometry)).toBe(true);
        const idx = it.geometry.getIndex();
        const n = it.geometry.getAttribute('position').count;
        let top = 0;
        if (idx) for (let i = 0; i < idx.count; i++) top = Math.max(top, idx.getX(i));
        expect(top).toBeLessThan(n);
      }
      // Body and growths move as one: they share a motion key.
      expect(new Set(items.map((it) => it.moveWith)).size).toBe(1);
    };
    for (const body of ['tube', 'blob', 'branch'])
      kinds.forEach((coat, i) => {
        const v = { ...base, body, coat, zones: zones[i % zones.length], coat2: kinds[(i + 3) % kinds.length], lobes: 3, forks: 3, beads: 0.3 };
        check(g.build({ ...v, frill: body === 'tube' ? 0.6 : 0 }, { seed: 9, assets }));
      });
  }, 60000);

  it('reef growths carry root-to-tip sway and occlusion in range', () => {
    const g = GENERATORS.reef;
    const items = g.build({ ...defaultsOf(g.params), count: 300, zones: 'bands', coat2: 'cup' }, { seed: 3, assets });
    for (const piece of ['Coat', 'Second coat', 'Body']) {
      const it = items.find((x) => x.name === piece)!;
      expect(it).toBeTruthy();
      for (const name of piece === 'Coat' ? ['sway', 'occlusion'] : ['occlusion']) {
        const a = it.geometry.getAttribute(name);
        expect(a).toBeTruthy();
        let lo = Infinity;
        let hi = -Infinity;
        for (let i = 0; i < a.count; i++) {
          lo = Math.min(lo, a.getX(i));
          hi = Math.max(hi, a.getX(i));
        }
        expect(lo).toBeGreaterThanOrEqual(0);
        expect(hi).toBeLessThanOrEqual(1);
      }
    }
  });

  it('reef growths face outward: every triangle winds the way its normals point', () => {
    const g = GENERATORS.reef;
    for (const coat of ['finger', 'cup', 'bead', 'disc', 'bulb', 'spike', 'hair']) {
      const items = g.build({ ...defaultsOf(g.params), coat, count: 200 }, { seed: 4, assets });
      const geo = items.find((x) => x.name === 'Coat')!.geometry;
      const p = geo.getAttribute('position');
      const n = geo.getAttribute('normal');
      const ix = geo.getIndex()!;
      const a = new Vector3();
      const b = new Vector3();
      const c = new Vector3();
      const vn = new Vector3();
      const tmp = new Vector3();
      let wrong = 0;
      for (let t = 0; t < ix.count; t += 3) {
        const [i0, i1, i2] = [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)];
        a.fromBufferAttribute(p, i0);
        b.fromBufferAttribute(p, i1).sub(a);
        c.fromBufferAttribute(p, i2).sub(a);
        const face = b.cross(c);
        if (face.lengthSq() < 1e-14) continue;
        vn.fromBufferAttribute(n, i0).add(tmp.fromBufferAttribute(n, i1)).add(tmp.fromBufferAttribute(n, i2));
        if (face.dot(vn) < 0) wrong++;
      }
      expect(wrong).toBe(0);
    }
  });

  it('reef bodies are closed and face outward', () => {
    const g = GENERATORS.reef;
    for (const body of ['tube', 'blob', 'branch']) {
      const items = g.build({ ...defaultsOf(g.params), body, coat: 'none', lobes: 3, count: 200 }, { seed: 6, assets });
      const geo = items[0].geometry;
      const p = geo.getAttribute('position');
      const ix = geo.getIndex()!;
      const a = new Vector3();
      const b = new Vector3();
      const c = new Vector3();
      // A closed mesh wound outward encloses a positive volume.
      let volume = 0;
      for (let t = 0; t < ix.count; t += 3) {
        a.fromBufferAttribute(p, ix.getX(t));
        b.fromBufferAttribute(p, ix.getX(t + 1));
        c.fromBufferAttribute(p, ix.getX(t + 2));
        volume += a.dot(b.cross(c)) / 6;
      }
      expect(volume).toBeGreaterThan(0);
    }
  });

  it('reef growths pack the body: the second coat takes about its share', () => {
    const g = GENERATORS.reef;
    const items = g.build({ ...defaultsOf(g.params), count: 1500, zones: 'patches', coat2: 'finger', size2: 1, share: 0.4 }, { seed: 5, assets });
    const verts = (name: string) => items.find((x) => x.name === name)!.geometry.getAttribute('position').count;
    const share = verts('Second coat') / (verts('Coat') + verts('Second coat'));
    expect(share).toBeGreaterThan(0.3);
    expect(share).toBeLessThan(0.5);
  });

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
