// Still Life: seeded arrangements of primitives — the pastel studio pile
// (feature-01), floating confections (Geometric Tales), and orbit diagrams
// (Little Universe).
import { BufferGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createRng, type Rng } from '../lib/rng';
import { num, range, select, str, type Values } from '../state/params';
import type { GeneratorDef, GenItem, Vec3 } from './types';

type Shape = 'sphere' | 'box' | 'cylinder' | 'cone' | 'torus' | 'capsule' | 'arch' | 'disc' | 'pyramid' | 'dome';

const KITS: Record<string, Shape[]> = {
  all: ['sphere', 'box', 'cylinder', 'cone', 'torus', 'capsule', 'arch', 'disc', 'pyramid', 'dome'],
  soft: ['sphere', 'capsule', 'torus', 'box', 'dome'],
  blocks: ['box', 'cylinder', 'arch', 'disc', 'pyramid'],
  round: ['sphere', 'torus', 'disc', 'dome', 'cylinder'],
  boxes: ['box'],
  spheres: ['sphere'],
};

type Built = { geometry: BufferGeometry; radius: number; bottom: number; uvAspect: number };

function buildShape(shape: Shape, s: number, rng: Rng, roundness: number): Built {
  switch (shape) {
    case 'sphere':
      return { geometry: new SphereGeometry(s * 0.5, 72, 54), radius: s * 0.5, bottom: -s * 0.5, uvAspect: 2 };
    case 'box': {
      const w = s * rng.range(0.6, 1.1);
      const h = s * rng.range(0.5, 1.2);
      const d = s * rng.range(0.5, 1.0);
      const r = Math.min(w, h, d) * 0.5 * roundness;
      return {
        geometry: new RoundedBoxGeometry(w, h, d, 6, Math.max(0.001, r)),
        radius: Math.hypot(w, h, d) * 0.5,
        bottom: -h / 2,
        uvAspect: 1,
      };
    }
    case 'cylinder': {
      const r = s * rng.range(0.25, 0.45);
      const h = s * rng.range(0.6, 1.4);
      return { geometry: new CylinderGeometry(r, r, h, 72, 8), radius: Math.hypot(r, h / 2), bottom: -h / 2, uvAspect: (Math.PI * 2 * r) / h };
    }
    case 'cone': {
      const r = s * rng.range(0.35, 0.5);
      const h = s * rng.range(0.7, 1.2);
      return { geometry: new ConeGeometry(r, h, 72, 8), radius: Math.hypot(r, h / 2), bottom: -h / 2, uvAspect: (Math.PI * 2 * r) / h };
    }
    case 'pyramid': {
      const r = s * 0.55;
      const h = s * rng.range(0.6, 1);
      return { geometry: new ConeGeometry(r, h, 4, 4), radius: Math.hypot(r, h / 2), bottom: -h / 2, uvAspect: 1 };
    }
    case 'torus': {
      const R = s * 0.38;
      const t = s * rng.range(0.08, 0.16);
      const g = new TorusGeometry(R, t, 40, 120);
      g.rotateX(Math.PI / 2);
      return { geometry: g, radius: R + t, bottom: -t, uvAspect: R / t };
    }
    case 'arch': {
      const R = s * 0.42;
      const t = s * rng.range(0.1, 0.16);
      const g = new TorusGeometry(R, t, 40, 96, Math.PI);
      return { geometry: g, radius: R + t, bottom: 0, uvAspect: (Math.PI * R) / (Math.PI * 2 * t) };
    }
    case 'capsule': {
      const r = s * rng.range(0.18, 0.3);
      const len = s * rng.range(0.4, 0.9);
      return { geometry: new CapsuleGeometry(r, len, 16, 48), radius: r + len / 2, bottom: -(r + len / 2), uvAspect: 1.5 };
    }
    case 'disc': {
      const r = s * rng.range(0.45, 0.6);
      const h = s * rng.range(0.08, 0.2);
      return { geometry: new CylinderGeometry(r, r, h, 96, 1), radius: r, bottom: -h / 2, uvAspect: (Math.PI * 2 * r) / h };
    }
    case 'dome': {
      const r = s * 0.5;
      return { geometry: new SphereGeometry(r, 72, 36, 0, Math.PI * 2, 0, Math.PI / 2), radius: r, bottom: 0, uvAspect: 2 };
    }
  }
}

