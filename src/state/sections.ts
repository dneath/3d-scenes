// Parameter definitions for every styling section (the shape sections live
// beside their generators in src/generators).
import { color, range, select, toggle, type ParamDef } from './params';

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
    ],
    'sequence',
    { hint: 'How palette colors land on objects. Sequence blends through the palette object by object; Along surface paints each object end to end; Across space sweeps one gradient through the whole scene.' },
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
    when: (v) => v.mode === 'surface' || v.mode === 'spatial',
    hint: 'How many times the gradient runs across each object or the scene.',
  }),
  range('jitter', 'Jitter', 0, 1, 0, { step: 0.01, rand: [0, 0.3], hint: 'Small per-object lightness variation.' }),
];

export const FINISHES: Record<string, Record<string, number | boolean>> = {
  matte: { roughness: 0.85, metalness: 0, clearcoat: 0, transmission: 0, iridescence: 0, sheen: 0, emissive: 0, opacity: 1 },
  satin: { roughness: 0.38, metalness: 0, clearcoat: 0.2, transmission: 0, iridescence: 0, sheen: 0.8, sheenRoughness: 0.35, emissive: 0, opacity: 1 },
  gloss: { roughness: 0.12, metalness: 0, clearcoat: 1, transmission: 0, iridescence: 0, sheen: 0, emissive: 0, opacity: 1 },
  glass: { roughness: 0.06, metalness: 0, clearcoat: 1, transmission: 1, thickness: 1.2, ior: 1.5, dispersion: 0.25, iridescence: 0, sheen: 0, emissive: 0, opacity: 1 },
  frosted: { roughness: 0.42, metalness: 0, clearcoat: 0.3, transmission: 1, thickness: 2, ior: 1.45, dispersion: 0.1, iridescence: 0, sheen: 0, emissive: 0, opacity: 1 },
  metal: { roughness: 0.22, metalness: 1, clearcoat: 0, transmission: 0, iridescence: 0, sheen: 0, emissive: 0, opacity: 1 },
  pearl: { roughness: 0.25, metalness: 0.1, clearcoat: 1, transmission: 0, iridescence: 1, filmThickness: 520, sheen: 0, emissive: 0, opacity: 1 },
  velvet: { roughness: 1, metalness: 0, clearcoat: 0, transmission: 0, iridescence: 0, sheen: 1, sheenRoughness: 0.75, emissive: 0, opacity: 1 },
  neon: { roughness: 0.4, metalness: 0, clearcoat: 0, transmission: 0, iridescence: 0, sheen: 0, emissive: 2.2, opacity: 1 },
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
  range('emissive', 'Self glow', 0, 4, 0, { step: 0.01, rand: false }),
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
    ],
    'linear',
    { display: 'segmented', when: (v) => v.type === 'gradient' },
  ),
  range('angle', 'Angle', -180, 180, 180, { ...deg, bipolar: true, when: (v) => v.type === 'gradient' && v.gradType === 'linear' }),
  range('centerY', 'Center', 0, 1, 0.45, { step: 0.01, when: (v) => v.type === 'gradient' && v.gradType === 'radial' }),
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
    ],
    'none',
    { rand: ['none', 'none', 'dust', 'droplets'] },
  ),
  range('particleCount', 'Count', 4, 600, 120, { step: 1, digits: 0, when: (v) => v.particles !== 'none', rand: [40, 260] }),
  range('particleSize', 'Size', 0.1, 3, 1, { step: 0.01, when: (v) => v.particles !== 'none' }),
  range('particleSpread', 'Spread', 0.5, 3, 1.4, { step: 0.01, when: (v) => v.particles !== 'none' }),
  color('particleColor', 'Particle color', '#ffffff', { when: (v) => v.particles === 'dust' }),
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
  range('focus', 'Focus at', 1, 40, 10, { step: 0.1, when: (v) => v.dof === true, hint: 'Distance from the camera that stays sharp.' }),
  range('focusRange', 'Focus depth', 0.2, 20, 4, { step: 0.1, when: (v) => v.dof === true }),
  range('bokeh', 'Blur size', 0, 10, 3, { step: 0.1, when: (v) => v.dof === true }),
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
  range('fov', 'Lens', 12, 90, 32, { step: 1, unit: '°', digits: 0, rand: false, hint: 'Field of view. Low values flatten perspective like a telephoto lens.' }),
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
