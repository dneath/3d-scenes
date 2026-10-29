// Surface materials: MeshPhysicalMaterial with the procedural pattern layer
// injected. GlTF export reads the standard PBR fields directly; the pattern
// layer is baked to textures at export time (see bake.ts).
import {
  BufferAttribute,
  Color,
  DoubleSide,
  FrontSide,
  MathUtils,
  MeshPhysicalMaterial,
  Vector2,
  Vector3,
  type BufferGeometry,
  type IUniform,
} from 'three';
import { createRng, hashString } from '../lib/rng';
import { mixHex, samplePalette, type RGB } from '../lib/color';
import type { GenItem } from '../generators';
import { GLASS_ROLES, type GlassRole } from '../generators/types';
import { bool, num, str, type Values } from '../state/params';
import { MOTION_VERTEX_GLSL, PATTERN_FN_GLSL, PATTERN_INDEX, PATTERN_UNIFORMS_GLSL } from './pattern-glsl';
import { FINISHES } from '../state/sections';

export type PatternUniforms = {
  sfPatType: IUniform<number>;
  sfPatRepeat: IUniform<Vector2>;
  sfPatRot: IUniform<number>;
  sfPatWeight: IUniform<number>;
  sfPatSoft: IUniform<number>;
  sfPatSeed: IUniform<number>;
  sfInk: IUniform<Color>;
  sfInkAmt: IUniform<number>;
  sfRelief: IUniform<number>;
  sfGloss: IUniform<number>;
  sfGlow: IUniform<number>;
  sfCut: IUniform<number>;
  sfOn: IUniform<number>;
  sfRim: IUniform<number>;
  sfRimColor: IUniform<Color>;
  sfRimPower: IUniform<number>;
  sfEdgeLight: IUniform<number>;
  sfEdgeColor: IUniform<Color>;
  sfPatFlow: IUniform<number>;
  sfPatOrbit: IUniform<Vector2>;
  sfTime: IUniform<number>;
  sfWave: IUniform<number>;
  sfWaveFreq: IUniform<number>;
  sfWaveDir: IUniform<Vector3>;
  sfWaveAxis: IUniform<Vector3>;
  sfWavePhase: IUniform<number>;
  sfWobble: IUniform<number>;
  sfWobbleFreq: IUniform<number>;
  /** The logo's center and view axis in world space, and the radius around it where motion settles (0: no logo). */
  sfLogoCenter: IUniform<Vector3>;
  sfLogoAxis: IUniform<Vector3>;
  sfLogoR: IUniform<number>;
};

export type SurfaceMaterial = MeshPhysicalMaterial & { userData: { sf: PatternUniforms; surface: true } };

export function createPatternUniforms(): PatternUniforms {
  return {
    sfPatType: { value: 0 },
    sfPatRepeat: { value: new Vector2(8, 8) },
    sfPatRot: { value: 0 },
    sfPatWeight: { value: 0.4 },
    sfPatSoft: { value: 0 },
    sfPatSeed: { value: 0 },
    sfInk: { value: new Color('#ffffff') },
    sfInkAmt: { value: 1 },
    sfRelief: { value: 0 },
    sfGloss: { value: 0 },
    sfGlow: { value: 0 },
    sfCut: { value: 0 },
    sfOn: { value: 0 },
    sfRim: { value: 0 },
    sfRimColor: { value: new Color('#ffffff') },
    sfRimPower: { value: 2.5 },
    sfEdgeLight: { value: 0 },
    sfEdgeColor: { value: new Color('#ffffff') },
    sfPatFlow: { value: 0 },
    sfPatOrbit: { value: new Vector2() },
    sfTime: { value: 0 },
    sfWave: { value: 0 },
    sfWaveFreq: { value: 0.1 },
    sfWaveDir: { value: new Vector3(1, 0, 0) },
    sfWaveAxis: { value: new Vector3(0, 1, 0) },
    sfWavePhase: { value: 0 },
    sfWobble: { value: 0 },
    sfWobbleFreq: { value: 0.3 },
    sfLogoCenter: { value: new Vector3() },
    sfLogoAxis: { value: new Vector3(0, 0, 1) },
    sfLogoR: { value: 0 },
  };
}

