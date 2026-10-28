// The logo as one solid: the silhouette extruded, its edges rounded inward,
// and the face printed with each color's exact region.
//
// The bevel moves every outline point inward along its corner's miter, so
// straight runs and gentle curves inset exactly. Where that would cross
// another part of the outline (a corner rounder than the bevel, a stroke
// thinner than it), the point follows the mark's distance field instead and
// stops on the centerline, so the rounded edge never folds through itself.
// Normals come from the bevel's profile, smooth along curves and split at
// sharp corners.
//
// The face is drawn per color as flat regions laid on the inset cap. A plain
// backing cap under them is shaped exactly like the bevel's inner edge, so
// the solid stays closed wherever region edges and bevel edges don't share
// points; the color regions are drawn just in front of it.
import { BufferAttribute, BufferGeometry } from 'three';
import { buildField2D, scanShape, type Field2D } from '../lib/sdf';
import { GRID, intersection, polysToGrid, toGrid, toPolys, triangulate, union, type Poly, type Ring } from './outline';

export type SolidPart = { color: string; cap: BufferGeometry; side: BufferGeometry };
export type Solid = { parts: SolidPart[]; backing: BufferGeometry };

/** Turns sharper than this (between neighboring edges' normals) get a hard edge. */
const SHARP = Math.cos((40 * Math.PI) / 180);
const BEVEL_SEGMENTS = 4;

/** A fine field inside the silhouette for the bevel (the keep-out field is much coarser): `res` cells across a unit. */
export function bevelField(silhouette: Poly[], res = 640): Field2D {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of silhouette)
    for (const [x, y] of p.outer) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  const span = Math.max(x1 - x0, y1 - y0, 0);
  return buildField2D(
    silhouette.map((p) => [p.outer, ...p.holes]),
    Math.max(48, Math.min(res, Math.ceil(res * span))),
    0.04,
  );
}

/** Which color owns each point of the face: a raster of region ids, for coloring the sides. */
export function colorIds(layers: { polys: Poly[] }[], width: number, height: number): (x: number, y: number) => number {
  const res = 768;
  const pad = 0.02;
  const x0 = -width / 2 - pad;
  const y0 = -height / 2 - pad;
  const cell = (Math.max(width, height) + pad * 2) / res;
  const w = Math.ceil((width + pad * 2) / cell) + 1;
  const h = Math.ceil((height + pad * 2) / cell) + 1;
  const ids = new Int16Array(w * h).fill(-1);
  layers.forEach((l, id) => {
    for (const p of l.polys)
      scanShape([p.outer, ...p.holes], x0, y0, cell, w, h, 0.5, (j, i0, i1) => {
        for (let i = i0; i <= i1; i++) ids[j * w + i] = id;
      });
  });
  const at = (i: number, j: number) => (i < 0 || j < 0 || i >= w || j >= h ? -1 : ids[j * w + i]);
  return (x, y) => {
    const i = Math.floor((x - x0) / cell);
    const j = Math.floor((y - y0) / cell);
    for (let r = 0; r <= 3; r++)
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const v = at(i + di, j + dj);
          if (v >= 0) return v;
        }
    return 0;
  };
}

type RingInset = {
  /** Outline points. */
  p: Ring;
  /** Per profile fraction (0 outline … 1 full inset): x, y of every point at that share of its inward travel. */
  at: Float64Array[];
  /** Per point: how deep (perpendicular to the outline) the inset actually reaches. */
  reach: number[];
  /** Per point: outward miter direction (smooth normal); per edge (i → i+1): outward normal. */
  miter: [number, number][];
  edgeNormal: [number, number][];
  sharp: boolean[];
};

