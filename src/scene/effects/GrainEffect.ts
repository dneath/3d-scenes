// Film grain: soft value noise sized in screen pixels, strongest in the
// midtones the way silver halide grain reads.
import { BlendFunction, Effect } from 'postprocessing';
import { Uniform, type WebGLRenderer, type WebGLRenderTarget } from 'three';

const fragment = /* glsl */ `
uniform float gnAmount;
uniform float gnSize;
uniform float gnColored;
uniform float gnSeed;

float gnHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float gnNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(gnHash(i), gnHash(i + vec2(1.0, 0.0)), u.x), mix(gnHash(i + vec2(0.0, 1.0)), gnHash(i + vec2(1.0, 1.0)), u.x), u.y);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 px = gl_FragCoord.xy / max(gnSize, 0.5) + gnSeed * 37.0;
  float n = gnNoise(px) + gnNoise(px * 1.93 + 11.0) * 0.5 - 0.75;
  vec3 g = vec3(n);
  if (gnColored > 0.5) {
    g = vec3(n, gnNoise(px + 41.0) + gnNoise(px * 1.93 + 53.0) * 0.5 - 0.75, gnNoise(px + 83.0) + gnNoise(px * 1.93 + 97.0) * 0.5 - 0.75);
  }
  vec3 p = pow(max(inputColor.rgb, vec3(0.0)), vec3(1.0 / 2.2));
  float l = dot(p, vec3(0.2126, 0.7152, 0.0722));
  float response = 0.35 + 0.65 * (1.0 - pow(abs(l * 2.0 - 1.0), 2.0));
  p += g * gnAmount * 0.32 * response;
  outputColor = vec4(pow(max(p, vec3(0.0)), vec3(2.2)), inputColor.a);
}
`;

export class GrainEffect extends Effect {
  animate = false;
  private t = 0;

  constructor() {
    super('GrainEffect', fragment, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([
        ['gnAmount', new Uniform(0.2)],
        ['gnSize', new Uniform(1.2)],
        ['gnColored', new Uniform(0)],
        ['gnSeed', new Uniform(0)],
      ]),
    });
  }

  set(name: string, value: number) {
    const u = this.uniforms.get(name);
    if (u) u.value = value;
  }

  update(_renderer: WebGLRenderer, _input: WebGLRenderTarget, delta?: number) {
    if (!this.animate) return;
    this.t += delta ?? 0.016;
    this.uniforms.get('gnSeed')!.value = Math.floor(this.t * 24) % 97;
  }
}