export function createSurfaceMaterial(): SurfaceMaterial {
  const mat = new MeshPhysicalMaterial() as SurfaceMaterial;
  const sf = createPatternUniforms();
  mat.userData = { sf, surface: true };
  mat.defines = { ...(mat.defines ?? {}), USE_UV: '' };
  mat.customProgramCacheKey = () => 'seedform-surface-v5';
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sf);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${MOTION_VERTEX_GLSL}\n#ifdef SF_EDGE\nattribute float edge;\nvarying float vSfEdge;\n#endif`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nvec3 sfDisp = sfMotion(position, objectNormal);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += sfDisp;\n#ifdef SF_EDGE\nvSfEdge = edge;\n#endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PATTERN_UNIFORMS_GLSL}\n${PATTERN_FN_GLSL}\n#ifdef SF_EDGE\nvarying float vSfEdge;\n#endif`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        float sfM = 0.0;
        float sfMs = 0.0;
        if (sfOn > 0.5 && sfPatType > 0.5) {
          sfM = sfPattern(vUv, 0.0);
          sfMs = sfRelief > 0.0 ? sfPattern(vUv, 0.12) : sfM;
          float sfCellAA;
          if (sfCut > 0.5 && sfPatternCell(vUv, 0.0, sfCellAA) > 0.5) discard;
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, sfInk, sfM * sfInkAmt);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + sfGloss * sfM, 0.02, 1.0);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        if (sfOn > 0.5 && sfRelief > 0.0) {
          vec2 sfD = vec2(dFdx(sfMs), dFdy(sfMs)) * sfRelief * 2.5;
          normal = sfPerturb(-vViewPosition, normal, sfD, faceDirection);
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance += sfInk * sfM * sfGlow;
        if (sfRim > 0.0) {
          // Fresnel edge glow: strongest where the surface turns away from the camera.
          float sfFacing = clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0);
          totalEmissiveRadiance += sfRimColor * pow(1.0 - sfFacing, sfRimPower) * sfRim;
        }
        #ifdef SF_EDGE
        if (sfEdgeLight > 0.0) {
          // A lit line along rounded ribbon edges, a touch brighter where the edge turns from the camera.
          float sfEdgeFacing = clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0);
          totalEmissiveRadiance += sfEdgeColor * sfEdgeLight * smoothstep(0.3, 1.0, vSfEdge) * (0.6 + 0.4 * (1.0 - sfEdgeFacing));
        }
        #endif`,
      );
  };
  return mat;
}

/** Colors that land on one item before lighting. */
export type ItemPaint = {
  base: Color; // linear
  baseHex: string;
  ink: Color;
  vertexColors: boolean;
  patterned: boolean;
  /** Takes the accent finish instead of the base finish. */
  accent: boolean;
  /** Grows fuzz shells. */
  fuzz: boolean;
  /** Fuzz tip and edge-glow colors resolved from the palette. */
  tipHex: string;
  rimHex: string;
};

const WHITE = new Color(1, 1, 1);

const isGlass = (it: GenItem) => !!it.finish && (GLASS_ROLES as readonly string[]).includes(it.finish);

/** How each glass role carries the palette color: surface whiteness, how much Glass tint pulls it back, and volume depth. */
const GLASS_TINT: Record<GlassRole, { white: number; tintTakes: number; paleVolume: number; reach: number }> = {
  glass: { white: 0.75, tintTakes: 0.6, paleVolume: 0.45, reach: 5 },
  clear: { white: 0.94, tintTakes: 0.3, paleVolume: 0.7, reach: 8 },
  shell: { white: 0.85, tintTakes: 0.45, paleVolume: 0.5, reach: 6 },
  gel: { white: 0.2, tintTakes: 0, paleVolume: 0.1, reach: 1.6 },
};

