// Procedural surface patterns evaluated in UV space. The same function runs
// in the live material and in the export bake, so exported textures match
// the viewport.

export const PATTERN_INDEX: Record<string, number> = {
  none: 0,
  stripes: 1,
  dots: 2,
  grid: 3,
  checker: 4,
  waves: 5,
  rings: 6,
  diamonds: 7,
  hatch: 8,
  noise: 9,
};

export const PATTERN_UNIFORMS_GLSL = /* glsl */ `
uniform float sfPatType;
uniform vec2 sfPatRepeat;
uniform float sfPatRot;
uniform float sfPatWeight;
uniform float sfPatSoft;
uniform float sfPatSeed;
uniform vec3 sfInk;
uniform float sfInkAmt;
uniform float sfRelief;
uniform float sfGloss;
uniform float sfGlow;
uniform float sfCut;
uniform float sfOn;
uniform float sfRim;
uniform vec3 sfRimColor;
uniform float sfRimPower;
uniform float sfEdgeLight;
uniform vec3 sfEdgeColor;
uniform float sfPatFlow;
uniform vec2 sfPatOrbit;
`;

/**
 * Vertex-side motion shared by surfaces and fuzz shells. A traveling wave
 * displaces points along one fixed axis (so both faces of a thin ribbon move
 * together and it bends rather than swells), and the normal is tilted by the
 * wave's slope so the shading moves with it. Wobble, for closed forms like
 * membranes, moves points along their own normals instead. Both waves complete a whole
 * number of cycles per loop (sfTime runs 0 → 1), so the loop is seamless.
 */
export const MOTION_VERTEX_GLSL = /* glsl */ `
uniform float sfTime;
uniform float sfWave;
uniform float sfWaveFreq;
uniform vec3 sfWaveDir;
uniform vec3 sfWaveAxis;
uniform float sfWavePhase;
uniform float sfWobble;
uniform float sfWobbleFreq;
uniform float sfWobbleShared;
uniform float sfSway;
uniform float sfSwayFreq;
#ifdef SF_SWAY
attribute float sway;
#endif
uniform vec3 sfLogoCenter;
uniform vec3 sfLogoAxis;
uniform float sfLogoR;
vec3 sfMotion(vec3 p, inout vec3 n) {
  if (sfWave <= 0.0 && sfWobble <= 0.0 && sfSway <= 0.0) return vec3(0.0);
  const float TAU = 6.28318530718;
  // Near a logo the movement settles, so nothing ripples into its clear space:
  // full motion beyond about two logo radii from its view axis, none on it.
  float calm = 1.0;
  if (sfLogoR > 0.0) {
    vec3 rel = (modelMatrix * vec4(p, 1.0)).xyz - sfLogoCenter;
    float d = length(rel - sfLogoAxis * dot(rel, sfLogoAxis));
    calm = smoothstep(sfLogoR * 0.9, sfLogoR * 1.9, d);
  }
  float wobbleAmp = sfWobble * calm;
  float waveAmp = sfWave * calm;
  vec3 disp = vec3(0.0);
  if (wobbleAmp > 0.0) {
    // Breathing: the surface swells and settles along its own normal, two
    // crossing waves at one and two cycles per loop, like a membrane.
    vec3 k3 = normalize(vec3(0.62, 0.55, -0.56));
    vec3 k4 = normalize(vec3(-0.35, 0.8, 0.48));
    float f3 = sfWobbleFreq;
    float f4 = sfWobbleFreq * 1.47;
    float a3 = TAU * (dot(p, k3) * f3 - sfTime + sfWavePhase);
    float a4 = TAU * (dot(p, k4) * f4 + 2.0 * sfTime + sfWavePhase * 2.3);
    float w = wobbleAmp * (0.62 * sin(a3) + 0.38 * sin(a4));
    vec3 gw = wobbleAmp * TAU * (0.62 * cos(a3) * f3 * k3 + 0.38 * cos(a4) * f4 * k4);
    vec3 nw = normalize(n);
    if (sfWobbleShared > 0.5) {
      // Pieces that move as one (a reef's body and its polyps) swell along one shared axis, so roots stay planted.
      disp += sfWaveAxis * w;
      n = normalize(nw - gw * dot(sfWaveAxis, nw));
    } else {
      disp += nw * w;
      n = normalize(nw - (gw - nw * dot(gw, nw)));
    }
  }
#ifdef SF_SWAY
  float swayAmp = sfSway * calm;
  if (swayAmp > 0.0) {
    // The current: strands lean downstream and sway, roots still, tips free. A wave travels
    // through them, so neighbours follow one another instead of moving in lockstep.
    vec3 kc = sfWaveDir;
    vec3 side = normalize(vec3(-kc.z, 0.0, kc.x));
    float h = sway * sway;
    float b1 = TAU * (dot(p, kc) * sfSwayFreq - sfTime + sfWavePhase);
    float b2 = TAU * (dot(p, side) * sfSwayFreq * 1.7 + 2.0 * sfTime + sfWavePhase * 1.3);
    disp += swayAmp * h * (kc * (0.35 + 0.65 * sin(b1)) + side * (0.3 * sin(b2)));
  }
#endif
  if (waveAmp <= 0.0) return disp;
  vec3 k1 = sfWaveDir;
  vec3 k2 = normalize(vec3(-sfWaveDir.z, 0.45, sfWaveDir.x));
  float s1 = sfWaveFreq;
  float s2 = sfWaveFreq * 1.63;
  float a1 = TAU * (dot(p, k1) * s1 - sfTime + sfWavePhase);
  float a2 = TAU * (dot(p, k2) * s2 + 2.0 * sfTime + sfWavePhase * 1.7);
  float d = waveAmp * (0.72 * sin(a1) + 0.28 * sin(a2));
  vec3 g = waveAmp * TAU * (0.72 * cos(a1) * s1 * k1 + 0.28 * cos(a2) * s2 * k2);
  vec3 nn = normalize(n);
  n = normalize(nn - g * dot(sfWaveAxis, nn));
  return disp + sfWaveAxis * d;
}
`;

