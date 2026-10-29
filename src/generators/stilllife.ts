// Still Life: seeded arrangements of primitives.
// - Isometric: a plinth with stepped blocks and objects snapped to a grid,
//   read through an orthographic camera (the Dribbble iso-composition genre).
// - Cluster: one hero form ringed by mid-size shapes and small accents, the
//   size contrast of Fluent 3D illustrations (Geometric Tales, Opaline).
// - Pile, Float, Tower, Wall: looser studio arrangements (feature-01).
import {
  BufferGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  ExtrudeGeometry,
  IcosahedronGeometry,
  Path,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng, type Rng } from '../lib/rng';
import { createNoise3 } from '../lib/noise';
import { num, range, select, str, type Values } from '../state/params';
import type { GeneratorDef, GenItem, Vec3 } from './types';

type ShapeId =
  | 'sphere'
  | 'box'
  | 'cylinder'
  | 'cone'
  | 'torus'
  | 'capsule'
  | 'arch'
  | 'disc'
  | 'pyramid'
  | 'dome'
  | 'icosa'
  | 'dodeca'
  | 'urchin'
  | 'wirecube'
  | 'quarter'
  | 'stairs'
  | 'doorway'
  | 'ring'
  | 'pill'
  | 'column'
  | 'slab';

const KITS: Record<string, ShapeId[]> = {
  fluent: ['sphere', 'torus', 'icosa', 'dodeca', 'capsule', 'cone', 'pyramid', 'arch', 'urchin', 'wirecube', 'box', 'ring', 'dome', 'pill'],
  iso: ['box', 'cylinder', 'sphere', 'doorway', 'quarter', 'stairs', 'cone', 'pyramid', 'dome', 'ring', 'column', 'slab', 'arch'],
  all: ['sphere', 'box', 'cylinder', 'cone', 'torus', 'capsule', 'arch', 'disc', 'pyramid', 'dome', 'icosa', 'quarter', 'ring'],
  soft: ['sphere', 'capsule', 'torus', 'box', 'dome', 'pill'],
  facets: ['icosa', 'dodeca', 'pyramid', 'box', 'wirecube'],
  blocks: ['box', 'cylinder', 'doorway', 'quarter', 'stairs', 'slab', 'pyramid'],
  boxes: ['box'],
  spheres: ['sphere'],
};

type Built = { geometry: BufferGeometry; radius: number; bottom: number; uvAspect: number };

/** Flat-shaded facets regardless of the material's Faceted switch. */
function faceted(g: BufferGeometry) {
  if (!g.index) {
    g.computeVertexNormals();
    return g;
  }
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  g.dispose();
  return flat;
}

/** ExtrudeGeometry UVs are in shape units; bring them to ~0..1 so patterns scale with everything else. */
function normalizeUVs(g: BufferGeometry) {
  const uv = g.getAttribute('uv');
  if (!uv) return g;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < uv.count; i++) {
    min = Math.min(min, uv.getX(i), uv.getY(i));
    max = Math.max(max, uv.getX(i), uv.getY(i));
  }
  const span = max - min || 1;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - min) / span, (uv.getY(i) - min) / span);
  return g;
}

function extrude(shape: Shape, depth: number, bevel: number) {
  const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 40 });
  g.translate(0, 0, -depth / 2);
  g.computeVertexNormals();
  return normalizeUVs(g);
}

function urchin(s: number, rng: Rng): BufferGeometry {
  const r = s * 0.5;
  const parts: BufferGeometry[] = [new SphereGeometry(r * 0.38, 24, 16)];
  const n = 110;
  const up = new Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    // Fibonacci sphere directions, slightly jittered, for an even burst of petals.
    const y = 1 - (2 * (i + 0.5)) / n;
    const rr = Math.sqrt(1 - y * y);
    const th = i * 2.39996323 + rng.range(-0.08, 0.08);
    const dir = new Vector3(Math.cos(th) * rr, y, Math.sin(th) * rr).normalize();
    const len = r * rng.range(0.6, 0.95);
    const petal = new ConeGeometry(r * 0.075, len, 6, 1);
    petal.translate(0, len / 2, 0);
    petal.scale(1, 1, 0.35);
    petal.applyQuaternion(new Quaternion().setFromUnitVectors(up, dir));
    petal.translate(dir.x * r * 0.25, dir.y * r * 0.25, dir.z * r * 0.25);
    parts.push(petal);
  }
  const merged = mergeGeometries(parts.map((p) => p.toNonIndexed()));
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