/** Insets a ring (filled side on its left) by up to `b`, sampled at each of `fractions` of the way in. */
function insetRing(ring: Ring, b: number, field: Field2D | null, fractions: number[]): RingInset {
  const n = ring.length;
  const edgeNormal: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[(i + 1) % n];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    // The filled side is on the left, so the right-hand normal points out.
    edgeNormal.push([(by - ay) / l, -(bx - ax) / l]);
  }
  const miter: [number, number][] = [];
  const sharp: boolean[] = [];
  const at = fractions.map(() => new Float64Array(n * 2));
  const put = (i: number, pos: (f: number) => [number, number]) =>
    fractions.forEach((f, j) => {
      const [x, y] = pos(f);
      at[j][i * 2] = x;
      at[j][i * 2 + 1] = y;
    });
  const reach: number[] = [];
  const cell = field ? field.cell : 0;
  const depth = (x: number, y: number) => -(field as Field2D).sample(x, y);
  const tol = cell * 1.5;
  for (let i = 0; i < n; i++) {
    const n0 = edgeNormal[(i - 1 + n) % n];
    const n1 = edgeNormal[i];
    let mx = n0[0] + n1[0];
    let my = n0[1] + n1[1];
    const ml = Math.hypot(mx, my);
    if (ml < 1e-9) {
      mx = n0[0];
      my = n0[1];
    } else {
      mx /= ml;
      my /= ml;
    }
    miter.push([mx, my]);
    sharp.push(n0[0] * n1[0] + n0[1] * n1[1] < SHARP);
    const [px, py] = ring[i];
    if (!(b > 0) || !field) {
      put(i, () => [px, py]);
      reach.push(0);
      continue;
    }
    // Straight along the miter: exact as long as nothing else of the outline comes closer than the bevel.
    // Very sharp tips are limited to five times the bevel (a miter limit), which only blunts them a little.
    const scale = 1 / Math.max(0.2, mx * n0[0] + my * n0[1]);
    const along = (t: number): [number, number] => [px - mx * t * b * scale, py - my * t * b * scale];
    const clear = (t: number) => {
      const [x, y] = along(t);
      return depth(x, y) >= t * b - tol;
    };
    let straight = true;
    for (let k = 1; k <= 8 && straight; k++) straight = clear(k / 8);
    if (straight) {
      put(i, along);
      reach.push(b);
      continue;
    }
    // Otherwise go straight as far as it stays clear, then follow the field uphill to the bevel's depth or the centerline.
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 7; k++) {
      const mid = (lo + hi) / 2;
      if (clear(mid)) lo = mid;
      else hi = mid;
    }
    const pts: number[] = [px, py, 0];
    let [x, y] = along(lo);
    let d = lo * b;
    if (lo > 0) pts.push(x, y, d);
    const step = cell * 0.5;
    for (let s = 0, max = Math.ceil((b * 3) / step) + 8; s < max && d < b; s++) {
      const gx = (depth(x + cell, y) - depth(x - cell, y)) / (2 * cell);
      const gy = (depth(x, y + cell) - depth(x, y - cell)) / (2 * cell);
      const gl = Math.hypot(gx, gy);
      // A flat top (a stroke's centerline) or a slope that leads back out ends the climb.
      if (gl < 0.3 || (s === 0 && gx * -mx + gy * -my < 0)) break;
      const nx = x + (gx / gl) * step;
      const ny = y + (gy / gl) * step;
      const nd = Math.max(depth(nx, ny), d);
      if (nd < d + step * 0.25) break;
      x = nx;
      y = ny;
      d = Math.min(nd, b);
      pts.push(x, y, d);
    }
    const total = d;
    reach.push(total);
    put(i, (f) => {
      const target = f * total;
      for (let k = 3; k < pts.length; k += 3) {
        if (pts[k + 2] >= target) {
          const d0 = pts[k - 1];
          const t = pts[k + 2] > d0 ? (target - d0) / (pts[k + 2] - d0) : 1;
          return [pts[k - 3] + (pts[k] - pts[k - 3]) * t, pts[k - 2] + (pts[k + 1] - pts[k - 2]) * t];
        }
      }
      return [pts[pts.length - 3], pts[pts.length - 2]];
    });
  }
  // Neighbors that overtook each other (a short edge beside a sharp tip) would fold the bevel: they meet halfway instead.
  // `at` runs from all the way in (index 0) out to the outline.
  for (let pass = 0; pass < 8 && b > 0; pass++) {
    let folded = false;
    const full = at[0];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ex = ring[j][0] - ring[i][0];
      const ey = ring[j][1] - ring[i][1];
      if ((full[j * 2] - full[i * 2]) * ex + (full[j * 2 + 1] - full[i * 2 + 1]) * ey >= 0) continue;
      folded = true;
      // The outline itself (the last fraction) never moves: only the steps in from it meet.
      for (let l = 0; l < at.length - 1; l++)
        for (const c of [0, 1]) at[l][i * 2 + c] = at[l][j * 2 + c] = (at[l][i * 2 + c] + at[l][j * 2 + c]) / 2;
      reach[i] = reach[j] = Math.min(reach[i], reach[j]);
    }
    if (!folded) break;
  }
  return { p: ring, at, reach, miter, edgeNormal, sharp };
}

