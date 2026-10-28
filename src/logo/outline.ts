// An SVG's fills as exact flat regions. Every filled path is flattened
// (curves only as finely as they bend), filled by its own fill rule, and the
// paths are stacked in paint order: what a later path covers is cut out of
// the ones under it, so no two colors ever overlap (stacked colors drawn at
// the same depth would fight over the same pixels and flicker). The regions
// of one color are merged, and the union of everything is the silhouette.
//
// Polygon booleans run in integers (Clipper) on a fine grid in unit space:
// the mark's longest side is 1, centered on the origin, y up.
import * as ClipperLib from 'clipper-lib';
import { ShapeUtils, Vector2, type Curve, type Path as CurvePath } from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';

/** A closed outline in unit space (the closing edge is implied). */
export type Ring = [number, number][];
/** One filled area: an outer boundary (counterclockwise) and its holes (clockwise). */
export type Poly = { outer: Ring; holes: Ring[] };

/** Unit space to integer grid steps: 1e-7 of the mark's size. Stays under Clipper's fast integer range. */
export const GRID = 1e7;
/** How far a flattened curve may stray from the true curve, in unit space (half a pixel on a 1000 px mark). */
const FLATNESS = 0.0004;
/** Points closer than this to their neighbors' line are dropped (in grid steps), which also clears hairpins. */
const CLEAN = 200;
/** Pieces smaller than this (unit area) are specks no one will see. */
const MIN_AREA = 2e-7;

/** Slivers thinner than twice this (unit space) are dropped from the silhouette: hairline overlaps in the artwork that no one sees but a bevel would trip on. */
const SLIVER = 0.0004;

const { Clipper, ClipperOffset, ClipType, EndType, JoinType, PolyFillType, PolyType, PolyTree } = ClipperLib;
type Paths = ClipperLib.Paths;

export type Outline = {
  /** Visible area per fill color, in paint order of first appearance. */
  layers: { color: string; polys: Poly[] }[];
  /** Everything filled: the solid that gets extruded. */
  silhouette: Poly[];
  /** SVG units to unit space: x' = (x − cx)·k, y' = −(y − cy)·k. */
  cx: number;
  cy: number;
  k: number;
  width: number;
  height: number;
  /** Paths that only had strokes (those can't be extruded). */
  strokes: number;
  /** With `perPath`: every filled path on its own, in paint order, whole (`own`) and as much as shows (`visible`). */
  paths?: { color: string; own: Poly[]; visible: Poly[] }[];
};

export type OutlineOptions = {
  /** How far a flattened curve may stray from the true curve, in unit space. */
  flatness?: number;
  perPath?: boolean;
};

export function toGrid(ring: Ring): ClipperLib.Path {
  return ring.map(([x, y]) => ({ X: Math.round(x * GRID), Y: Math.round(y * GRID) }));
}

export function fromGrid(path: ClipperLib.Path): Ring {
  return path.map((p) => [p.X / GRID, p.Y / GRID]);
}

export function polysToGrid(polys: Poly[]): Paths {
  return polys.flatMap((p) => [toGrid(p.outer), ...p.holes.map(toGrid)]);
}

function clip(type: ClipperLib.ClipType, subject: Paths, clipPaths: Paths): Paths {
  const c = new Clipper();
  c.AddPaths(subject, PolyType.ptSubject, true);
  if (clipPaths.length) c.AddPaths(clipPaths, PolyType.ptClip, true);
  const out: Paths = [];
  c.Execute(type, out, PolyFillType.pftNonZero, PolyFillType.pftNonZero);
  return out;
}

export const union = (a: Paths, b: Paths = []) => clip(ClipType.ctUnion, a, b);
export const difference = (a: Paths, b: Paths) => (b.length ? clip(ClipType.ctDifference, a, b) : a);
export const intersection = (a: Paths, b: Paths) => clip(ClipType.ctIntersection, a, b);

function offset(paths: Paths, delta: number): Paths {
  const co = new ClipperOffset(4, 0.25 * GRID * SLIVER);
  co.AddPaths(paths, JoinType.jtMiter, EndType.etClosedPolygon);
  const out: Paths = [];
  co.Execute(out, delta);
  return out;
}

/** Shrinks and regrows the area by `eps`: anything thinner than twice that is gone, the rest keeps its shape. */
function open(paths: Paths, eps: number): Paths {
  return offset(offset(paths, -eps * GRID), eps * GRID);
}

/** Integer paths (nonzero) to cleaned polygons with holes. Islands inside holes become polygons of their own. */
export function toPolys(paths: Paths): Poly[] {
  const cleaned = Clipper.CleanPolygons(paths, CLEAN).filter((p) => p.length >= 3);
  const c = new Clipper();
  c.AddPaths(cleaned, PolyType.ptSubject, true);
  const tree = new PolyTree();
  c.Execute(ClipType.ctUnion, tree, PolyFillType.pftNonZero, PolyFillType.pftNonZero);
  const out: Poly[] = [];
  const walk = (node: ClipperLib.PolyNode) => {
    for (const child of node.Childs()) {
      // Children of the root and of holes are outer boundaries.
      const outer = child.Contour();
      if (outer.length >= 3 && Math.abs(Clipper.Area(outer)) / (GRID * GRID) >= MIN_AREA) {
        const holes = child
          .Childs()
          .map((h) => h.Contour())
          .filter((h) => h.length >= 3 && Math.abs(Clipper.Area(h)) / (GRID * GRID) >= MIN_AREA * 0.25);
        out.push({ outer: orient(fromGrid(outer), 1), holes: holes.map((h) => orient(fromGrid(h), -1)) });
      }
      for (const hole of child.Childs()) walk(hole);
    }
  };
  walk(tree);
  return out;
}

