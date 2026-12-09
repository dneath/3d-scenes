// Parameter definitions for every styling section (the shape sections live
// beside their generators in src/generators).
import { color, range, select, toggle, type ParamDef, type Values } from './params';

const deg = { unit: '°', step: 1, digits: 0 } as const;

export const COMPOSITION: ParamDef[] = [
  range('rotX', 'Tilt', -180, 180, 0, { ...deg, bipolar: true, rand: [-25, 25] }),
  range('rotY', 'Turn', -180, 180, 0, { ...deg, bipolar: true, rand: [-60, 60] }),
  range('rotZ', 'Roll', -180, 180, 0, { ...deg, bipolar: true, rand: [-20, 20] }),
  range('scale', 'Scale', 0.3, 2.5, 1, { step: 0.01, rand: false }),
  range('lift', 'Lift', -3, 3, 0, { step: 0.01, bipolar: true, rand: false }),
];

export const COLOR: ParamDef[] = [
  select(
    'mode',
    'Assign',
    [
      ['cycle', 'Cycle'],
      ['random', 'Scatter'],
      ['sequence', 'Sequence'],
      ['surface', 'Along surface'],
      ['spatial', 'Across space'],
      ['shaded', 'Shaded'],
    ],
    'sequence',
    { hint: 'How palette colors land on objects. Sequence blends through the palette object by object; Along surface paints each object end to end; Across space sweeps one gradient through the whole scene; Shaded gives each object a soft top-to-bottom blend, like Fluent illustrations.' },
  ),
  select(
    'axis',
    'Axis',
    [
      ['x', 'X'],
      ['y', 'Y'],
      ['z', 'Z'],
      ['radial', 'Radial'],
    ],
    'y',
    { display: 'segmented', when: (v) => v.mode === 'spatial' },
  ),
  range('offset', 'Offset', 0, 1, 0, { step: 0.01, hint: 'Rotates where the palette starts.' }),
  range('spread', 'Spread', 0.2, 3, 1, {
    step: 0.01,
    when: (v) => v.mode === 'surface' || v.mode === 'spatial' || v.mode === 'shaded',
    hint: 'How many times the gradient runs across each object or the scene.',
  }),
  range('jitter', 'Jitter', 0, 1, 0, { step: 0.01, rand: [0, 0.3], hint: 'Small per-object lightness variation.' }),
];

export const FINISHES: Record<string, Record<string, number | boolean>> = {
  matte: { roughness: 0.85, metalness: 0, clearcoat: 0, transmission: 0, iridescence: 0, sheen: 0, emissive: 0, opacity: 1, anisotropy: 0, subsurface: 0 },
  satin: { roughness: 0.38, metalness: 0, clearcoat: 0.2, transmission: 0, iridescence: 0, sheen: 0.8, sheenRoughness: 0.35, emissive: 0, opacity: 1, anisotropy: 0, subsurface: 0 },
  silk: { roughness: 0.3, metalness: 0, clearcoat: 0, transmission: 0, iridescence: 0, sheen: 0.7, sheenRoughness: 0.3, emissive: 0, opacity: 1, anisotropy: 0.85, subsurface: 0 },
  gloss: { roughness: 0.12, metalness: 0, clearcoat: 1, transmission: 0, iridescence: 0, sheen: 0, emissive: 0, opacity: 1, anisotropy: 0, subsurface: 0 },
  glass: { roughness: 0.06, metalness: 0, clearcoat: 1, transmission: 1, thickness: 1.2, ior: 1.5, dispersion: 0.25, iridescence: 0, sheen: 0, emissive: 0, opacity: 1, anisotropy: 0, subsurface: 0 },
  frosted: { roughness: 0.42, metalness: 0, clearcoat: 0.3, transmission: 1, thickness: 2, ior: 1.45, dispersion: 0.1, iridescence: 0, sheen: 0, emissive: 0, opacity: 1, anisotropy: 0, subsurface: 0 },
  metal: { roughness: 0.22, metalness: 1, clearcoat: 0, transmission: 0, iridescence: 0, sheen: 0, emissive: 0, opacity: 1, anisotropy: 0, subsurface: 0 },
  pearl: { roughness: 0.25, metalness: 0.1, clearcoat: 1, transmission: 0, iridescence: 1, filmThickness: 520, sheen: 0, emissive: 0, opacity: 1, anisotropy: 0, subsurface: 0 },
  wax: { roughness: 0.48, metalness: 0, clearcoat: 0.25, transmission: 0, iridescence: 0, sheen: 0.25, sheenRoughness: 0.5, emissive: 0, opacity: 1, anisotropy: 0, subsurface: 0.7 },
  velvet: { roughness: 1, metalness: 0, clearcoat: 0, transmission: 0, iridescence: 0, sheen: 1, sheenRoughness: 0.75, emissive: 0, opacity: 1, anisotropy: 0, subsurface: 0 },
  neon: { roughness: 0.4, metalness: 0, clearcoat: 0, transmission: 0, iridescence: 0, sheen: 0, emissive: 2.2, opacity: 1, anisotropy: 0, subsurface: 0 },
};

const transmissive = (v: Record<string, unknown>) => Number(v.transmission) > 0;

