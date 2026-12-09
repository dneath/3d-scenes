// Reef: a living form in the manner of macro renders of coral, anemones and
// nudibranchs. A body (a swept tube, one or more lumpy lobes, or a branching
// coral) is packed edge to edge with small growths: rounded fingers, hollow
// cups, beads, overlapping scales, stalks with a ball on top, spikes or fine
// hairs. Each growth takes as much room as its neighbors leave it, so the coat
// closes up like the real thing instead of standing in a sparse lawn.
//
// A second coat can take part of the body (bands, a spiral, patches or the
// ends) with another growth in another color, beads can fill the last gaps,
// and a ruffled frill can run along a tube.
//
// Each coat is merged into one mesh (one draw call), and two vertex attributes
// go with it for the surface shader:
// - sway: 0 at the root, 1 at the tip. The current (Motion → Wind) bends tips
//   most and leaves roots planted, and light scatters most through thin tips.
// - occlusion: how open the point is to light, baked once here. Roots in a
//   crowd, the insides of cups and the body under the coat are dark, tips are
//   open. That is what gives a packed reef its deep crevices without a
//   per-frame cost, at any zoom.
//
// Color → Along surface paints by palette slot: the body takes the first
// color (a bare coral runs from the first at its foot to the second at its
// twigs), the coat runs from the second (root) to the third (tip), the second
// coat and the frill from the fourth to the fifth, and gap beads take the third.
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, SphereGeometry, Vector3 } from 'three';
import { createRng, type Rng } from '../lib/rng';
import { createNoise3, fbm3, type Noise3 } from '../lib/noise';
import { num, range, select, str, type Values } from '../state/params';
import { weldNormalsByPosition } from './geometry-utils';
import { transportFrames, type Frame } from './sweep';
import type { GeneratorDef, GenItem } from './types';

const TAU = Math.PI * 2;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

type Kind = 'none' | 'finger' | 'cup' | 'bead' | 'disc' | 'bulb' | 'spike' | 'hair';
const KINDS: [Kind, string][] = [
  ['finger', 'Fingers'],
  ['cup', 'Cups'],
  ['bead', 'Beads'],
  ['disc', 'Scales'],
  ['bulb', 'Bulbs'],
  ['spike', 'Spikes'],
  ['hair', 'Hairs'],
];

const isTube = (v: Values) => v.body !== 'blob' && v.body !== 'branch';
const isBlob = (v: Values) => v.body === 'blob';
const isBranch = (v: Values) => v.body === 'branch';
const zonesOn = (v: Values) => (v.zones ?? 'none') !== 'none';
const longKind = (k: unknown) => k !== 'bead' && k !== 'none';