export function ringArea(r: Ring) {
  let a = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const [x0, y0] = r[i];
    const [x1, y1] = r[(i + 1) % n];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

/** `sign` 1: counterclockwise (outer boundaries), −1: clockwise (holes). The filled side is then always on the left. */
function orient(r: Ring, sign: 1 | -1): Ring {
  return Math.sign(ringArea(r)) === sign ? r : r.reverse();
}

/** Triangles of a polygon with holes, as index triples into [outer, ...holes] concatenated, counterclockwise. */
export function triangulate(poly: Poly): number[] {
  const all = [poly.outer, ...poly.holes];
  const faces = ShapeUtils.triangulateShape(
    poly.outer.map(([x, y]) => new Vector2(x, y)),
    poly.holes.map((h) => h.map(([x, y]) => new Vector2(x, y))),
  );
  const flat = all.flat();
  const out: number[] = [];
  for (const [a, b, c] of faces) {
    const [ax, ay] = flat[a];
    const [bx, by] = flat[b];
    const [cx, cy] = flat[c];
    const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (cross > 0) out.push(a, b, c);
    else if (cross < 0) out.push(a, c, b);
  }
  return out;
}

type Fill = { color: string; evenOdd: boolean; subPaths: CurvePath[] };

export function readOutline(text: string, { flatness = FLATNESS, perPath = false }: OutlineOptions = {}): Outline | null {
  const data = new SVGLoader().parse(newSubpathAfterClose(text));
  const fills: Fill[] = [];
  let strokes = 0;
  for (const path of data.paths) {
    const style = (path.userData?.style ?? {}) as { fill?: string; stroke?: string; fillRule?: string; fillOpacity?: number; opacity?: number };
    if (style.fill === 'none' || style.fill === 'transparent' || style.fillOpacity === 0 || style.opacity === 0) {
      if (style.stroke && style.stroke !== 'none') strokes++;
      continue;
    }
    if (!path.subPaths.length) continue;
    fills.push({ color: `#${path.color.getHexString()}`, evenOdd: style.fillRule === 'evenodd', subPaths: path.subPaths });
  }
  if (!fills.length) return strokes ? { layers: [], silhouette: [], cx: 0, cy: 0, k: 1, width: 0, height: 0, strokes } : null;

  // A first, coarse measure sets the unit space; the exact bounds come from the silhouette below.
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const f of fills)
    for (const sp of f.subPaths)
      for (const p of sp.getPoints(8)) {
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
  if (!(x1 - x0 > 0 && y1 - y0 > 0)) return null;
  let k = 1 / Math.max(x1 - x0, y1 - y0);
  let cx = (x0 + x1) / 2;
  let cy = (y0 + y1) / 2;

  // Each fill by its own rule, then stacked: later paths hide what they cover.
  const regions = fills.map((f) => {
    const rings = f.subPaths.map((sp) => flatten(sp, (x, y) => [(x - cx) * k, -(y - cy) * k], flatness)).filter((r) => r.length >= 3);
    return Clipper.SimplifyPolygons(rings.map(toGrid), f.evenOdd ? PolyFillType.pftEvenOdd : PolyFillType.pftNonZero);
  });
  // From the top down, each path loses what the paths above it already cover.
  let covered: Paths = [];
  let coveredBox: Box = [Infinity, Infinity, -Infinity, -Infinity];
  const visible: Paths[] = new Array(regions.length);
  for (let i = regions.length - 1; i >= 0; i--) {
    const box = gridBox(regions[i]);
    visible[i] = overlaps(box, coveredBox) ? difference(regions[i], covered) : regions[i];
    covered = union(covered, regions[i]);
    coveredBox = [Math.min(coveredBox[0], box[0]), Math.min(coveredBox[1], box[1]), Math.max(coveredBox[2], box[2]), Math.max(coveredBox[3], box[3])];
  }
  const byColor = new Map<string, Paths>();
  fills.forEach((f, i) => {
    if (visible[i].length) byColor.set(f.color, [...(byColor.get(f.color) ?? []), ...visible[i]]);
  });
  // Hairlines go from the colors as from the silhouette below, so every color stays inside it.
  let layers = [...byColor].map(([color, paths]) => ({ color, polys: toPolys(open(union(paths), SLIVER)) })).filter((l) => l.polys.length);
  let paths = perPath
    ? fills.map((f, i) => ({ color: f.color, own: toPolys(open(regions[i], SLIVER)), visible: toPolys(open(visible[i], SLIVER)) })).filter((p) => p.own.length)
    : undefined;
  let silhouette = toPolys(open(covered, SLIVER));
  if (!silhouette.length || !layers.length) return null;

  // Recenter on the silhouette's exact bounds, longest side 1.
  let bx0 = Infinity;
  let by0 = Infinity;
  let bx1 = -Infinity;
  let by1 = -Infinity;
  for (const p of silhouette)
    for (const [x, y] of p.outer) {
      bx0 = Math.min(bx0, x);
      by0 = Math.min(by0, y);
      bx1 = Math.max(bx1, x);
      by1 = Math.max(by1, y);
    }
  const s = 1 / Math.max(bx1 - bx0, by1 - by0);
  const mx = (bx0 + bx1) / 2;
  const my = (by0 + by1) / 2;
  if (Math.abs(s - 1) > 1e-9 || Math.abs(mx) > 1e-9 || Math.abs(my) > 1e-9) {
    const fix = (r: Ring): Ring => r.map(([x, y]) => [(x - mx) * s, (y - my) * s]);
    const fixPolys = (ps: Poly[]) => ps.map((p) => ({ outer: fix(p.outer), holes: p.holes.map(fix) }));
    silhouette = fixPolys(silhouette);
    layers = layers.map((l) => ({ color: l.color, polys: fixPolys(l.polys) }));
    paths = paths?.map((p) => ({ color: p.color, own: fixPolys(p.own), visible: fixPolys(p.visible) }));
    // x' = (x − cx)k − mx, scaled by s  ⇒  new cx = cx + mx/k, new k = k·s (y is flipped, so my moves cy the other way).
    cx += mx / k;
    cy -= my / k;
    k *= s;
  }
  return { layers, silhouette, cx, cy, k, width: (bx1 - bx0) * s, height: (by1 - by0) * s, strokes, paths };
}

type Box = [number, number, number, number];

function gridBox(paths: Paths): Box {
  const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of paths)
    for (const q of p) {
      b[0] = Math.min(b[0], q.X);
      b[1] = Math.min(b[1], q.Y);
      b[2] = Math.max(b[2], q.X);
      b[3] = Math.max(b[3], q.Y);
    }
  return b;
}

