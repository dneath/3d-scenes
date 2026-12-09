// The document: everything needed to reproduce a scene from scratch.
// It is plain JSON so it can be undone, autosaved, and exported as a Look.
import type { GradientStop } from '../lib/color';
import { GENERATORS, GENERATOR_ORDER, type GeneratorId } from '../generators';
import { defaultsOf, type ParamDef, type Values } from './params';
import {
  ATMOSPHERE,
  BACKGROUND,
  COLOR,
  COMPOSITION,
  EFFECTS,
  FUZZ,
  GRADE,
  INTERACT,
  LIGHTING,
  LOGO,
  MATERIAL,
  MOTION,
  PATTERN,
  VIEW,
} from './sections';
import { defaultTimeline, sanitizeTimeline, type Timeline } from './timeline';

export type Vec3 = [number, number, number];
/** `height` is the visible world height for the isometric (orthographic) camera. */
export type CameraPose = { position: Vec3; target: Vec3; height?: number };

export type SectionKey =
  | 'composition'
  | 'color'
  | 'material'
  | 'pattern'
  | 'lighting'
  | 'background'
  | 'atmosphere'
  | 'effects'
  | 'grade'
  | 'view'
  | 'fuzz'
  | 'motion'
  | 'logo'
  | 'interact';

export const SECTION_DEFS: Record<SectionKey, ParamDef[]> = {
  composition: COMPOSITION,
  color: COLOR,
  material: MATERIAL,
  pattern: PATTERN,
  lighting: LIGHTING,
  background: BACKGROUND,
  atmosphere: ATMOSPHERE,
  effects: EFFECTS,
  grade: GRADE,
  view: VIEW,
  fuzz: FUZZ,
  motion: MOTION,
  logo: LOGO,
  interact: INTERACT,
};

/** The logo file travels with the document, so saved looks and look files keep it. */
export type LogoFile = { name: string; text: string };
export const MAX_LOGO_BYTES = 400_000;

export type Doc = {
  version: 1;
  seed: number;
  generator: GeneratorId;
  shape: Record<GeneratorId, Values>;
  colors: string[];
  stops: GradientStop[];
  camera: CameraPose;
  /** Your logo's SVG; null uses the sample mark. */
  logoFile: LogoFile | null;
  /** Keyframes for the camera, the model and the lights (see src/state/timeline.ts). */
  timeline: Timeline;
} & Record<SectionKey, Values>;

export const DEFAULT_CAMERA: CameraPose = { position: [0, 1.2, 15.5], target: [0, 0, 0] };

export function defaultDoc(): Doc {
  const shape = Object.fromEntries(GENERATOR_ORDER.map((id) => [id, defaultsOf(GENERATORS[id].params)])) as Record<
    GeneratorId,
    Values
  >;
  const sections = Object.fromEntries(
    (Object.keys(SECTION_DEFS) as SectionKey[]).map((k) => [k, defaultsOf(SECTION_DEFS[k])]),
  ) as Record<SectionKey, Values>;
  return {
    version: 1,
    seed: 4817,
    generator: 'folds',
    shape,
    colors: ['#1d46d3', '#0481e3', '#69bae2', '#a048dd', '#e8d8f4'],
    stops: [
      { color: '#dce7f2', pos: 0 },
      { color: '#c5d8e5', pos: 1 },
    ],
    camera: DEFAULT_CAMERA,
    logoFile: null,
    timeline: defaultTimeline(),
    ...sections,
  };
}

export type DeepPartialDoc = Partial<Omit<Doc, 'shape' | 'timeline'>> & { shape?: Partial<Record<GeneratorId, Values>>; timeline?: unknown };

/** Merge a partial doc (a Look, a saved file, older autosave) over a base, ignoring unknown keys. */
export function mergeDoc(base: Doc, patch: DeepPartialDoc | null | undefined): Doc {
  if (!patch || typeof patch !== 'object') return base;
  const out: Doc = { ...base, shape: { ...base.shape } };
  if (typeof patch.seed === 'number' && Number.isFinite(patch.seed)) out.seed = Math.round(patch.seed);
  if (typeof patch.generator === 'string' && patch.generator in GENERATORS) out.generator = patch.generator;
  if (patch.shape)
    for (const id of GENERATOR_ORDER) if (patch.shape[id]) out.shape[id] = { ...base.shape[id], ...clean(base.shape[id], patch.shape[id]) };
  if (Array.isArray(patch.colors)) {
    const colors = patch.colors.filter(isHex).slice(0, 8);
    if (colors.length) out.colors = colors;
  }
  if (Array.isArray(patch.stops)) {
    const stops = patch.stops
      .filter((s) => s && isHex(s.color) && typeof s.pos === 'number' && Number.isFinite(s.pos))
      .slice(0, 8)
      .map((s) => ({ color: s.color, pos: Math.min(1, Math.max(0, s.pos)) }));
    if (stops.length >= 2) out.stops = stops;
  }
  if (patch.camera && isVec3(patch.camera.position) && isVec3(patch.camera.target))
    out.camera = {
      position: patch.camera.position.slice(0, 3) as Vec3,
      target: patch.camera.target.slice(0, 3) as Vec3,
      ...(typeof patch.camera.height === 'number' && Number.isFinite(patch.camera.height) && patch.camera.height > 0 ? { height: patch.camera.height } : {}),
    };
  if (patch.logoFile === null) out.logoFile = null;
  else if (
    patch.logoFile &&
    typeof patch.logoFile.name === 'string' &&
    typeof patch.logoFile.text === 'string' &&
    patch.logoFile.text.length <= MAX_LOGO_BYTES &&
    /<svg[\s>]/i.test(patch.logoFile.text)
  )
    out.logoFile = { name: patch.logoFile.name.slice(0, 120), text: patch.logoFile.text };
  if (patch.timeline !== undefined) out.timeline = sanitizeTimeline(patch.timeline, base.timeline);
  for (const k of Object.keys(SECTION_DEFS) as SectionKey[]) {
    const p = patch[k];
    if (p && typeof p === 'object') out[k] = { ...base[k], ...clean(base[k], p) };
  }
  return out;
}

const isHex = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const isVec3 = (v: unknown): v is Vec3 => Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every((x) => typeof x === 'number' && Number.isFinite(x));

/** Keep only known keys whose value has the same type as the base value (files from elsewhere can't smuggle in strings). */
function clean(base: Values, v: Values): Values {
  const out: Values = {};
  for (const [k, x] of Object.entries(v)) {
    if (!(k in base) || typeof x !== typeof base[k]) continue;
    if (typeof x === 'number' && !Number.isFinite(x)) continue;
    out[k] = x;
  }
  return out;
}

export function aspectRatio(aspect: string): number {
  const [w, h] = aspect.split(':').map(Number);
  return w > 0 && h > 0 ? w / h : 16 / 9;
}