function wirecube(s: number): BufferGeometry {
  const h = s * 0.42;
  const t = s * 0.035;
  const parts: BufferGeometry[] = [];
  const corners = [-h, h];
  for (const a of corners)
    for (const b of corners) {
      const x = new CylinderGeometry(t, t, h * 2, 10);
      x.rotateZ(Math.PI / 2);
      x.translate(0, a, b);
      const y = new CylinderGeometry(t, t, h * 2, 10);
      y.translate(a, 0, b);
      const z = new CylinderGeometry(t, t, h * 2, 10);
      z.rotateX(Math.PI / 2);
      z.translate(a, b, 0);
      parts.push(x, y, z);
    }
  for (const a of corners) for (const b of corners) for (const c of corners) {
    const k = new SphereGeometry(t * 1.6, 12, 8);
    k.translate(a, b, c);
    parts.push(k);
  }
  const merged = mergeGeometries(parts.map((p) => p.toNonIndexed()));
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

function buildShape(shape: ShapeId, s: number, rng: Rng, roundness: number): Built {
  switch (shape) {
    case 'sphere':
      return { geometry: new SphereGeometry(s * 0.5, 72, 54), radius: s * 0.5, bottom: -s * 0.5, uvAspect: 2 };
    case 'box': {
      const w = s * rng.range(0.6, 1.05);
      const h = s * rng.range(0.5, 1.1);
      const d = s * rng.range(0.5, 1.0);
      const r = Math.min(w, h, d) * 0.5 * roundness;
      return { geometry: new RoundedBoxGeometry(w, h, d, 6, Math.max(0.001, r)), radius: Math.hypot(w, h, d) * 0.5, bottom: -h / 2, uvAspect: 1 };
    }
    case 'slab': {
      const w = s * rng.range(0.9, 1.3);
      const h = s * rng.range(0.12, 0.22);
      const r = h * 0.45 * roundness + 0.002;
      return { geometry: new RoundedBoxGeometry(w, h, w * rng.range(0.6, 1), 4, r), radius: w * 0.7, bottom: -h / 2, uvAspect: 1 };
    }
    case 'cylinder': {
      const r = s * rng.range(0.25, 0.42);
      const h = s * rng.range(0.5, 1.1);
      return { geometry: new CylinderGeometry(r, r, h, 72, 8), radius: Math.hypot(r, h / 2), bottom: -h / 2, uvAspect: (Math.PI * 2 * r) / h };
    }
    case 'column': {
      const r = s * 0.2;
      const h = s * rng.range(1.3, 2);
      return { geometry: new CylinderGeometry(r, r, h, 64, 8), radius: Math.hypot(r, h / 2), bottom: -h / 2, uvAspect: (Math.PI * 2 * r) / h };
    }
    case 'cone': {
      const r = s * rng.range(0.35, 0.5);
      const h = s * rng.range(0.7, 1.15);
      return { geometry: new ConeGeometry(r, h, 72, 8), radius: Math.hypot(r, h / 2), bottom: -h / 2, uvAspect: (Math.PI * 2 * r) / h };
    }
    case 'pyramid': {
      const r = s * 0.55;
      const h = s * rng.range(0.6, 0.95);
      return { geometry: faceted(new ConeGeometry(r, h, 4, 1)), radius: Math.hypot(r, h / 2), bottom: -h / 2, uvAspect: 1 };
    }
    case 'torus': {
      const R = s * 0.36;
      const t = s * rng.range(0.1, 0.17);
      const g = new TorusGeometry(R, t, 40, 120);
      g.rotateX(Math.PI / 2);
      return { geometry: g, radius: R + t, bottom: -t, uvAspect: R / t };
    }
    case 'ring': {
      const R = s * 0.38;
      const t = s * rng.range(0.07, 0.12);
      const g = new TorusGeometry(R, t, 32, 120);
      return { geometry: g, radius: R + t, bottom: -(R + t), uvAspect: R / t };
    }
    case 'arch': {
      // Half torus with rounded ends: the "macaroni" of Fluent compositions.
      const R = s * 0.38;
      const t = s * rng.range(0.12, 0.17);
      const g = new TorusGeometry(R, t, 40, 96, Math.PI);
      const caps = [new SphereGeometry(t, 24, 16), new SphereGeometry(t, 24, 16)];
      caps[0].translate(R, 0, 0);
      caps[1].translate(-R, 0, 0);
      const merged = mergeGeometries([g, ...caps].map((p) => p.toNonIndexed()));
      merged.computeVertexNormals();
      return { geometry: merged, radius: R + t, bottom: -t, uvAspect: (Math.PI * R) / (Math.PI * 2 * t) };
    }
    case 'doorway': {
      // A block with a round-headed opening, the iso composition staple.
      const w = s * 0.95;
      const h = s * rng.range(1, 1.3);
      const d = s * 0.38;
      const shape = new Shape();
      shape.moveTo(-w / 2, 0);
      shape.lineTo(w / 2, 0);
      shape.lineTo(w / 2, h);
      shape.lineTo(-w / 2, h);
      shape.closePath();
      const ow = w * 0.48;
      const oh = h * 0.55;
      const hole = new Path();
      hole.moveTo(-ow / 2, 0.0001);
      hole.lineTo(ow / 2, 0.0001);
      hole.lineTo(ow / 2, oh);
      hole.absarc(0, oh, ow / 2, 0, Math.PI, false);
      hole.lineTo(-ow / 2, 0.0001);
      shape.holes.push(hole);
      const g = extrude(shape, d, s * 0.02 * roundness + 0.004);
      g.translate(0, -h / 2, 0);
      return { geometry: g, radius: Math.hypot(w, h) * 0.5, bottom: -h / 2, uvAspect: 1 };
    }
    case 'quarter': {
      const r = s * 0.85;
      const d = s * rng.range(0.4, 0.7);
      const shape = new Shape();
      shape.moveTo(0, 0);
      shape.lineTo(r, 0);
      shape.absarc(0, 0, r, 0, Math.PI / 2, false);
      shape.lineTo(0, 0);
      const g = extrude(shape, d, s * 0.015 * roundness + 0.003);
      g.translate(-r / 2, -r / 2, 0);
      return { geometry: g, radius: r * 0.75, bottom: -r / 2, uvAspect: 1 };
    }
    case 'stairs': {
      const steps = rng.int(3, 5);
      const w = s * 1.1;
      const h = s * 0.95;
      const d = s * 0.55;
      const shape = new Shape();
      shape.moveTo(-w / 2, 0);
      for (let k = 0; k < steps; k++) {
        const x0 = -w / 2 + (w * k) / steps;
        const y1 = (h * (steps - k)) / steps;
        shape.lineTo(x0, y1);
        shape.lineTo(x0 + w / steps, y1);
      }
      shape.lineTo(w / 2, 0);
      shape.closePath();
      const g = extrude(shape, d, s * 0.012 * roundness + 0.003);
      g.translate(0, -h / 2, 0);
      return { geometry: g, radius: Math.hypot(w, h) * 0.5, bottom: -h / 2, uvAspect: 1 };
    }
    case 'capsule': {
      const r = s * rng.range(0.18, 0.28);
      const len = s * rng.range(0.4, 0.85);
      return { geometry: new CapsuleGeometry(r, len, 16, 48), radius: r + len / 2, bottom: -(r + len / 2), uvAspect: 1.5 };
    }
    case 'pill': {
      const r = s * rng.range(0.16, 0.24);
      const len = s * rng.range(0.5, 0.9);
      const g = new CapsuleGeometry(r, len, 16, 48);
      g.rotateZ(Math.PI / 2);
      return { geometry: g, radius: r + len / 2, bottom: -r, uvAspect: 1.5 };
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
    case 'icosa': {
      const r = s * 0.5;
      return { geometry: faceted(new IcosahedronGeometry(r, 0)), radius: r, bottom: -r * 0.8, uvAspect: 1 };
    }
    case 'dodeca': {
      const r = s * 0.5;
      return { geometry: faceted(new DodecahedronGeometry(r, 0)), radius: r, bottom: -r * 0.8, uvAspect: 1 };
    }
    case 'urchin':
      return { geometry: urchin(s, rng), radius: s * 0.55, bottom: -s * 0.5, uvAspect: 1 };
    case 'wirecube':
      return { geometry: wirecube(s), radius: s * 0.6, bottom: -s * 0.45, uvAspect: 1 };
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
        ['iso', 'Isometric'],
        ['cluster', 'Cluster'],
        ['pile', 'Pile'],
        ['float', 'Float'],
        ['tower', 'Tower'],
        ['grid', 'Wall'],
      ],
      'iso',
      { hint: 'Isometric snaps objects to a stepped plinth; Cluster rings a hero form with smaller pieces; Pile rests everything on the ground.' },
    ),
    select(
      'kit',
      'Shapes',
      [
        ['iso', 'Architectural'],
        ['fluent', 'Fluent'],
        ['all', 'Everything'],
        ['soft', 'Soft'],
        ['facets', 'Facets'],
        ['blocks', 'Blocks'],
        ['boxes', 'Boxes'],
        ['spheres', 'Spheres'],
      ],
      'iso',
    ),
    range('count', 'Count', 1, 60, 10, { step: 1, digits: 0, rand: [5, 18] }),
    range('size', 'Size', 0.3, 4, 1.5, { step: 0.01, rand: [0.9, 2] }),
    range('sizeVar', 'Size range', 0, 1, 0.55, { step: 0.01, hint: 'Contrast between the largest and smallest pieces.' }),
    range('spread', 'Spread', 0.3, 3, 1, { step: 0.01 }),
    range('steps', 'Terraces', 0, 1, 0.45, { step: 0.01, when: (v) => v.arrange === 'iso', hint: 'Share of plinth cells raised into stepped blocks.' }),
    range('tumble', 'Tumble', 0, 1, 0.4, { step: 0.01, when: (v) => v.arrange !== 'iso', hint: 'Random rotation. Piled shapes only spin on the ground.' }),
    range('roundness', 'Roundness', 0, 1, 0.3, { step: 0.01, hint: 'Corner radius for blocks.' }),
    range('relief', 'Push out', 0, 1, 0, {
      step: 0.01,
      rand: [0, 0.6],
      when: (v) => v.arrange === 'grid',
      hint: 'Pieces stand out of the wall in smooth swells, like a pin-art relief, so the wall has depth and casts shadows on itself.',
    }),
  ],
  build(v: Values, { seed, logo }) {
    const rng = createRng(seed, 'stilllife');
    const arrange = str(v, 'arrange', 'iso');
    const kit = KITS[str(v, 'kit', 'iso')] ?? KITS.all;
    const count = Math.round(num(v, 'count', 10));
    const size = num(v, 'size', 1.5);
    const sizeVar = num(v, 'sizeVar', 0.55);
    const spread = num(v, 'spread', 1);
    const tumble = num(v, 'tumble', 0.4);
    const roundness = num(v, 'roundness', 0.3);

    const items =
      arrange === 'iso'
        ? isometric(rng, kit, count, size, sizeVar, spread, num(v, 'steps', 0.45), roundness, !!logo)
        : arrange === 'cluster'
          ? cluster(rng, kit, count, size, sizeVar, spread, tumble, roundness, !!logo)
          : loose(rng, arrange, kit, count, size, sizeVar, spread, tumble, roundness, num(v, 'relief', 0), seed);
    // Solid primitives keep their shape around a logo: they move aside instead of denting.
    return items.map((it) => ({ ...it, rigid: true }));
  },
};