export const MATERIAL: ParamDef[] = [
  select(
    'finish',
    'Finish',
    Object.keys(FINISHES).map((k) => [k, k[0].toUpperCase() + k.slice(1)] as [string, string]),
    'satin',
    { hint: 'Loads a starting point. Every slider below stays editable.' },
  ),
  range('roughness', 'Roughness', 0, 1, 0.38, { step: 0.01 }),
  range('metalness', 'Metalness', 0, 1, 0, { step: 0.01, rand: false }),
  range('clearcoat', 'Clearcoat', 0, 1, 0.2, { step: 0.01 }),
  range('transmission', 'Transmission', 0, 1, 0, { step: 0.01, rand: false, hint: 'Light passing through. 1 is clear glass.' }),
  range('thickness', 'Thickness', 0, 5, 1.2, { step: 0.01, when: transmissive }),
  range('ior', 'IOR', 1, 2.33, 1.5, { step: 0.01, when: transmissive, hint: 'Index of refraction. Water 1.33, glass 1.5, diamond 2.4.' }),
  range('dispersion', 'Dispersion', 0, 1, 0.25, { step: 0.01, when: transmissive, hint: 'Splits light into rainbow fringes inside glass.' }),
  range('iridescence', 'Iridescence', 0, 1, 0, { step: 0.01, rand: false }),
  range('filmThickness', 'Film', 100, 1200, 520, {
    step: 1,
    unit: 'nm',
    digits: 0,
    when: (v) => Number(v.iridescence) > 0,
    hint: 'Thin-film thickness; shifts the iridescent hue.',
  }),
  range('sheen', 'Sheen', 0, 1, 0.8, { step: 0.01, hint: 'Soft fabric-like glow at grazing angles.' }),
  range('sheenRoughness', 'Sheen spread', 0, 1, 0.35, { step: 0.01, when: (v) => Number(v.sheen) > 0 }),
  range('subsurface', 'Translucency', 0, 1, 0, {
    step: 0.01,
    rand: false,
    hint: 'Light sinks into the surface and glows back out, like wax, soap, jade or coral. Thin parts glow most when lit from behind. Glass ignores it.',
  }),
  select(
    'scatterFrom',
    'Glow color',
    [
      ['deep', 'Deeper own color'],
      ['custom', 'Custom'],
    ],
    'deep',
    { when: (v) => Number(v.subsurface) > 0, hint: 'The color light takes on inside. Deeper own color is richer and, on pale surfaces, warmer.' },
  ),
  color('scatterColor', 'Glow tint', '#ff8a6b', { when: (v) => Number(v.subsurface) > 0 && v.scatterFrom === 'custom' }),
  range('anisotropy', 'Anisotropy', 0, 1, 0, { step: 0.01, rand: false, hint: 'Stretches highlights along the surface like brushed metal or woven silk.' }),
  range('emissive', 'Self glow', 0, 4, 0, { step: 0.01, rand: false }),
  range('rimGlow', 'Edge glow', 0, 4, 0, { step: 0.01, rand: [0, 0.6], hint: 'Lights silhouettes and folding edges from within, like embers or backlit fabric.' }),
  select(
    'rimFrom',
    'Edge color',
    [
      ['light', 'Lighter'],
      ['next', 'Next in palette'],
      ['custom', 'Custom'],
    ],
    'light',
    { when: (v) => Number(v.rimGlow) > 0 },
  ),
  color('rimColor', 'Edge tint', '#ffd27a', { when: (v) => Number(v.rimGlow) > 0 && v.rimFrom === 'custom' }),
  range('rimPower', 'Edge width', 0.5, 8, 2.5, { step: 0.01, when: (v) => Number(v.rimGlow) > 0, hint: 'Lower values spread the glow further across the surface.' }),
  range('edgeLight', 'Edge light', 0, 3, 0, {
    step: 0.01,
    rand: false,
    hint: 'A fine bright line along the rounded edges of Folds ribbons, like light catching the edge of black paper.',
  }),
  color('edgeColor', 'Edge light color', '#ffffff', { when: (v) => Number(v.edgeLight) > 0 }),
  select(
    'accent',
    'Accent finish',
    [['none', 'None'], ...Object.keys(FINISHES).map((k) => [k, k[0].toUpperCase() + k.slice(1)] as [string, string])],
    'none',
    { rand: ['none', 'none', 'glass', 'gloss', 'pearl', 'metal'], hint: 'A second finish for some objects, for contrast. The hero object (orb, sun, largest form) takes it first. Accent objects skip the pattern.' },
  ),
  range('accentShare', 'Accent share', 0, 1, 0.25, { step: 0.01, when: (v) => v.accent !== 'none', rand: [0.1, 0.4] }),
  range('glassFrost', 'Glass frost', 0, 1, 0.45, {
    step: 0.01,
    rand: [0, 0.8],
    hint: 'For pieces that are glass by design: Stage arches and panels, Strata casings, Fluid membranes. 0 is clear glass. Bubbles stay clear.',
  }),
  range('glassTint', 'Glass tint', 0, 1, 0.25, {
    step: 0.01,
    rand: [0.1, 0.7],
    hint: 'How much of its palette color glass keeps. Low is clear glass with a hint of color; high is colored acrylic.',
  }),
  range('glassClarity', 'See-through', 0, 1, 0, {
    step: 0.01,
    rand: false,
    hint: 'How clearly you can see through glass, whether it comes from the finish or the piece is glass by design: higher is smoother, thinner and lighter in the body, so what sits behind it shows sharply. 0 keeps the glass as the finish, frost and tint set it.',
  }),
  range('opacity', 'Opacity', 0.05, 1, 1, { step: 0.01, rand: false }),
  toggle('flat', 'Faceted', false, { rand: 0.05 }),
  toggle('wireframe', 'Wireframe', false, { rand: false }),
];

export const PATTERN_TYPES: [string, string][] = [
  ['none', 'None'],
  ['stripes', 'Stripes'],
  ['dots', 'Dots'],
  ['grid', 'Grid'],
  ['checker', 'Checker'],
  ['waves', 'Waves'],
  ['rings', 'Rings'],
  ['diamonds', 'Diamonds'],
  ['hatch', 'Hatch'],
  ['noise', 'Mottle'],
];