export const PATTERN_FN_GLSL = /* glsl */ `
float sfHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + sfPatSeed) * 43758.5453); }
float sfVNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(sfHash(i), sfHash(i + vec2(1.0, 0.0)), u.x), mix(sfHash(i + vec2(0.0, 1.0)), sfHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float sfFbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * sfVNoise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return s / 0.9375;
}
float sfEdge(float d, float w) { return 1.0 - smoothstep(-w, w, d); }

// The share of a cell each pattern inks at weight k: what it averages to from far enough away.
float sfPatAverage(float t, float k) {
  if (t < 1.5) return k;
  if (t < 2.5) return 0.785 * k * k;
  if (t < 3.5) return 1.0 - (1.0 - 0.5 * k) * (1.0 - 0.5 * k);
  if (t < 6.5) return k;
  if (t < 7.5) return 0.5 * k * k;
  return 1.0 - (1.0 - 0.5 * k) * (1.0 - 0.5 * k);
}

// Coverage 0..1 of the pattern ink at uv, drawn as it is however fine it gets. extraSoft widens edges
// (used for relief); aa returns how many cells one pixel spans.
float sfPatternCell(vec2 uv, float extraSoft, out float aa) {
  vec2 p = uv * sfPatRepeat;
  float c = cos(sfPatRot);
  float s = sin(sfPatRot);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  // Pattern flow: slide whole cells per loop (checker repeats every two), or circle the noise field.
  if (sfPatType < 8.5) p.x += sfPatFlow * ((sfPatType > 3.5 && sfPatType < 4.5) ? 2.0 : 1.0);
  else p += sfPatOrbit;
  vec2 fw = fwidth(p);
  aa = max(max(fw.x, fw.y), 1e-4);
  float w = max(aa * 0.75, sfPatSoft * 0.5 + extraSoft);
  float k = sfPatWeight;
  float t = sfPatType;
  float m = 0.0;
  if (t < 1.5) {
    m = sfEdge(abs(fract(p.x) - 0.5) - k * 0.5, w);
  } else if (t < 2.5) {
    vec2 q = p;
    q.x += step(1.0, mod(floor(q.y), 2.0)) * 0.5;
    m = sfEdge(length(fract(q) - 0.5) - k * 0.5, w);
  } else if (t < 3.5) {
    vec2 f = fract(p);
    float dl = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
    m = sfEdge(dl - k * 0.25, w);
  } else if (t < 4.5) {
    float v = sin(3.14159265 * p.x) * sin(3.14159265 * p.y);
    m = smoothstep(-w * 3.0, w * 3.0, v + (k - 0.5) * 1.2);
  } else if (t < 5.5) {
    float x = p.x + 0.32 * sin(p.y * 6.2831853);
    m = sfEdge(abs(fract(x) - 0.5) - k * 0.5, w * 1.4);
  } else if (t < 6.5) {
    float r = length(uv - 0.5) * sfPatRepeat.y * 2.0 - sfPatFlow;
    float rw = max(fwidth(r) * 0.75, sfPatSoft * 0.5 + extraSoft);
    m = sfEdge(abs(fract(r) - 0.5) - k * 0.5, rw);
  } else if (t < 7.5) {
    vec2 f = abs(fract(p) - 0.5);
    m = sfEdge((f.x + f.y) - k * 0.5, w);
  } else if (t < 8.5) {
    float d1 = abs(fract(p.x + p.y) - 0.5) - k * 0.25;
    float d2 = abs(fract(p.x - p.y) - 0.5) - k * 0.25;
    m = max(sfEdge(d1, w), sfEdge(d2, w));
  } else {
    float n = sfFbm(p * 0.5);
    float th = mix(0.72, 0.28, k);
    float sw = 0.04 + sfPatSoft * 0.25 + extraSoft;
    m = smoothstep(th - sw, th + sw, n);
    aa = 0.0;
  }
  return m;
}

// The ink as it shows: a cell finer than about two pixels can't be drawn, only its average tone, so it
// fades to that rather than let the print (or its relief, which shades by its slope) break into moiré.
// Cut-outs and Grow on pattern decide per pixel, so they read sfPatternCell directly.
float sfPattern(vec2 uv, float extraSoft) {
  float aa;
  float m = sfPatternCell(uv, extraSoft, aa);
  return mix(m, sfPatAverage(sfPatType, sfPatWeight), smoothstep(0.3, 0.6, aa));
}

// normalize() of a zero vector is undefined and comes out NaN on some GPUs; a pixel whose
// screen derivatives vanish (a surface seen exactly edge-on) keeps its plain normal instead.
vec3 sfSafeNormalize(vec3 v, vec3 fallback) {
  float l = dot(v, v);
  return l > 1e-30 ? v * inversesqrt(l) : fallback;
}

vec3 sfPerturb(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 vSigmaX = sfSafeNormalize(dFdx(surfPos), vec3(0.0));
  vec3 vSigmaY = sfSafeNormalize(dFdy(surfPos), vec3(0.0));
  vec3 R1 = cross(vSigmaY, surfNorm);
  vec3 R2 = cross(surfNorm, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDir;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return sfSafeNormalize(abs(fDet) * surfNorm - vGrad, surfNorm);
}
`;