/** Plinth with stepped terraces; objects sit on cell tops, rotated in quarter turns. */
function isometric(rng: Rng, kit: ShapeId[], count: number, size: number, sizeVar: number, spread: number, steps: number, roundness: number, logo: boolean): GenItem[] {
  const N = Math.max(3, Math.min(7, Math.round(Math.sqrt(count) * 1.2) + 1));
  const cell = size * 0.9 * spread;
  const items: GenItem[] = [];
  const span = N * cell + cell * 0.5;
  const plinthH = cell * 0.45;
  items.push({
    geometry: new RoundedBoxGeometry(span, plinthH, span, 4, Math.max(0.005, plinthH * 0.3 * roundness)),
    position: [0, -plinthH / 2, 0],
    t: 0,
    index: 0,
    uvAspect: 1,
    castShadow: true,
    name: 'Plinth',
  });
  const top = new Map<string, number>();
  const center = (c: number) => (c - (N - 1) / 2) * cell;
  let index = 1;
  // Terraces: raise a share of cells, favouring the back rows so the front stays open.
  for (let cx = 0; cx < N; cx++)
    for (let cz = 0; cz < N; cz++) {
      const back = 1 - cz / Math.max(1, N - 1);
      if (rng() < steps * (0.35 + back * 0.6)) {
        const h = cell * 0.5 * rng.int(1, 3);
        top.set(`${cx},${cz}`, h);
        items.push({
          geometry: new RoundedBoxGeometry(cell, h, cell, 3, Math.max(0.003, cell * 0.06 * roundness)),
          position: [center(cx), h / 2, center(cz)],
          t: 0.25,
          index: index++,
          uvAspect: 1,
          castShadow: true,
          name: `Terrace ${index}`,
        });
      }
    }
  const cells: [number, number][] = [];
  for (let cx = 0; cx < N; cx++) for (let cz = 0; cz < N; cz++) cells.push([cx, cz]);
  // Shuffle, but put the hero near the middle.
  cells.sort(() => rng() - 0.5);
  cells.sort((a, b) => Math.hypot(a[0] - (N - 1) / 2, a[1] - (N - 1) / 2) - Math.hypot(b[0] - (N - 1) / 2, b[1] - (N - 1) / 2));
  const heroCell = cells.shift()!;
  cells.sort(() => rng() - 0.5);
  // A logo takes the hero's place: its cell stays empty.
  const placements = logo ? cells.slice(0, count - 1) : [heroCell, ...cells].slice(0, count);
  placements.forEach(([cx, cz], k) => {
    const hero = k === 0 && !logo;
    const heroShapes: ShapeId[] = ['doorway', 'quarter', 'sphere', 'arch', 'stairs'];
    const shape = hero ? rng.pick(heroShapes) : rng.pick(kit);
    const s = hero ? cell * 1.5 : cell * (0.9 - sizeVar * rng.range(0, 0.5));
    const b = buildShape(shape, s, rng, roundness);
    const base = top.get(`${cx},${cz}`) ?? 0;
    const turn = rng.int(0, 3) * (Math.PI / 2);
    items.push({
      geometry: b.geometry,
      position: [center(cx), base - b.bottom, center(cz)],
      rotation: [0, turn, 0],
      t: hero ? 1 : 0.4 + 0.6 * rng(),
      index: index++,
      uvAspect: b.uvAspect,
      role: hero ? 'hero' : undefined,
      castShadow: true,
      name: `${shape[0].toUpperCase()}${shape.slice(1)}`,
    });
  });
  // Drop the composition so the plinth sits a little below the middle of the frame.
  return items.map((it) => ({ ...it, position: [it.position![0], it.position![1] - cell * 0.6, it.position![2]] as Vec3 }));
}

