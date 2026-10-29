// Stage: product-display sets.
// - Podium: stacked discs with a floating upper tier, tall arch slabs behind,
//   a tilted glass panel, a gold wire frame, gold spheres and a glass bubble.
// - Gallery: offset stair blocks inside a thin glass arch, a back wall with an
//   arched niche, and spheres scattered from the far wall to right in front
//   of the lens, so depth of field has something to soften.
// Pieces carry their own finish role (glass or accent) so one look can hold
// matte forms, glass and gold at once. Palette order follows depth: the
// structure takes the start of the palette, spheres the end.
import {
  BufferGeometry,
  CatmullRomCurve3,
  ExtrudeGeometry,
  LatheGeometry,
  Path,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createRng, type Rng } from '../lib/rng';
import { bool, num, range, select, str, toggle, type Values } from '../state/params';
import type { GeneratorDef, GenItem, Vec3 } from './types';

const DEG = Math.PI / 180;

/** A disc with rounded rims, turned on a lathe so the edge catches a soft highlight. */
function roundedDisc(r: number, h: number, bevel: number): BufferGeometry {
  const b = Math.min(bevel, h * 0.48, r * 0.3);
  const pts: Vector2[] = [new Vector2(0, -h / 2)];
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    for (let k = 0; k <= 8; k++) {
      const a = a0 + ((a1 - a0) * k) / 8;
      pts.push(new Vector2(cx + Math.cos(a) * b, cy + Math.sin(a) * b));
    }
  };
  arc(r - b, -h / 2 + b, -Math.PI / 2, 0);
  arc(r - b, h / 2 - b, 0, Math.PI / 2);
  pts.push(new Vector2(0, h / 2));
  const g = new LatheGeometry(pts, 128);
  g.computeVertexNormals();
  return g;
}