const patterned = (v: Record<string, unknown>) => v.type !== 'none';

export const PATTERN: ParamDef[] = [
  select('type', 'Pattern', PATTERN_TYPES, 'none', { rand: ['none', 'none', 'stripes', 'dots', 'grid', 'waves', 'rings', 'noise'] }),
  range('scale', 'Frequency', 1, 80, 12, { step: 0.5, when: patterned, rand: [4, 40], hint: 'Repeats across the short side of each object.' }),
  range('rotation', 'Angle', -180, 180, 0, { ...deg, bipolar: true, when: patterned, rand: [-45, 45] }),
  range('weight', 'Weight', 0.02, 0.98, 0.4, { step: 0.01, when: patterned, rand: [0.15, 0.7], hint: 'Line thickness or dot size.' }),
  range('softness', 'Softness', 0, 1, 0.05, { step: 0.01, when: patterned, rand: [0, 0.3] }),
  range('coverage', 'Coverage', 0, 1, 1, {
    step: 0.01,
    when: patterned,
    rand: [0.4, 1],
    hint: 'Share of objects that carry the pattern. The seed decides which.',
  }),
  select(
    'on',
    'On',
    [
      ['all', 'All pieces'],
      ['solid', 'Solid pieces'],
      ['glass', 'Glass pieces'],
    ],
    'all',
    { display: 'segmented', when: patterned, rand: false, hint: 'Which pieces may carry the pattern: everything, everything but glass, or only glass (ribbed casings, dotted membranes).' },
  ),
  select(
    'inkFrom',
    'Ink',
    [
      ['next', 'Next in palette'],
      ['light', 'Light'],
      ['dark', 'Dark'],
      ['custom', 'Custom'],
    ],
    'next',
    { when: patterned },
  ),
  color('inkColor', 'Ink color', '#ffffff', { when: (v) => patterned(v) && v.inkFrom === 'custom' }),
  range('ink', 'Print', 0, 1, 1, { step: 0.01, when: patterned, rand: [0.3, 1], hint: 'How strongly the ink color prints.' }),
  range('relief', 'Relief', 0, 1, 0, { step: 0.01, when: patterned, rand: [0, 0.6], hint: 'Embosses the pattern into the surface.' }),
  range('gloss', 'Gloss shift', -1, 1, 0, { step: 0.01, bipolar: true, when: patterned, rand: [-0.5, 0.5], hint: 'Makes the pattern shinier (−) or more matte (+) than the surface.' }),
  range('glow', 'Glow', 0, 4, 0, { step: 0.01, when: patterned, rand: false, hint: 'Lights the pattern from within. Pairs with Bloom.' }),
  toggle('cutout', 'Cut out', false, { when: patterned, rand: 0.08, hint: 'Punches the pattern through the surface.' }),
];

export const ENV_PRESETS: [string, string][] = [
  ['softbox', 'Softbox'],
  ['strips', 'Rim strips'],
  ['golden', 'Golden hour'],
  ['neon', 'Neon gels'],
  ['overcast', 'Overcast'],
  ['dusk', 'Dusk'],
  ['seamless', 'Seamless'],
];

export const LIGHTING: ParamDef[] = [
  select('env', 'Studio', ENV_PRESETS, 'softbox', { hint: 'The light rig the surfaces reflect.' }),
  range('envIntensity', 'Reflections', 0, 3, 1, { step: 0.01, rand: [0.6, 1.6] }),
  range('envRotation', 'Rig turn', -180, 180, 0, { ...deg, bipolar: true }),
  color('gel', 'Gel', '#ffffff', { hint: 'Tints the reflected rig lights.' }),
  range('keyIntensity', 'Key', 0, 8, 2.2, { step: 0.01, rand: [1, 4] }),
  range('keyAzimuth', 'Key around', -180, 180, -40, { ...deg, bipolar: true }),
  range('keyElevation', 'Key height', 0, 90, 45, { ...deg, rand: [15, 75] }),
  color('keyColor', 'Key color', '#fff4e6'),
  toggle('shadows', 'Shadows', true, { rand: false }),
  range('shadowSoftness', 'Shadow soft', 0, 1, 0.5, { step: 0.01, when: (v) => v.shadows === true }),
  range('contactShade', 'Contact shade', 0, 1, 0, {
    step: 0.01,
    rand: false,
    hint: 'Soft shade in creases, between crowded strands and where forms touch. Smooths edges after drawing instead of during, so the finest strands can shimmer a little while moving.',
  }),
  range('contactReach', 'Shade reach', 0, 1, 0.35, { step: 0.01, rand: false, when: (v) => Number(v.contactShade) > 0, hint: 'How far from a crease the shade spreads.' }),
  range('rimIntensity', 'Rim', 0, 8, 1.5, { step: 0.01, rand: [0, 4] }),
  color('rimColor', 'Rim color', '#cfe3ff'),
  range('fillIntensity', 'Fill', 0, 2, 0.35, { step: 0.01, rand: [0.1, 0.8] }),
  color('fillColor', 'Fill color', '#dfe6ff'),
];

