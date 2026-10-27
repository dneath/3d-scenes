// Logo ingestion. An SVG's filled paths become one extruded mesh per fill
// color in a unit space (longest side 1, centered, y up, depth centered on
// z = 0), split into front/back caps and sides so the face can keep its exact
// color while the sides take a finish. One distance field of the whole mark
// is built in the same unit space for the keep-out.
//
// Holes come from three's fill-rule-aware ShapePath.toShapes(). The bevel is
// inset (bevelOffset = −bevelSize) so the outline never grows, and it is
// clamped by the mark's thinnest stroke so small counters stay open.
import { BufferAttribute, BufferGeometry, ExtrudeGeometry, type Shape } from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { buildField2D, type Contour, type Field2D } from '../lib/sdf';
import { num, str, type Values } from '../state/params';

export type ParsedLogo = {
  layers: { color: string; shapes: Shape[] }[];
  /** SVG units to unit space: x' = (x − cx)·k, y' = −(y − cy)·k. */
  cx: number;
  cy: number;
  k: number;
  /** Size of the mark in unit space (the longer side is 1). */
  width: number;
  height: number;
  field: Field2D;
  /** True when the file has only strokes, which can't be extruded. */
  strokeOnly: boolean;
};

const cache = new Map<string, ParsedLogo | null>();

export function parseLogo(text: string): ParsedLogo | null {
  if (cache.has(text)) return cache.get(text)!;
  let parsed: ParsedLogo | null = null;
  try {
    parsed = parse(text);
  } catch {
    parsed = null;
  }
  if (cache.size > 6) cache.clear();
  cache.set(text, parsed);
  return parsed;
}

function parse(text: string): ParsedLogo | null {
  const data = new SVGLoader().parse(text);
  const byColor = new Map<string, Shape[]>();
  let strokes = 0;
  for (const path of data.paths) {
    const style = (path.userData?.style ?? {}) as { fill?: string; stroke?: string };
    if (style.fill === 'none' || style.fill === 'transparent') {
      if (style.stroke && style.stroke !== 'none') strokes++;
      continue;
    }
    const shapes = path.toShapes();
    if (!shapes.length) continue;
    const color = `#${path.color.getHexString()}`;
    byColor.set(color, [...(byColor.get(color) ?? []), ...shapes]);
  }
  const layers = [...byColor].map(([color, shapes]) => ({ color, shapes }));
  if (!layers.length) {
    return strokes ? { layers: [], cx: 0, cy: 0, k: 1, width: 0, height: 0, field: buildField2D([]), strokeOnly: true } : null;
  }

  // Bounds over every outline point.
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const outlines = layers.flatMap((l) => l.shapes.map((s) => ({ outer: s.getPoints(16), holes: s.holes.map((h) => h.getPoints(16)) })));
  for (const o of outlines)
    for (const p of o.outer) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
  const w = x1 - x0;
  const h = y1 - y0;
  if (!(w > 0 && h > 0)) return null;
  const k = 1 / Math.max(w, h);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const toUnit = (pts: { x: number; y: number }[]): Contour => pts.map((p) => [(p.x - cx) * k, -(p.y - cy) * k]);
  const field = buildField2D(
    outlines.map((o) => [toUnit(o.outer), ...o.holes.map(toUnit)]),
    320,
    0.9,
  );
  return { layers, cx, cy, k, width: w * k, height: h * k, field, strokeOnly: false };
}

/** Thickness in logo units: Flat is a thin plate; the other treatments use the Depth slider. */
export function logoDepth(v: Values) {
  return str(v, 'treatment', 'flat') === 'flat' ? 0.025 : num(v, 'depth', 0.18);
}

export type LogoMeshPart = { color: string; cap: BufferGeometry; side: BufferGeometry };

/**
 * Extruded geometry per color in unit space. `depth` is the total thickness and `bevel` (0..1)
 * how much of the side is rounded; both are in unit space.
 */
export function buildLogoGeometry(logo: ParsedLogo, depth: number, bevel: number): LogoMeshPart[] {
  // An inset bevel deeper than half the thinnest stroke would cross itself.
  const b = Math.min(bevel * depth * 0.45, logo.field.thinHalfWidth * 0.85);
  const core = Math.max(depth * 0.02, depth - 2 * b);
  return logo.layers.map(({ color, shapes }) => {
    const g = new ExtrudeGeometry(shapes, {
      depth: core / logo.k,
      bevelEnabled: b > 1e-4,
      bevelThickness: b / logo.k,
      bevelSize: b / logo.k,
      bevelOffset: -b / logo.k,
      bevelSegments: 4,
      curveSegments: 24,
    });
    g.translate(-logo.cx, -logo.cy, -core / logo.k / 2);
    g.scale(logo.k, logo.k, logo.k);
    // SVG y runs down: a half turn about x flips it upright without mirroring the winding.
    g.rotateX(Math.PI);
    const parts = splitGroups(g);
    g.dispose();
    return { color, cap: parts[0], side: parts[1] ?? new BufferGeometry() };
  });
}

/** ExtrudeGeometry keeps caps in group 0 and sides in group 1; give each its own geometry. */
function splitGroups(g: BufferGeometry): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const groups = g.groups.length ? g.groups : [{ start: 0, count: g.getAttribute('position').count, materialIndex: 0 }];
  const byMaterial = new Map<number, { start: number; count: number }[]>();
  for (const gr of groups) byMaterial.set(gr.materialIndex ?? 0, [...(byMaterial.get(gr.materialIndex ?? 0) ?? []), gr]);
  for (const [mi, ranges] of [...byMaterial].sort((a, b) => a[0] - b[0])) {
    const geo = new BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const src = g.getAttribute(name) as BufferAttribute | undefined;
      if (!src) continue;
      const total = ranges.reduce((n, r) => n + r.count, 0);
      const arr = new Float32Array(total * src.itemSize);
      let o = 0;
      for (const r of ranges) {
        arr.set((src.array as Float32Array).subarray(r.start * src.itemSize, (r.start + r.count) * src.itemSize), o);
        o += r.count * src.itemSize;
      }
      geo.setAttribute(name, new BufferAttribute(arr, src.itemSize));
    }
    geo.computeBoundingSphere();
    out[mi] = geo;
  }
  return out;
}