export const reef: GeneratorDef = {
  id: 'reef',
  name: 'Reef',
  blurb: 'Packed polyps, cups, coral',
  params: [
    select(
      'body',
      'Body',
      [
        ['tube', 'Tube'],
        ['blob', 'Lobes'],
        ['branch', 'Branch'],
      ],
      'tube',
      { display: 'segmented', hint: 'Tube sweeps a soft limb along a curve; Lobes are one or more lumpy balls; Branch grows a forking coral.' },
    ),
    range('length', 'Length', 4, 20, 11, { step: 0.1, when: isTube, rand: [6, 15] }),
    range('bends', 'Bends', 0, 2.5, 1.1, { step: 0.01, when: isTube, rand: [0.3, 2] }),
    range('lobes', 'Lobes', 1, 7, 1, { step: 1, digits: 0, when: isBlob, rand: [1, 5], hint: 'How many balls grow side by side.' }),
    range('stretch', 'Stretch', 0.6, 2.4, 1.15, { step: 0.01, when: isBlob, rand: [0.8, 1.6] }),
    range('height', 'Height', 3, 14, 8, { step: 0.1, when: isBranch, rand: [6, 11] }),
    range('forks', 'Forks', 1, 6, 4, { step: 1, digits: 0, when: isBranch, rand: [3, 5], hint: 'How many times the branches split.' }),
    range('fan', 'Fan', 0, 1, 0.55, { step: 0.01, when: isBranch, rand: [0.2, 0.9], hint: 'How wide the branches open: low grows a bush upward, high opens a dome.' }),
    range('knobs', 'Knobs', 0, 1, 0.45, { step: 0.01, when: isBranch, rand: [0, 0.9], hint: 'Swells the tip of every twig into a ball.' }),
    range('girth', 'Girth', 0.3, 2.5, 1, { step: 0.01, rand: [0.7, 1.5], hint: 'How thick the body is.' }),
    range('lumps', 'Lumps', 0, 1, 0.3, { step: 0.01, when: (v) => !isBranch(v), rand: [0.05, 0.6], hint: 'Swellings in the body.' }),

    select('coat', 'Coat', [['none', 'Bare'], ...KINDS], 'finger', {
      rand: ['finger', 'finger', 'cup', 'bead', 'disc', 'bulb', 'spike', 'hair'],
      hint: 'What the body is packed with: rounded fingers, hollow cups, beads, overlapping scales, stalks with a ball on top, spikes or fine hairs.',
    }),
    range('count', 'Count', 200, 6000, 2200, {
      step: 10,
      digits: 0,
      rand: [1200, 3600],
      hint: 'How many growths cover the body. More makes each one smaller and costs more to draw.',
    }),
    range('packing', 'Packing', 0.3, 1.3, 0.95, {
      step: 0.01,
      rand: [0.75, 1.1],
      hint: 'How fat each growth gets for the room its neighbors leave it. Around 1 they touch.',
    }),
    range('reach', 'Reach', 0, 1, 0.4, { step: 0.01, rand: [0.15, 0.7], when: (v) => longKind(v.coat), hint: 'How far growths stand out of the body.' }),
    range('taper', 'Taper', 0, 1, 0.2, { step: 0.01, when: (v) => longKind(v.coat), hint: 'How much each growth thins toward its tip.' }),
    range('tip', 'Tip', 0, 1, 0.35, {
      step: 0.01,
      hint: 'Swells the tip: club-ended fingers, flared cups, bigger balls on bulbs and hairs, wider scales.',
    }),
    range('curl', 'Curl', 0, 1, 0.3, { step: 0.01, rand: [0.05, 0.7], hint: 'How far growths bend as they grow. Scales tip over instead.' }),
    range('comb', 'Comb', 0, 1, 0.3, { step: 0.01, rand: [0, 0.8], hint: 'Bends every growth the same way, as if a current had combed them.' }),
    range('splay', 'Splay', 0, 1, 0.2, { step: 0.01, rand: [0.05, 0.5], hint: 'How far growths stray from pointing straight out.' }),
    range('vary', 'Vary', 0, 1, 0.35, { step: 0.01, rand: [0.1, 0.7], hint: 'Spread of growth lengths.' }),
    range('mottle', 'Mottle', 0, 1, 0.4, {
      step: 0.01,
      rand: [0.2, 0.7],
      hint: 'How much each growth’s tip color varies from its neighbors’: some fully tinted, some barely, like a real colony.',
    }),

    select(
      'zones',
      'Second coat',
      [
        ['none', 'None'],
        ['bands', 'Bands'],
        ['spiral', 'Spiral'],
        ['patches', 'Patches'],
        ['ends', 'Ends'],
      ],
      'none',
      { rand: ['none', 'bands', 'spiral', 'patches', 'ends'], hint: 'Gives part of the body another growth in another color: rings, a spiral stripe, patches, or the ends and tips.' },
    ),
    select('coat2', 'Grows', KINDS, 'bead', { when: zonesOn, hint: 'What grows in the second coat.' }),
    range('share', 'Share', 0.05, 0.95, 0.35, { step: 0.01, when: zonesOn, rand: [0.2, 0.5], hint: 'How much of the body the second coat takes.' }),
    range('size2', 'Size', 0.3, 3, 1.3, { step: 0.01, when: zonesOn, rand: [0.6, 2], hint: 'Its growths against the main coat’s.' }),
    range('reach2', 'Reach', 0, 1, 0.45, { step: 0.01, when: (v) => zonesOn(v) && longKind(v.coat2), rand: [0.15, 0.8] }),
    range('rhythm', 'Rhythm', 1, 14, 4, {
      step: 0.1,
      when: (v) => zonesOn(v) && v.zones !== 'ends',
      rand: [2, 8],
      hint: 'How many bands, turns of the spiral, or how small the patches.',
    }),

    range('beads', 'Gap beads', 0, 1, 0, { step: 0.01, rand: [0, 0.5], hint: 'Small beads packed into the gaps, in their own color.' }),
    range('crevices', 'Crevices', 0, 1, 0.85, {
      step: 0.01,
      rand: false,
      hint: 'How deep the shade between growths goes. High gives the dark gaps of a packed reef.',
    }),
    range('frill', 'Frill', 0, 1, 0, { step: 0.01, when: isTube, rand: [0, 0.7], hint: 'A ruffled crest along both sides of the tube, like a nudibranch.' }),
    range('ruffle', 'Ruffles', 4, 80, 26, { step: 1, digits: 0, when: (v) => isTube(v) && Number(v.frill) > 0, rand: [12, 50] }),
  ],
  build(v: Values, { seed }) {
    const rng = createRng(seed, 'reef');
    const noise = createNoise3(seed, 'reef');
    const kind = str(v, 'body', 'tube');
    const girth = num(v, 'girth', 1);
    const lumps = num(v, 'lumps', 0.3);

    const body =
      kind === 'blob'
        ? lobesBody(rng.fork('body'), noise, girth, lumps, num(v, 'stretch', 1.15), Math.round(num(v, 'lobes', 1)))
        : kind === 'branch'
          ? branchBody(rng.fork('body'), girth, num(v, 'height', 8), Math.round(num(v, 'forks', 4)), num(v, 'fan', 0.55), num(v, 'knobs', 0.45))
          : tubeBody(rng.fork('body'), noise, num(v, 'length', 11), num(v, 'bends', 1.1), girth, lumps);

    const zones = str(v, 'zones', 'none') as ZoneMode;
    const crevices = num(v, 'crevices', 0.85);
    const coats = cover(body, rng.fork('coats'), noise, {
      count: Math.round(num(v, 'count', 2200)),
      packing: num(v, 'packing', 0.95),
      taper: num(v, 'taper', 0.2),
      tip: num(v, 'tip', 0.35),
      curl: num(v, 'curl', 0.3),
      comb: num(v, 'comb', 0.3),
      splay: num(v, 'splay', 0.2),
      vary: num(v, 'vary', 0.35),
      mottle: num(v, 'mottle', 0.4),
      crevices,
      a: { kind: str(v, 'coat', 'finger') as Kind, reach: num(v, 'reach', 0.4), size: 1 },
      b: zones === 'none' ? null : { kind: str(v, 'coat2', 'bead') as Kind, reach: num(v, 'reach2', 0.45), size: num(v, 'size2', 1.3) },
      zones,
      share: num(v, 'share', 0.35),
      rhythm: num(v, 'rhythm', 4),
      beads: num(v, 'beads', 0),
    });
    shadeBody(body.geometry, coats.splats, crevices);

    const items: GenItem[] = [
      // A coral's bare branches run from the first color at the foot to the second at the twigs; a covered body is one color.
      {
        geometry: body.geometry,
        t: 0,
        index: 0,
        moveWith: 0,
        ...(kind === 'branch' ? { paintRange: [0, 0.25] as [number, number] } : { paintAt: 0 }),
        uvAspect: body.uvAspect,
        castShadow: true,
        name: 'Body',
      },
    ];
    if (coats.a)
      items.push({
        geometry: coats.a.geometry,
        t: 0.4,
        index: 1,
        moveWith: 0,
        paintRange: [0.25, 0.5],
        uvAspect: coats.a.uvAspect,
        castShadow: true,
        sway: coats.a.sway || undefined,
        noFuzz: true,
        name: 'Coat',
      });
    if (coats.beads)
      items.push({ geometry: coats.beads, t: 0.55, index: 2, moveWith: 0, paintAt: 0.5, uvAspect: 1, castShadow: true, noFuzz: true, name: 'Gap beads' });
    if (coats.b)
      items.push({
        geometry: coats.b.geometry,
        t: 0.8,
        index: 3,
        moveWith: 0,
        paintRange: [0.75, 1],
        uvAspect: coats.b.uvAspect,
        castShadow: true,
        sway: coats.b.sway || undefined,
        noFuzz: true,
        name: 'Second coat',
      });
    const frill = num(v, 'frill', 0);
    if (kind !== 'blob' && kind !== 'branch' && frill > 0 && body.frames && body.radius) {
      const f = frillGeometry(body.frames, body.radius, girth * frill, num(v, 'ruffle', 26), body.length, rng.fork('frill'));
      items.push({
        geometry: f.geometry,
        t: 1,
        index: 4,
        moveWith: 0,
        paintRange: [0.75, 1],
        uvAspect: f.uvAspect,
        doubleSided: true,
        castShadow: true,
        sway: f.sway,
        noFuzz: true,
        name: 'Frill',
      });
    }
    return items;
  },
};

// ——— Bodies ———

type Body = {
  geometry: BufferGeometry;
  uvAspect: number;
  /** How "the ends" read on this body's U: both ends of a tube, the crown of a lobe, the tips of a coral. */
  ends: 'both' | 'start' | 'end';
  /** A rough size, for scaling patches. */
  scale: number;
  /** Lobes: true where a point on one lobe lies inside another, so nothing grows there. */
  hidden?: (p: Vector3, vertex: number) => boolean;
  /** Tube only: the path's frames and the radius at each ring, for the frill. */
  frames?: Frame[];
  radius?: number[];
  length: number;
};

/** A soft limb swept along a seeded curve, closed with rounded ends. */
function tubeBody(rng: Rng, noise: Noise3, length: number, bends: number, girth: number, lumps: number): Body {
  const n = 6;
  const pts: Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * length;
    // Alternate the bends up and down, so the limb snakes instead of drifting off to one side.
    const y = (i % 2 ? 1 : -1) * rng.range(0.35, 1) * bends * length * 0.07 + rng.range(-0.3, 0.3) * bends;
    const z = rng.range(-1, 1) * bends * length * 0.06;
    pts.push(new Vector3(x, y, z));
  }
  const curve = new CatmullRomCurve3(pts, false, 'centripetal');
  const RINGS = 200;
  const SEG = 56;
  // Rings crowd toward the ends so the rounded caps stay smooth.
  const ss = Array.from({ length: RINGS }, (_, k) => 0.5 - 0.5 * Math.cos((Math.PI * k) / (RINGS - 1)));
  const centers = ss.map((s) => curve.getPointAt(s));
  const frames = transportFrames(centers);
  const arc = curve.getLength();
  const cap = Math.min(0.45, (girth * 1.1) / arc);
  const envelope = (s: number) => {
    const e = s < cap ? s / cap : s > 1 - cap ? (1 - s) / cap : 1;
    return Math.sqrt(Math.max(0, 1 - (1 - e) * (1 - e)));
  };
  // A slow swell along the length, so the limb isn't a uniform hose.
  const swell = (s: number) => 1 + lumps * 0.35 * noise(s * 3.1, 7.7, 1.3);

  const pos = new Float32Array(RINGS * (SEG + 1) * 3);
  const uv = new Float32Array(RINGS * (SEG + 1) * 2);
  const radius: number[] = [];
  for (let r = 0; r < RINGS; r++) {
    const s = ss[r];
    const f = frames[r];
    const base = girth * envelope(s) * swell(s);
    radius.push(base);
    for (let k = 0; k <= SEG; k++) {
      const a = (k / SEG) * TAU;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const dx = f.n.x * ca + f.b.x * sa;
      const dy = f.n.y * ca + f.b.y * sa;
      const dz = f.n.z * ca + f.b.z * sa;
      // Small lumps over the surface, scaled down at the caps so the ends stay closed.
      const bump = 1 + lumps * 0.18 * fbm3(noise, f.p.x * 0.9 + dx * 0.6, f.p.y * 0.9 + dy * 0.6, f.p.z * 0.9 + dz * 0.6, 3);
      const rr = base * bump;
      const i = r * (SEG + 1) + k;
      pos[i * 3] = f.p.x + dx * rr;
      pos[i * 3 + 1] = f.p.y + dy * rr;
      pos[i * 3 + 2] = f.p.z + dz * rr;
      uv[i * 2] = s;
      uv[i * 2 + 1] = k / SEG;
    }
  }
  const geometry = gridGeometry(pos, uv, RINGS, SEG);
  geometry.computeVertexNormals();
  weldNormalsByPosition(geometry);
  return { geometry, uvAspect: arc / (TAU * girth), ends: 'both', scale: girth, frames, radius, length: arc };
}