/** Growable vertex/index buffers for one mesh. */
class Builder {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  /** Without `u`, `v`, the point is mapped straight across the face. */
  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u = x + 0.5, v = y + 0.5) {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.uv.push(u, v);
    return this.pos.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) {
    const p = this.pos;
    const ux = p[b * 3] - p[a * 3];
    const uy = p[b * 3 + 1] - p[a * 3 + 1];
    const uz = p[b * 3 + 2] - p[a * 3 + 2];
    const vx = p[c * 3] - p[a * 3];
    const vy = p[c * 3 + 1] - p[a * 3 + 1];
    const vz = p[c * 3 + 2] - p[a * 3 + 2];
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    // Triangles collapsed to a line or a point add nothing but rounding trouble.
    if (cx * cx + cy * cy + cz * cz > 1e-26) this.idx.push(a, b, c);
  }
  geometry() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

const snap = (v: number) => Math.round(v * GRID) / GRID;

export type SolidShape = {
  /** Total thickness, centered on z = 0. */
  depth: number;
  /** How far the rounded edge reaches in from the outline, and how far down the side it runs. */
  inset: number;
  height: number;
  /** Steps in each rounded edge. */
  segments?: number;
};

/**
 * Extrudes the silhouette with a rounded edge on both faces, and prints `layers` on its front and back.
 * `field` (the silhouette's distance field) guides the inset where it would cross itself; `colorAt` names
 * the layer that owns a point of the face.
 */