export const stilllife: GeneratorDef = {
  id: 'stilllife',
  name: 'Still Life',
  blurb: 'Arranged primitives',
  params: [
    select(
      'arrange',
      'Arrange',
      [
        ['pile', 'Pile'],
        ['float', 'Float'],
        ['orbit', 'Orbit'],
        ['grid', 'Wall'],
        ['tower', 'Tower'],
      ],
      'pile',
      { hint: 'Pile rests objects on the ground; Orbit circles a central body.' },
    ),
    select(
      'kit',
      'Shapes',
      [
        ['all', 'Everything'],
        ['soft', 'Soft'],
        ['blocks', 'Blocks'],
        ['round', 'Round'],
        ['boxes', 'Boxes'],
        ['spheres', 'Spheres'],
      ],
      'all',
    ),
    range('count', 'Count', 1, 60, 9, { step: 1, digits: 0, rand: [4, 24] }),
    range('size', 'Size', 0.3, 4, 1.5, { step: 0.01, rand: [0.8, 2.2] }),
    range('sizeVar', 'Size range', 0, 1, 0.5, { step: 0.01 }),
    range('spread', 'Spread', 0.3, 3, 1, { step: 0.01 }),
    range('tumble', 'Tumble', 0, 1, 0.4, { step: 0.01, hint: 'Random rotation. Piled shapes only spin on the ground.' }),
    range('roundness', 'Roundness', 0, 1, 0.25, { step: 0.01, hint: 'Corner radius for boxes.' }),
  ],
  build(v: Values, { seed }) {
    const rng = createRng(seed, 'stilllife');
    const arrange = str(v, 'arrange', 'pile');
    const kit = KITS[str(v, 'kit', 'all')] ?? KITS.all;
    const count = Math.round(num(v, 'count', 9));
    const size = num(v, 'size', 1.5);
    const sizeVar = num(v, 'sizeVar', 0.5);
    const spread = num(v, 'spread', 1);
    const tumble = num(v, 'tumble', 0.4);
    const roundness = num(v, 'roundness', 0.25);

    const items: GenItem[] = [];
    const placed: { c: Vector3; r: number }[] = [];
    const fits = (c: Vector3, r: number, pad = 1.02) => placed.every((o) => o.c.distanceTo(c) > (o.r + r) * pad);

    const sizes = Array.from({ length: count }, () => size * (1 - sizeVar * rng() * 0.75)).sort((a, b) => b - a);

    if (arrange === 'orbit') {
      // Central body, then planets on tilted rings with visible orbit lines.
      const sun = buildShape('sphere', size * 1.3, rng, roundness);
      items.push({ geometry: sun.geometry, t: 0, index: 0, uvAspect: 2, role: 'hero', castShadow: true, name: 'Sun' });
      const rings = Math.max(1, count - 1);
      for (let i = 0; i < rings; i++) {
        const radius = size * 1.1 + (i + 1) * size * 0.75 * spread;
        const ring = new TorusGeometry(radius, 0.012 + size * 0.004, 8, 256);
        ring.rotateX(Math.PI / 2);
        items.push({ geometry: ring, t: 0, index: 1000 + i, uvAspect: 200, role: 'orbit', castShadow: false, name: `Orbit ${i + 1}` });
        const shape = rng.chance(0.85) ? 'sphere' : rng.pick(kit);
        const b = buildShape(shape, sizes[Math.min(i + 1, sizes.length - 1)] * rng.range(0.25, 0.6), rng, roundness);
        const a = rng.range(0, Math.PI * 2);
        items.push({
          geometry: b.geometry,
          position: [Math.cos(a) * radius, 0, Math.sin(a) * radius],
          rotation: [rng.range(0, Math.PI) * tumble, rng.range(0, Math.PI), 0],
          t: (i + 1) / rings,
          index: i + 1,
          uvAspect: b.uvAspect,
          castShadow: true,
          name: `Planet ${i + 1}`,
        });
        // A few small moons on the ring.
        if (rng.chance(0.4)) {
          const m = new SphereGeometry(size * 0.06, 24, 16);
          const am = a + rng.range(0.6, 2.5);
          items.push({ geometry: m, position: [Math.cos(am) * radius, 0, Math.sin(am) * radius], t: rng(), index: 2000 + i, uvAspect: 2, name: 'Moon' });
        }
      }
      return items;
    }

    for (let i = 0; i < count; i++) {
      const shape = rng.pick(kit);
      const b = buildShape(shape, sizes[i], rng, roundness);
      let pos = new Vector3();
      let rot: Vec3 = [0, rng.range(0, Math.PI * 2), 0];
      const r = b.radius;
      const reach = spread * (1.5 + Math.sqrt(count) * size * 0.55);

      if (arrange === 'pile') {
        // Rest on y = 0; keep shapes upright so they read as placed, not dropped.
        let ok = false;
        for (let a = 0; a < 400 && !ok; a++) {
          const rr = reach * Math.sqrt(rng()) * (1 + a * 0.004);
          const ang = rng.range(0, Math.PI * 2);
          pos = new Vector3(Math.cos(ang) * rr * 1.3, -b.bottom, Math.sin(ang) * rr * 0.8);
          ok = fits(pos, r * 0.92);
        }
        if (shape === 'sphere') rot = [rng.range(-0.5, 0.5) * tumble, rot[1], rng.range(-0.5, 0.5) * tumble];
      } else if (arrange === 'float') {
        let ok = false;
        for (let a = 0; a < 400 && !ok; a++) {
          const k = 1 + a * 0.005;
          pos = new Vector3(rng.range(-1, 1) * reach * 1.5 * k, rng.range(-1, 1) * reach * 0.75 * k, rng.range(-1, 1) * reach * 0.8 * k);
          ok = fits(pos, r);
        }
        rot = [rng.range(-Math.PI, Math.PI) * tumble, rng.range(-Math.PI, Math.PI), rng.range(-Math.PI, Math.PI) * tumble];
      } else if (arrange === 'grid') {
        const cols = Math.ceil(Math.sqrt(count * 1.6));
        const rows = Math.ceil(count / cols);
        const cell = size * 1.25 * spread;
        const cx = i % cols;
        const cy = Math.floor(i / cols);
        pos = new Vector3((cx - (cols - 1) / 2) * cell, ((rows - 1) / 2 - cy) * cell, rng.range(-0.15, 0.15) * cell);
        rot = [rng.range(-0.6, 0.6) * tumble + Math.PI / 2 * (shape === 'disc' || shape === 'torus' ? 1 : 0), rng.range(-0.6, 0.6) * tumble, 0];
      } else if (arrange === 'tower') {
        const below = placed.length ? placed[placed.length - 1] : null;
        const y = below ? below.c.y + below.r * 0.9 + r * 0.9 : -b.bottom;
        pos = new Vector3(rng.range(-0.25, 0.25) * size * spread, y, rng.range(-0.2, 0.2) * size * spread);
        rot = [rng.range(-0.15, 0.15) * tumble, rng.range(0, Math.PI * 2), rng.range(-0.15, 0.15) * tumble];
      }

      placed.push({ c: pos.clone(), r });
      items.push({
        geometry: b.geometry,
        position: [pos.x, pos.y, pos.z],
        rotation: rot,
        t: count > 1 ? i / (count - 1) : 0.5,
        index: i,
        uvAspect: b.uvAspect,
        castShadow: true,
        name: `${shape[0].toUpperCase()}${shape.slice(1)} ${i + 1}`,
      });
    }

    // Recenter so the camera frames the group. Resting layouts keep a flat base
    // and drop by half their height so the middle sits near the origin.
    const center = new Vector3();
    placed.forEach((p) => center.add(p.c));
    center.multiplyScalar(1 / Math.max(1, placed.length));
    const resting = arrange === 'pile' || arrange === 'tower';
    const top = placed.reduce((m, p) => Math.max(m, p.c.y + p.r), 0);
    const shift = new Vector3(center.x, resting ? top / 2 : center.y, center.z);
    return items.map((it) => {
      if (!it.position) return it;
      const p = new Vector3(...it.position).sub(shift);
      return { ...it, position: [p.x, p.y, p.z] as Vec3 };
    });
  },
};