/** One or more lumpy balls side by side, like urchins grown together or a cluster of sponges. */
function lobesBody(rng: Rng, noise: Noise3, girth: number, lumps: number, stretch: number, count: number): Body {
  const R0 = girth * 2;
  const lobes: { c: Vector3; R: number; off: Vector3 }[] = [];
  // The first ball sits in the middle; the rest alternate right and left, each overlapping its neighbor.
  let right = 0;
  let left = 0;
  let rightR = R0;
  let leftR = R0;
  for (let i = 0; i < count; i++) {
    const R = i === 0 ? R0 : R0 * rng.range(0.58, 0.92);
    const c = new Vector3();
    if (i > 0) {
      const toRight = i % 2 === 1;
      const step = ((toRight ? rightR : leftR) + R) * 0.78 * stretch;
      if (toRight) {
        right += step;
        rightR = R;
        c.x = right;
      } else {
        left -= step;
        leftR = R;
        c.x = left;
      }
      c.y = rng.range(-0.3, 0.35) * R;
      c.z = rng.range(-0.45, 0.45) * R;
    }
    lobes.push({ c, R, off: new Vector3(rng.range(-50, 50), rng.range(-50, 50), rng.range(-50, 50)) });
  }
  const mid = (right + left) / 2;
  for (const l of lobes) l.c.x -= mid;

  // The radius of lobe j toward a direction: the same field that shapes its vertices.
  const radiusAt = (j: number, d: Vector3) => {
    const l = lobes[j];
    return l.R * (1 + lumps * 0.5 * fbm3(noise, d.x * 1.1 + l.off.x, d.y * 1.1 + l.off.y, d.z * 1.1 + l.off.z, 4));
  };

  const segW = Math.max(48, Math.round(128 / Math.sqrt(count)));
  const segH = Math.round(segW * 0.75);
  const parts: BufferGeometry[] = [];
  const owner: number[] = [];
  const d = new Vector3();
  lobes.forEach((l, j) => {
    const g = new SphereGeometry(1, segW, segH);
    const pos = g.getAttribute('position') as BufferAttribute;
    const uv = g.getAttribute('uv') as BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      d.fromBufferAttribute(pos, i).normalize();
      const rr = radiusAt(j, d);
      pos.setXYZ(i, l.c.x + d.x * rr * stretch, l.c.y + d.y * rr, l.c.z + d.z * rr);
      // U runs crown to base, so Along surface shades each lobe from its top down.
      const u = uv.getX(i);
      const w = uv.getY(i);
      uv.setXY(i, 1 - w, u);
      owner.push(j);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    weldNormalsByPosition(g);
    parts.push(g);
  });
  const geometry = mergeIndexed(parts);
  const q = new Vector3();
  const hidden =
    count > 1
      ? (p: Vector3, vertex: number) => {
          const own = owner[vertex];
          for (let j = 0; j < lobes.length; j++) {
            if (j === own) continue;
            q.copy(p).sub(lobes[j].c);
            q.x /= stretch;
            const len = q.length();
            if (len < 1e-6) return true;
            if (len < radiusAt(j, q.divideScalar(len)) * 0.98) return true;
          }
          return false;
        }
      : undefined;
  return { geometry, uvAspect: 0.5, ends: 'start', scale: R0 * 0.5, hidden, length: (right - left + 2 * R0) * stretch };
}

/**
 * A forking coral: a trunk splits again and again into thinner, shorter branches, each a soft tube with
 * rounded ends, and every twig can swell into a ball. U runs from the foot of the trunk (0) to the twig tips (1).
 */
