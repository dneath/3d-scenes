// Shuffle: re-rolls every unlocked group within the ranges its parameter
// definitions allow, and keeps colors legible against the backdrop.
import { averageHex, generatePalette, luminance, mixHex } from '../lib/color';
import { createRng, randomSeed, type Rng } from '../lib/rng';
import { GENERATORS } from '../generators';
import type { Doc } from './doc';
import { PALETTES } from './looks';
import type { ParamDef, Values } from './params';
import { ATMOSPHERE, BACKGROUND, EFFECTS, ENV_PRESETS, FINISHES, FUZZ, GRADE, LIGHTING, MATERIAL, PATTERN } from './sections';

export type LockKey = 'shape' | 'palette' | 'material' | 'pattern' | 'lighting' | 'world' | 'lens';

export const LOCK_LABELS: Record<LockKey, string> = {
  shape: 'Shape',
  palette: 'Palette',
  material: 'Material',
  pattern: 'Pattern & fuzz',
  lighting: 'Light',
  world: 'Backdrop & atmosphere',
  lens: 'Effects & grade',
};

export function randomizeValues(defs: ParamDef[], current: Values, rng: Rng): Values {
  const out: Values = { ...current };
  for (const d of defs) {
    if (d.type === 'range') {
      if (d.rand === false) continue;
      const [lo, hi] = d.rand ?? [d.min, d.max];
      let x = rng.range(lo, hi);
      if (d.step) x = Math.round(x / d.step) * d.step;
      out[d.key] = Math.min(d.max, Math.max(d.min, Number(x.toFixed(4))));
    } else if (d.type === 'toggle') {
      if (d.rand === false) continue;
      out[d.key] = rng.chance(typeof d.rand === 'number' ? d.rand : 0.5);
    } else if (d.type === 'select') {
      if (d.rand === false) continue;
      out[d.key] = rng.pick(d.rand ?? d.options.map((o) => o.value));
    }
  }
  return out;
}

export function shuffleDoc(doc: Doc, locks: Record<LockKey, boolean>): Doc {
  const rng = createRng(randomSeed(), 'shuffle');
  const next: Doc = { ...doc, shape: { ...doc.shape } };

  if (!locks.shape) {
    next.seed = randomSeed();
    const gen = GENERATORS[doc.generator];
    next.shape[doc.generator] = randomizeValues(gen.params, doc.shape[doc.generator], rng);
  }

  if (!locks.palette) {
    next.colors = rng.chance(0.6) ? [...rng.pick(PALETTES).colors] : generatePalette(rng, rng.int(3, 6));
    if (rng.chance(0.3)) next.colors.reverse();
    next.color = { ...doc.color, mode: rng.pick(['cycle', 'random', 'sequence', 'sequence', 'surface', 'spatial']), offset: rng.chance(0.5) ? 0 : rng.range(0, 1), jitter: rng.range(0, 0.15) };
    next.color.axis = rng.pick(['x', 'y', 'z', 'radial']);
  }

  if (!locks.material) {
    const finish = rng.pick(['matte', 'satin', 'satin', 'gloss', 'gloss', 'glass', 'frosted', 'metal', 'pearl', 'velvet', 'wax']);
    const base: Values = { ...doc.material, ...randomizeValues(MATERIAL, doc.material, rng), ...FINISHES[finish], finish };
    base.roughness = Math.min(1, Math.max(0, Number(base.roughness) + rng.range(-0.12, 0.12)));
    next.material = base;
  }

  if (!locks.pattern) {
    next.pattern = randomizeValues(PATTERN, doc.pattern, rng);
    next.fuzz = randomizeValues(FUZZ, doc.fuzz, rng);
    if (next.pattern.cutout === true && Number(next.material.transmission) > 0) next.pattern.cutout = false;
  }

  if (!locks.lighting) {
    const l = randomizeValues(LIGHTING, doc.lighting, rng);
    l.env = rng.pick(ENV_PRESETS.map(([v]) => v));
    l.keyAzimuth = rng.range(-120, 120);
    l.keyColor = rng.pick(['#fff4e6', '#ffffff', '#ffe2c2', '#eaf1ff']);
    l.rimColor = mixHex(rng.pick(next.colors), '#ffffff', 0.6);
    l.gel = rng.chance(0.7) ? '#ffffff' : mixHex(rng.pick(next.colors), '#ffffff', 0.5);
    next.lighting = l;
  }

  if (!locks.world) {
    const bg = randomizeValues(BACKGROUND, doc.background, rng);
    const avg = averageHex(next.colors);
    // Put the backdrop on the far side of the palette's lightness.
    const dark = luminance(avg) > 0.3 ? rng.chance(0.75) : rng.chance(0.25);
    const anchor = rng.pick(next.colors);
    const end = dark ? '#06070a' : '#f7f5f2';
    const near = mixHex(anchor, end, dark ? 0.8 : 0.82);
    const far = mixHex(rng.pick(next.colors), end, dark ? 0.6 : 0.65);
    bg.color = near;
    bg.angle = rng.pick([180, 160, 135, 200, 90]);
    next.stops =
      bg.type === 'aurora'
        ? next.colors.slice(0, 4).map((c, i, arr) => ({ color: mixHex(c, end, 0.35), pos: i / Math.max(1, arr.length - 1) }))
        : [
            { color: near, pos: 0 },
            { color: far, pos: 1 },
          ];
    next.background = bg;
    const atmo = randomizeValues(ATMOSPHERE, doc.atmosphere, rng);
    atmo.particleColor = mixHex(rng.pick(next.colors), '#ffffff', 0.7);
    next.atmosphere = atmo;
  }

  if (!locks.lens) {
    next.effects = randomizeValues(EFFECTS, doc.effects, rng);
    next.grade = randomizeValues(GRADE, doc.grade, rng);
  }
  return next;
}
