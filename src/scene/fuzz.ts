// Shell fuzz: the surface is redrawn N times, each copy pushed a little
// further along its normals, and each layer keeps only the pixels where a
// strand is still tall enough. One instanced draw per fuzzy object; the
// instance index is the shell layer. Reads as grass, moss, velvet pile or
// flocked snow depending on length, density and clumping. Flow combs every
// strand one way and wind sends gusts through it on the loop clock.
import { Color, MeshPhysicalMaterial, Vector2, Vector3, type IUniform } from 'three';
import { mixHex } from '../lib/color';
import { num, str, type Values } from '../state/params';
import type { PatternUniforms } from './materials';
import { MOTION_VERTEX_GLSL, PATTERN_FN_GLSL, PATTERN_UNIFORMS_GLSL } from './pattern-glsl';

export type FuzzUniforms = {
  fzCount: IUniform<number>;
  fzLength: IUniform<number>;
  fzDensity: IUniform<Vector2>;
  fzThickness: IUniform<number>;
  fzClump: IUniform<number>;
  fzDroop: IUniform<number>;
  fzTip: IUniform<Color>;
  fzRootShade: IUniform<number>;
  fzSpeckle: IUniform<number>;
  fzSpeckleColor: IUniform<Color>;
  fzMask: IUniform<number>;
  fzSeed: IUniform<number>;
  fzFlow: IUniform<number>;
  fzFlowDir: IUniform<Vector3>;
  fzWind: IUniform<number>;
};

export type FuzzMaterial = MeshPhysicalMaterial & { userData: { fz: FuzzUniforms } };

const FUZZ_GLSL = /* glsl */ `
uniform float fzCount;
uniform float fzLength;
uniform vec2 fzDensity;
uniform float fzThickness;
uniform float fzClump;
uniform float fzDroop;
uniform vec3 fzTip;
uniform float fzRootShade;
uniform float fzSpeckle;
uniform vec3 fzSpeckleColor;
uniform float fzMask;
uniform float fzSeed;
uniform float fzFlow;
uniform vec3 fzFlowDir;
uniform float fzWind;
varying float vFzT;
`;

const FUZZ_FRAGMENT = /* glsl */ `
float fzHash(vec2 p) { return fract(sin(dot(p, vec2(41.37, 289.11)) + fzSeed) * 43758.5453); }
vec2 fzHash2(vec2 p) { return vec2(fzHash(p), fzHash(p + 19.19)); }
float fzNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(fzHash(i), fzHash(i + vec2(1.0, 0.0)), u.x), mix(fzHash(i + vec2(0.0, 1.0)), fzHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
`;