function branchBody(rng: Rng, girth: number, height: number, forks: number, fan: number, knobs: number): Body {
  /** One branch: its centerline, the radius it leaves its fork with, the radius it settles to, and where it ends. */
  type Seg = { pts: Vector3[]; rJoin: number; r0: number; r1: number; level: number; leaf: boolean };
  const segs: Seg[] = [];
  const up = new Vector3(0, 1, 0);
  const levels = forks + 1;
  const grow = (P: Vector3, D: Vector3, L: number, rJoin: number, r: number, level: number) => {
    const side = new Vector3(rng.gauss(), rng.gauss(), rng.gauss());
    side.addScaledVector(D, -side.dot(D));
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    const mid = P.clone().addScaledVector(D, L * 0.5).addScaledVector(side, L * rng.range(0.03, 0.12));
    // Each branch curves a little toward the light as it goes, less so in an open fan.
    const endDir = D.clone().addScaledVector(up, 0.3 * (1 - fan)).normalize();
    const end = mid.clone().addScaledVector(endDir, L * 0.5);
    const leaf = level >= levels - 1;
    const r1 = r * 0.8;
    segs.push({ pts: [P.clone(), mid, end], rJoin, r0: r, r1, level, leaf });
    if (leaf) return;
    const k = rng() < 0.4 ? 3 : 2;
    const tangent = end.clone().sub(mid).normalize();
    // Children grow out of the ball that rounds off the parent's end, as wide as it at first, so a fork
    // reads as one soft web of flesh instead of tubes pushed into each other.
    const ball = end.clone().addScaledVector(tangent, -r1);
    const a0 = rng.range(0, TAU);
    const e1 = new Vector3(tangent.y, -tangent.x, 0);
    if (e1.lengthSq() < 1e-6) e1.set(1, 0, 0);
    e1.normalize();
    const e2 = new Vector3().crossVectors(tangent, e1);
    for (let i = 0; i < k; i++) {
      const az = a0 + (TAU * i) / k + rng.range(-0.4, 0.4);
      const tilt = (0.3 + fan * 0.55) * rng.range(0.8, 1.2);
      const dir = tangent
        .clone()
        .multiplyScalar(Math.cos(tilt))
        .addScaledVector(e1, Math.sin(tilt) * Math.cos(az))
        .addScaledVector(e2, Math.sin(tilt) * Math.sin(az))
        .normalize();
      // Open outward from the trunk, and never lean further from upright than the fan allows, so the crown
      // spreads into a dome or a vase instead of drooping or curling back in.
      const outward = new Vector3(ball.x, 0, ball.z);
      if (outward.lengthSq() > 1e-6) dir.addScaledVector(outward.normalize(), 0.4 * fan);
      dir.normalize();
      const maxLean = 0.3 + fan * 0.95;
      const lean = Math.acos(Math.min(1, Math.max(-1, dir.y)));
      if (lean > maxLean) {
        const flat = new Vector3(dir.x, 0, dir.z);
        if (flat.lengthSq() < 1e-8) flat.set(1, 0, 0);
        flat.normalize();
        dir.copy(flat).multiplyScalar(Math.sin(maxLean)).addScaledVector(up, Math.cos(maxLean));
      }
      const start = ball.clone().addScaledVector(dir, -r1 * 0.9);
      // The part of a child hidden inside its parent's end is added back, so the coral still reaches its height.
      grow(start, dir, L * rng.range(0.68, 0.82) + r1 * 1.9, r1, r1 * (k === 3 ? 0.72 : 0.8), level + 1);
    }
  };
  // The trunk takes a share of the height; each level is about three quarters of the one before.
  let sum = 0;
  for (let l = 0; l < levels; l++) sum += 0.75 ** l;
  grow(new Vector3(0, -height / 2, 0), new Vector3(0, 1, 0), (height * 0.9) / sum, girth * 0.5, girth * 0.5, 0);

  const parts: BufferGeometry[] = [];
  for (const s of segs) {
    const curve = new CatmullRomCurve3(s.pts, false, 'centripetal');
    const len = curve.getLength();
    const RINGS = s.level < 2 ? 28 : s.level < 4 ? 20 : 14;
    const SEG = s.level < 2 ? 24 : s.level < 4 ? 16 : 12;
    const knob = s.leaf ? 1 + knobs * 1.4 : 1;
    const rEnd = s.r1 * knob;
    const base = (x: number) => {
      const t = x / len;
      let r = s.r0 + (s.r1 - s.r0) * t;
      // Leaving the fork as wide as the parent, settling to its own girth within a couple of widths.
      r += (s.rJoin - s.r0) * (1 - smooth(0, 2.5 * s.rJoin, x));
      // The trunk spreads into a foot where it would hold onto the rock.
      if (s.level === 0) r *= 1 + 0.35 * (1 - smooth(0, 2.5 * s.r0, x));
      return s.leaf ? r * (1 + (knob - 1) * smooth(len - 3.2 * rEnd, len - rEnd, x)) : r;
    };
    const capS = Math.min(len * 0.45, s.rJoin);
    const capE = Math.min(len * 0.45, rEnd);
    const radiusAt = (x: number) => {
      let r = base(x);
      if (x < capS) r *= Math.sqrt(Math.max(0, 1 - (1 - x / capS) ** 2));
      if (x > len - capE) r *= Math.sqrt(Math.max(0, 1 - (1 - (len - x) / capE) ** 2));
      return r;
    };
    const xs = Array.from({ length: RINGS }, (_, k) => (0.5 - 0.5 * Math.cos((Math.PI * k) / (RINGS - 1))) * len);
    const centers = xs.map((x) => curve.getPointAt(x / len));
    const frames = transportFrames(centers);
    const pos = new Float32Array(RINGS * (SEG + 1) * 3);
    const uv = new Float32Array(RINGS * (SEG + 1) * 2);
    for (let r = 0; r < RINGS; r++) {
      const f = frames[r];
      const rr = radiusAt(xs[r]);
      for (let k = 0; k <= SEG; k++) {
        const a = (k / SEG) * TAU;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const i = r * (SEG + 1) + k;
        pos[i * 3] = f.p.x + (f.n.x * ca + f.b.x * sa) * rr;
        pos[i * 3 + 1] = f.p.y + (f.n.y * ca + f.b.y * sa) * rr;
        pos[i * 3 + 2] = f.p.z + (f.n.z * ca + f.b.z * sa) * rr;
        uv[i * 2] = (s.level + xs[r] / len) / levels;
        uv[i * 2 + 1] = k / SEG;
      }
    }
    const g = gridGeometry(pos, uv, RINGS, SEG);
    g.computeVertexNormals();
    weldNormalsByPosition(g);
    parts.push(g);
  }
  const geometry = mergeIndexed(parts);
  return { geometry, uvAspect: height / (TAU * girth * 0.5), ends: 'end', scale: girth * 0.6, length: height };
}

/** An indexed grid of `rings` × (`seg` + 1) vertices: rings along the length, a seam column at the end of each. */
function gridGeometry(pos: Float32Array, uv: Float32Array, rings: number, seg: number) {
  const idx = new Uint32Array((rings - 1) * seg * 6);
  let o = 0;
  for (let r = 0; r < rings - 1; r++)
    for (let k = 0; k < seg; k++) {
      const a = r * (seg + 1) + k;
      const b = a + seg + 1;
      // Wound so faces look outward from the axis.
      idx[o++] = a;
      idx[o++] = a + 1;
      idx[o++] = b;
      idx[o++] = b;
      idx[o++] = a + 1;
      idx[o++] = b + 1;
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(new BufferAttribute(idx, 1));
  return g;
}

/** Concatenate indexed geometries with position, normal and uv into one. */
function mergeIndexed(parts: BufferGeometry[]) {
  let verts = 0;
  let idxCount = 0;
  for (const g of parts) {
    verts += g.getAttribute('position').count;
    idxCount += g.getIndex()!.count;
  }
  const pos = new Float32Array(verts * 3);
  const nrm = new Float32Array(verts * 3);
  const uv = new Float32Array(verts * 2);
  const idx = new Uint32Array(idxCount);
  let vo = 0;
  let io = 0;
  for (const g of parts) {
    const p = g.getAttribute('position').array as ArrayLike<number>;
    const n = g.getAttribute('normal').array as ArrayLike<number>;
    const u = g.getAttribute('uv').array as ArrayLike<number>;
    const ix = g.getIndex()!;
    pos.set(p, vo * 3);
    nrm.set(n, vo * 3);
    uv.set(u, vo * 2);
    for (let i = 0; i < ix.count; i++) idx[io + i] = ix.getX(i) + vo;
    vo += g.getAttribute('position').count;
    io += ix.count;
    g.dispose();
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(pos, 3));
  out.setAttribute('normal', new BufferAttribute(nrm, 3));
  out.setAttribute('uv', new BufferAttribute(uv, 2));
  out.setIndex(new BufferAttribute(idx, 1));
  return out;
}

// ——— Placement ———

type Site = { p: Vector3; n: Vector3; u: number; v: number; vertex: number };

/** Random points spread over a mesh by area, with the normal and uv there. */
function surfaceSampler(geometry: BufferGeometry) {
  const pos = geometry.getAttribute('position') as BufferAttribute;
  const nor = geometry.getAttribute('normal') as BufferAttribute;
  const uvs = geometry.getAttribute('uv') as BufferAttribute;
  const index = geometry.getIndex()!;
  const tris = index.count / 3;
  const cdf = new Float64Array(tris);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  let total = 0;
  for (let t = 0; t < tris; t++) {
    a.fromBufferAttribute(pos, index.getX(t * 3));
    b.fromBufferAttribute(pos, index.getX(t * 3 + 1));
    c.fromBufferAttribute(pos, index.getX(t * 3 + 2));
    total += b.sub(a).cross(c.sub(a)).length() / 2;
    cdf[t] = total;
  }
  const na = new Vector3();
  return {
    area: total,
    sample(rng: Rng): Site {
      const x = rng() * total;
      let lo = 0;
      let hi = tris - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cdf[mid] < x) lo = mid + 1;
        else hi = mid;
      }
      const i0 = index.getX(lo * 3);
      const i1 = index.getX(lo * 3 + 1);
      const i2 = index.getX(lo * 3 + 2);
      let u = rng();
      let w = rng();
      if (u + w > 1) {
        u = 1 - u;
        w = 1 - w;
      }
      const z = 1 - u - w;
      const p = new Vector3()
        .fromBufferAttribute(pos, i0)
        .multiplyScalar(z)
        .addScaledVector(a.fromBufferAttribute(pos, i1), u)
        .addScaledVector(b.fromBufferAttribute(pos, i2), w);
      const n = new Vector3()
        .fromBufferAttribute(nor, i0)
        .multiplyScalar(z)
        .addScaledVector(na.fromBufferAttribute(nor, i1), u)
        .addScaledVector(c.fromBufferAttribute(nor, i2), w)
        .normalize();
      // Interpolating V across the seam column would smear; take it from the nearest corner instead.
      const corner = z >= u && z >= w ? i0 : u >= w ? i1 : i2;
      const su = uvs.getX(i0) * z + uvs.getX(i1) * u + uvs.getX(i2) * w;
      return { p, n, u: su, v: uvs.getY(corner), vertex: i0 };
    },
  };
}

