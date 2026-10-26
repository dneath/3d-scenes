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

// Coverage 0..1 of the pattern ink at uv. extraSoft widens edges (used for relief).
float sfPattern(vec2 uv, float extraSoft) {
  vec2 p = uv * sfPatRepeat;
  float c = cos(sfPatRot);
  float s = sin(sfPatRot);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  vec2 fw = fwidth(p);
  float aa = max(max(fw.x, fw.y), 1e-4);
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
    float r = length(uv - 0.5) * sfPatRepeat.y * 2.0;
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
  }
  return m;
}

vec3 sfPerturb(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 vSigmaX = normalize(dFdx(surfPos));
  vec3 vSigmaY = normalize(dFdy(surfPos));
  vec3 R1 = cross(vSigmaY, surfNorm);
  vec3 R2 = cross(surfNorm, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDir;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surfNorm - vGrad);
}
`;