export const BACKGROUND: ParamDef[] = [
  select(
    'type',
    'Backdrop',
    [
      ['solid', 'Solid'],
      ['gradient', 'Gradient'],
      ['aurora', 'Aurora'],
      ['image', 'Image'],
      ['studio', 'Studio'],
      ['transparent', 'Transparent'],
    ],
    'gradient',
    { rand: ['solid', 'gradient', 'gradient', 'aurora'] },
  ),
  color('color', 'Color', '#e9e4de', { when: (v) => v.type === 'solid' }),
  select(
    'gradType',
    'Shape',
    [
      ['linear', 'Linear'],
      ['radial', 'Radial'],
      ['angular', 'Angular'],
      ['diamond', 'Diamond'],
    ],
    'linear',
    { display: 'segmented', when: (v) => v.type === 'gradient', rand: ['linear', 'linear', 'radial', 'radial', 'angular', 'diamond'] },
  ),
  range('angle', 'Angle', -180, 180, 180, {
    ...deg,
    bipolar: true,
    when: (v) => v.type === 'gradient' && (v.gradType === 'linear' || v.gradType === 'angular'),
  }),
  range('centerY', 'Center', 0, 1, 0.45, { step: 0.01, when: (v) => v.type === 'gradient' && v.gradType !== 'linear' }),
  range('auroraSoftness', 'Softness', 0, 1, 0.6, { step: 0.01, when: (v) => v.type === 'aurora' }),
  range('auroraScale', 'Field size', 0.2, 1.5, 0.7, { step: 0.01, when: (v) => v.type === 'aurora' }),
  range('imageBlur', 'Blur', 0, 60, 0, { step: 0.5, unit: 'px', digits: 1, when: (v) => v.type === 'image', rand: false }),
  range('imageDim', 'Brightness', -1, 1, 0, { step: 0.01, bipolar: true, when: (v) => v.type === 'image', rand: false }),
  range('studioBlur', 'Blur', 0, 1, 0.6, { step: 0.01, when: (v) => v.type === 'studio' }),
];

export const ATMOSPHERE: ParamDef[] = [
  toggle('fog', 'Fog', false, { rand: 0.35 }),
  select(
    'fogFrom',
    'Fog color',
    [
      ['auto', 'Match backdrop'],
      ['custom', 'Custom'],
    ],
    'auto',
    { display: 'segmented', when: (v) => v.fog === true },
  ),
  color('fogColor', 'Fog tint', '#d8dce4', { when: (v) => v.fog === true && v.fogFrom === 'custom' }),
  range('fogStart', 'Fog start', 0, 30, 8, { step: 0.1, when: (v) => v.fog === true, rand: [4, 12] }),
  range('fogDepth', 'Fog depth', 1, 60, 18, { step: 0.1, when: (v) => v.fog === true, rand: [8, 30] }),
  select(
    'stage',
    'Stage',
    [
      ['none', 'None'],
      ['floor', 'Floor'],
      ['cyclorama', 'Cyclorama'],
      ['shadow', 'Shadow only'],
    ],
    'none',
    { rand: false, hint: 'A surface for the composition to rest on. Cyclorama curves the floor up into a seamless back wall.' },
  ),
  color('stageColor', 'Stage color', '#d9d3cc', { when: (v) => v.stage === 'floor' || v.stage === 'cyclorama' }),
  range('stageRoughness', 'Stage gloss', 0, 1, 0.85, { step: 0.01, when: (v) => v.stage === 'floor' || v.stage === 'cyclorama' }),
  range('stageGap', 'Gap', 0, 3, 0, { step: 0.01, when: (v) => v.stage !== 'none', rand: false }),
  select(
    'particles',
    'Particles',
    [
      ['none', 'None'],
      ['dust', 'Dust'],
      ['droplets', 'Droplets'],
      ['confetti', 'Confetti'],
      ['embers', 'Embers'],
    ],
    'none',
    { rand: ['none', 'none', 'dust', 'droplets'] },
  ),
  range('particleCount', 'Count', 4, 600, 120, { step: 1, digits: 0, when: (v) => v.particles !== 'none', rand: [40, 260] }),
  range('particleSize', 'Size', 0.1, 3, 1, { step: 0.01, when: (v) => v.particles !== 'none' }),
  range('particleSpread', 'Spread', 0.5, 3, 1.4, { step: 0.01, when: (v) => v.particles !== 'none' }),
  color('particleColor', 'Particle color', '#ffffff', { when: (v) => v.particles === 'dust' || v.particles === 'embers' }),
];

export const TONE_MAPS: [string, string][] = [
  ['neutral', 'Neutral'],
  ['agx', 'AgX'],
  ['aces', 'ACES'],
  ['cineon', 'Cineon'],
  ['reinhard', 'Reinhard'],
  ['linear', 'None'],
];

