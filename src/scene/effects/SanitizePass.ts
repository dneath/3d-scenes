// The first step of the lens: every pixel of the rendered scene is made
// finite and kept in a sane range before any effect reads it. One NaN or
// infinite pixel (a 0/0 in some shader on one GPU, a specular glint past
// half-float range) is harmless alone, but glow and diffusion blur it across
// their whole mip chain, and the frame goes black in blocks that flicker as
// things move. Which shaders produce them differs between GPUs, drivers and
// browsers, so they are caught here, once, for everything.
//
// The test reads the float's bits (exponent all ones means infinity or NaN)
// rather than isnan(), which some shader compilers optimize away.
import { NoBlending, ShaderMaterial, Uniform } from 'three';
import { ShaderPass } from 'postprocessing';

/** Brighter than this is white after any tone curve; capping it keeps one glint from flooding the glow. */
const CEILING = 256;

export class SanitizePass extends ShaderPass {
  constructor() {
    super(
      new ShaderMaterial({
        name: 'SanitizeMaterial',
        uniforms: { inputBuffer: new Uniform(null) },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = position.xy * 0.5 + 0.5;
            gl_Position = vec4(position.xy, 1.0, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D inputBuffer;
          varying vec2 vUv;
          void main() {
            vec4 c = texture2D(inputBuffer, vUv);
            bvec4 bad = equal(floatBitsToUint(c) & uvec4(0x7f800000u), uvec4(0x7f800000u));
            c = vec4(bad.x ? 0.0 : c.x, bad.y ? 0.0 : c.y, bad.z ? 0.0 : c.z, bad.w ? 1.0 : c.w);
            gl_FragColor = vec4(clamp(c.rgb, 0.0, ${CEILING.toFixed(1)}), clamp(c.a, 0.0, 1.0));
          }`,
        blending: NoBlending,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.name = 'SanitizePass';
  }
}
