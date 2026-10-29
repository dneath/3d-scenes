// Signed distance fields for flat shapes (a logo's outline) and their
// extrusion into 3D. Generators use them to keep clear space around a logo:
// distance tells how far a point is from the mark (negative inside), and the
// gradient points the way out.
//
// The 2D field is built on a grid. Each shape (an outline plus its holes) is
// filled by scanline with the even-odd rule, so letter counters stay open, and
// shapes are unioned, so overlapping paths never punch false holes. An exact
// Euclidean distance transform (Felzenszwalb & Huttenlocher) then runs for the
// inside and the outside. Sampling is bilinear, so lookups are cheap enough to
// deform tens of thousands of vertices.

export type Contour = [number, number][];

export type Field2D = {
  /** Signed distance in shape units; negative inside the mark. */
  sample: (x: number, y: number) => number;
  min: [number, number];
  max: [number, number];
  /** About half the width of the mark's thinnest strokes (10th percentile of its inner ridge). */
  thinHalfWidth: number;
  /** Grid spacing, in shape units. */
  cell: number;
};

/** `shapes`: each entry is one shape's contours (outline first, then holes). */
export function buildField2D(shapes: Contour[][], res = 256, padRatio = 0.6): Field2D {
  const contours = shapes.flat();
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const c of contours)
    for (const [x, y] of c) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  if (!Number.isFinite(x0)) return { sample: () => Infinity, min: [0, 0], max: [0, 0], thinHalfWidth: 0, cell: 1 };
  const span = Math.max(x1 - x0, y1 - y0, 1e-6);
  const pad = span * padRatio;
  x0 -= pad;
  y0 -= pad;
  x1 += pad;
  y1 += pad;
  const cell = Math.max(x1 - x0, y1 - y0) / res;
  const w = Math.ceil((x1 - x0) / cell) + 1;
  const h = Math.ceil((y1 - y0) / cell) + 1;

  // Scanline fill at grid points: even-odd within each shape, unioned across shapes.
  const inside = new Uint8Array(w * h);
  for (const shape of shapes)
    scanShape(shape, x0, y0, cell, w, h, 0, (j, i0, i1) => {
      for (let i = i0; i <= i1; i++) inside[j * w + i] = 1;
    });

  const outsideDist = edt(inside, w, h, 1);
  const insideDist = edt(inside, w, h, 0);
  const field = new Float32Array(w * h);
  for (let k = 0; k < w * h; k++) field[k] = inside[k] ? -(insideDist[k] - 0.5) * cell : (outsideDist[k] - 0.5) * cell;

  // The inner ridge (cells deeper than all four neighbours) runs along stroke centerlines; its depth is half the stroke width.
  const ridge: number[] = [];
  for (let j = 1; j < h - 1; j++)
    for (let i = 1; i < w - 1; i++) {
      const k = j * w + i;
      const v = field[k];
      if (v < 0 && v <= field[k - 1] && v <= field[k + 1] && v <= field[k - w] && v <= field[k + w]) ridge.push(-v);
    }
  ridge.sort((a, b) => a - b);
  const thinHalfWidth = ridge.length ? ridge[Math.floor(ridge.length * 0.1)] : 0;

  const sample = (x: number, y: number) => {
    const fx = (x - x0) / cell;
    const fy = (y - y0) / cell;
    if (fx < 0 || fy < 0 || fx > w - 1 || fy > h - 1) {
      // Outside the grid: distance to the grid edge plus the edge's value is a safe lower bound.
      const cx = Math.min(Math.max(fx, 0), w - 1);
      const cy = Math.min(Math.max(fy, 0), h - 1);
      return field[Math.round(cy) * w + Math.round(cx)] + Math.hypot(fx - cx, fy - cy) * cell;
    }
    const i = Math.min(w - 2, Math.floor(fx));
    const j = Math.min(h - 2, Math.floor(fy));
    const tx = fx - i;
    const ty = fy - j;
    const a = field[j * w + i];
    const b = field[j * w + i + 1];
    const c = field[(j + 1) * w + i];
    const d = field[(j + 1) * w + i + 1];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  };
  return { sample, min: [x0, y0], max: [x1, y1], thinHalfWidth, cell };
}

/**
 * Scanline fill of one shape (its contours, even-odd) over a w × h grid whose row j and column i sit at
 * (x0 + (i + offset)·cell, y0 + (j + offset)·cell). Calls `span` with each run of cells inside. Each edge is
 * visited once and only for the rows it crosses, so cost follows the outline, not rows × outline.
 */
export function scanShape(
  contours: Contour[],
  x0: number,
  y0: number,
  cell: number,
  w: number,
  h: number,
  offset: number,
  span: (j: number, i0: number, i1: number) => void,
) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const c of contours)
    for (const [, y] of c) {
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
  const j0 = Math.max(0, Math.floor((lo - y0) / cell - offset));
  const j1 = Math.min(h - 1, Math.ceil((hi - y0) / cell - offset));
  if (j1 < j0) return;
  const rows: number[][] = Array.from({ length: j1 - j0 + 1 }, () => []);
  for (const c of contours)
    for (let k = 0, n = c.length; k < n; k++) {
      const [ax, ay] = c[k];
      const [bx, by] = c[(k + 1) % n];
      if (ay === by) continue;
      const from = Math.max(j0, Math.floor((Math.min(ay, by) - y0) / cell - offset));
      const to = Math.min(j1, Math.ceil((Math.max(ay, by) - y0) / cell - offset));
      for (let j = from; j <= to; j++) {
        const y = y0 + (j + offset) * cell;
        if (ay > y !== by > y) rows[j - j0].push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
    }
  rows.forEach((xs, r) => {
    if (xs.length < 2) return;
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - x0) / cell - offset));
      const i1 = Math.min(w - 1, Math.floor((xs[k + 1] - x0) / cell - offset));
      if (i0 <= i1) span(j0 + r, i0, i1);
    }
  });
}

/** Distance (in cells) from each cell to the nearest cell whose mask equals `target`. */
function edt(mask: Uint8Array, w: number, h: number, target: 0 | 1): Float32Array {
  const INF = 1e20;
  const f = new Float64Array(Math.max(w, h));
  const d = new Float64Array(Math.max(w, h));
  const v = new Int32Array(Math.max(w, h));
  const z = new Float64Array(Math.max(w, h) + 1);
  const grid = new Float64Array(w * h);
  for (let k = 0; k < w * h; k++) grid[k] = mask[k] === target ? 0 : INF;
  const pass = (n: number, get: (i: number) => number, set: (i: number, x: number) => void) => {
    for (let i = 0; i < n; i++) f[i] = get(i);
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
    for (let i = 0; i < n; i++) set(i, d[i]);
  };
  for (let x = 0; x < w; x++)
    pass(
      h,
      (i) => grid[i * w + x],
      (i, val) => (grid[i * w + x] = val),
    );
  for (let y = 0; y < h; y++)
    pass(
      w,
      (i) => grid[y * w + i],
      (i, val) => (grid[y * w + i] = val),
    );
  const out = new Float32Array(w * h);
  for (let k = 0; k < w * h; k++) out[k] = Math.sqrt(grid[k]);
  return out;
}

/** The 3D field of a 2D field extruded to `depth` along z (Inigo Quilez's extrusion operator). */
export function extrudeField(f2: Field2D, depth: number) {
  const h = depth / 2;
  return (x: number, y: number, z: number) => {
    const a = f2.sample(x, y);
    const b = Math.abs(z) - h;
    return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0));
  };
}
