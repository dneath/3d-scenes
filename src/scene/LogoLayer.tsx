// Your logo, the scene's fixed centerpiece. It sits outside the composition
// (so Float, Drift, Shuffle and seeds never move it), at the camera's target,
// facing the camera, sized as a share of the frame's short side. Each fill
// color is its own mesh: the face is drawn twice, once lit into the scene and
// once on the brand-face layer that the lens lays over the finished image in
// exact color. Treatments only change the sides and the glow.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  Color,
  DataTexture,
  LinearFilter,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RedFormat,
  ShaderMaterial,
  Vector3,
  type Camera,
  type Group,
  type Material,
  type OrthographicCamera,
} from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useDoc } from '../state/store';
import { aspectRatio } from '../state/doc';
import { bool, num, str } from '../state/params';
import { mixHex } from '../lib/color';
import { buildLogoGeometry, logoDepth, parseLogo, type ParsedLogo } from '../logo/ingest';
import { SAMPLE_LOGO } from '../logo/sample';
import { shortSideAt } from '../logo/place';
import { bridge, isPerspective, useSceneInfo } from './bridge';
import { LOGO_FACE_LAYER } from './effects/BrandFaceEffect';
import { loopPhase, motionHeld, registerMotion } from './motion';

const DEG = Math.PI / 180;
/** How far the glow reaches past the outline, in logo units. */
const HALO_PAD = 0.45;

export function LogoLayer() {
  const vals = useDoc((d) => d.logo);
  const file = useDoc((d) => d.logoFile);
  const colors = useDoc((d) => d.colors);
  const view = useDoc((d) => d.view);
  const target = useDoc((d) => d.camera.target);
  const on = bool(vals, 'enabled');
  const logo = useMemo(() => (on ? parseLogo(file?.text ?? SAMPLE_LOGO) : null), [on, file]);

  const treatment = str(vals, 'treatment', 'flat');
  const depth = logoDepth(vals);
  const bevel = treatment === 'extruded' || treatment === 'glass' ? num(vals, 'bevel', 0.35) : 0;
  const parts = useMemo(() => (logo && !logo.strokeOnly ? buildLogoGeometry(logo, depth, bevel) : []), [logo, depth, bevel]);
  useEffect(
    () => () =>
      parts.forEach((p) => {
        p.cap.dispose();
        p.side.dispose();
      }),
    [parts],
  );

  // Face colors: the file's own, the palette's (one per fill), or one custom color.
  const colorFrom = str(vals, 'colorFrom', 'brand');
  const custom = str(vals, 'color', '#ffffff');
  const faces = parts.map((p, i) => (colorFrom === 'custom' ? custom : colorFrom === 'palette' ? colors[i % colors.length] : p.color));
  const faceKey = faces.join();
  const glow = num(vals, 'glow', 3);

  const mats = useMemo(
    () =>
      parts.map(() => ({
        cap: new MeshBasicMaterial({ fog: false, toneMapped: false, name: 'Logo face' }),
        face: new MeshBasicMaterial({ fog: false, toneMapped: false, name: 'Logo face (exact)' }),
        side: sideMaterial(treatment),
      })),
    [parts, treatment],
  );
  useEffect(() => () => mats.forEach((m) => [m.cap, m.face, m.side].forEach((x) => x.dispose())), [mats]);
  useLayoutEffect(() => {
    mats.forEach((m, i) => {
      const hex = faces[i];
      m.face.color.set(hex);
      m.cap.color.set(hex).multiplyScalar(treatment === 'light' ? 1 + glow * 0.4 : 1);
      paintSide(m.side, treatment, hex, glow, depth);
    });
    bridge.invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mats, faceKey, treatment, glow, depth]);

  // A soft light around the outline, read from the logo's distance field.
  const halo = useMemo(() => (logo && !logo.strokeOnly ? haloParts(logo) : null), [logo]);
  useEffect(
    () => () => {
      if (halo) [halo.geometry, halo.material, halo.material.uniforms.field.value as DataTexture].forEach((x) => x.dispose());
    },
    [halo],
  );
  const haloOn = treatment === 'light' && !!halo;
  useLayoutEffect(() => {
    if (!halo) return;
    halo.material.uniforms.tint.value.set(faces[0] ?? '#ffffff');
    halo.material.uniforms.strength.value = glow * 0.35;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [halo, faceKey, glow]);

  const group = useRef<Group>(null);
  const turn = num(vals, 'angle', 0) * DEG;
  const size = num(vals, 'size', 0.22);
  const aspect = aspectRatio(str(view, 'aspect', '16:9'));
  const fallback = useMemo(() => new Vector3(...target), [target]);
  const lift = useSceneInfo((s) => s.logoLift);
  useEffect(() => {
    bridge.logo = group.current;
    return () => {
      bridge.logo = null;
    };
  }, [parts]);

  // Hover: one rise and settle per loop with a slight tilt, on the shared loop clock so it repeats with everything else.
  const moving = useDoc((d) => bool(d.motion, 'enabled'));
  const duration = useDoc((d) => num(d.motion, 'duration', 12));
  const hover = moving ? num(vals, 'hover', 0.35) : 0;
  const phase = useRef(0);
  // The lift eases to its target, so the logo glides forward or back as the camera moves rather than jumping.
  const liftNow = useRef(lift);
  const lastTarget = useRef(new Vector3());
  const place = useRef<(camera: Camera, target: Vector3) => void>(() => {});
  place.current = (camera, t) => {
    const g = group.current;
    if (!g) return;
    lastTarget.current.copy(t);
    // Lifted toward the camera past the forms under it; the size below follows the new distance, so it looks the same in the frame.
    g.position.copy(camera.position).sub(t).normalize().multiplyScalar(liftNow.current).add(t);
    g.quaternion.copy(camera.quaternion);
    if (turn) g.rotateY(turn);
    const short = isPerspective(camera)
      ? shortSideAt(camera.position.distanceTo(g.position), camera.fov, aspect)
      : shortSideAt(0, 0, aspect, ((camera as OrthographicCamera).top - (camera as OrthographicCamera).bottom) / (camera as OrthographicCamera).zoom);
    const world = size * short;
    g.scale.setScalar(world);
    if (hover > 0) {
      const a = Math.PI * 2 * phase.current;
      g.translateY(hover * 0.035 * world * Math.sin(a));
      g.rotateX(hover * 0.07 * Math.sin(a + Math.PI / 2) * Math.sin(a));
      g.rotateZ(hover * 0.025 * Math.sin(a));
    }
  };
  useEffect(
    () =>
      registerMotion((t) => {
        phase.current = t;
        if (bridge.camera) place.current(bridge.camera, lastTarget.current);
      }),
    [],
  );

  useFrame(({ camera, controls, clock, invalidate }, delta) => {
    const gap = lift - liftNow.current;
    if (Math.abs(gap) > 1e-4) {
      liftNow.current += gap * (1 - Math.exp(-Math.min(0.1, delta) * 10));
      if (Math.abs(lift - liftNow.current) > 1e-3) invalidate();
      else liftNow.current = lift;
    }
    if (moving && !motionHeld()) phase.current = loopPhase(clock.elapsedTime, duration);
    place.current(camera, (controls as OrbitControlsImpl | null)?.target ?? fallback);
  });

  if (!parts.length) return null;
  return (
    <group ref={group} name="Logo">
      {haloOn && halo ? (
        <mesh geometry={halo.geometry} material={halo.material} position={[0, 0, -depth / 2 - 0.002]} renderOrder={-1} userData={{ noExport: true }} />
      ) : null}
      {parts.map((p, i) => (
        <group key={i} name={`Logo ${p.color}`}>
          <mesh name="Logo face" geometry={p.cap} material={mats[i].cap} castShadow />
          <mesh name="Logo side" geometry={p.side} material={mats[i].side} castShadow />
          <mesh geometry={p.cap} material={mats[i].face} layers={LOGO_FACE_LAYER} userData={{ noExport: true }} />
        </group>
      ))}
    </group>
  );
}

function sideMaterial(treatment: string): Material {
  if (treatment === 'light') return new MeshBasicMaterial({ toneMapped: false, name: 'Logo side' });
  if (treatment === 'glass')
    return new MeshPhysicalMaterial({ transmission: 1, roughness: 0.06, ior: 1.5, metalness: 0, clearcoat: 1, name: 'Logo glass' });
  if (treatment === 'extruded') return new MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, metalness: 0, name: 'Logo side' });
  return new MeshStandardMaterial({ roughness: 0.6, metalness: 0, name: 'Logo side' });
}

