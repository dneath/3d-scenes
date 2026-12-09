// The lens: depth of field, glow, diffusion, tone map + grade, anti-aliasing,
// fringe, vignette and grain. Effect instances are created once and updated in
// place so dragging a slider never rebuilds the composer.
//
// Anti-aliasing works in two layers: multisampling smooths geometry edges as
// the scene is drawn (off while depth of field is on, see below), and SMAA
// then cleans up what multisampling can't reach: shading and highlight edges,
// fine pattern detail, the logo's exact-color face, and every edge while depth
// of field is on. It runs on the graded image, before grain, so the grain
// stays crisp.
//
// Contact shade (ambient occlusion, N8AO) runs first on the drawn scene: it reads
// depth to find creases, crowded roots and the ground under a form, and darkens
// them softly. Like depth of field it needs a depth texture, so it also turns
// multisampling off while it's on, and SMAA carries the edges alone.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { HalfFloatType, Sphere, Vector2, Vector3 } from 'three';
import { useThree } from '@react-three/fiber';
import { EffectComposer, N8AO } from '@react-three/postprocessing';
import {
  BlendFunction,
  BloomEffect,
  ChromaticAberrationEffect,
  DepthOfFieldEffect,
  EdgeDetectionMode,
  EffectAttribute,
  SMAAEffect,
  SMAAPreset,
  VignetteEffect,
  type EffectComposer as ComposerImpl,
} from 'postprocessing';
import { useDoc, useStore } from '../state/store';
import { bool, num, str } from '../state/params';
import { GradeEffect, TONE_INDEX } from './effects/GradeEffect';
import { GrainEffect } from './effects/GrainEffect';
import { BrandFaceEffect } from './effects/BrandFaceEffect';
import { SanitizePass } from './effects/SanitizePass';
import { bridge, useSceneInfo } from './bridge';
import { addSharpZone, focusPlane } from './focus';

/** N8AO's pass, as far as it's used here. */
type AoPass = { autoDetectTransparency: boolean; configuration: { transparencyAware: boolean; halfRes: boolean } };