/** Material values for a glass piece; Glass frost only touches the frosted kind. */
function glassValues(role: GlassRole, base: Values): Values {
  const frost = num(base, 'glassFrost', 0.45);
  switch (role) {
    case 'glass': {
      // Frost scatters: rougher, and less transmission so frosted glass turns milky rather than dark;
      // a strong tint gives it more body, like colored acrylic.
      const tint = num(base, 'glassTint', 0.25);
      return { ...base, ...FINISHES.glass, roughness: 0.04 + frost * 0.5, transmission: 1 - frost * 0.35 - tint * 0.25, dispersion: 0.12, thickness: 0.8 + frost };
    }
    case 'clear':
      // A thin wall, like a soap bubble or a blown-glass rod: bright rims, a little film color, almost no body.
      return { ...base, ...FINISHES.glass, roughness: 0.02, transmission: 1, thickness: 0.12, ior: 1.45, dispersion: 0.2, iridescence: 0.45, filmThickness: 380 };
    case 'shell':
      return { ...base, ...FINISHES.glass, roughness: 0.08 + frost * 0.3, transmission: 0, opacity: 0.22 + frost * 0.15, clearcoat: 1, iridescence: 0.3, filmThickness: 460 };
    case 'gel':
      // Gel keeps Self glow, so colored layers can light up like edge-lit acrylic.
      return { ...base, ...FINISHES.glass, roughness: 0.18 + frost * 0.2, transmission: 0.88, thickness: 0.7, ior: 1.33, dispersion: 0, clearcoat: 0.6, sheen: 0.3, emissive: num(base, 'emissive', 0) };
  }
}

function pingpong(x: number) {
  const f = ((x % 2) + 2) % 2;
  return f > 1 ? 2 - f : f;
}

/**
 * Decide each item's color and write per-vertex gradients where the mode asks for them.
 * Returns geometries that were cloned (shared geometry needs its own color buffer) so the caller can dispose them.
 */
export function paintItems(
  items: GenItem[],
  colors: string[],
  colorVals: Values,
  pattern: Values,
  seed: number,
  bounds: { min: [number, number, number]; max: [number, number, number] },
  material: Values = {},
  fuzz: Values = {},
): { paints: ItemPaint[]; geometries: BufferGeometry[]; clones: BufferGeometry[] } {
  const mode = str(colorVals, 'mode', 'sequence');
  const offset = num(colorVals, 'offset', 0);
  const spread = num(colorVals, 'spread', 1);
  const jitter = num(colorVals, 'jitter', 0);
  const axis = str(colorVals, 'axis', 'y');
  const coverage = num(pattern, 'coverage', 1);
  const inkFrom = str(pattern, 'inkFrom', 'next');
  const patternOn = str(pattern, 'type', 'none') !== 'none';
  const n = Math.max(1, colors.length);
  const rng = createRng(seed, 'paint');
  const offIndex = Math.floor(offset * n);
  const gradientMode = mode === 'surface' || mode === 'spatial' || mode === 'shaded';
  const accentOn = str(material, 'accent', 'none') !== 'none';
  const accentShare = num(material, 'accentShare', 0.25);
  const fuzzOn = fuzz.enabled === true;
  const fuzzCount = Math.ceil(num(fuzz, 'share', 1) * items.filter((i) => i.role !== 'water' && i.role !== 'orbit').length - 1e-6);
  let fuzzed = 0;

  const usage = new Map<BufferGeometry, number>();
  for (const it of items) usage.set(it.geometry, (usage.get(it.geometry) ?? 0) + 1);

  const paints: ItemPaint[] = [];
  const geometries: BufferGeometry[] = [];
  const clones: BufferGeometry[] = [];

  items.forEach((it) => {
    // Offsets can be negative: wrap into the palette either way.
    let idx = (((it.index + offIndex) % n) + n) % n;
    let hex: string;
    if (it.sourceColor) {
      hex = it.sourceColor;
    } else if (mode === 'random') {
      idx = Math.floor(createRng(seed, `pick-${it.index}`)() * n);
      hex = colors[idx];
    } else if (mode === 'sequence') {
      const rgb = samplePalette(colors, pingpong(it.t + offset * 2));
      hex = rgbHex(rgb);
    } else {
      hex = colors[idx];
    }
    if (jitter > 0 && !it.sourceColor) hex = mixHex(hex, rng.chance(0.5) ? '#ffffff' : '#000000', rng.range(0, jitter * 0.35));

    let inkHex: string;
    if (inkFrom === 'custom') inkHex = str(pattern, 'inkColor', '#ffffff');
    else if (inkFrom === 'light') inkHex = mixHex(hex, '#ffffff', 0.78);
    else if (inkFrom === 'dark') inkHex = mixHex(hex, '#000000', 0.72);
    else inkHex = colors[(idx + 1) % n] ?? '#ffffff';

    const plain = it.role === 'water' || it.role === 'orbit';
    const glassy = isGlass(it);
    const onPieces = str(pattern, 'on', 'all');
    const covered = patternOn && hashUnit(seed, it.index) < coverage && (onPieces === 'all' || (onPieces === 'glass') === glassy);
    const accent = accentOn && !plain && !glassy && (it.role === 'hero' || it.finish === 'accent' || hashUnit(seed + 17, it.index) < accentShare);
    const fuzzHere = fuzzOn && !plain && it.role !== 'hero' && fuzzed < fuzzCount;
    if (fuzzHere) fuzzed++;
    const nextHex = colors[(idx + 1) % n] ?? '#ffffff';
    const tipFrom = str(fuzz, 'tipFrom', 'light');
    const tipHex = tipFrom === 'custom' ? str(fuzz, 'tipColor', '#d9f08a') : tipFrom === 'next' ? nextHex : mixHex(hex, '#ffffff', 0.45);
    const rimFrom = str(material, 'rimFrom', 'light');
    const rimHex = rimFrom === 'custom' ? str(material, 'rimColor', '#ffd27a') : rimFrom === 'next' ? nextHex : mixHex(hex, '#ffffff', 0.6);

    let geometry = it.geometry;
    // Glass pieces stay one pale tint: a gradient through glass reads as dirt, not color.
    const wantsVertexColors = gradientMode && !it.sourceColor && !plain && !glassy;
    if (wantsVertexColors) {
      if ((usage.get(geometry) ?? 0) > 1) {
        geometry = geometry.clone();
        clones.push(geometry);
      }
      const ramp = mode === 'shaded' ? [mixHex(hex, '#ffffff', 0.18), hex, mixHex(nextHex, hex, 0.35)] : colors;
      writeVertexColors(geometry, it, ramp, mode, axis, spread, offset, bounds);
    } else if (geometry.getAttribute('color') && (usage.get(geometry) ?? 0) <= 1) {
      geometry.deleteAttribute('color');
    }
    geometries.push(geometry);

    paints.push({
      base: wantsVertexColors ? WHITE.clone() : new Color(hex),
      baseHex: hex,
      ink: new Color(inkHex),
      vertexColors: wantsVertexColors,
      // Accent pieces stay plain so the hero reads as a different material, not the same print.
      patterned: covered && !accent,
      accent,
      fuzz: fuzzHere,
      tipHex,
      rimHex,
    });
  });
  return { paints, geometries, clones };
}