function paintSide(m: Material, treatment: string, hex: string, glow: number, depth: number) {
  if (treatment === 'light') (m as MeshBasicMaterial).color.set(hex).multiplyScalar(0.6 + glow * 0.25);
  else if (treatment === 'glass') {
    const g = m as MeshPhysicalMaterial;
    g.color.set(mixHex(hex, '#ffffff', 0.55));
    g.attenuationColor = new Color(hex);
    g.attenuationDistance = Math.max(0.05, depth * 2);
    g.thickness = depth;
  } else if (treatment === 'extruded') (m as MeshPhysicalMaterial).color.set(hex);
  else (m as MeshStandardMaterial).color.set(mixHex(hex, '#000000', 0.3));
}

/** A plane behind the logo whose shader turns distance from the outline into falling-off light. */
function haloParts(logo: ParsedLogo) {
  const span = Math.max(logo.width, logo.height) + HALO_PAD * 2;
  const res = 192;
  const data = new Uint8Array(res * res);
  for (let j = 0; j < res; j++)
    for (let i = 0; i < res; i++) {
      const x = ((i + 0.5) / res - 0.5) * span;
      const y = ((j + 0.5) / res - 0.5) * span;
      data[j * res + i] = Math.round(Math.min(1, Math.max(0, logo.field.sample(x, y) / HALO_PAD)) * 255);
    }
  const field = new DataTexture(data, res, res, RedFormat);
  field.magFilter = field.minFilter = LinearFilter;
  field.needsUpdate = true;
  const material = new ShaderMaterial({
    uniforms: { field: { value: field }, tint: { value: new Color() }, strength: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D field;
      uniform vec3 tint;
      uniform float strength;
      varying vec2 vUv;
      void main() {
        float d = texture2D(field, vUv).r;
        float a = exp(-d * 5.0) * (1.0 - smoothstep(0.85, 1.0, d));
        gl_FragColor = vec4(tint * a * strength, 1.0);
      }`,
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
  });
  return { geometry: new PlaneGeometry(span, span), material };
}