/** A uniform hash grid over 3D points for nearest-neighbor checks. */
class PointGrid {
  private cells = new Map<number, number[]>();
  readonly pts: Vector3[] = [];
  constructor(readonly size: number) {}
  private key(x: number, y: number, z: number) {
    return ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0;
  }
  add(p: Vector3) {
    const k = this.key(Math.floor(p.x / this.size), Math.floor(p.y / this.size), Math.floor(p.z / this.size));
    const id = this.pts.length;
    this.pts.push(p);
    const cell = this.cells.get(k);
    if (cell) cell.push(id);
    else this.cells.set(k, [id]);
    return id;
  }
  /** Distance to the nearest stored point other than `skip`, capped at the cell size. */
  nearest(p: Vector3, skip = -1) {
    const cx = Math.floor(p.x / this.size);
    const cy = Math.floor(p.y / this.size);
    const cz = Math.floor(p.z / this.size);
    let best = this.size * this.size;
    for (let x = cx - 1; x <= cx + 1; x++)
      for (let y = cy - 1; y <= cy + 1; y++)
        for (let z = cz - 1; z <= cz + 1; z++) {
          const cell = this.cells.get(this.key(x, y, z));
          if (!cell) continue;
          for (const id of cell) {
            if (id === skip) continue;
            const d = this.pts[id].distanceToSquared(p);
            if (d < best) best = d;
          }
        }
    return Math.sqrt(best);
  }
}

/**
 * Spread up to `count` sites evenly over the body (Mitchell's best candidate: of several random tries, keep
 * the one farthest from everything placed so far), only where `keep` allows.
 */
function scatter(sampler: ReturnType<typeof surfaceSampler>, rng: Rng, count: number, keep: (s: Site) => boolean, grid: PointGrid) {
  const out: { site: Site; id: number }[] = [];
  let misses = 0;
  for (let i = 0; i < count; i++) {
    let best: Site | null = null;
    let bestD = -1;
    let found = 0;
    for (let tries = 0; tries < 60 && found < 10; tries++) {
      const s = sampler.sample(rng);
      if (!keep(s)) continue;
      found++;
      const d = grid.nearest(s.p);
      if (d > bestD) {
        bestD = d;
        best = s;
      }
    }
    if (!best) {
      // The allowed region is nearly full or tiny: stop rather than spin.
      if (++misses > 20) break;
      continue;
    }
    out.push({ site: best, id: grid.add(best.p) });
  }
  return out;
}

type ZoneMode = 'none' | 'bands' | 'spiral' | 'patches' | 'ends';

/** A value over the body whose lowest `share` is the second coat's ground. */
function zoneField(mode: ZoneMode, body: Body, noise: Noise3, rhythm: number) {
  const wob = (p: Vector3, f: number) => fbm3(noise, p.x * f + 31, p.y * f - 7, p.z * f + 3, 3);
  switch (mode) {
    case 'bands':
      return (s: Site) => 0.5 + 0.5 * Math.cos(TAU * rhythm * s.u + 1.4 * wob(s.p, 0.8 / body.scale));
    case 'spiral':
      return (s: Site) => 0.5 + 0.5 * Math.cos(TAU * (rhythm * s.u + s.v) + 1.1 * wob(s.p, 0.8 / body.scale));
    case 'patches': {
      const f = (rhythm * 0.22) / body.scale;
      return (s: Site) => fbm3(noise, s.p.x * f + 11, s.p.y * f - 4, s.p.z * f + 9, 3);
    }
    case 'ends':
    default: {
      const along = body.ends === 'both' ? (u: number) => Math.min(u, 1 - u) : body.ends === 'start' ? (u: number) => u : (u: number) => 1 - u;
      return (s: Site) => along(s.u) + 0.04 * wob(s.p, 1.6 / body.scale);
    }
  }
}

// ——— Growths ———

type CoatSpec = { kind: Kind; reach: number; size: number };
type CoverOptions = {
  count: number;
  packing: number;
  taper: number;
  tip: number;
  curl: number;
  comb: number;
  splay: number;
  vary: number;
  mottle: number;
  crevices: number;
  a: CoatSpec;
  b: CoatSpec | null;
  zones: ZoneMode;
  share: number;
  rhythm: number;
  beads: number;
};

/** A splat of shade the body takes from a growth standing on it. */
type Splat = { p: Vector3; r: number; k: number };

