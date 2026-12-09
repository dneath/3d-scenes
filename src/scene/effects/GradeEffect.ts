// Exposure → tone map → grade, in one pass. Tone mapping lives here (not on
// the renderer) so bloom and diffusion work on unclipped HDR light first.
import { Effect } from 'postprocessing';
import { Color, Uniform, Vector3 } from 'three';

const fragment = /* glsl */ `
uniform float grExposure;
uniform float grTone;
uniform vec3 grBalance;
uniform float grContrast;
uniform float grSaturation;
uniform float grHue;
uniform float grShadows;
uniform float grHighlights;
uniform float grFade;
uniform vec3 grShadowTint;
uniform float grShadowAmt;
uniform vec3 grHighlightTint;
uniform float grHighlightAmt;

vec3 grRRTAndODTFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 grAces(vec3 color) {
  const mat3 inM = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 outM = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  color = inM * (color / 0.6);
  color = grRRTAndODTFit(color);
  return clamp(outM * color, 0.0, 1.0);
}
vec3 grAgxContrast(vec3 x) {
  vec3 x2 = x * x;
  vec3 x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
vec3 grAgx(vec3 color) {
  const mat3 toRec2020 = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
  const mat3 fromRec2020 = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
  const mat3 inset = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
  const mat3 outset = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
  const float minEv = -12.47393;
  const float maxEv = 4.026069;
  color = inset * (toRec2020 * color);
  color = clamp((log2(max(color, 1e-10)) - minEv) / (maxEv - minEv), 0.0, 1.0);
  color = grAgxContrast(color);
  color = outset * color;
  color = pow(max(vec3(0.0), color), vec3(2.2));
  return clamp(fromRec2020 * color, 0.0, 1.0);
}
vec3 grNeutral(vec3 color) {
  const float startCompression = 0.8 - 0.04;
  const float desaturation = 0.15;
  float x = min(color.r, min(color.g, color.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < startCompression) return color;
  float d = 1.0 - startCompression;
  float newPeak = 1.0 - d * d / (peak + d - startCompression);
  color *= newPeak / peak;
  float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
  return mix(color, vec3(newPeak), g);
}
vec3 grCineon(vec3 color) {
  color = max(vec3(0.0), color - 0.004);
  return pow((color * (6.2 * color + 0.5)) / (color * (6.2 * color + 1.7) + 0.06), vec3(2.2));
}

vec3 grHueRotate(vec3 c, float a) {
  const vec3 k = vec3(0.57735);
  float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = max(inputColor.rgb, vec3(0.0)) * grExposure * grBalance;
  if (grTone < 0.5) c = clamp(c, 0.0, 1.0);
  else if (grTone < 1.5) c = clamp(grNeutral(c), 0.0, 1.0);
  else if (grTone < 2.5) c = grAgx(c);
  else if (grTone < 3.5) c = grAces(c);
  else if (grTone < 4.5) c = clamp(grCineon(c), 0.0, 1.0);
  else c = clamp(c / (1.0 + c), 0.0, 1.0);

  // Grade in a perceptual space so sliders feel even across the range.
  vec3 p = pow(c, vec3(1.0 / 2.2));
  float l = dot(p, vec3(0.2126, 0.7152, 0.0722));
  p += grShadows * 0.22 * (1.0 - p) * (1.0 - p) * (1.0 - l);
  p += grHighlights * 0.22 * p * p * l;
  p = (p - 0.5) * (1.0 + grContrast * 0.85) + 0.5;
  l = dot(p, vec3(0.2126, 0.7152, 0.0722));
  p = mix(vec3(l), p, 1.0 + grSaturation);
  if (abs(grHue) > 0.0001) p = grHueRotate(p, grHue);
  float ws = pow(clamp(1.0 - l, 0.0, 1.0), 2.0) * grShadowAmt;
  float wh = pow(clamp(l, 0.0, 1.0), 2.0) * grHighlightAmt;
  // Split toning pushes toward each tint's chroma without changing brightness.
  p += (grShadowTint - dot(grShadowTint, vec3(0.2126, 0.7152, 0.0722))) * ws * 0.9;
  p += (grHighlightTint - dot(grHighlightTint, vec3(0.2126, 0.7152, 0.0722))) * wh * 0.9;
  p = p * (1.0 - grFade * 0.22) + grFade * 0.1;
  // Half a step of fine noise before the frame is cut to 8 bits, so soft gradients (a gray sweep, a
  // glow fading out) come out smooth instead of in bands. Fixed per pixel, so stills and loops don't crawl.
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  p = clamp(p + (n - 0.5) / 255.0, 0.0, 1.0);
  outputColor = vec4(pow(p, vec3(2.2)), inputColor.a);
}
`;

export const TONE_INDEX: Record<string, number> = { linear: 0, neutral: 1, agx: 2, aces: 3, cineon: 4, reinhard: 5 };

export class GradeEffect extends Effect {
  constructor() {
    super('GradeEffect', fragment, {
      uniforms: new Map<string, Uniform>([
        ['grExposure', new Uniform(1)],
        ['grTone', new Uniform(1)],
        ['grBalance', new Uniform(new Vector3(1, 1, 1))],
        ['grContrast', new Uniform(0)],
        ['grSaturation', new Uniform(0)],
        ['grHue', new Uniform(0)],
        ['grShadows', new Uniform(0)],
        ['grHighlights', new Uniform(0)],
        ['grFade', new Uniform(0)],
        ['grShadowTint', new Uniform(new Vector3(0.5, 0.5, 0.5))],
        ['grShadowAmt', new Uniform(0)],
        ['grHighlightTint', new Uniform(new Vector3(0.5, 0.5, 0.5))],
        ['grHighlightAmt', new Uniform(0)],
      ]),
    });
  }

  set(name: string, value: number) {
    const u = this.uniforms.get(name);
    if (u) u.value = value;
  }

  setTint(name: 'grShadowTint' | 'grHighlightTint', hex: string) {
    // Tints are applied in display space, so pass sRGB components.
    const c = new Color(hex);
    const srgb = c.clone().convertLinearToSRGB();
    (this.uniforms.get(name)!.value as Vector3).set(srgb.r, srgb.g, srgb.b);
  }

  setBalance(temperature: number, tint: number) {
    const v = this.uniforms.get('grBalance')!.value as Vector3;
    v.set(1 + temperature * 0.22, 1 - tint * 0.16, 1 - temperature * 0.22);
    // Keep overall brightness steady.
    const lum = v.x * 0.2126 + v.y * 0.7152 + v.z * 0.0722;
    v.multiplyScalar(1 / lum);
  }
}