export function createFuzzMaterial(sf: PatternUniforms): FuzzMaterial {
  const mat = new MeshPhysicalMaterial({ roughness: 1, sheen: 0.6, sheenRoughness: 0.8 }) as FuzzMaterial;
  const fz: FuzzUniforms = {
    fzCount: { value: 32 },
    fzLength: { value: 0.1 },
    fzDensity: { value: new Vector2(200, 200) },
    fzThickness: { value: 0.5 },
    fzClump: { value: 0.3 },
    fzDroop: { value: 0.1 },
    fzTip: { value: new Color('#ffffff') },
    fzRootShade: { value: 0.5 },
    fzSpeckle: { value: 0 },
    fzSpeckleColor: { value: new Color('#ffb45a') },
    fzMask: { value: 0 },
    fzSeed: { value: 0 },
    fzFlow: { value: 0 },
    fzFlowDir: { value: new Vector3(1, 0, 0) },
    fzWind: { value: 0 },
  };
  mat.userData = { fz };
  mat.defines = { USE_UV: '' };
  mat.alphaTest = 0.5;
  mat.alphaToCoverage = true;
  mat.customProgramCacheKey = () => 'seedform-fuzz-v2';
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sf, fz);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${MOTION_VERTEX_GLSL}\n${FUZZ_GLSL}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nvec3 sfDisp = sfMotion(position, objectNormal);`)
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        // Follow the surface's own motion so the shells stay rooted.
        transformed += sfDisp;
        vFzT = (float(gl_InstanceID) + 1.0) / fzCount;
        vec3 fzN = normalize(objectNormal);
        transformed += fzN * fzLength * vFzT;
        // Gravity bends tips in object space; good enough for tufts and pile.
        transformed.y -= fzDroop * fzLength * vFzT * vFzT;
        // Comb every strand one way, plus gusts that roll through twice per loop.
        float fzGust = fzWind * (0.5 + 0.5 * sin(6.28318530718 * (2.0 * sfTime - dot(position, fzFlowDir) * 0.11)));
        vec3 fzLean = fzFlowDir * (fzFlow + fzGust);
        fzLean -= fzN * dot(fzN, fzLean);
        transformed += fzLean * fzLength * vFzT * vFzT * 1.6;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PATTERN_UNIFORMS_GLSL}\n${PATTERN_FN_GLSL}\n${FUZZ_GLSL}\n${FUZZ_FRAGMENT}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        vec2 fzP = vUv * fzDensity;
        // Clumps: neighbouring strands share a height from low-frequency noise.
        float fzTuft = fzNoise(fzP * 0.09) * 0.7 + fzNoise(fzP * 0.27 + 3.1) * 0.3;
        float fzA = 0.0;
        float fzT = 0.0;
        float fzVar = 0.0;
        vec2 fzCell = vec2(0.0);
        // Two interleaved strand grids: twice the strands without making each one sub-pixel.
        for (int fzK = 0; fzK < 2; fzK++) {
          vec2 fzQ = fzP + float(fzK) * vec2(0.5, 0.37);
          vec2 fzC = floor(fzQ) + float(fzK) * 101.0;
          float fzH = mix(0.2 + 0.8 * fzHash(fzC), fzTuft, fzClump);
          fzH = clamp(fzH, 0.12, 1.0);
          vec2 fzLocal = fract(fzQ) - 0.5 - (fzHash2(fzC) - 0.5) * 0.75;
          float fzTk = vFzT / fzH;
          float fzRadius = fzThickness * 0.5 * (1.0 - fzTk * 0.9);
          float fzDist = length(fzLocal);
          float fzEdge = fwidth(fzDist) + 1e-4;
          float fzAk = (1.0 - smoothstep(fzRadius - fzEdge, fzRadius + fzEdge, fzDist)) * step(fzTk, 1.0);
          if (fzAk > fzA) {
            fzA = fzAk;
            fzT = fzTk;
            fzCell = fzC;
            fzVar = fzHash(fzC + 3.7);
          }
        }
        if (fzMask > 0.5 && sfPatType > 0.5 && sfPattern(vUv, 0.0) < 0.5) fzA = 0.0;
        diffuseColor.a = fzA;
        vec3 fzRoot = diffuseColor.rgb * (1.0 - fzRootShade);
        vec3 fzTipCol = fzTip * (0.82 + 0.36 * fzVar);
        diffuseColor.rgb = mix(fzRoot, fzTipCol, smoothstep(0.0, 1.0, fzT));
        if (fzSpeckle > 0.0 && fzHash(fzCell + 7.31) < fzSpeckle * 0.12 && fzT > 0.72) diffuseColor.rgb = fzSpeckleColor;`,
      );
  };
  return mat;
}

/** Push the Fuzz section onto a shell material for one object. */
export function applyFuzz(mat: FuzzMaterial, fuzz: Values, baseHex: string, tipHex: string, vertexColors: boolean, uvAspect: number, seed: number) {
  const fz = mat.userData.fz;
  if (mat.vertexColors !== vertexColors) mat.needsUpdate = true;
  mat.vertexColors = vertexColors;
  mat.color.set(vertexColors ? '#ffffff' : baseHex);
  mat.sheenColor.set(mixHex(tipHex, '#ffffff', 0.4));
  const layers = Math.round(num(fuzz, 'layers', 32));
  fz.fzCount.value = layers;
  fz.fzLength.value = num(fuzz, 'length', 0.12);
  const density = num(fuzz, 'density', 260);
  fz.fzDensity.value.set(density * Math.max(0.05, uvAspect), density);
  fz.fzThickness.value = num(fuzz, 'thickness', 0.55);
  fz.fzClump.value = num(fuzz, 'clump', 0.35);
  fz.fzDroop.value = num(fuzz, 'droop', 0.15);
  fz.fzTip.value.set(tipHex);
  fz.fzRootShade.value = num(fuzz, 'rootShade', 0.55);
  fz.fzSpeckle.value = num(fuzz, 'speckle', 0);
  fz.fzSpeckleColor.value.set(str(fuzz, 'speckleColor', '#ffb45a'));
  fz.fzMask.value = fuzz.onPattern === true ? 1 : 0;
  fz.fzSeed.value = (seed % 991) * 0.53;
  fz.fzFlow.value = num(fuzz, 'flow', 0);
  const a = (num(fuzz, 'flowAngle', 0) * Math.PI) / 180;
  fz.fzFlowDir.value.set(Math.cos(a), 0, Math.sin(a));
  return layers;
}