/** Lay out both coats and the gap beads, and build their meshes. */
function cover(body: Body, rng: Rng, noise: Noise3, o: CoverOptions) {
  const sampler = surfaceSampler(body.geometry);
  const hidden = body.hidden;
  const visible = (s: Site) => !hidden || !hidden(s.p, s.vertex);

  // Which coat owns each point: the lowest `share` of the zone field, measured over the body itself.
  let inB: (s: Site) => boolean = () => false;
  let share = 0;
  if (o.b && o.zones !== 'none') {
    const field = zoneField(o.zones, body, noise, o.rhythm);
    const probe = rng.fork('probe');
    const vals: number[] = [];
    for (let i = 0; i < 2400; i++) {
      const s = sampler.sample(probe);
      if (visible(s)) vals.push(field(s));
    }
    vals.sort((x, y) => x - y);
    const cut = vals[Math.min(vals.length - 1, Math.floor(o.share * vals.length))] ?? -Infinity;
    inB = (s) => field(s) < cut;
    share = o.share;
  }
  const bOn = o.b !== null && o.b.kind !== 'none' && share > 0;
  const aOn = o.a.kind !== 'none';

  const unit = Math.sqrt(sampler.area / Math.max(1, o.count));
  const spA = unit * o.a.size;
  const spB = unit * (o.b?.size ?? 1);
  const nA = aOn ? Math.round((o.count * (1 - share)) / (o.a.size * o.a.size)) : 0;
  const nB = bOn ? Math.round((o.count * share) / (o.b!.size * o.b!.size)) : 0;
  const grid = new PointGrid(Math.max(spA, bOn ? spB : 0) * 1.6);
  const placedB = bOn ? scatter(sampler, rng.fork('sites-b'), nB, (s) => visible(s) && inB(s), grid) : [];
  const placedA = aOn ? scatter(sampler, rng.fork('sites-a'), nA, (s) => visible(s) && !inB(s), grid) : [];

  // One direction the comb bends everything toward, turned by the seed.
  const combDir = new Vector3(rng.range(-1, 1), rng.range(0.2, 1), rng.range(-1, 1)).normalize();
  const splats: Splat[] = [];
  const build = (placed: { site: Site; id: number }[], spec: CoatSpec, sp: number, salt: string) => {
    if (!placed.length) return null;
    const pr = rng.fork(salt);
    const mb = new MeshBuilder();
    let sumL = 0;
    let sumW = 0;
    const d = new Vector3();
    const c = new Vector3();
    const tmp = new Vector3();
    const up = new Vector3();
    for (const { site, id } of placed) {
      // Each growth fills the room its nearest neighbor leaves it, within reason.
      const nn = grid.nearest(site.p, id);
      const room = Math.min(Math.max(nn, sp * 0.55), sp * 1.3);
      const w = 0.5 * o.packing * room;
      const L = lengthOf(spec.kind, w, spec.reach) * (1 - o.vary * 0.7 * pr());
      // Out from the surface, strayed by Splay.
      tmp.set(pr.gauss(), pr.gauss(), pr.gauss()).multiplyScalar(o.splay * 0.5);
      d.copy(site.n);
      if (spec.kind !== 'bead') d.add(tmp).normalize();
      // Which way it bends: its own way, or combed toward one direction. Never back into the body.
      tmp.set(pr.gauss(), pr.gauss(), pr.gauss()).lerp(combDir, o.comb);
      c.copy(tmp).addScaledVector(d, -tmp.dot(d));
      if (c.lengthSq() < 1e-8) c.set(1, 0, 0).addScaledVector(d, -d.x);
      c.normalize();
      up.copy(site.n).addScaledVector(d, -site.n.dot(d));
      if (up.lengthSq() > 1e-8) {
        up.normalize();
        const down = c.dot(up);
        if (down < 0) c.addScaledVector(up, -2 * down).normalize();
      }
      let kappa = 0;
      if (spec.kind === 'disc') {
        // Scales don't bend, they tip over, so neighbors overlap like a pinecone's.
        const tilt = 0.2 + o.curl * 0.95;
        d.multiplyScalar(Math.cos(tilt)).addScaledVector(c, Math.sin(tilt)).normalize();
        c.addScaledVector(d, -c.dot(d)).normalize();
      } else if (spec.kind !== 'bead') {
        const bend = o.curl * 1.6 * (0.55 + pr() * 0.9);
        kappa = bend / Math.max(L, 1e-3);
      }
      // In a crowd, roots sit in shade: the longer the growths for the room between them, the deeper.
      const crowd = clamp01(L / (room * 2.2));
      const rootOpen =
        spec.kind === 'bead' ? 1 - o.crevices * 0.6 : spec.kind === 'disc' ? 1 - o.crevices * 0.75 : 1 - o.crevices * (0.35 + 0.6 * crowd);
      const lean = Math.sqrt(Math.max(0, 1 - d.dot(site.n) ** 2));
      const { st, seg } = shape(spec.kind, w, L, o.taper, o.tip, lean);
      // Some growths take their tip color fully, some barely: the colony isn't one flat gradient.
      mb.lathe(site.p, d, c, kappa, st, seg, pr() * TAU, rootOpen, 1 - o.mottle * pr() * 0.75);
      // A sparse coat shades less of the body than a packed one: its cover goes with Packing squared.
      const cover = Math.min(1, o.packing * o.packing * 1.1);
      splats.push({ p: site.p, r: Math.max(w, sp * 0.5), k: cover * (spec.kind === 'disc' ? 1 : clamp01(0.45 + L / (room * 2))) });
      sumL += L;
      sumW += w;
    }
    const avgL = sumL / placed.length;
    const avgW = sumW / placed.length;
    const swaying = spec.kind !== 'bead' && spec.kind !== 'disc';
    return {
      geometry: mb.build(swaying),
      sway: swaying ? avgL * 0.3 : 0,
      uvAspect: Math.max(0.2, avgL / (TAU * Math.max(1e-3, avgW))),
    };
  };
  const a = build(placedA, o.a, spA, 'shape-a');
  const b = o.b ? build(placedB, o.b, spB, 'shape-b') : null;

  // Beads packed into whatever gaps are left, sized to the gap.
  let beads: BufferGeometry | null = null;
  const beadCount = Math.round(o.beads * o.count * 1.2);
  if (beadCount > 0) {
    const bp = rng.fork('beads');
    const placed = scatter(sampler, rng.fork('bead-sites'), beadCount, visible, grid);
    const mb = new MeshBuilder();
    const n = new Vector3();
    const c = new Vector3();
    for (const { site, id } of placed) {
      const nn = grid.nearest(site.p, id);
      const w = 0.5 * Math.min(nn, unit * 0.9) * (0.75 + 0.2 * bp());
      if (w < unit * 0.06) continue;
      n.copy(site.n);
      c.set(1, 0, 0).addScaledVector(n, -n.x);
      if (c.lengthSq() < 1e-6) c.set(0, 0, 1);
      const { st, seg } = shape('bead', w, w, 0, 0, 0);
      mb.lathe(site.p, n, c.normalize(), 0, st, seg, bp() * TAU, 1 - o.crevices * 0.65);
      splats.push({ p: site.p, r: w, k: 0.4 });
    }
    if (mb.count > 0) beads = mb.build(false);
  }
  return { a, b, beads, splats };
}

/** How long a growth of root radius `w` stands, from the 0–1 Reach slider. */
function lengthOf(kind: Kind, w: number, reach: number) {
  switch (kind) {
    case 'finger':
      return w * (1.4 + reach * 9);
    case 'cup':
      return w * (0.6 + reach * 3.4);
    case 'bulb':
      return w * (2.5 + reach * 13);
    case 'spike':
      return w * (2.5 + reach * 15);
    case 'hair':
      return w * (5 + reach * 28);
    case 'disc':
      return w * (0.25 + reach * 1.2);
    default:
      return w;
  }
}

/**
 * One station of a lathed growth: how far along its centerline (negative is sunk into the body), its radius,
 * its U (root 0 → tip 1), how open it is to light (0 shaded root → 1 open; below 0 darker than the root,
 * down a cup's throat), and how much it sways.
 */
type Station = { a: number; r: number; u: number; o: number; h: number };

/**
 * The stations of one growth of root radius w and length L, and how many segments go around. `lean` is the
 * sine of the angle between the growth and the surface normal: a leaning stalk starts deeper, so no side of
 * its root rises out of the body.
 */
