// Logo ingestion. An SVG's fills become exact flat regions in a unit space
// (longest side 1, centered, y up): one per fill color, cut so no two colors
// overlap, plus the silhouette of everything (see ./outline). The silhouette
// is extruded into one solid with an inward rounded edge, and each color is
// printed on its face (see ./extrude). One distance field of the silhouette
// is built in the same unit space for the keep-out.
import type { BufferGeometry } from 'three';
import { buildField2D, type Field2D } from '../lib/sdf';
import { num, str, type Values } from '../state/params';
import { readOutline, type Poly } from './outline';
import { bevelField, buildSolid, colorIds } from './extrude';

export type ParsedLogo = {
  /** Visible face area per fill color, in paint order. */
  layers: { color: string; polys: Poly[] }[];
  /** Everything filled. */
  silhouette: Poly[];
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
  const o = readOutline(text);
  if (!o) return null;
  if (!o.layers.length) {
    return o.strokes ? { layers: [], silhouette: [], cx: 0, cy: 0, k: 1, width: 0, height: 0, field: buildField2D([]), strokeOnly: true } : null;
  }
  const field = buildField2D(
    o.silhouette.map((p) => [p.outer, ...p.holes]),
    320,
    0.9,
  );
  return { layers: o.layers, silhouette: o.silhouette, cx: o.cx, cy: o.cy, k: o.k, width: o.width, height: o.height, field, strokeOnly: false };
}

/** Thickness in logo units: Flat is a thin plate; the other treatments use the Depth slider. */
export function logoDepth(v: Values) {
  return str(v, 'treatment', 'flat') === 'flat' ? 0.025 : num(v, 'depth', 0.18);
}

export type LogoMeshPart = { color: string; cap: BufferGeometry; side: BufferGeometry };
/** One part per fill color (its face regions and its stretch of the sides), and the plain cap under the faces. */
export type LogoGeometry = { parts: LogoMeshPart[]; backing: BufferGeometry };

/** Built on first need per logo: the bevel's fine field and the color raster for the sides. */
const extras = new WeakMap<ParsedLogo, { field?: Field2D; colorAt?: (x: number, y: number) => number }>();

/**
 * The extruded logo in unit space. `depth` is the total thickness and `bevel` (0..1) how much of the
 * side is rounded.
 */
export function buildLogoGeometry(logo: ParsedLogo, depth: number, bevel: number): LogoGeometry {
  const ex = extras.get(logo) ?? {};
  extras.set(logo, ex);
  let b = 0;
  if (bevel * depth > 1e-4) {
    ex.field ??= bevelField(logo.silhouette);
    // An inset rounder than half the thinnest strokes would leave them no face; past that it eases off at the centerline.
    b = Math.min(bevel * depth * 0.45, ex.field.thinHalfWidth * 0.85);
  }
  if (logo.layers.length > 1) ex.colorAt ??= colorIds(logo.layers, logo.width, logo.height);
  const inset = b > 1e-4 ? b : 0;
  return buildSolid(logo.silhouette, logo.layers, { depth, inset, height: inset }, inset ? ex.field! : null, ex.colorAt ?? null);
}