/** One hero form, mid-size companions around it, then small accents further out. With a logo, the companions ring the empty center instead. */
function cluster(rng: Rng, kit: ShapeId[], count: number, size: number, sizeVar: number, spread: number, tumble: number, roundness: number, logo: boolean): GenItem[] {
  const items: GenItem[] = [];
  const placed: { c: Vector3; r: number }[] = [];
  const fits = (c: Vector3, r: number, pad: number) => placed.every((o) => o.c.distanceTo(c) > (o.r + r) * pad);
  const heroShape = rng.pick(['box', 'sphere', 'torus', 'capsule', 'box'] as ShapeId[]);
  const hero = buildShape(heroShape, size * 1.7, rng, Math.max(roundness, 0.5));
  // Draw the hero's turn even when a logo replaces it, so the rest of the seed lays out the same either way.
  const heroTurn: Vec3 = [rng.range(-0.5, 0.5) * tumble, rng.range(-0.8, 0.8), rng.range(-0.4, 0.4) * tumble];
  if (logo) hero.geometry.dispose();
  else
    items.push({
      geometry: hero.geometry,
      rotation: heroTurn,
      t: 0,
      index: 0,
      uvAspect: hero.uvAspect,
      role: 'hero',
      castShadow: true,
      name: 'Hero',
    });
  placed.push({ c: new Vector3(), r: hero.radius });
  const mids = Math.min(count - 1, Math.max(3, Math.round(count * 0.35)));
  // Deal shapes from a shuffled deck so a cluster shows as many different forms as possible.
  let deck: ShapeId[] = [];
  for (let k = 1; k < count; k++) {
    const mid = k <= mids;
    if (!deck.length) deck = [...kit].sort(() => rng() - 0.5);
    const shape = deck.pop()!;
    const s = mid ? size * rng.range(0.55, 0.95) * (1 - sizeVar * 0.25) : size * rng.range(0.14, 0.34) * (1 + (1 - sizeVar) * 0.5);
    const b = buildShape(shape, s, rng, roundness);
    let pos = new Vector3();
    for (let a = 0; a < 300; a++) {
      const ang = mid ? (k / mids) * Math.PI * 2 + rng.range(-0.5, 0.5) : rng.range(0, Math.PI * 2);
      // Mids hug the hero, overlapping it a little; small pieces sit just outside them, not far off.
      const dist = (mid ? hero.radius * rng.range(0.62, 0.95) + b.radius * 0.7 : hero.radius * rng.range(1.0, 1.5) + b.radius) * spread * (1 + a * 0.004);
      pos = new Vector3(Math.cos(ang) * dist * 1.2, Math.sin(ang) * dist * 0.82, rng.range(-1, 1) * hero.radius * 0.8);
      if (fits(pos, b.radius, mid ? 0.8 : 1.0)) break;
    }
    placed.push({ c: pos, r: b.radius });
    items.push({
      geometry: b.geometry,
      position: [pos.x, pos.y, pos.z],
      rotation: [rng.range(-Math.PI, Math.PI) * tumble, rng.range(-Math.PI, Math.PI), rng.range(-Math.PI, Math.PI) * tumble],
      t: k / Math.max(1, count - 1),
      index: k,
      uvAspect: b.uvAspect,
      castShadow: true,
      name: `${shape[0].toUpperCase()}${shape.slice(1)} ${k}`,
    });
  }
  return items;
}

