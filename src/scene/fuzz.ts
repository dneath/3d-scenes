// Shell fuzz: the surface is redrawn N times, each copy pushed a little
// further along its normals, and each layer keeps only the pixels where a
// strand is still tall enough. One instanced draw per fuzzy object; the
// instance index is the shell layer. Reads as grass, moss, velvet pile or
// flocked snow depending on length, density and clumping. Flat blades turn
// round strands into tapered grass blades that each curve their own way.
//
// Strand edges blend rather than cut, so they stay smooth with or without
// multisampling (and with depth of field, which turns multisampling off).
// Strands finer than a pixel fade to the coverage they average out to, so a
// distant lawn reads as a soft pile instead of sparkling.
//
// Wind: gusts roll across in the wind's direction, always pushing one way,
// strands bend most near the tip and keep their length as they bend (a bent
// blade stands lower), and each blade flutters on its own phase. Everything
// completes whole cycles per loop.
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
  fzBlade: IUniform<number>;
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
uniform float fzBlade;
varying float vFzT;
varying float vFzGust;
varying float vFzTime;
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
// A strand's half-width at height t (0 root, 1 tip) as a share of Strand width: round strands thin
// steadily; blades keep their width most of the way, then come to a point.
float fzProfile(float t) {
  return fzBlade > 0.5 ? 1.0 - pow(clamp(t, 0.0, 1.0), 2.2) : 1.0 - clamp(t, 0.0, 1.0) * 0.9;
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
    fzBlade: { value: 0 },
  };
  mat.userData = { fz };
  mat.defines = { USE_UV: '' };
  // Blended, layer over layer from the root out (the instance order), so strand edges are smooth
  // whatever the multisampling; each layer still writes depth so the next one sits on top.
  mat.transparent = true;
  mat.depthWrite = true;
  mat.customProgramCacheKey = () => 'seedform-fuzz-v5';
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
        vFzTime = sfTime;
        vec3 fzN = normalize(objectNormal);
        // Gusts roll across in the wind's direction: two swells at two and three cycles per loop,
        // always pushing the same way, as wind does.
        float fzS = dot(position, fzFlowDir);
        float fzGust = fzWind * (0.55 + 0.3 * sin(6.28318530718 * (2.0 * sfTime - fzS * 0.11)) + 0.15 * sin(6.28318530718 * (3.0 * sfTime - fzS * 0.23 + 1.7)));
        vFzGust = fzGust;
        vec3 fzLean = fzFlowDir * (fzFlow + fzGust);
        fzLean -= fzN * dot(fzN, fzLean);
        // Stiff at the root, bending most near the tip; gravity pulls tips down (in object space).
        float fzBend = vFzT * vFzT;
        vec3 fzSide = fzLean * fzBend * 1.6;
        fzSide.y -= fzDroop * fzBend;
        // A bent strand keeps its length, so it stands lower rather than stretching.
        vec3 fzUp = fzN + fzSide / max(1e-3, vFzT);
        transformed += normalize(fzUp + fzN * 1e-3) * fzLength * vFzT;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PATTERN_UNIFORMS_GLSL}\n${PATTERN_FN_GLSL}\n${FUZZ_GLSL}\n${FUZZ_FRAGMENT}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        vec2 fzP = vUv * fzDensity;
        vec2 fzFw = fwidth(fzP);
        // Strand cells per pixel: past about one, single strands can't be drawn, only their average. Measured
        // along the less squashed direction, so blades seen side-on along a silhouette still show their tips.
        float fzPx = max(min(fzFw.x, fzFw.y), 1e-4);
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
          float fzTk = vFzT / fzH;
          // Where the strand stands in its cell, the way it curves, and its flutter in the gusts.
          vec2 fzRoot = (fzHash2(fzC) - 0.5) * mix(0.75, 0.45, fzBlade);
          float fzAng = 6.28318530718 * fzHash(fzC + 5.17);
          vec2 fzDir = vec2(cos(fzAng), sin(fzAng));
          float fzFlutter = sin(6.28318530718 * (3.0 * vFzTime + fzHash(fzC + 8.3)));
          vec2 fzLocal = fract(fzQ) - 0.5 - fzRoot - fzDir * fzTk * fzTk * (0.22 * fzBlade + 0.09 * fzFlutter * vFzGust);
          // A blade is flat: thin along the way it curves, wide across it.
          vec2 fzB = vec2(dot(fzLocal, fzDir), dot(fzLocal, vec2(-fzDir.y, fzDir.x)));
          float fzDist = fzBlade > 0.5 ? length(vec2(fzB.x * 3.6, fzB.y)) : length(fzLocal);
          float fzRadius = fzThickness * 0.5 * fzProfile(fzTk);
          // Coverage, not a hard cut: an edge spreads over about a pixel, and a strand thinner than
          // a pixel covers only its share of it.
          float fzEdge = fwidth(fzDist) + 1e-4;
          float fzAk = clamp((fzRadius - fzDist) / fzEdge + 0.5, 0.0, 1.0) * clamp(2.0 * fzRadius / fzEdge, 0.0, 1.0) * step(fzTk, 1.0);
          if (fzAk > fzA) {
            fzA = fzAk;
            fzT = fzTk;
            fzCell = fzC;
            fzVar = fzHash(fzC + 3.7);
          }
        }
        // Far away (or very dense), each layer shows the share of it the strands cover on average.
        float fzTypical = vFzT / 0.6;
        float fzRt = fzThickness * 0.5 * fzProfile(fzTypical);
        float fzAvg = clamp(2.0 * 3.14159 * fzRt * fzRt * (fzBlade > 0.5 ? 0.28 : 1.0) * clamp(1.15 - vFzT, 0.0, 1.0) * 1.4, 0.0, 1.0);
        float fzLod = smoothstep(0.35, 0.95, fzPx);
        fzA = mix(fzA, fzAvg, fzLod);
        fzT = mix(fzT, vFzT, fzLod);
        float fzCellAA;
        if (fzMask > 0.5 && sfPatType > 0.5 && sfPatternCell(vUv, 0.0, fzCellAA) < 0.5) fzA = 0.0;
        if (fzA < 0.004) discard;
        diffuseColor.a = fzA;
        vec3 fzRootCol = diffuseColor.rgb * (1.0 - fzRootShade);
        vec3 fzTipCol = fzTip * (0.82 + 0.36 * fzVar);
        // In a lawn a few blades run drier and lighter, so it isn't one flat green.
        if (fzBlade > 0.5) fzTipCol = mix(fzTipCol, fzTipCol * vec3(1.3, 1.14, 0.55), step(0.86, fzHash(fzCell + 2.9)) * 0.75 * (1.0 - fzLod));
        float fzG = smoothstep(0.0, 1.0, fzT);
        diffuseColor.rgb = mix(fzRootCol, fzTipCol, fzBlade > 0.5 ? pow(fzG, 0.75) : fzG);
        if (fzSpeckle > 0.0 && fzHash(fzCell + 7.31) < fzSpeckle * 0.12 && fzT > 0.72) diffuseColor.rgb = fzSpeckleColor;`,
      );
  };
  return mat;
}

/** Push the Fuzz section onto a shell material for one object. */
export function applyFuzz(mat: FuzzMaterial, fuzz: Values, baseHex: string, tipHex: string, vertexColors: boolean, uvAspect: number, seed: number) {
  const fz = mat.userData.fz;
  // Strands either grow in the surface's own color, or in one color of their own (a green lawn on any palette).
  const own = str(fuzz, 'baseFrom', 'surface') === 'custom';
  const perVertex = vertexColors && !own;
  if (mat.vertexColors !== perVertex) mat.needsUpdate = true;
  mat.vertexColors = perVertex;
  mat.color.set(own ? str(fuzz, 'baseColor', '#122c0d') : perVertex ? '#ffffff' : baseHex);
  // Blades get only a little sheen: a lawn is matte, and a pale sheen washes the green out.
  mat.sheen = fuzz.blades === true ? 0.2 : 0.6;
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
  fz.fzBlade.value = fuzz.blades === true ? 1 : 0;
  const a = (num(fuzz, 'flowAngle', 0) * Math.PI) / 180;
  fz.fzFlowDir.value.set(Math.cos(a), 0, Math.sin(a));
  return layers;
}
