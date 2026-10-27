import type { BufferGeometry, Material } from 'three';
import type { ParamDef, Values } from '../state/params';
import type { ImportedAssets } from '../state/assets';

export type Vec3 = [number, number, number];

export type GlassRole = 'glass' | 'clear' | 'shell' | 'gel';
export const GLASS_ROLES: readonly GlassRole[] = ['glass', 'clear', 'shell', 'gel'];

export type GenItem = {
  geometry: BufferGeometry;
  position?: Vec3;
  rotation?: Vec3;
  scale?: number | Vec3;
  /** Place in the composition, 0..1. Drives Sequence coloring. */
  t: number;
  /** Stable ordinal for Cycle / Scatter coloring and pattern coverage. */
  index: number;
  /** World length of the U direction divided by the V direction, so pattern cells stay square. */
  uvAspect?: number;
  /** Sheets with no back face render both sides. */
  doubleSided?: boolean;
  /** Fill from an imported file, used when "Keep file colors" is on. */
  sourceColor?: string;
  sourceMaterial?: Material;
  /** Water and similar surfaces keep their own material. */
  role?: 'body' | 'hero' | 'water' | 'orbit';
  castShadow?: boolean;
  /** Ground and water: excluded from Float so the landscape stays put. */
  still?: boolean;
  /** Solid pieces that must keep their shape: a logo moves them aside rather than denting them. */
  rigid?: boolean;
  /**
   * How a rigid piece makes room for a logo: it slides aside (the default), or, in a dense
   * arrangement such as a wall where sliding would push it into its neighbors, it is left out,
   * opening a window around the logo.
   */
  makeRoom?: 'slide' | 'drop';
  /** Set by the keep-out on a piece left out to make room for the logo. */
  dropped?: boolean;
  /**
   * A finish the piece has by design, whatever the main finish is:
   * - glass: frosted or clear by Material → Glass frost, tinted by Glass tint (panels, arches, membranes)
   * - clear: always clear, thin-walled glass with a soap-film sheen (bubbles, glass outlines)
   * - shell: a thin transparent case you see colored pieces through (Strata casings)
   * - gel: translucent colored glass whose color deepens with thickness (Strata bands)
   * - accent: always the accent finish (gold spheres, wire frames)
   */
  finish?: GlassRole | 'accent';
  /** Pieces with the same group move together when a logo needs room (a casing and its contents). */
  group?: number;
  name?: string;
};

export type GenContext = {
  seed: number;
  assets: Pick<ImportedAssets, 'source' | 'version'>;
  /** A logo takes the center of the frame: generators drop their own centerpiece. */
  logo?: boolean;
};

export type GeneratorDef = {
  id: GeneratorId;
  name: string;
  blurb: string;
  params: ParamDef[];
  build: (v: Values, ctx: GenContext) => GenItem[];
};

export type GeneratorId = 'folds' | 'silk' | 'fluid' | 'stilllife' | 'stage' | 'strata' | 'horizon' | 'terraces' | 'sweeps' | 'imported';