export const EFFECTS: ParamDef[] = [
  select('tone', 'Tone map', TONE_MAPS, 'neutral', {
    rand: false,
    hint: 'Neutral keeps picked colors closest to what you chose. AgX and ACES roll off highlights like film.',
  }),
  range('exposure', 'Exposure', -3, 3, 0, { step: 0.01, unit: 'EV', bipolar: true, rand: [-0.3, 0.3] }),
  range('bloom', 'Glow', 0, 3, 0.25, { step: 0.01, rand: [0, 0.8], hint: 'Halo around the brightest highlights.' }),
  range('bloomThreshold', 'Glow from', 0, 2, 0.85, { step: 0.01, when: (v) => Number(v.bloom) > 0 }),
  range('bloomRadius', 'Glow reach', 0, 1, 0.7, { step: 0.01, when: (v) => Number(v.bloom) > 0 }),
  range('diffusion', 'Diffusion', 0, 1, 0.15, { step: 0.01, rand: [0, 0.45], hint: 'Soft-focus mist over the whole frame, like a diffusion filter on a lens.' }),
  range('diffusionRadius', 'Mist reach', 0, 1, 0.8, { step: 0.01, when: (v) => Number(v.diffusion) > 0 }),
  toggle('dof', 'Depth of field', false, { rand: 0.15 }),
  range('focusAt', 'Focus', -1, 1, 0, {
    step: 0.01,
    bipolar: true,
    when: (v) => v.dof === true,
    rand: [-0.35, 0.35],
    hint: 'Where the sharp plane sits. 0 is the point the camera orbits; drag left to bring focus toward the front of the composition, right to push it toward the back.',
  }),
  range('sharpDepth', 'Sharp depth', 0, 1, 0.3, {
    step: 0.01,
    when: (v) => v.dof === true,
    rand: [0.15, 0.6],
    hint: 'How much of the composition stays fully sharp around the focus plane. Lower is a shallower lens.',
  }),
  range('bokeh', 'Blur', 0, 10, 3, { step: 0.1, when: (v) => v.dof === true, rand: [1.5, 5], hint: 'How soft everything outside the sharp depth gets.' }),
  range('chroma', 'Fringe', 0, 1, 0, { step: 0.01, rand: [0, 0.25], hint: 'Chromatic aberration toward the frame edges.' }),
  range('vignette', 'Vignette', 0, 1, 0.2, { step: 0.01, rand: [0, 0.5] }),
  range('grain', 'Grain', 0, 1, 0.18, { step: 0.01, rand: [0, 0.4] }),
  range('grainSize', 'Grain size', 0.5, 4, 1.2, { step: 0.01, when: (v) => Number(v.grain) > 0 }),
  toggle('grainColor', 'Color grain', false, { when: (v) => Number(v.grain) > 0, rand: false }),
  toggle('grainAnimate', 'Animate grain', false, { when: (v) => Number(v.grain) > 0, rand: false }),
];

export const GRADE: ParamDef[] = [
  range('contrast', 'Contrast', -1, 1, 0, { step: 0.01, bipolar: true, rand: [-0.2, 0.3] }),
  range('saturation', 'Saturation', -1, 1, 0, { step: 0.01, bipolar: true, rand: [-0.2, 0.3] }),
  range('temperature', 'Temperature', -1, 1, 0, { step: 0.01, bipolar: true, rand: [-0.25, 0.25] }),
  range('tint', 'Tint', -1, 1, 0, { step: 0.01, bipolar: true, rand: [-0.15, 0.15] }),
  range('hue', 'Hue shift', -180, 180, 0, { ...deg, bipolar: true, rand: false }),
  range('shadows', 'Shadows', -1, 1, 0, { step: 0.01, bipolar: true, rand: [-0.2, 0.2] }),
  range('highlights', 'Highlights', -1, 1, 0, { step: 0.01, bipolar: true, rand: [-0.2, 0.2] }),
  range('fade', 'Fade', 0, 1, 0, { step: 0.01, rand: [0, 0.2], hint: 'Lifts the blacks for a matte, printed look.' }),
  color('shadowTint', 'Shadow tint', '#2a3a66', { rand: false }),
  range('shadowTintAmount', 'Shadow tint mix', 0, 1, 0, { step: 0.01, rand: [0, 0.3] }),
  color('highlightTint', 'Highlight tint', '#ffd9a8', { rand: false }),
  range('highlightTintAmount', 'Highlight tint mix', 0, 1, 0, { step: 0.01, rand: [0, 0.3] }),
];

export const ASPECTS: [string, string][] = [
  ['16:9', '16:9'],
  ['16:10', '16:10'],
  ['21:9', '21:9'],
  ['3:2', '3:2'],
  ['4:3', '4:3'],
  ['1:1', '1:1'],
  ['4:5', '4:5'],
  ['9:16', '9:16'],
];

export const VIEW: ParamDef[] = [
  select('aspect', 'Frame', ASPECTS, '16:9', { rand: false }),
  select(
    'projection',
    'Camera',
    [
      ['perspective', 'Perspective'],
      ['iso', 'Isometric'],
    ],
    'perspective',
    { display: 'segmented', rand: false, hint: 'Isometric uses an orthographic lens: parallel lines stay parallel, like architectural drawings.' },
  ),
  range('fov', 'Lens', 12, 90, 32, { step: 1, unit: '°', digits: 0, rand: false, when: (v) => v.projection !== 'iso', hint: 'Field of view. Low values flatten perspective like a telephoto lens.' }),
  toggle('turntable', 'Turntable', false, { rand: false }),
  range('turntableSpeed', 'Speed', 0.1, 4, 0.8, { step: 0.01, when: (v) => v.turntable === true, rand: false }),
  select(
    'quality',
    'Preview',
    [
      ['draft', 'Draft'],
      ['balanced', 'Balanced'],
      ['crisp', 'Crisp'],
    ],
    'balanced',
    { display: 'segmented', rand: false, hint: 'Preview sharpness. Exports always render at full quality.' },
  ),
];

const logoOn = (v: Values) => v.enabled === true;
const logoFree = (v: Values) => logoOn(v) && v.place === 'free';

/**
 * Your logo as the scene's central element. Nothing here is ever shuffled:
 * the logo's place, size, outline and face color are the one thing a seed
 * cannot change.
 */