/** A tall slab with a round head, standing on y = 0, centered on z. */
function tablet(w: number, h: number, depth: number, bevel: number): BufferGeometry {
  const s = new Shape();
  const r = w / 2;
  s.moveTo(-r, 0);
  s.lineTo(r, 0);
  s.lineTo(r, h - r);
  s.absarc(0, h - r, r, 0, Math.PI, false);
  s.lineTo(-r, 0);
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 48 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** A thin pane with four uneven, rounded corners. */
function roundedPanel(corners: [number, number][], radius: number, depth: number): BufferGeometry {
  const s = new Shape();
  const n = corners.length;
  const at = (i: number) => new Vector2(...corners[(i + n) % n]);
  for (let i = 0; i < n; i++) {
    const p = at(i);
    const toPrev = at(i - 1).sub(p).normalize().multiplyScalar(radius);
    const toNext = at(i + 1).sub(p).normalize().multiplyScalar(radius);
    const a = p.clone().add(toPrev);
    const b = p.clone().add(toNext);
    if (i === 0) s.moveTo(a.x, a.y);
    else s.lineTo(a.x, a.y);
    s.quadraticCurveTo(p.x, p.y, b.x, b.y);
  }
  s.closePath();
  const bevel = depth * 0.45;
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 16 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Points around a rounded rectangle in the XY plane. */
function roundedRectPoints(w: number, h: number, r: number, perCorner = 10): Vector3[] {
  const pts: Vector3[] = [];
  const cs: [number, number, number][] = [
    [w / 2 - r, h / 2 - r, 0],
    [-w / 2 + r, h / 2 - r, Math.PI / 2],
    [-w / 2 + r, -h / 2 + r, Math.PI],
    [w / 2 - r, -h / 2 + r, (3 * Math.PI) / 2],
  ];
  for (const [cx, cy, a0] of cs)
    for (let k = 0; k <= perCorner; k++) {
      const a = a0 + (k / perCorner) * (Math.PI / 2);
      pts.push(new Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0));
    }
  return pts;
}

/** A thin rod bent into a rounded rectangle: the wire frame. */
function wireFrame(w: number, h: number, r: number, rod: number): BufferGeometry {
  const curve = new CatmullRomCurve3(roundedRectPoints(w, h, r), true, 'centripetal');
  return new TubeGeometry(curve, 240, rod, 12, true);
}

/** The outline of an arch as a flat band: two posts and a half circle, standing on y = 0. */
function archBand(w: number, h: number, band: number, depth: number): BufferGeometry {
  const R = w / 2;
  const outer = new Shape();
  outer.moveTo(-R, 0);
  outer.lineTo(-R + band, 0);
  outer.lineTo(-R + band, h - R);
  outer.absarc(0, h - R, R - band, Math.PI, 0, true);
  outer.lineTo(R - band, 0);
  outer.lineTo(R, 0);
  outer.lineTo(R, h - R);
  outer.absarc(0, h - R, R, 0, Math.PI, false);
  outer.lineTo(-R, 0);
  const bevel = Math.min(band, depth) * 0.3;
  const g = new ExtrudeGeometry(outer, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.6, bevelSegments: 3, curveSegments: 64 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** A wall with an arched niche cut through it, standing on y = 0. */
function nicheWall(w: number, h: number, depth: number, nx: number, nw: number, nh: number): BufferGeometry {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(-w / 2, h);
  s.closePath();
  const hole = new Path();
  const r = nw / 2;
  hole.moveTo(nx - r, 0.001);
  hole.lineTo(nx + r, 0.001);
  hole.lineTo(nx + r, nh - r);
  hole.absarc(nx, nh - r, r, 0, Math.PI, false);
  hole.lineTo(nx - r, 0.001);
  s.holes.push(hole);
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.1, bevelSize: depth * 0.1, bevelSegments: 2, curveSegments: 48 });
  g.translate(0, 0, -depth / 2);
  return g;
}

export const stage: GeneratorDef = {
  id: 'stage',
  name: 'Stage',
  blurb: 'Podiums and arches',
  params: [
    select(
      'arrange',
      'Set',
      [
        ['podium', 'Podium'],
        ['gallery', 'Gallery'],
      ],
      'podium',
      { hint: 'Podium stacks display discs in front of arch slabs. Gallery sets stairs inside a glass arch, with spheres from the back wall to the lens.' },
    ),
    range('size', 'Size', 0.5, 1.8, 1, { step: 0.01, rand: [0.8, 1.2] }),
    range('tiers', 'Tiers', 1, 3, 2, { step: 1, digits: 0, rand: [1, 3], when: (v) => v.arrange !== 'gallery', hint: 'Discs in the podium.' }),
    range('lift', 'Float', 0, 1, 0.35, { step: 0.01, when: (v) => v.arrange !== 'gallery', hint: 'Gap under each upper disc, so it hovers over the one below.' }),
    range('arches', 'Arches', 0, 4, 2, { step: 1, digits: 0, rand: [1, 3], when: (v) => v.arrange !== 'gallery', hint: 'Round-headed slabs standing behind the podium.' }),
    range('steps', 'Steps', 1, 5, 3, { step: 1, digits: 0, rand: [2, 4], when: (v) => v.arrange === 'gallery' }),
    range('spheres', 'Spheres', 0, 9, 3, { step: 1, digits: 0, rand: [2, 6] }),
    range('near', 'Near spheres', 0, 1, 0.5, {
      step: 0.01,
      when: (v) => v.arrange === 'gallery',
      hint: 'How many spheres come toward the lens. With depth of field on, they melt into soft shapes.',
    }),
    range('turn', 'Turn', -30, 30, 0, { step: 1, unit: '°', digits: 0, bipolar: true, rand: [-12, 12], hint: 'Turns the set a little away from the camera.' }),
    toggle('panel', 'Glass panel', true, { rand: 0.7, when: (v) => v.arrange !== 'gallery' }),
    toggle('frame', 'Wire frame', true, { rand: 0.7, when: (v) => v.arrange !== 'gallery' }),
    toggle('bubble', 'Glass bubble', true, { rand: 0.7 }),
  ],
  build(v: Values, { seed, logo }) {
    const rng = createRng(seed, 'stage');
    const items = str(v, 'arrange', 'podium') === 'gallery' ? gallery(v, rng, !!logo) : podium(v, rng, !!logo);
    const turn = num(v, 'turn', 0) * DEG;
    // Everything is solid: a logo moves pieces aside rather than denting them.
    return items.map((it) => {
      const p = new Vector3(...(it.position ?? [0, 0, 0])).applyAxisAngle(new Vector3(0, 1, 0), turn);
      const r = it.rotation ?? [0, 0, 0];
      return { ...it, position: [p.x, p.y, p.z] as Vec3, rotation: [r[0], r[1] + turn, r[2]] as Vec3, rigid: true };
    });
  },
};

function podium(v: Values, rng: Rng, logo: boolean): GenItem[] {
  const S = num(v, 'size', 1);
  const tiers = Math.round(num(v, 'tiers', 2));
  const lift = num(v, 'lift', 0.35);
  const arches = Math.round(num(v, 'arches', 2));
  const spheres = Math.round(num(v, 'spheres', 3));
  const items: GenItem[] = [];
  let index = 0;

  // Discs: each tier narrower and thinner, the upper ones hovering a little.
  const R0 = 2.5 * S * rng.range(0.92, 1.06);
  let top = 0;
  for (let k = 0; k < tiers; k++) {
    const r = R0 * (1 - 0.3 * k) * rng.range(0.94, 1.04);
    const h = 0.34 * S * (1 - 0.18 * k);
    const gap = k === 0 ? 0 : lift * 0.5 * S * rng.range(0.7, 1.2);
    const y = top + gap + h / 2;
    top = y + h / 2;
    items.push({
      geometry: roundedDisc(r, h, h * 0.22),
      position: [rng.range(-0.08, 0.08) * S * k, y, rng.range(0, 0.25) * S * k],
      t: 0.12 + k * 0.1,
      index: index++,
      uvAspect: (Math.PI * 2 * r) / h,
      castShadow: true,
      name: `Tier ${k + 1}`,
    });
  }

  // The reference stacks its pieces in clear depth planes: a tall solid arch at the back,
  // a frosted one a little forward and to the side, a milky panel in front overlapping the
  // first, a gold frame crossing the second, and a clear bubble ahead of center. Palette
  // positions are fixed per piece: arches take the middle, the panel the light end, gold the last.
  const slots = [
    { x: -0.8, z: -0.78, h: 3.7, w: 2.2, glass: false, t: 0.25 },
    { x: 0.75, z: -0.5, h: 3.0, w: 1.9, glass: true, t: 0.5 },
    { x: -2.1, z: -1.05, h: 2.6, w: 1.6, glass: false, t: 0.3 },
    { x: 2.15, z: -0.98, h: 3.3, w: 1.7, glass: false, t: 0.35 },
  ];
  slots.slice(0, arches).forEach((a, i) => {
    const w = S * a.w * rng.range(0.92, 1.08);
    const h = S * a.h * rng.range(0.92, 1.08);
    const d = 0.22 * S;
    items.push({
      geometry: tablet(w, h, d, d * 0.3),
      position: [(a.x + rng.range(-0.15, 0.15)) * S, 0, a.z * R0 + rng.range(-0.1, 0.1) * S],
      rotation: [0, rng.range(-8, 8) * DEG, 0],
      t: a.t,
      index: index++,
      uvAspect: w / h,
      castShadow: true,
      finish: a.glass ? 'glass' : undefined,
      name: a.glass ? 'Glass arch' : `Arch ${i + 1}`,
    });
  });

  if (bool(v, 'panel')) {
    const pw = 2.3 * S;
    const ph = 1.7 * S;
    const corners: [number, number][] = [
      [-pw / 2, -ph * rng.range(0.38, 0.5)],
      [pw / 2, -ph / 2],
      [pw * rng.range(0.4, 0.5), ph / 2],
      [-pw * rng.range(0.42, 0.5), ph * rng.range(0.18, 0.35)],
    ];
    items.push({
      geometry: roundedPanel(corners, 0.2 * S, 0.05 * S),
      position: [-0.7 * S, top + 0.95 * S, -0.08 * R0],
      rotation: [rng.range(-6, 6) * DEG, rng.range(14, 24) * DEG, rng.range(-24, -14) * DEG],
      t: 0.75,
      index: index++,
      uvAspect: pw / ph,
      castShadow: true,
      finish: 'glass',
      name: 'Glass panel',
    });
  }

  if (bool(v, 'frame')) {
    items.push({
      geometry: wireFrame(1.3 * S, 1.9 * S, 0.12 * S, 0.026 * S),
      position: [1.3 * S, top + 1.35 * S, -0.18 * R0],
      rotation: [rng.range(-8, 8) * DEG, rng.range(-30, -18) * DEG, rng.range(8, 16) * DEG],
      t: 1,
      index: index++,
      uvAspect: 40,
      castShadow: true,
      finish: 'accent',
      name: 'Wire frame',
    });
  }

  // Gold spheres: one by the solid arch at mid height, one high on the right, then any extras.
  const placed: { c: Vector3; r: number }[] = [];
  const sphere = (c: Vector3, r: number, finish: GenItem['finish'], name: string, t: number) => {
    placed.push({ c, r });
    items.push({ geometry: new SphereGeometry(r, 64, 48), position: [c.x, c.y, c.z], t, index: index++, uvAspect: 2, castShadow: true, finish, name });
  };
  if (bool(v, 'bubble')) {
    // With a logo at center, the bubble moves off to the side.
    const c = new Vector3((logo ? 1.7 : 0.4) * S, top + (logo ? 0.55 : 0.95) * S, 0.3 * R0);
    sphere(c, 0.42 * S, 'clear', 'Glass bubble', 0.75);
  }
  const fixed = [new Vector3(-1.85, 2.0, -0.15), new Vector3(1.8, 3.2, -0.3)];
  for (let i = 0; i < spheres; i++) {
    const r = S * (i < 2 ? [0.23, 0.29][i] : rng.range(0.14, 0.26));
    let c = new Vector3();
    if (i < fixed.length) c.set((fixed[i].x + rng.range(-0.2, 0.2)) * S, top + (fixed[i].y + rng.range(-0.25, 0.25)) * S, fixed[i].z * R0);
    else
      for (let a = 0; a < 200; a++) {
        const side = i % 2 === 0 ? -1 : 1;
        c = new Vector3(side * rng.range(1.2, 2.6) * S, top + rng.range(0.6, 3.4) * S, rng.range(-0.8, 0.8) * S);
        if (placed.every((p) => p.c.distanceTo(c) > (p.r + r) * 1.6)) break;
      }
    sphere(c, r, 'accent', `Gold sphere ${i + 1}`, 1);
  }

  // Sit the set so the frame's center falls a little above the upper disc; a logo hovers higher over it.
  const lower = top + (logo ? 2.1 : 1.1) * S;
  return items.map((it) => ({ ...it, position: [it.position![0], it.position![1] - lower, it.position![2]] as Vec3 }));
}

function gallery(v: Values, rng: Rng, logo: boolean): GenItem[] {
  const S = num(v, 'size', 1);
  const steps = Math.round(num(v, 'steps', 3));
  const spheres = Math.round(num(v, 'spheres', 3));
  const near = num(v, 'near', 0.5);
  const items: GenItem[] = [];
  let index = 0;

  // Back wall with an arched niche, well behind everything.
  const nx = -2.2 * S * rng.range(0.8, 1.2);
  items.push({
    geometry: nicheWall(16 * S, 8 * S, 0.4 * S, nx, 2.6 * S, 4.8 * S),
    position: [0, 0, -4.2 * S],
    t: 0,
    index: index++,
    uvAspect: 2,
    castShadow: true,
    name: 'Back wall',
  });

  // Offset stair blocks: each one up is shorter and shifted back and to one side.
  const dir = rng.sign();
  const blockH = 0.55 * S;
  let stepsTop = 0;
  for (let k = 0; k < steps; k++) {
    const w = S * (2.5 - 0.42 * k) * rng.range(0.92, 1.06);
    const d = S * (1.25 - 0.08 * k);
    const y = blockH * (k + 0.5);
    stepsTop = blockH * (k + 1);
    items.push({
      geometry: new RoundedBoxGeometry(w, blockH, d, 4, 0.03 * S),
      position: [dir * (0.55 - 0.48 * k) * S, y, -0.25 * k * S],
      t: 0.17,
      index: index++,
      uvAspect: w / blockH,
      castShadow: true,
      name: `Step ${k + 1}`,
    });
  }

  // With a logo the set sits lower, so the logo floats inside the arch above the top step instead of
  // pushing the steps apart; the arch grows by as much, so its curve stays clear above the logo.
  const extra = logo ? Math.max(0, stepsTop - 0.9 * S) : 0;
  // A thin glass arch standing around the stairs.
  const archW = 4.4 * S;
  const archH = Math.max(5.2 * S, stepsTop + archW * 0.75) + extra;
  items.push({
    geometry: archBand(archW, archH, 0.1 * S, 0.11 * S),
    position: [dir * 0.15 * S, 0, 0.75 * S],
    t: 0.3,
    index: index++,
    uvAspect: 30,
    castShadow: true,
    finish: 'clear',
    name: 'Glass arch',
  });

  // Spheres at clearly separated depths, as in the reference: a small one on the top step, one
  // on the floor by the stairs, a large one right by the lens (depth of field melts it), one
  // floating behind the arch, a small one low near the lens; extras scatter. Palette
  // positions per slot (sevenths of the palette) keep their colors distinct.
  const placed: { c: Vector3; r: number }[] = [];
  const topStep = Math.max(0, steps - 1);
  const reach = 1.5 + near * 3.3;
  const slots: { c: Vector3; r: number; t: number; accent: boolean }[] = [
    { c: new Vector3(dir * (0.55 - 0.48 * topStep) * S + dir * 0.3 * S, stepsTop + 0.17 * S, -0.25 * topStep * S), r: 0.17 * S, t: 5 / 6, accent: false },
    { c: new Vector3(dir * 1.65 * S, 0.45 * S, 1.15 * S), r: 0.45 * S, t: 3 / 6, accent: true },
    { c: new Vector3(-dir * 3.2 * S, 1.3 * S, reach * S), r: 0.7 * S, t: 1, accent: true },
    { c: new Vector3(dir * 2.5 * S, 3.5 * S, -1.3 * S), r: 0.5 * S, t: 4 / 6, accent: false },
    { c: new Vector3(-dir * 2.3 * S, 0.24 * S, (reach - 0.9) * S), r: 0.22 * S, t: 4 / 6, accent: false },
  ];
  for (let i = 0; i < spheres; i++) {
    let slot = slots[i];
    if (!slot) {
      const r = S * rng.range(0.14, 0.4);
      let c = new Vector3();
      for (let a = 0; a < 200; a++) {
        c = rng.chance(0.5) ? new Vector3(rng.range(-2.6, 2.8) * S, r, rng.range(0.2, 2.2) * S) : new Vector3(rng.range(-2.4, 2.4) * S, rng.range(2.2, 4.2) * S, rng.range(-2.4, -0.6) * S);
        if (placed.every((p) => p.c.distanceTo(c) > (p.r + r) * 1.3)) break;
      }
      slot = { c, r, t: rng.pick([3 / 6, 4 / 6, 5 / 6, 1]), accent: rng.chance(0.5) };
    } else {
      slot.c.x += rng.range(-0.2, 0.2) * S;
      slot.c.z += rng.range(-0.2, 0.2) * S;
    }
    // Keep the middle of the frame open when a logo takes it.
    if (logo && Math.abs(slot.c.x) < 1.4 * S && slot.c.y > stepsTop) slot.c.x += Math.sign(slot.c.x || dir) * 1.6 * S;
    placed.push({ c: slot.c, r: slot.r });
    items.push({
      geometry: new SphereGeometry(slot.r, 64, 48),
      position: [slot.c.x, slot.c.y, slot.c.z],
      t: slot.t,
      index: index++,
      uvAspect: 2,
      castShadow: true,
      finish: slot.accent ? 'accent' : undefined,
      name: `Sphere ${i + 1}`,
    });
  }
  if (bool(v, 'bubble')) {
    items.push({
      geometry: new SphereGeometry(0.42 * S, 64, 48),
      position: [-dir * 1.7 * S, stepsTop + 1.6 * S, 0.4 * S],
      t: 0.5,
      index: index++,
      uvAspect: 2,
      castShadow: true,
      finish: 'clear',
      name: 'Glass bubble',
    });
  }

  // Frame the stairs a little below center (lower still with a logo, see above).
  const lower = 2.3 * S + extra;
  return items.map((it) => ({ ...it, position: [it.position![0], it.position![1] - lower, it.position![2]] as Vec3 }));
}