function loose(rng: Rng, arrange: string, kit: ShapeId[], count: number, size: number, sizeVar: number, spread: number, tumble: number, roundness: number, relief = 0, seed = 0): GenItem[] {
  const items: GenItem[] = [];
  // The wall's relief: a smooth field of swells, so neighbors push out together. Seeded apart from the
  // layout, so raising Push out from 0 lifts this same wall rather than dealing a new one.
  const swell = arrange === 'grid' && relief > 0 ? createNoise3(seed, 'wall') : null;
  const placed: { c: Vector3; r: number }[] = [];
  const fits = (c: Vector3, r: number, pad = 1.02) => placed.every((o) => o.c.distanceTo(c) > (o.r + r) * pad);
  const sizes = Array.from({ length: count }, () => size * (1 - sizeVar * rng() * 0.75)).sort((a, b) => b - a);

  for (let i = 0; i < count; i++) {
    const shape = rng.pick(kit);
    const b = buildShape(shape, sizes[i], rng, roundness);
    let pos = new Vector3();
    let rot: Vec3 = [0, rng.range(0, Math.PI * 2), 0];
    const r = b.radius;
    const reach = spread * (1.5 + Math.sqrt(count) * size * 0.55);

    if (arrange === 'pile') {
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
      const push = swell ? relief * cell * 2.4 * Math.max(0, 0.5 + 0.75 * swell(cx * 0.21, cy * 0.21, 0.5)) : 0;
      pos = new Vector3((cx - (cols - 1) / 2) * cell, ((rows - 1) / 2 - cy) * cell, rng.range(-0.15, 0.15) * cell + push);
      rot = [rng.range(-0.6, 0.6) * tumble + (Math.PI / 2) * (shape === 'disc' || shape === 'torus' ? 1 : 0), rng.range(-0.6, 0.6) * tumble, 0];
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
      // A wall is too dense to slide pieces aside; the ones in the way leave a window for the logo instead.
      ...(arrange === 'grid' ? { makeRoom: 'drop' as const } : {}),
      role: i === 0 ? 'hero' : undefined,
      castShadow: true,
      name: `${shape[0].toUpperCase()}${shape.slice(1)} ${i + 1}`,
    });
  }

  const center = new Vector3();
  placed.forEach((p) => center.add(p.c));
  center.multiplyScalar(1 / Math.max(1, placed.length));
  const resting = arrange === 'pile' || arrange === 'tower';
  const topY = placed.reduce((m, p) => Math.max(m, p.c.y + p.r), 0);
  const shift = new Vector3(center.x, resting ? topY / 2 : center.y, center.z);
  return items.map((it) => {
    const p = new Vector3(...(it.position ?? [0, 0, 0])).sub(shift);
    return { ...it, position: [p.x, p.y, p.z] as Vec3 };
  });
}