function shape(kind: Kind, w: number, L: number, taper: number, tip: number, lean: number): { st: Station[]; seg: number } {
  const st: Station[] = [];
  const sunk = -w * (0.3 + 1.2 * lean);
  // A small fillet where a stalk meets the body, gone within a stalk's width of the surface.
  const flare = (a: number, rw: number) => 1 + 0.25 * Math.exp(-Math.max(0, a) / (0.8 * rw));
  const along = (a: number) => clamp01(a / L);
  switch (kind) {
    case 'bead': {
      const R = w * (1 + tip * 0.25);
      const c = R * 0.5;
      for (let k = 0; k <= 8; k++) {
        const phi = -Math.PI / 2 + (Math.PI * k) / 8;
        const up = (Math.sin(phi) + 1) / 2;
        st.push({ a: c + R * Math.sin(phi), r: R * Math.cos(phi), u: up, o: smooth(0.1, 1, up), h: 0 });
      }
      return { st, seg: 8 };
    }
    case 'cup': {
      const mouth = w * (1 + tip * 0.65);
      const th = w * 0.3;
      const outer = (t: number) => w + (mouth - w) * t * t;
      const K = 5;
      for (let k = 0; k <= K; k++) {
        const t = k / K;
        const a = sunk + (L - sunk) * t;
        st.push({ a, r: outer(t) * flare(a, w), u: 0.85 * along(a), o: smooth(0, 1, along(a)), h: along(a) });
      }
      // Round over the lip, from the outside wall to the inside.
      for (let k = 1; k <= 4; k++) {
        const phi = (Math.PI * k) / 4;
        st.push({ a: L + (th / 2) * Math.sin(phi), r: mouth - th / 2 + (th / 2) * Math.cos(phi), u: 0.85 + 0.15 * (k / 4), o: 1, h: 1 });
      }
      // Down the throat, inside the outer wall at every height, into the dark.
      const depth = Math.min(L - sunk * 0.2, Math.max(w * 0.8, L * 0.9));
      const KI = 4;
      for (let k = 1; k <= KI; k++) {
        const t = k / KI;
        const a = L - depth * t;
        const ta = clamp01((a - sunk) / (L - sunk));
        st.push({ a, r: Math.max(0.05 * w, (outer(ta) - th) * (1 - 0.35 * t)), u: 1 - 0.3 * t, o: -(0.12 + 0.8 * t), h: 1 - 0.4 * t });
      }
      st.push({ a: L - depth - w * 0.12, r: 0, u: 0.7, o: -0.95, h: 0.6 });
      return { st, seg: 10 };
    }
    case 'disc': {
      const Rd = w * (1.45 + tip * 0.7);
      const th = Rd * 0.15;
      const h0 = Math.max(w * 0.15, L);
      const stalk = w * 0.35;
      st.push({ a: sunk, r: stalk, u: 0, o: 0, h: 0 });
      st.push({ a: h0 * 0.6, r: stalk, u: 0.2, o: 0.1, h: 0.1 });
      st.push({ a: h0, r: stalk * 1.15, u: 0.3, o: 0.2, h: 0.15 });
      st.push({ a: h0, r: Rd * 0.55, u: 0.45, o: 0.3, h: 0.2 });
      for (let k = 0; k <= 4; k++) {
        const phi = -Math.PI / 2 + (Math.PI * k) / 4;
        st.push({ a: h0 + th / 2 + (th / 2) * Math.sin(phi), r: Rd - th / 2 + (th / 2) * Math.cos(phi), u: 0.6 + 0.15 * (k / 4), o: 0.55 + 0.45 * (k / 4), h: 0.3 });
      }
      st.push({ a: h0 + th + Rd * 0.05, r: Rd * 0.55, u: 0.9, o: 1, h: 0.3 });
      st.push({ a: h0 + th + Rd * 0.07, r: 0, u: 1, o: 1, h: 0.3 });
      return { st, seg: 12 };
    }
    case 'bulb':
    case 'hair': {
      const hair = kind === 'hair';
      const R = hair ? w * (0.3 + tip * 0.55) : w * (0.7 + tip * 0.8);
      const sw = hair ? w * 0.24 : w * 0.38;
      const end = Math.max(w, L - R * 1.6);
      const stalk = (t: number) => sw * (1 - taper * 0.5 * t) * flare(sunk + (end - sunk) * t, sw);
      const K = hair ? 6 : 7;
      for (let k = 0; k <= K; k++) {
        const t = k / K;
        const a = sunk + (end - sunk) * t;
        st.push({ a, r: stalk(t), u: 0.8 * along(a), o: smooth(-0.05, 0.6, along(a)), h: along(a) });
      }
      // The ball grows out of the stalk at the neck, where the two radii meet.
      const neck = Math.min(0.98, stalk(1) / R);
      const phi0 = -Math.acos(neck);
      const center = end - R * Math.sin(phi0);
      const KB = hair ? 4 : 6;
      for (let k = 1; k <= KB; k++) {
        const phi = phi0 + ((Math.PI / 2 - phi0) * k) / KB;
        st.push({ a: center + R * Math.sin(phi), r: R * Math.cos(phi), u: 0.8 + 0.2 * (k / KB), o: 1, h: 1 });
      }
      return { st, seg: hair ? 5 : 8 };
    }
    case 'spike': {
      const K = 7;
      for (let k = 0; k <= K; k++) {
        const t = k / K;
        const a = sunk + (L - sunk) * t;
        st.push({ a, r: w * flare(a, w) * Math.pow(1 - t, 0.7 + taper), u: along(a), o: smooth(-0.05, 0.6, along(a)), h: along(a) });
      }
      return { st, seg: 6 };
    }
    case 'finger':
    default: {
      // Rounded fingers, a little club-ended with Tip, like bubble-tip anemones.
      const rAt = (t: number) => w * (1 - taper * 0.6 * t) * (1 + tip * 0.5 * smooth(0.45, 1, t));
      const tipR = rAt(1);
      const body = Math.max(w * 0.4, L - tipR);
      const K = 7;
      for (let k = 0; k <= K; k++) {
        const t = k / K;
        const a = sunk + (body - sunk) * t;
        st.push({ a, r: rAt(t) * flare(a, w), u: along(a), o: smooth(-0.05, 0.6, along(a)), h: along(a) });
      }
      for (let k = 1; k <= 4; k++) {
        const phi = (Math.PI / 2) * (k / 4);
        const a = body + tipR * Math.sin(phi);
        st.push({ a, r: tipR * Math.cos(phi), u: along(a), o: 1, h: 1 });
      }
      return { st, seg: 8 };
    }
  }
}