export const LOGO: ParamDef[] = [
  toggle('enabled', 'Show logo', false, { rand: false, hint: 'Places your logo in the scene, centered unless you move it. Generated forms make room for it on every seed.' }),
  range('size', 'Size', 0.08, 0.5, 0.22, {
    step: 0.01,
    rand: false,
    when: logoOn,
    hint: 'The logo’s longest side as a share of the frame’s short side. It stays the same on every seed and every aspect.',
  }),
  select(
    'place',
    'Position',
    [
      ['center', 'Centered'],
      ['free', 'Free'],
    ],
    'center',
    {
      display: 'segmented',
      rand: false,
      when: logoOn,
      hint: 'Centered keeps the logo in the middle of the frame. Free lets you move it anywhere in the frame, and nearer or deeper among the forms. Drag it in the viewport with Move logo (L).',
    },
  ),
  range('x', 'Across', -0.5, 0.5, 0, { step: 0.005, digits: 3, bipolar: true, rand: false, when: logoFree, hint: 'Left or right, as a share of the frame’s width.' }),
  range('y', 'Up', -0.5, 0.5, 0, { step: 0.005, digits: 3, bipolar: true, rand: false, when: logoFree, hint: 'Down or up, as a share of the frame’s height.' }),
  range('z', 'Forward', -1, 0.6, 0, {
    step: 0.01,
    bipolar: true,
    rand: false,
    when: logoFree,
    hint: 'Toward the camera, or back into the scene, as a share of the camera’s distance. Its size in the frame stays the same; what changes is which forms pass in front of it or behind it.',
  }),
  range('angle', 'Turn', -80, 80, 0, { ...deg, bipolar: true, rand: false, when: logoOn, hint: 'Turns the logo left or right around its upright axis, so its depth shows.' }),
  range('tilt', 'Tilt', -80, 80, 0, { ...deg, bipolar: true, rand: false, when: logoOn, hint: 'Tips the top of the logo back (positive) or toward you.' }),
  range('roll', 'Roll', -180, 180, 0, { ...deg, bipolar: true, rand: false, when: logoOn, hint: 'Spins the logo within the frame.' }),
  toggle('makeRoom', 'Make room', true, {
    rand: false,
    when: logoOn,
    hint: 'Forms move aside so nothing covers the logo: it comes forward past ribbons and cloth, hills part under it, and still-life pieces slide away. Turn off to tuck it behind or among the forms.',
  }),
  select(
    'treatment',
    'Treatment',
    [
      ['flat', 'Flat'],
      ['extruded', 'Extruded'],
      ['light', 'Light'],
      ['glass', 'Glass'],
    ],
    'flat',
    {
      display: 'segmented',
      rand: false,
      when: logoOn,
      hint: 'Flat keeps the face in its exact colors with shallow sides. Extruded adds depth and glossy sides. Light makes it glow. Glass turns the sides to glass. The front face always keeps its exact color.',
    },
  ),
  range('depth', 'Depth', 0.02, 0.6, 0.18, { step: 0.01, rand: false, when: (v) => logoOn(v) && v.treatment !== 'flat' }),
  range('bevel', 'Bevel', 0, 1, 0.35, {
    step: 0.01,
    rand: false,
    when: (v) => logoOn(v) && (v.treatment === 'extruded' || v.treatment === 'glass'),
    hint: 'Rounds the side edges inward. The outline itself never grows, and thin strokes limit how far it can go.',
  }),
  range('glow', 'Glow', 0.5, 8, 3, { step: 0.01, rand: false, when: (v) => logoOn(v) && v.treatment === 'light' }),
  range('hover', 'Hover', 0, 1, 0.35, {
    step: 0.01,
    rand: false,
    when: logoOn,
    hint: 'A gentle rise and settle once per motion loop, with a slight tilt. Follows Lens → Motion, so it loops with the scene.',
  }),
  select(
    'colorFrom',
    'Face color',
    [
      ['brand', 'From the file'],
      ['palette', 'Palette'],
      ['custom', 'Custom'],
    ],
    'brand',
    { rand: false, when: logoOn },
  ),
  color('color', 'Custom color', '#ffffff', { when: (v) => logoOn(v) && v.colorFrom === 'custom' }),
  range('clearance', 'Clear space', 0, 1.5, 0.5, {
    step: 0.01,
    rand: false,
    when: logoOn,
    hint: 'Room kept around the logo, as a share of its height. Forms that would pass in front of it dip behind it instead.',
  }),
];

/** Looping motion. Every movement completes a whole number of cycles per loop, so the loop has no seam. */
export const MOTION: ParamDef[] = [
  toggle('enabled', 'Motion', true, { rand: false, hint: 'Subtle looping movement. Images and 3D files capture the current moment.' }),
  range('duration', 'Loop length', 4, 30, 12, { step: 0.5, unit: 's', digits: 1, rand: false, when: (v) => v.enabled === true }),
  range('ripple', 'Ripple', 0, 1, 0.2, { step: 0.01, rand: false, when: (v) => v.enabled === true, hint: 'A slow wave traveling through ribbons, cloth and blobs.' }),
  range('rippleSize', 'Ripple size', 0.2, 3, 1, { step: 0.01, rand: false, when: (v) => v.enabled === true && Number(v.ripple) > 0, hint: 'Wavelength, relative to the composition.' }),
  range('rippleAngle', 'Ripple direction', -180, 180, 0, {
    step: 1,
    unit: '°',
    digits: 0,
    bipolar: true,
    rand: false,
    when: (v) => v.enabled === true && (Number(v.ripple) > 0 || Number(v.wind) > 0),
    hint: 'Also the way wind pushes Reef polyps and frills.',
  }),
  range('wobble', 'Wobble', 0, 1, 0, { step: 0.01, rand: false, when: (v) => v.enabled === true, hint: 'Surfaces swell and settle along their own normals, like a breathing membrane. Best on Fluid forms.' }),
  range('float', 'Float', 0, 1, 0.2, { step: 0.01, rand: false, when: (v) => v.enabled === true, hint: 'Each object bobs and tilts a little on its own rhythm.' }),
  range('drift', 'Drift', 0, 1, 0.15, { step: 0.01, rand: false, when: (v) => v.enabled === true, hint: 'The whole composition sways a few degrees.' }),
  range('wind', 'Wind', 0, 1, 0.4, { step: 0.01, rand: false, when: (v) => v.enabled === true, hint: 'Moves fuzz, grass, particles, and Reef polyps and frills, which lean and sway in the ripple direction.' }),
  range('patternFlow', 'Pattern flow', 0, 4, 0, { step: 1, digits: 0, rand: false, when: (v) => v.enabled === true, hint: 'Pattern cells that slide past per loop.' }),
];

