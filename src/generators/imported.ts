// Imported: your own SVG (extruded and beveled) or 3D model, arranged and
// then styled by the same palette, material and pattern controls.
import { BufferGeometry, Color, ExtrudeGeometry, type Shape } from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { createRng } from '../lib/rng';
import { bool, num, str, type Values } from '../state/params';
import { IMPORTED } from '../state/sections';
import type { SvgSource } from '../state/assets';
import { fitGeometries } from './geometry-utils';
import type { GeneratorDef, GenItem, Vec3 } from './types';
import type { Material } from 'three';

type Unit = { geometry: BufferGeometry; color?: string; material?: Material; name: string };

type ParsedSvg = { layers: { shapes: Shape[]; color: string }[]; strokeOnly: boolean };

const parseCache = new Map<string, ParsedSvg>();

export function parseSvg(text: string): ParsedSvg {
  const hit = parseCache.get(text);
  if (hit) return hit;
  const data = new SVGLoader().parse(text);
  const layers: ParsedSvg['layers'] = [];
  let strokes = 0;
  for (const path of data.paths) {
    const style = (path.userData?.style ?? {}) as { fill?: string; stroke?: string };
    if (style.fill === 'none' || style.fill === 'transparent') {
      if (style.stroke && style.stroke !== 'none') strokes++;
      continue;
    }
    const shapes = SVGLoader.createShapes(path);
    if (!shapes.length) continue;
    layers.push({ shapes, color: `#${(path.color ?? new Color(0x888888)).getHexString()}` });
  }
  const parsed = { layers, strokeOnly: layers.length === 0 && strokes > 0 };
  if (parseCache.size > 8) parseCache.clear();
  parseCache.set(text, parsed);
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

  const parsed = parseSvg(src.text);
  if (!parsed.layers.length) return [];

  // Measure in SVG units first so depth and bevel can be given in world units.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const l of parsed.layers)
    for (const s of l.shapes)
      for (const p of s.getPoints(8)) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const size = num(v, 'size', 5);
  const k = size / span; // world units per SVG unit
  const depth = num(v, 'depth', 0.4);
  const bevel = bool(v, 'bevel');
  const bevelSize = Math.min(num(v, 'bevelSize', 0.04), size * 0.05);
  const bevelThickness = num(v, 'bevelThickness', 0.05);
  const gap = num(v, 'layerGap', 0.02);

  const units: Unit[] = parsed.layers.map((layer, i) => {
    const geometry = new ExtrudeGeometry(layer.shapes, {
      depth: Math.max(0.0005, depth) / k,
      bevelEnabled: bevel && (bevelSize > 0 || bevelThickness > 0),
      bevelSize: bevelSize / k,
      bevelThickness: bevelThickness / k,
      bevelSegments: Math.round(num(v, 'bevelSegments', 4)),
      curveSegments: Math.round(num(v, 'curveSegments', 24)),
      steps: 1,
    });
    // SVG's Y axis points down: mirror, then restore winding so faces point out.
    geometry.scale(k, -k, k);
    flipWinding(geometry);
    geometry.translate(0, 0, i * gap);
    normalizeExtrudeUVs(geometry, size);
    return { geometry, color: layer.color, name: `Path ${i + 1}` };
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

function flipWinding(g: BufferGeometry) {
  const index = g.getIndex();
  if (index) {
    const a = index.array;
    for (let i = 0; i < a.length; i += 3) {
      const t = a[i + 1];
      a[i + 1] = a[i + 2];
      a[i + 2] = t;
    }
    index.needsUpdate = true;
  } else {
    for (const name of Object.keys(g.attributes)) {
      const attr = g.getAttribute(name);
      const s = attr.itemSize;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < attr.count; i += 3) {
        for (let c = 0; c < s; c++) {
          const t = arr[(i + 1) * s + c];
          arr[(i + 1) * s + c] = arr[(i + 2) * s + c];
          arr[(i + 2) * s + c] = t;
        }
      }
      attr.needsUpdate = true;
    }
  }
  g.computeVertexNormals();
}

/** ExtrudeGeometry's UVs are in raw shape units; rescale them to ~0..1 across the artwork. */
function normalizeExtrudeUVs(g: BufferGeometry, size: number) {
  const uv = g.getAttribute('uv');
  if (!uv) return;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < uv.count; i++) {
    min = Math.min(min, uv.getX(i), uv.getY(i));
    max = Math.max(max, uv.getX(i), uv.getY(i));
  }
  const span = max - min || 1;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - min) / span, (uv.getY(i) - min) / span);
  uv.needsUpdate = true;
  void size;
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