/** Collects lathed growths into one indexed mesh with uv, sway and occlusion. */
class MeshBuilder {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];
  sway: number[] = [];
  occ: number[] = [];
  idx: number[] = [];
  count = 0;

  /**
   * Sweep `st` around a centerline that leaves `root` along `d` and bends toward `c` by `kappa` radians per
   * unit length. Normals come from the profile's own slope, so cups, lips and balls all shade correctly.
   */
  lathe(root: Vector3, d: Vector3, c: Vector3, kappa: number, st: Station[], seg: number, turn: number, rootOpen: number, tint = 1) {
    const e2 = new Vector3().crossVectors(d, c).normalize();
    const base = this.pos.length / 3;
    const X = new Vector3();
    const T = new Vector3();
    const E1 = new Vector3();
    const R = new Vector3();
    const N = new Vector3();
    for (let i = 0; i < st.length; i++) {
      const { a, r, u, o, h } = st[i];
      // The centerline: straight below the surface, then a circular arc toward c.
      if (a <= 0 || kappa < 1e-6) {
        X.copy(root).addScaledVector(d, a);
        T.copy(d);
        E1.copy(c);
      } else {
        const th = kappa * a;
        const s = Math.sin(th);
        const co = Math.cos(th);
        X.copy(root)
          .addScaledVector(d, s / kappa)
          .addScaledVector(c, (1 - co) / kappa);
        T.copy(d).multiplyScalar(co).addScaledVector(c, s);
        E1.copy(c).multiplyScalar(co).addScaledVector(d, -s);
      }
      // The profile's direction here, in (along, out): the normal is square to it.
      const prev = st[Math.max(0, i - 1)];
      const next = st[Math.min(st.length - 1, i + 1)];
      let da = next.a - prev.a;
      let dr = next.r - prev.r;
      const dl = Math.hypot(da, dr);
      if (dl < 1e-9) {
        da = 1;
        dr = 0;
      } else {
        da /= dl;
        dr /= dl;
      }
      const open = Math.max(0.03, o >= 0 ? rootOpen + (1 - rootOpen) * o : (1 + o) * Math.min(1, rootOpen + 0.3));
      for (let k = 0; k <= seg; k++) {
        const ang = turn + (k / seg) * TAU;
        R.copy(E1).multiplyScalar(Math.cos(ang)).addScaledVector(e2, Math.sin(ang));
        this.pos.push(X.x + R.x * r, X.y + R.y * r, X.z + R.z * r);
        N.copy(R).multiplyScalar(da).addScaledVector(T, -dr);
        if (N.lengthSq() < 1e-12) N.copy(T);
        N.normalize();
        this.nrm.push(N.x, N.y, N.z);
        this.uv.push(u * tint, k / seg);
        this.sway.push(h);
        this.occ.push(open);
      }
    }
    // Wound so the faces look outward: angle runs counterclockwise seen from the tip.
    const stride = seg + 1;
    for (let i = 0; i < st.length - 1; i++)
      for (let k = 0; k < seg; k++) {
        const a = base + i * stride + k;
        const b = a + stride;
        this.idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    this.count++;
  }

  build(withSway = true) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nrm), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    if (withSway) g.setAttribute('sway', new BufferAttribute(new Float32Array(this.sway), 1));
    g.setAttribute('occlusion', new BufferAttribute(new Float32Array(this.occ), 1));
    const count = this.pos.length / 3;
    g.setIndex(new BufferAttribute(count > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** The body under the coat is in its shade: deep where growths crowd, open where it's bare. */
function shadeBody(geometry: BufferGeometry, splats: Splat[], crevices: number) {
  const pos = geometry.getAttribute('position') as BufferAttribute;
  const occ = new Float32Array(pos.count).fill(1);
  if (splats.length) {
    let rMax = 0;
    for (const s of splats) rMax = Math.max(rMax, s.r);
    const grid = new Map<number, number[]>();
    const cell = rMax * 2.5;
    const key = (x: number, y: number, z: number) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0;
    splats.forEach((s, i) => {
      const k = key(Math.floor(s.p.x / cell), Math.floor(s.p.y / cell), Math.floor(s.p.z / cell));
      const list = grid.get(k);
      if (list) list.push(i);
      else grid.set(k, [i]);
    });
    const q = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      q.fromBufferAttribute(pos, i);
      const cx = Math.floor(q.x / cell);
      const cy = Math.floor(q.y / cell);
      const cz = Math.floor(q.z / cell);
      let sum = 0;
      for (let x = cx - 1; x <= cx + 1; x++)
        for (let y = cy - 1; y <= cy + 1; y++)
          for (let z = cz - 1; z <= cz + 1; z++) {
            const list = grid.get(key(x, y, z));
            if (!list) continue;
            for (const j of list) {
              const s = splats[j];
              const d2 = s.p.distanceToSquared(q) / (s.r * s.r * 4);
              if (d2 < 4) sum += s.k * Math.exp(-d2);
            }
          }
      occ[i] = 1 - crevices * 0.92 * Math.min(1, sum * 0.9);
    }
  }
  geometry.setAttribute('occlusion', new BufferAttribute(occ, 1));
}

/** Ruffled crests along both sides of a tube: the outer edge is longer than the root, so it waves. */
function frillGeometry(frames: Frame[], radius: number[], width: number, ruffles: number, length: number, rng: Rng) {
  const NU = 420;
  const NV = 12;
  const phase = rng.range(0, TAU);
  const pos: number[] = [];
  const uv: number[] = [];
  const sway: number[] = [];
  const occ: number[] = [];
  const edge: number[] = [];
  const idx: number[] = [];
  const rings = frames.length;
  // One ruffle's length along the tube. Ruffles never rise more steeply than about 50°, however many there are,
  // so a crest reads as soft folds instead of a row of teeth.
  const wavelength = length / Math.max(1, ruffles);
  const ds = (length * 0.8) / (NU - 1);

  // The tube's center, direction and radius at each column, sampled along it between its rounded ends.
  // The rings crowd toward the ends, so each column blends the two rings either side of it and the frill's
  // root runs smoothly instead of stepping from ring to ring.
  const C: Vector3[] = [];
  const T: Vector3[] = [];
  const R: number[] = [];
  const W: number[] = [];
  for (let i = 0; i < NU; i++) {
    const s = 0.1 + (0.8 * i) / (NU - 1);
    const k = ringAt(s, rings);
    const r0 = Math.floor(k);
    const r1 = Math.min(rings - 1, r0 + 1);
    const f = k - r0;
    C.push(frames[r0].p.clone().lerp(frames[r1].p, f));
    T.push(frames[r0].t.clone().lerp(frames[r1].t, f).normalize());
    R.push((radius[r0] ?? 0) * (1 - f) + (radius[r1] ?? 0) * f);
    W.push(width * 2.2 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, (s - 0.1) / 0.8))), 0.6));
  }
  // The tube snakes in the picture plane: one crest runs along its top edge and one along its bottom, so the
  // frill frames the silhouette, and both ruffle toward and away from the camera.
  const out = T.map((t) => {
    const o = new Vector3(0, 0, 1).addScaledVector(t, -t.z);
    return o.lengthSq() < 1e-6 ? new Vector3(1, 0, 0) : o.normalize();
  });
  // How sharply the tube turns at each column, as a vector toward the inside of the turn.
  const bend = T.map((_, i) => T[Math.min(NU - 1, i + 1)].clone().sub(T[Math.max(0, i - 1)]).divideScalar(2 * ds));

  const P = new Vector3();
  const side = new Vector3();
  for (const sgn of [1, -1]) {
    const base = pos.length / 3;
    const sides = T.map((t, i) => new Vector3().crossVectors(out[i], t).normalize().multiplyScalar(sgn));
    // On the inside of a turn a wide crest would fold over itself. Instead it tips back, behind the tube,
    // keeping only as much reach in the picture plane as the turn has room for; on the outside of a turn
    // it fans out flat. The tilt is eased along the tube so the edge stays one smooth line.
    const room = W.map((w, i) => {
      const k = bend[i].dot(sides[i]);
      return k > 1e-4 ? Math.max(0, Math.min(w, 0.8 / k - R[i] * 0.85)) : w;
    });
    const span = Math.max(6, Math.round((width * 1.1) / ds));
    const lowest = room.map((_, i) => Math.min(...room.slice(Math.max(0, i - span), i + span + 1)));
    const blur = (a: number[]) =>
      a.map((_, i) => {
        const win = a.slice(Math.max(0, i - span), i + span + 1);
        return win.reduce((x, y) => x + y, 0) / win.length;
      });
    const reach = blur(blur(lowest));
    const lift = new Vector3();
    for (let i = 0; i < NU; i++) {
      const s = 0.1 + (0.8 * i) / (NU - 1);
      const w = W[i];
      const q = w > 1e-6 ? Math.min(1, Math.max(0, reach[i] / w)) : 1;
      const back = Math.sqrt(1 - q * q);
      // The crest's own direction, tipped back by the turn, and the direction it ruffles in (square to it).
      side.copy(sides[i]).multiplyScalar(q).addScaledVector(out[i], -back);
      lift.copy(out[i]).multiplyScalar(q).addScaledVector(sides[i], back);
      const A = Math.min(w, wavelength * 0.56);
      const wave = TAU * ruffles * s + phase + (sgn > 0 ? 0 : 1.9);
      for (let j = 0; j < NV; j++) {
        const v = j / (NV - 1);
        const amp = A * (0.34 * Math.pow(v, 1.6) * Math.sin(wave) + 0.09 * Math.pow(v, 2.6) * Math.sin(2.3 * wave + 1.3));
        // Rooted a little inside the body, flaring out and leaning a little toward the camera.
        P.copy(C[i])
          .addScaledVector(sides[i], R[i] * 0.85)
          .addScaledVector(side, v * w)
          .addScaledVector(lift, amp + v * w * 0.18 * q);
        pos.push(P.x, P.y, P.z);
        uv.push(v, s);
        sway.push(v);
        occ.push(0.35 + 0.65 * Math.pow(v, 0.6));
        edge.push(v * v);
      }
    }
    for (let i = 0; i < NU - 1; i++)
      for (let j = 0; j < NV - 1; j++) {
        const a = base + i * NV + j;
        const b = a + NV;
        if (sgn > 0) idx.push(a, b, a + 1, b, b + 1, a + 1);
        else idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setAttribute('sway', new BufferAttribute(new Float32Array(sway), 1));
  geometry.setAttribute('occlusion', new BufferAttribute(new Float32Array(occ), 1));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  geometry.setIndex(new BufferAttribute(pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
  geometry.computeVertexNormals();
  return { geometry, sway: width * 0.35, uvAspect: Math.max(0.05, (width * 1.5) / length) };
}

/** The tube's rings sit at s = ½ − ½cos(πk/(n−1)); the (fractional) ring index at share s of the length. */
function ringAt(s: number, rings: number) {
  const k = (Math.acos(Math.min(1, Math.max(-1, 1 - 2 * s))) / Math.PI) * (rings - 1);
  return Math.min(rings - 1, Math.max(0, k));
}