function rgbHex(rgb: RGB) {
  return `#${rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
}

function hashUnit(seed: number, index: number) {
  return (hashString(`${seed}:${index}:cover`) % 10000) / 10000;
}

function writeVertexColors(
  geometry: BufferGeometry,
  it: GenItem,
  colors: string[],
  mode: string,
  axis: string,
  spread: number,
  offset: number,
  bounds: { min: [number, number, number]; max: [number, number, number] },
) {
  const pos = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const out = new Float32Array(pos.count * 3);
  const c = new Color();
  // Pre-sample the palette into a small lookup table: per-vertex OKLab math is too slow.
  const LUT = 256;
  const lut = new Float32Array(LUT * 3);
  for (let k = 0; k < LUT; k++) {
    const [r, g, b] = samplePalette(colors, k / (LUT - 1));
    c.setRGB(r, g, b, 'srgb');
    lut[k * 3] = c.r;
    lut[k * 3 + 1] = c.g;
    lut[k * 3 + 2] = c.b;
  }
  const [px, py, pz] = it.position ?? [0, 0, 0];
  const s = typeof it.scale === 'number' ? it.scale : 1;
  const ai = axis === 'x' ? 0 : axis === 'z' ? 2 : 1;
  const lo = bounds.min[ai];
  const hi = bounds.max[ai];
  const cx = (bounds.min[0] + bounds.max[0]) / 2;
  const cy = (bounds.min[1] + bounds.max[1]) / 2;
  const cz = (bounds.min[2] + bounds.max[2]) / 2;
  const radius = Math.max(1e-3, Math.hypot(bounds.max[0] - cx, bounds.max[1] - cy, bounds.max[2] - cz));
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const gy0 = geometry.boundingBox?.min.y ?? -1;
  const gy1 = geometry.boundingBox?.max.y ?? 1;
  for (let i = 0; i < pos.count; i++) {
    let t: number;
    if (mode === 'shaded') {
      // Each object fades from a lifted top to a deeper base, the soft gradient of Fluent 3D illustrations.
      t = Math.min(1, Math.max(0, ((gy1 - pos.getY(i)) / Math.max(1e-4, gy1 - gy0)) * spread + offset * 0.5));
    } else if (mode === 'surface' && uv) {
      t = uv.getX(i) * spread + offset;
    } else {
      // Rotation is ignored here on purpose: gradients follow the world axis the user picked.
      const wx = pos.getX(i) * s + px;
      const wy = pos.getY(i) * s + py;
      const wz = pos.getZ(i) * s + pz;
      if (axis === 'radial') t = Math.hypot(wx - cx, wy - cy, wz - cz) / radius;
      else t = ([wx, wy, wz][ai] - lo) / Math.max(1e-3, hi - lo);
      t = t * spread + offset;
    }
    const k = Math.round(pingpong(t) * (LUT - 1)) * 3;
    out[i * 3] = lut[k];
    out[i * 3 + 1] = lut[k + 1];
    out[i * 3 + 2] = lut[k + 2];
  }
  geometry.setAttribute('color', new BufferAttribute(out, 3));
}

/** Push the Material + Pattern sections onto one surface material. */
export function applySurface(
  mat: SurfaceMaterial,
  base: Values,
  pattern: Values,
  paint: ItemPaint,
  item: GenItem,
  seed: number,
) {
  const accentFinish = FINISHES[str(base, 'accent', 'none')];
  const role = isGlass(item) ? (item.finish as GlassRole) : null;
  const m: Values = role ? glassValues(role, base) : paint.accent && accentFinish ? { ...base, ...accentFinish } : base;
  // See-through: glass gets smoother, thinner and lighter in the body, and lets all the light through, so
  // what's behind it shows sharply. Case walls (shells) are drawn as a thin film instead, so they thin out.
  const clear = role || num(m, 'transmission', 0) > 0 ? num(base, 'glassClarity', 0) : 0;
  const transmission = role === 'shell' ? num(m, 'transmission', 0) : MathUtils.lerp(num(m, 'transmission', 0), 1, clear);
  const opacity = role === 'shell' ? MathUtils.lerp(num(m, 'opacity', 1), 0.07, clear) : num(m, 'opacity', 1);
  const flat = bool(m, 'flat');
  const vertexColors = paint.vertexColors;
  const transparent = opacity < 0.999;
  const cut = bool(pattern, 'cutout') && paint.patterned;
  const side = item.doubleSided || cut || transparent || role === 'clear' ? DoubleSide : FrontSide;

  const edged = !!item.geometry.getAttribute('edge');
  if (
    mat.vertexColors !== vertexColors ||
    mat.flatShading !== flat ||
    mat.transparent !== transparent ||
    mat.side !== side ||
    (mat.defines?.SF_EDGE !== undefined) !== edged
  ) {
    mat.needsUpdate = true;
  }
  if (edged) mat.defines = { ...mat.defines, SF_EDGE: '' };
  else if (mat.defines?.SF_EDGE !== undefined) {
    const { SF_EDGE: _drop, ...rest } = mat.defines;
    mat.defines = rest;
  }
  mat.vertexColors = vertexColors;
  mat.flatShading = flat;
  mat.transparent = transparent;
  mat.side = side;
  mat.opacity = opacity;
  // Shells are cases you look into: they never hide what they hold.
  mat.depthWrite = role === 'shell' ? false : !transparent || opacity > 0.9;
  mat.wireframe = bool(m, 'wireframe');

  mat.color.copy(paint.base);
  if (role) {
    // Glass pieces: the palette color lives mostly in the volume, as much as Glass tint asks.
    const tint = num(base, 'glassTint', 0.25);
    const g = GLASS_TINT[role];
    mat.color.lerp(WHITE, g.white - g.tintTakes * tint);
    mat.attenuationColor.set(mixHex(paint.baseHex, '#ffffff', g.paleVolume * (1 - tint)));
    mat.attenuationDistance = Math.max(0.2, num(m, 'thickness', 1) * (g.reach - 3 * tint));
  } else if (transmission > 0) {
    // Glass reads as tinted light, not colored plastic: lift the surface color
    // toward white and let the palette color tint the volume instead.
    mat.color.lerp(WHITE, transmission * 0.55);
    mat.attenuationColor.set(paint.baseHex);
    mat.attenuationDistance = Math.max(0.4, num(m, 'thickness', 1) * 2.5);
  } else {
    mat.attenuationDistance = Infinity;
  }
  // Gel is colored acrylic: clearer means a smoother, sharper surface, but it keeps its color and body.
  if (clear > 0 && role !== 'gel') {
    mat.color.lerp(WHITE, clear * 0.7);
    mat.attenuationDistance *= 1 + clear * 8;
  }
  mat.roughness = MathUtils.lerp(num(m, 'roughness', 0.4), 0.01, clear);
  mat.metalness = num(m, 'metalness', 0);
  mat.clearcoat = num(m, 'clearcoat', 0);
  mat.clearcoatRoughness = Math.min(1, mat.roughness * 0.5);
  mat.transmission = transmission;
  mat.thickness = num(m, 'thickness', 1) * (1 - clear * 0.6);
  mat.ior = num(m, 'ior', 1.5);
  mat.dispersion = transmission > 0 ? num(m, 'dispersion', 0) * 5 * (1 - clear * 0.5) : 0;
  mat.iridescence = num(m, 'iridescence', 0);
  mat.iridescenceIOR = 1.35;
  mat.iridescenceThicknessRange = [100, num(m, 'filmThickness', 520)];
  mat.sheen = num(m, 'sheen', 0);
  mat.sheenRoughness = num(m, 'sheenRoughness', 0.4);
  mat.sheenColor.set(mixHex(paint.baseHex, '#ffffff', 0.55));
  mat.anisotropy = num(m, 'anisotropy', 0);
  mat.anisotropyRotation = Math.PI / 2;
  const glow = num(m, 'emissive', 0);
  mat.emissive.set(paint.baseHex);
  mat.emissiveIntensity = glow;
  mat.specularIntensity = 1;

  const sf = mat.userData.sf;
  const type = PATTERN_INDEX[str(pattern, 'type', 'none')] ?? 0;
  sf.sfOn.value = paint.patterned ? 1 : 0;
  sf.sfPatType.value = type;
  const scale = num(pattern, 'scale', 12);
  const aspect = Math.max(0.05, item.uvAspect ?? 1);
  // Whole repeats on both axes keep wrapped surfaces (spheres, tubes, ribbon sections) seamless.
  sf.sfPatRepeat.value.set(Math.max(1, Math.round(scale * aspect)), Math.max(1, Math.round(scale)));
  sf.sfPatRot.value = (num(pattern, 'rotation', 0) * Math.PI) / 180;
  sf.sfPatWeight.value = num(pattern, 'weight', 0.4);
  sf.sfPatSoft.value = num(pattern, 'softness', 0);
  sf.sfPatSeed.value = (seed % 997) * 0.37;
  sf.sfInk.value.copy(paint.ink);
  sf.sfInkAmt.value = num(pattern, 'ink', 1);
  sf.sfRelief.value = num(pattern, 'relief', 0);
  sf.sfGloss.value = num(pattern, 'gloss', 0);
  sf.sfGlow.value = num(pattern, 'glow', 0);
  sf.sfCut.value = cut ? 1 : 0;
  sf.sfRim.value = num(base, 'rimGlow', 0);
  sf.sfRimColor.value.set(paint.rimHex);
  sf.sfRimPower.value = num(base, 'rimPower', 2.5);
  sf.sfEdgeLight.value = num(base, 'edgeLight', 0);
  sf.sfEdgeColor.value.set(str(base, 'edgeColor', '#ffffff'));
}

export function createWaterMaterial(color: string): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    color: new Color(color),
    roughness: 0.04,
    metalness: 0.1,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.4,
    name: 'Water',
  });
}