export function Effects() {
  const fx = useDoc((d) => d.effects);
  const grade = useDoc((d) => d.grade);
  const contact = useDoc((d) => num(d.lighting, 'contactShade', 0));
  const contactReach = useDoc((d) => num(d.lighting, 'contactReach', 0.35));
  const previewHalfRes = useDoc((d) => str(d.view, 'quality', 'balanced') !== 'crisp');
  const sceneRadius = useSceneInfo((s) => s.bounds.getBoundingSphere(new Sphere()).radius);
  const ao = useRef<AoPass | null>(null);
  const setAo = useCallback((p: AoPass | null) => {
    ao.current = p;
    // The scene's transparent pieces (glass, fuzz shells) would each be drawn a second time just for this; skip it.
    if (p) {
      p.autoDetectTransparency = false;
      p.configuration.transparencyAware = false;
    }
  }, []);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  // The composer is rebuilt inside its own component (turning depth of field on or off swaps MSAA), without
  // this component rendering again, so the bridge follows the ref itself. Exports always get the live composer.
  const setComposer = useCallback((c: ComposerImpl | null) => {
    bridge.composer = c;
  }, []);

  const bloom = useMemo(() => new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.85, luminanceSmoothing: 0.2, intensity: 0.5, radius: 0.7, levels: 8 }), []);
  const diffusion = useMemo(
    () =>
      new BloomEffect({
        mipmapBlur: true,
        luminanceThreshold: 0,
        luminanceSmoothing: 0,
        intensity: 1,
        radius: 0.85,
        levels: 9,
        blendFunction: BlendFunction.SCREEN,
      }),
    [],
  );
  // Focus follows the composition (focus.ts): from the camera's distance to the point it orbits (the
  // orbit controls' target while you orbit or pan, the saved pose otherwise, as in the web embed) and
  // the composition's size. It's worked out each time the effect renders, so the viewport, PNG and
  // video exports and the web embed all focus the same way, however the camera got where it is.
  const controls = useThree((s) => s.controls) as { target?: Vector3 } | null;
  const focus = useRef({ controls, at: 0, depth: 0.3 });
  focus.current = { controls, at: num(fx, 'focusAt', 0), depth: num(fx, 'sharpDepth', 0.3) };
  const dof = useMemo(() => {
    const effect = new DepthOfFieldEffect(camera, { focusDistance: 10, focusRange: 4, bokehScale: 3 });
    addSharpZone(effect.cocMaterial);
    const orbitPoint = new Vector3();
    const sphere = new Sphere();
    const update = effect.update.bind(effect);
    effect.update = (...args: Parameters<typeof update>) => {
      const { controls, at, depth } = focus.current;
      const target = controls?.target ?? orbitPoint.fromArray(useStore.getState().doc.camera.target);
      const radius = useSceneInfo.getState().bounds.getBoundingSphere(sphere).radius;
      const plane = focusPlane(camera.position.distanceTo(target), radius, at, depth, camera.near);
      effect.cocMaterial.focusDistance = plane.focusDistance;
      effect.cocMaterial.focusRange = plane.focusRange;
      effect.cocMaterial.uniforms.sharpZone.value = plane.sharpZone;
      update(...args);
    };
    return effect;
  }, [camera]);
  const smaa = useMemo(() => {
    const effect = new SMAAEffect({ preset: SMAAPreset.HIGH, edgeDetectionMode: EdgeDetectionMode.COLOR });
    // SMAA only reads depth for predication, which is off. Asking for a depth texture would make the composer
    // resolve one from the multisampled buffer, which fails (see the note on multisampling below).
    (effect as unknown as { setAttributes: (a: number) => void }).setAttributes(EffectAttribute.CONVOLUTION);
    // Edges in the darks count too: the lens chain works in linear light, where they're small numbers.
    effect.edgeDetectionMaterial.edgeDetectionThreshold = 0.05;
    return effect;
  }, []);
  const fringe = useMemo(() => new ChromaticAberrationEffect({ offset: new Vector2(0.001, 0.001), radialModulation: true, modulationOffset: 0.2 }), []);
  const vignette = useMemo(() => new VignetteEffect({ offset: 0.35, darkness: 0.4 }), []);
  const gradeFx = useMemo(() => new GradeEffect(), []);
  const grain = useMemo(() => new GrainEffect(), []);
  const sanitize = useMemo(() => new SanitizePass(), []);
  const brandFace = useMemo(() => new BrandFaceEffect(() => ({ scene: bridge.scene, camera: bridge.camera, logo: bridge.logo, helpers: bridge.helpers })), []);
  // With Make room off, forms can pass in front of the logo, so its exact-color face respects depth.
  brandFace.occlude = useDoc((d) => d.logo.makeRoom === false);
  const logoOn = useDoc((d) => bool(d.logo, 'enabled'));
  const exportScale = useRef(1);

  useEffect(
    () => () => {
      [bloom, diffusion, dof, smaa, fringe, vignette, gradeFx, grain, brandFace, sanitize].forEach((e) => e.dispose());
    },
    [bloom, diffusion, dof, smaa, fringe, vignette, gradeFx, grain, brandFace, sanitize],
  );

  useEffect(() => {
    bloom.intensity = num(fx, 'bloom', 0) * 1.6;
    bloom.luminanceMaterial.threshold = num(fx, 'bloomThreshold', 0.85);
    bloom.mipmapBlurPass.radius = 0.4 + num(fx, 'bloomRadius', 0.7) * 0.55;

    const d = num(fx, 'diffusion', 0);
    diffusion.intensity = 1.2;
    diffusion.blendMode.opacity.value = d * 0.75;
    diffusion.mipmapBlurPass.radius = 0.5 + num(fx, 'diffusionRadius', 0.8) * 0.45;

    // Blur size is in pixels: exports scale it with their size, so a large PNG is as soft as the preview.
    dof.bokehScale = num(fx, 'bokeh', 3) * exportScale.current;

    const ca = num(fx, 'chroma', 0) * 0.006;
    fringe.offset.set(ca, ca * 0.6);

    const v = num(fx, 'vignette', 0);
    vignette.darkness = v * 0.85;
    vignette.offset = 0.5 - v * 0.2;

    gradeFx.set('grExposure', Math.pow(2, num(fx, 'exposure', 0)));
    gradeFx.set('grTone', TONE_INDEX[str(fx, 'tone', 'neutral')] ?? 1);
    gradeFx.setBalance(num(grade, 'temperature', 0), num(grade, 'tint', 0));
    gradeFx.set('grContrast', num(grade, 'contrast', 0));
    gradeFx.set('grSaturation', num(grade, 'saturation', 0));
    gradeFx.set('grHue', (num(grade, 'hue', 0) * Math.PI) / 180);
    gradeFx.set('grShadows', num(grade, 'shadows', 0));
    gradeFx.set('grHighlights', num(grade, 'highlights', 0));
    gradeFx.set('grFade', num(grade, 'fade', 0));
    gradeFx.setTint('grShadowTint', str(grade, 'shadowTint', '#2a3a66'));
    gradeFx.set('grShadowAmt', num(grade, 'shadowTintAmount', 0));
    gradeFx.setTint('grHighlightTint', str(grade, 'highlightTint', '#ffd9a8'));
    gradeFx.set('grHighlightAmt', num(grade, 'highlightTintAmount', 0));

    grain.set('gnAmount', num(fx, 'grain', 0));
    grain.set('gnSize', num(fx, 'grainSize', 1.2) * exportScale.current);
    grain.set('gnColored', bool(fx, 'grainColor') ? 1 : 0);
    grain.animate = bool(fx, 'grainAnimate');
    invalidate();
  }, [fx, grade, bloom, diffusion, dof, fringe, vignette, gradeFx, grain, invalidate]);

  useEffect(() => {
    // Pixel-sized effects (grain, depth-of-field blur) follow the frame's size, so any size of output looks like the preview.
    bridge.setExportScale = (scale: number) => {
      exportScale.current = scale;
      grain.set('gnSize', num(fx, 'grainSize', 1.2) * scale);
      dof.bokehScale = num(fx, 'bokeh', 3) * scale;
      // The preview may shade at half size to stay quick; exports always shade at full size.
      if (ao.current) ao.current.configuration.halfRes = scale === 1 ? previewHalfRes : false;
    };
  }, [fx, grain, dof, previewHalfRes]);

  const showBloom = num(fx, 'bloom', 0) > 0.001;
  const showDiffusion = num(fx, 'diffusion', 0) > 0.001;
  const showDof = bool(fx, 'dof');
  const showFringe = num(fx, 'chroma', 0) > 0.001;
  const showVignette = num(fx, 'vignette', 0) > 0.001;
  const showGrain = num(fx, 'grain', 0) > 0.001;
  const showAo = contact > 0.001;
  const plainMsaa = !showDof && !showAo;

  // A multisampled buffer can't resolve the depth texture depth of field and contact
  // shade need (the blit fails and the frame freezes), so MSAA steps aside while either is on.
  // That, or a new camera, needs a new composer: it's mounted fresh (the key)
  // rather than rebuilt in place, which could draw one frame with the old,
  // already released one (a black flash).
  return (
    <EffectComposer key={`${plainMsaa ? 'msaa' : 'depth'}:${camera.uuid}`} ref={setComposer} multisampling={plainMsaa ? 4 : 0} frameBufferType={HalfFloatType}>
      <primitive object={sanitize} />
      {showAo ? (
        <N8AO
          ref={setAo as never}
          quality="medium"
          halfRes={previewHalfRes}
          aoRadius={Math.max(0.05, sceneRadius * (0.03 + contactReach * 0.22))}
          distanceFalloff={1}
          intensity={contact * 5}
          denoiseRadius={10}
        />
      ) : null}
      {showDof ? <primitive object={dof} /> : null}
      {showBloom ? <primitive object={bloom} /> : null}
      {showDiffusion ? <primitive object={diffusion} /> : null}
      <primitive object={gradeFx} />
      {/* After the grade, so the logo's face keeps its exact file colors. */}
      {logoOn ? <primitive object={brandFace} /> : null}
      <primitive object={smaa} />
      {showFringe ? <primitive object={fringe} /> : null}
      {showVignette ? <primitive object={vignette} /> : null}
      {showGrain ? <primitive object={grain} /> : null}
    </EffectComposer>
  );
}