export function buildSolid(
  silhouette: Poly[],
  layers: { color: string; polys: Poly[] }[],
  shape: SolidShape,
  field: Field2D | null,
  colorAt: ((x: number, y: number) => number) | null,
): Solid {
  const beveled = shape.inset > 0 && shape.height > 0 && !!field;
  const b = beveled ? shape.inset : 0;
  const rise = beveled ? Math.min(shape.height, shape.depth * 0.49) : 0;
  const c = Math.max(shape.depth * 0.02, shape.depth - 2 * rise) / 2;
  const top = c + rise;
  const S = beveled ? Math.max(1, Math.round(shape.segments ?? BEVEL_SEGMENTS)) : 0;
  // Layers of the side, front cap edge first, down the front bevel, across the wall, up the back bevel.
  const prof: { j: number; f: number; z: number; a: number }[] = [];
  for (let j = 0; j <= S; j++) {
    const a = S ? (j / S) * (Math.PI / 2) : Math.PI / 2;
    prof.push({ j, f: S ? 1 - Math.sin(a) : 1, z: c + rise * Math.cos(a), a });
  }
  const fractions = prof.map((q) => q.f);
  const layersZ = [...prof, ...prof.map((q) => ({ ...q, z: -q.z })).reverse()];

  const sides = layers.map(() => new Builder());
  const backing = new Builder();
  const insetRings: Ring[] = [];

  for (const poly of silhouette) {
    const rings = [poly.outer, ...poly.holes];
    const insets = rings.map((r) => insetRing(r, b, field, fractions));
    // The cap edge (the first fraction, all the way in), snapped to the grid the color regions are cut on, so both land on the same points.
    const capEdge = insets.map((ins) => ins.p.map((_, i) => [snap(ins.at[0][i * 2]), snap(ins.at[0][i * 2 + 1])] as [number, number]));
    insetRings.push(...capEdge);

    insets.forEach((ins, r) => {
      const n = ins.p.length;
      // Each edge's color, read just inside the outline.
      const edgeColor = ins.p.map((p, i) => {
        if (!colorAt || layers.length < 2) return 0;
        const q = ins.p[(i + 1) % n];
        const [nx, ny] = ins.edgeNormal[i];
        return colorAt((p[0] + q[0]) / 2 - nx * 0.004, (p[1] + q[1]) / 2 - ny * 0.004);
      });
      // Runs of edges with one color and no sharp corner inside: each is a smooth strip.
      const breaks = ins.p.map((_, i) => ins.sharp[i] || edgeColor[(i - 1 + n) % n] !== edgeColor[i]);
      const starts = breaks.flatMap((br, i) => (br ? [i] : []));
      const runs: number[][] = [];
      if (!starts.length) runs.push([...Array(n + 1).keys()].map((i) => i % n));
      else
        starts.forEach((s, k) => {
          const e = starts[(k + 1) % starts.length];
          const run = [s];
          for (let i = (s + 1) % n; ; i = (i + 1) % n) {
            run.push(i);
            if (i === e) break;
          }
          runs.push(run);
        });
      for (const run of runs) {
        const out = sides[edgeColor[run[0]]];
        // The sides are mapped along the outline (u) and through the thickness (v).
        let along = 0;
        const cols = run.map((vi, k) => {
          if (k) along += Math.hypot(ins.p[vi][0] - ins.p[run[k - 1]][0], ins.p[vi][1] - ins.p[run[k - 1]][1]);
          // Smooth along the run; at a sharp corner each side keeps its own edge's normal.
          const first = k === 0;
          const last = k === run.length - 1;
          const closed = run[0] === run[run.length - 1] && !starts.length;
          let [nx, ny] = ins.miter[vi];
          if (!closed && first && ins.sharp[vi]) [nx, ny] = ins.edgeNormal[vi];
          if (!closed && last && ins.sharp[vi]) [nx, ny] = ins.edgeNormal[(vi - 1 + n) % n];
          const reach = Math.max(ins.reach[vi], b * 0.05);
          return layersZ.map((L) => {
            const [x, y] = L.j === 0 ? capEdge[r][vi] : [ins.at[L.j][vi * 2], ins.at[L.j][vi * 2 + 1]];
            // The rounded edge's normal: out and up in proportion to how high and how deep the profile runs here.
            const h = b > 0 ? rise * Math.sin(L.a) : 1;
            const v = b > 0 ? reach * Math.cos(L.a) : 0;
            const l = Math.hypot(h, v) || 1;
            return out.vertex(x, y, L.z, (nx * h) / l, (ny * h) / l, ((L.z >= 0 ? 1 : -1) * v) / l, along, L.z + 0.5);
          });
        });
        for (let k = 0; k + 1 < cols.length; k++)
          for (let l = 0; l + 1 < layersZ.length; l++) {
            const A = cols[k][l];
            const B = cols[k + 1][l];
            const C = cols[k + 1][l + 1];
            const D = cols[k][l + 1];
            out.tri(A, C, B);
            out.tri(A, D, C);
          }
      }
    });
  }

  // The face: each color's region, cut to the cap edge. With more than one color, a plain cap of the whole
  // face goes under them, so seams where color edges meet the bevel never show what's behind the logo.
  const capGrid = b > 0 ? union(insetRings.map(toGrid)) : polysToGrid(silhouette);
  const capPolys = toPolys(capGrid);
  if (layers.length > 1) flatCap(backing, capPolys, top);
  // A region already clear of the rounded edge (every point deeper than the bevel) needs no cutting.
  const clear = (polys: Poly[]) =>
    !b ||
    polys.every((p) =>
      [p.outer, ...p.holes].every((r) =>
        r.every(([x, y], k) => {
          const [nx, ny] = r[(k + 1) % r.length];
          const margin = b + 2 * (field as Field2D).cell;
          return -(field as Field2D).sample(x, y) > margin && -(field as Field2D).sample((x + nx) / 2, (y + ny) / 2) > margin;
        }),
      ),
    );
  const parts = layers.map((layer, i) => {
    const cap = new Builder();
    const regions = layers.length === 1 ? capPolys : clear(layer.polys) ? layer.polys : toPolys(intersection(polysToGrid(layer.polys), capGrid));
    flatCap(cap, regions, top);
    return { color: layer.color, cap: cap.geometry(), side: sides[i].geometry() };
  });
  return { parts, backing: backing.geometry() };
}

/** Flat regions at ±z, facing out on both sides. */
function flatCap(out: Builder, polys: Poly[], z: number) {
  for (const poly of polys) {
    const flat = [poly.outer, ...poly.holes].flat();
    const tris = triangulate(poly);
    for (const side of [1, -1]) {
      const base = flat.map(([x, y]) => out.vertex(x, y, z * side, 0, 0, side));
      for (let t = 0; t < tris.length; t += 3) {
        if (side > 0) out.tri(base[tris[t]], base[tris[t + 1]], base[tris[t + 2]]);
        else out.tri(base[tris[t]], base[tris[t + 2]], base[tris[t + 1]]);
      }
    }
  }
}