const interactive = (v: Values) => v.enabled === true;

/**
 * How the scene answers a visitor on a web page. The web embed carries these, and Interact (I) in the
 * viewport previews them. Shuffle never touches them: they belong to the page, not the look.
 */
export const INTERACT: ParamDef[] = [
  toggle('enabled', 'Interactive', true, {
    rand: false,
    hint: 'On a website, the scene turns a few degrees to face the pointer. Interact (I) in the viewport lets you try it here.',
  }),
  range('across', 'Side to side', 0, 30, 5, { ...deg, rand: false, when: interactive, hint: 'How far the scene turns when the pointer reaches the left or right edge. 0 holds it level.' }),
  range('up', 'Up and down', 0, 20, 3, { ...deg, rand: false, when: interactive, hint: 'How far it turns when the pointer reaches the top or bottom edge.' }),
  range('settle', 'Settle', 0.1, 2, 0.5, {
    step: 0.05,
    unit: 's',
    digits: 2,
    rand: false,
    when: interactive,
    hint: 'How long the scene takes to catch up with the pointer. Longer feels heavier and calmer.',
  }),
  select(
    'area',
    'Follows',
    [
      ['page', 'Whole page'],
      ['scene', 'Over scene'],
    ],
    'page',
    {
      display: 'segmented',
      rand: false,
      when: interactive,
      hint: 'Whole page: the pointer anywhere on the page turns it, measured from the page’s center. Over scene: only while the pointer is over the scene, measured from its own center.',
    },
  ),
  toggle('invert', 'Turn away', false, { rand: false, when: interactive, hint: 'Turns the scene away from the pointer instead of toward it.' }),
  toggle('recenter', 'Return to rest', true, {
    rand: false,
    when: interactive,
    hint: 'Eases back to your framing when the pointer leaves. Off holds the last turn until the pointer comes back.',
  }),
  toggle('tilt', 'Phone tilt', true, {
    rand: false,
    when: interactive,
    hint: 'On phones and tablets, which have no pointer, tilting the device turns the scene instead. The angle it’s held at becomes the rest. iPhone asks for permission on the first tap.',
  }),
  toggle('drag', 'Drag to turn', false, {
    rand: false,
    when: interactive,
    hint: 'Visitors can grab the scene and turn it further. On phones, side-to-side drags turn it and up-and-down drags still scroll the page.',
  }),
  range('dragReach', 'Drag reach', 10, 180, 60, {
    ...deg,
    rand: false,
    when: (v) => interactive(v) && v.drag === true,
    hint: 'How far a drag across the whole scene turns it.',
  }),
  toggle('spring', 'Spring back', true, { rand: false, when: (v) => interactive(v) && v.drag === true, hint: 'Eases back to your framing when let go. Off leaves it where it was dropped.' }),
  range('scroll', 'Scroll turn', -90, 90, 0, {
    ...deg,
    bipolar: true,
    rand: false,
    when: interactive,
    hint: 'Turns the scene as the page scrolls past: this far one way as it comes into view, your framing when it’s centered on screen, this far the other way as it leaves. In the viewport, scroll over the frame while Interact is on.',
  }),
  select(
    'logo',
    'Logo',
    [
      ['scene', 'In the scene'],
      ['pinned', 'Pinned'],
    ],
    'scene',
    {
      display: 'segmented',
      rand: false,
      when: interactive,
      hint: 'In the scene: the logo turns and shifts with the forms around it, as one of them. Pinned: it holds its spot in the frame and keeps facing the viewer while the forms move behind it.',
    },
  ),
  range('logoDrift', 'Logo drift', 0, 1, 0.35, {
    step: 0.01,
    rand: false,
    when: interactive,
    hint: 'Extra movement for the logo alone: it drifts toward the pointer and turns to meet it, as if it floated a little nearer than the forms.',
  }),
];

export const IMPORTED: ParamDef[] = [
  range('depth', 'Extrude', 0, 3, 0.4, { step: 0.01, rand: [0.05, 1.2] }),
  toggle('bevel', 'Bevel', true, { rand: 0.7 }),
  range('bevelSize', 'Bevel size', 0, 0.3, 0.04, { step: 0.001, digits: 3, when: (v) => v.bevel === true, rand: [0.005, 0.1] }),
  range('bevelThickness', 'Bevel depth', 0, 0.3, 0.05, { step: 0.001, digits: 3, when: (v) => v.bevel === true, rand: [0.005, 0.12] }),
  range('bevelSegments', 'Bevel steps', 1, 12, 4, { step: 1, digits: 0, when: (v) => v.bevel === true, rand: false }),
  range('curveSegments', 'Curve detail', 4, 64, 24, { step: 1, digits: 0, rand: false }),
  range('layerGap', 'Layer gap', 0, 0.6, 0.02, { step: 0.001, digits: 3, rand: [0, 0.2], hint: 'Pushes each SVG path forward so overlapping shapes separate into layers.' }),
  toggle('sourceColors', 'Keep file colors', false, { rand: false }),
  select(
    'arrange',
    'Arrange',
    [
      ['single', 'Single'],
      ['stack', 'Stack'],
      ['radial', 'Radial'],
      ['scatter', 'Scatter'],
      ['grid', 'Grid'],
    ],
    'single',
  ),
  range('copies', 'Copies', 2, 40, 8, { step: 1, digits: 0, when: (v) => v.arrange !== 'single', rand: [3, 16] }),
  range('spacing', 'Spacing', 0, 2, 0.35, { step: 0.01, when: (v) => v.arrange !== 'single' }),
  range('twist', 'Twist step', -45, 45, 6, { ...deg, bipolar: true, when: (v) => v.arrange === 'stack' || v.arrange === 'radial' }),
  range('scaleJitter', 'Size jitter', 0, 1, 0.3, { step: 0.01, when: (v) => v.arrange === 'scatter' || v.arrange === 'grid' }),
  range('size', 'Fit size', 1, 10, 5, { step: 0.1, rand: false }),
];

