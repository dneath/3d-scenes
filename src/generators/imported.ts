// Imported: your own SVG (extruded and beveled) or 3D model, arranged and
// then styled by the same palette, material and pattern controls.
//
// Each filled path of the SVG becomes its own solid (see src/logo for how
// outlines are read and extruded), stacked forward by the layer gap. With no
// gap the paths are cut to what shows of them, so they sit flush as a mosaic
// instead of overlapping in one plane (which would flicker).
import { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '../lib/rng';
import { bool, num, str, type Values } from '../state/params';
import { IMPORTED } from '../state/sections';
import type { SvgSource } from '../state/assets';
import { readOutline, type Poly } from '../logo/outline';
import { bevelField, buildSolid } from '../logo/extrude';
import { fitGeometries } from './geometry-utils';
import type { GeneratorDef, GenItem, Vec3 } from './types';
import type { Material } from 'three';

type Unit = { geometry: BufferGeometry; color?: string; material?: Material; name: string };

type ParsedSvg = { layers: { color: string; own: Poly[]; visible: Poly[] }[]; strokeOnly: boolean };

const parseCache = new Map<string, ParsedSvg>();

/** Curve detail 4…64 as how far a flattened curve may stray (unit space): 24 is the logo's half-pixel standard. */
function flatnessFor(curveSegments: number) {
  return Math.min(0.02, Math.max(0.00003, 0.0004 * (24 / Math.max(1, curveSegments)) ** 2));
}

export function parseSvg(text: string, curveSegments = 24): ParsedSvg {
  const key = `${curveSegments}:${text}`;
  const hit = parseCache.get(key);
  if (hit) return hit;
  const o = readOutline(text, { flatness: flatnessFor(curveSegments), perPath: true });
  const parsed: ParsedSvg = { layers: o?.paths ?? [], strokeOnly: !!o && !o.layers.length && o.strokes > 0 };
  if (parseCache.size > 8) parseCache.clear();
  parseCache.set(key, parsed);
  return parsed;
}

const unitCache = new Map<string, Unit[]>();

function svgUnits(src: SvgSource, v: Values): Unit[] {
  const key = JSON.stringify([
    src.text.length,
    src.name,
    v.depth,
    v.bevel,
    v.bevelSize,
    v.bevelThickness,
    v.bevelSegments,
    v.curveSegments,
    v.layerGap,
    v.size,
  ]);
  const hit = unitCache.get(key);
  if (hit) return hit;

  const parsed = parseSvg(src.text, Math.round(num(v, 'curveSegments', 24)));
  if (!parsed.layers.length) return [];

  // The outline is in unit space (longest side 1); depth and bevel are given in world units.
  const size = num(v, 'size', 5);
  const depth = Math.max(0.0005, num(v, 'depth', 0.4));
  const bevel = bool(v, 'bevel');
  const bevelSize = bevel ? Math.min(num(v, 'bevelSize', 0.04), size * 0.05) : 0;
  const bevelThickness = bevel ? num(v, 'bevelThickness', 0.05) : 0;
  const gap = num(v, 'layerGap', 0.02);
  // Below about a hundredth of a percent of the artwork, a gap can't keep two faces apart on screen.
  const flush = gap < size * 0.002;

  const units: Unit[] = [];
  parsed.layers.forEach((layer, i) => {
    const polys = flush ? layer.visible : layer.own;
    if (!polys.length) return;
    const beveled = bevelSize > 0 && bevelThickness > 0;
    const field = beveled ? bevelField(polys) : null;
    const inset = field ? Math.min(bevelSize / size, field.thinHalfWidth * 0.85) : 0;
    const { parts, backing } = buildSolid(
      polys,
      [{ color: layer.color, polys }],
      { depth: (depth + 2 * bevelThickness) / size, inset, height: bevelThickness / size, segments: num(v, 'bevelSegments', 4) },
      field,
      null,
    );
    backing.dispose();
    const geometry = mergeGeometries([parts[0].cap, parts[0].side]) ?? parts[0].side;
    parts[0].cap.dispose();
    if (geometry !== parts[0].side) parts[0].side.dispose();
    geometry.scale(size, size, size);
    geometry.translate(0, 0, flush ? 0 : i * gap);
    units.push({ geometry, color: layer.color, name: `Path ${i + 1}` });
  });
  fitGeometries(
    units.map((u) => u.geometry),
    size,
  );
  if (unitCache.size > 6) {
    for (const us of unitCache.values()) us.forEach((u) => u.geometry.dispose());
    unitCache.clear();
  }
  unitCache.set(key, units);
  return units;
}

export const imported: GeneratorDef = {
  id: 'imported',
  name: 'Your file',
  blurb: 'SVG or 3D model',
  params: IMPORTED,
  build(v: Values, { seed, assets }) {
    const src = assets.source;
    const size = num(v, 'size', 5);
    let units: Unit[];
    let unitScale = 1;
    if (src.kind === 'svg') {
      units = svgUnits(src, v);
    } else {
      units = src.meshes.map((m) => ({ geometry: m.geometry, color: m.color, material: m.material, name: m.name }));
      unitScale = size; // model meshes are stored fitted to 1 unit
    }
    if (!units.length) return [];

    const rng = createRng(seed, 'imported');
    const arrange = str(v, 'arrange', 'single');
    const copies = arrange === 'single' ? 1 : Math.round(num(v, 'copies', 8));
    const spacing = num(v, 'spacing', 0.35);
    const twist = (num(v, 'twist', 6) * Math.PI) / 180;
    const jitter = num(v, 'scaleJitter', 0.3);
    const keepColors = bool(v, 'sourceColors');

    const items: GenItem[] = [];
    const cols = Math.ceil(Math.sqrt(copies * 1.5));
    const rows = Math.ceil(copies / cols);
    for (let c = 0; c < copies; c++) {
      let position: Vec3 = [0, 0, 0];
      let rotation: Vec3 = [0, 0, 0];
      let scale = unitScale;
      const mid = (copies - 1) / 2;
      if (arrange === 'stack') {
        position = [0, 0, (c - mid) * spacing];
        rotation = [0, 0, (c - mid) * twist];
        scale = unitScale * (1 - Math.abs(c - mid) * 0.015);
      } else if (arrange === 'radial') {
        const a = (c / copies) * Math.PI * 2;
        const R = size * (0.45 + spacing);
        position = [Math.cos(a) * R, Math.sin(a) * R, 0];
        rotation = [0, 0, a + c * twist];
        scale = unitScale * 0.45;
      } else if (arrange === 'scatter') {
        const reach = size * (0.9 + spacing);
        position = [rng.range(-1, 1) * reach * 1.4, rng.range(-1, 1) * reach * 0.7, rng.range(-1, 1) * reach * 0.6];
        rotation = [rng.range(-Math.PI, Math.PI), rng.range(-Math.PI, Math.PI), rng.range(-Math.PI, Math.PI)];
        scale = (unitScale * (1 - jitter * rng() * 0.8)) / Math.sqrt(copies) * 1.6;
      } else if (arrange === 'grid') {
        const cell = (size * (1 + spacing)) / Math.max(cols, rows) * 1.2;
        const cx = c % cols;
        const cy = Math.floor(c / cols);
        position = [(cx - (cols - 1) / 2) * cell, ((rows - 1) / 2 - cy) * cell, 0];
        scale = ((unitScale * cell) / size) * 0.85 * (1 - jitter * rng() * 0.6);
        rotation = [0, 0, rng.range(-1, 1) * jitter * 0.5];
      }
      units.forEach((u, m) => {
        items.push({
          geometry: u.geometry,
          position,
          rotation,
          scale,
          t: copies > 1 ? c / (copies - 1) : units.length > 1 ? m / (units.length - 1) : 0.5,
          index: copies > 1 ? c : m,
          uvAspect: 1,
          sourceColor: keepColors ? u.color : undefined,
          sourceMaterial: keepColors ? u.material : undefined,
          castShadow: true,
          name: copies > 1 ? `${u.name} · copy ${c + 1}` : u.name,
        });
      });
    }
    return items;
  },
};

/** Geometry shared between copies must only be disposed once, and cached SVG units never by the scene. */
export function isCachedGeometry(g: BufferGeometry) {
  for (const us of unitCache.values()) if (us.some((u) => u.geometry === g)) return true;
  return false;
}