const overlaps = (a: Box, b: Box) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/**
 * After a close (z), path data may go straight on drawing without a move: the next subpath starts where the
 * closed one began. Minifiers write this often; three's SVGLoader would carry on in the closed subpath, so a
 * zero move is put in to start the new one where the browser does.
 */
function newSubpathAfterClose(text: string) {
  return text.replace(/(\sd\s*=\s*)(["'])([^"']*)\2/g, (_m, pre: string, q: string, d: string) => `${pre}${q}${d.replace(/([zZ])[\s,]*(?=[LHVCSQTAlhvcsqta])/g, '$1m0 0')}${q}`);
}

/** A subpath as a polyline: straight runs stay two points, curves get as many as their bend needs. */
function flatten(sp: CurvePath, toUnit: (x: number, y: number) => [number, number], flatness: number): Ring {
  const out: Ring = [];
  const push = (x: number, y: number) => {
    const p = toUnit(x, y);
    const last = out[out.length - 1];
    if (!last || Math.abs(last[0] - p[0]) + Math.abs(last[1] - p[1]) > 1e-9) out.push(p);
  };
  for (const c of sp.curves as (Curve<Vector2> & { isLineCurve?: boolean; v1?: Vector2; v2?: Vector2 })[]) {
    if (c.isLineCurve && c.v1 && c.v2) {
      push(c.v1.x, c.v1.y);
      push(c.v2.x, c.v2.y);
      continue;
    }
    // Measure the curve's length and how far it turns from 16 samples, then pick a step whose chord stays within `flatness`.
    const probe: [number, number][] = [];
    for (let j = 0; j <= 16; j++) {
      const p = c.getPoint(j / 16);
      probe.push(toUnit(p.x, p.y));
    }
    let length = 0;
    let turn = 0;
    let prev: [number, number] | null = null;
    for (let j = 1; j <= 16; j++) {
      const dx = probe[j][0] - probe[j - 1][0];
      const dy = probe[j][1] - probe[j - 1][1];
      const l = Math.hypot(dx, dy);
      if (l < 1e-12) continue;
      length += l;
      if (prev) turn += Math.abs(Math.atan2(prev[0] * dy - prev[1] * dx, prev[0] * dx + prev[1] * dy));
      prev = [dx, dy];
    }
    if (length < 1e-9) continue;
    const radius = turn > 1e-6 ? length / turn : Infinity;
    const step = radius === Infinity || flatness >= radius ? Math.PI / 6 : Math.min(Math.PI / 6, 2 * Math.acos(1 - flatness / radius));
    const n = Math.max(1, Math.min(96, Math.ceil(turn / step)));
    for (let j = 0; j <= n; j++) {
      const p = c.getPoint(j / n);
      push(p.x, p.y);
    }
  }
  while (out.length > 1 && Math.abs(out[0][0] - out[out.length - 1][0]) + Math.abs(out[0][1] - out[out.length - 1][1]) < 1e-9) out.pop();
  return out;
}