const fuzzy = (v: Record<string, unknown>) => v.enabled === true;

export const FUZZ: ParamDef[] = [
  toggle('enabled', 'Fuzz', false, { rand: 0.15, hint: 'Grows hair, grass, moss or velvet pile out of the surface.' }),
  select(
    'style',
    'Style',
    [
      ['velvet', 'Velvet'],
      ['moss', 'Moss'],
      ['grass', 'Grass'],
      ['fur', 'Fur'],
    ],
    'moss',
    { when: fuzzy, hint: 'Starting points for length, density and clumping.' },
  ),
  range('length', 'Length', 0.005, 0.8, 0.12, { step: 0.001, digits: 3, when: fuzzy, rand: [0.03, 0.25] }),
  range('density', 'Density', 10, 400, 90, { step: 1, digits: 0, when: fuzzy, hint: 'Strands across the short side of each object.' }),
  range('thickness', 'Strand width', 0.1, 1, 0.75, { step: 0.01, when: fuzzy }),
  range('clump', 'Clumping', 0, 1, 0.35, { step: 0.01, when: fuzzy, hint: 'Gathers strands into tufts.' }),
  range('droop', 'Droop', -1, 1, 0.15, { step: 0.01, bipolar: true, when: fuzzy, hint: 'Bends tips down (+) or up (−).' }),
  range('flow', 'Flow', 0, 1, 0, { step: 0.01, when: fuzzy, rand: [0, 0.6], hint: 'Combs every strand the same way, so long grass and fur read as flowing.' }),
  range('flowAngle', 'Flow direction', -180, 180, 0, { step: 1, unit: '°', digits: 0, bipolar: true, when: (v) => fuzzy(v) && Number(v.flow) > 0 }),
  range('layers', 'Quality', 8, 64, 32, { step: 1, digits: 0, when: fuzzy, rand: false, hint: 'More shells look finer and cost more to draw.' }),
  toggle('blades', 'Flat blades', false, {
    when: fuzzy,
    rand: false,
    hint: 'Grows flat blades that taper to a point and each curve their own way, like grass, instead of round strands.',
  }),
  select(
    'baseFrom',
    'Strand color',
    [
      ['surface', 'Surface'],
      ['custom', 'Custom'],
    ],
    'surface',
    { display: 'segmented', when: fuzzy, rand: false, hint: 'Surface grows strands in each object’s own palette color. Custom grows them all in one color, like a green lawn on any palette.' },
  ),
  color('baseColor', 'Strand base', '#122c0d', { when: (v) => fuzzy(v) && v.baseFrom === 'custom', hint: 'The color at the root; strands lighten toward the tip color.' }),
  select(
    'tipFrom',
    'Tip color',
    [
      ['light', 'Lighter'],
      ['next', 'Next in palette'],
      ['custom', 'Custom'],
    ],
    'light',
    { when: fuzzy },
  ),
  color('tipColor', 'Tip tint', '#d9f08a', { when: (v) => fuzzy(v) && v.tipFrom === 'custom' }),
  range('rootShade', 'Root shade', 0, 1, 0.55, { step: 0.01, when: fuzzy, hint: 'Darkens the base of each strand for depth.' }),
  range('speckle', 'Speckle', 0, 1, 0, { step: 0.01, when: fuzzy, rand: [0, 0.3], hint: 'Tiny contrasting tips, like flowers in moss or frost in snow.' }),
  color('speckleColor', 'Speckle color', '#ffb45a', { when: (v) => fuzzy(v) && Number(v.speckle) > 0 }),
  range('share', 'Coverage', 0, 1, 1, { step: 0.01, when: fuzzy, hint: 'Share of objects that grow fuzz, starting with the first (front) one.' }),
  toggle('onPattern', 'Grow on pattern', false, { when: fuzzy, rand: false, hint: 'Only grows where the Pattern prints, for patchy flocking.' }),
];

/** Starting points per style. Grass brings its own deep greens, so it reads as a lawn on any palette. */
export const FUZZ_STYLES: Record<string, Record<string, number | string | boolean>> = {
  velvet: { length: 0.03, density: 180, thickness: 0.9, clump: 0.05, droop: 0, flow: 0, blades: false, baseFrom: 'surface', tipFrom: 'light' },
  moss: { length: 0.12, density: 110, thickness: 0.85, clump: 0.5, droop: 0.1, flow: 0, blades: false, baseFrom: 'surface', tipFrom: 'light' },
  grass: {
    length: 0.34,
    density: 90,
    thickness: 0.8,
    clump: 0.35,
    droop: 0.3,
    flow: 0.25,
    blades: true,
    baseFrom: 'custom',
    baseColor: '#122c0d',
    tipFrom: 'custom',
    tipColor: '#4c7f25',
    rootShade: 0.7,
  },
  fur: { length: 0.22, density: 120, thickness: 0.6, clump: 0.6, droop: 0.55, flow: 0, blades: false, baseFrom: 'surface', tipFrom: 'light' },
};
