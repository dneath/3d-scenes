// Your logo, the scene's fixed centerpiece. It sits outside the composition
// (so Float, Drift, Shuffle and seeds never move it), centered on the camera's
// target unless you move it, facing the camera unless you turn it, and sized
// as a share of the frame's short side (see src/logo/place.ts). Each fill
// color is its own mesh: the face is drawn twice, once lit into the scene and
// once on the brand-face layer that the lens lays over the finished image in
// exact color. Treatments only change the sides and the glow. When a visitor
// turns the scene (Interaction), the logo turns and shifts with the forms
// around it, or stays pinned to the frame, and can drift toward the pointer.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PivotControls } from '@react-three/drei';
import type { OnDragStartProps } from '@react-three/drei/web/pivotControls/context';
import {
  AdditiveBlending,
  Color,
  DataTexture,
  LinearFilter,
  Matrix4,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RedFormat,
  ShaderMaterial,
  Vector3,
  type Camera,
  type Group,
  type Material,
} from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useDoc, useStore } from '../state/store';
import { aspectRatio } from '../state/doc';
import { bool, num, str } from '../state/params';
import { mixHex } from '../lib/color';
import { buildLogoGeometry, logoDepth, parseLogo, type ParsedLogo } from '../logo/ingest';
import { SAMPLE_LOGO } from '../logo/sample';
import {
  frameCameraAt,
  liftDirection,
  liveFrameCamera,
  logoPose,
  poseValues,
  positionValues,
  rotationValues,
  shortSideAt,
  type FrameCamera,
  type PoseValues,
} from '../logo/place';
import { bridge, useLogoEdit, useSceneInfo } from './bridge';
import { LOGO_FACE_LAYER } from './effects/BrandFaceEffect';
import { loopPhase, motionHeld, registerMotion } from './motion';
import { registerTimeline } from './timelineDrive';
import { sampleTrack } from '../state/timeline';
import { interactionSettings, swing } from './interaction';

/** How far the glow reaches past the outline, in logo units. */
const HALO_PAD = 0.45;
const ONE = new Vector3(1, 1, 1);
/** At Logo drift 1, with the pointer at an edge: how far the logo shifts (a share of its size) and turns. */
const DRIFT_SHIFT = 0.3;
const DRIFT_TURN = (16 * Math.PI) / 180;
/**
 * The gizmo is drawn in a three-quarter view (looking down and from the right), because squared
 * to the camera its turn and tilt rings would be seen edge-on, on top of the arrows.
 */
const GIZMO_VIEW: [number, number, number] = [0.44, -0.61, 0];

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
  const built = useMemo(() => (logo && !logo.strokeOnly ? buildLogoGeometry(logo, depth, bevel) : null), [logo, depth, bevel]);
  const parts = useMemo(() => built?.parts ?? [], [built]);
  useEffect(
    () => () => {
      built?.parts.forEach((p) => {
        p.cap.dispose();
        p.side.dispose();
      });
      built?.backing.dispose();
    },
    [built],
  );

  // Face colors: the file's own, the palette's (one per fill), or one custom color.
  const colorFrom = str(vals, 'colorFrom', 'brand');
  const custom = str(vals, 'color', '#ffffff');
  const faces = parts.map((p, i) => (colorFrom === 'custom' ? custom : colorFrom === 'palette' ? colors[i % colors.length] : p.color));
  const faceKey = faces.join();
  const glow = num(vals, 'glow', 3);

  // Materials follow the number of colors and the treatment, not the geometry, so dragging Depth or Bevel only swaps meshes.
  const count = parts.length;
  const mats = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        // Each color's face sits on the plain backing cap, a hair in front of it.
        cap: new MeshBasicMaterial({ fog: false, toneMapped: false, name: 'Logo face', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
        face: new MeshBasicMaterial({ fog: false, toneMapped: false, name: 'Logo face (exact)' }),
        side: sideMaterial(treatment),
      })),
    [count, treatment],
  );
  const backingMat = useMemo(() => new MeshBasicMaterial({ fog: false, toneMapped: false, name: 'Logo backing' }), []);
  useEffect(() => () => mats.forEach((m) => [m.cap, m.face, m.side].forEach((x) => x.dispose())), [mats]);
  useEffect(() => () => backingMat.dispose(), [backingMat]);
  useLayoutEffect(() => {
    mats.forEach((m, i) => {
      const hex = faces[i];
      m.face.color.set(hex);
      m.cap.color.set(hex).multiplyScalar(treatment === 'light' ? 1 + glow * 0.4 : 1);
      paintSide(m.side, treatment, hex, glow, depth);
    });
    if (mats[0]) backingMat.color.copy(mats[0].cap.color);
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
  const interact = interactionSettings(useDoc((d) => d.interact));
  const drift = interact.on ? interact.drift : 0;
  const phase = useRef(0);
  // The lift eases to its target, so the logo glides forward or back as the camera moves rather than jumping.
  const liftNow = useRef(lift);
  const lastTarget = useRef(new Vector3());
  // While the gizmo is dragged, the pose comes from the drag and reaches the document when you let go.
  const dragging = useRef<PoseValues | null>(null);
  const pose = poseValues(vals);
  // Where the logo rests this frame, lifted but not hovering: the gizmo sits here.
  const rest = useRef({ cam: null as FrameCamera | null, position: new Vector3(), quaternion: new Quaternion(), facing: new Quaternion() });
  const gizmoMatrix = useMemo(() => new Matrix4(), []);
  const place = useRef<(camera: Camera, target: Vector3) => void>(() => {});
  place.current = (camera, t) => {
    const g = group.current;
    if (!g) return;
    lastTarget.current.copy(t);
    const live = liveFrameCamera(camera, t, aspect);
    // While a visitor turns the scene, In the scene places the logo by the camera as it was before the
    // turn, so the logo turns and shifts with the forms; Pinned places it by the camera as it is.
    const turned = swing.rest && !swing.parked ? swing.rest : null;
    const cam = turned && interact.logo === 'scene' ? frameCameraAt(live, turned.position, turned.target) : live;
    const p = logoPose(cam, dragging.current ?? pose, size);
    const normal = new Vector3(0, 0, 1).applyQuaternion(p.quaternion);
    // Lifted toward the camera past the forms under it; the size below follows the new distance, so it looks the same in the frame.
    g.position.copy(p.center).addScaledVector(liftDirection(p.center, normal, cam), liftNow.current);
    g.quaternion.copy(p.quaternion);
    const along = g.position.clone().sub(cam.position).dot(cam.forward);
    const world = size * shortSideAt(along, cam.fov, cam.aspect, cam.orthoHeight);
    g.scale.setScalar(world);
    const r = rest.current;
    r.cam = cam;
    r.position.copy(g.position);
    r.quaternion.copy(g.quaternion);
    r.facing.copy(camera.quaternion);
    // Drift: toward the pointer and turning to meet it, as if it floated nearer than the forms.
    if (turned && drift > 0) {
      const { x, y } = swing.look;
      g.position.addScaledVector(cam.right, x * drift * DRIFT_SHIFT * world).addScaledVector(cam.up, y * drift * DRIFT_SHIFT * world);
      g.quaternion
        .premultiply(new Quaternion().setFromAxisAngle(cam.up, x * drift * DRIFT_TURN))
        .premultiply(new Quaternion().setFromAxisAngle(cam.right, -y * drift * DRIFT_TURN));
    }
    if (hover > 0) {
      const a = Math.PI * 2 * phase.current;
      g.translateY(hover * 0.035 * world * Math.sin(a));
      g.rotateX(hover * 0.07 * Math.sin(a + Math.PI / 2) * Math.sin(a));
      g.rotateZ(hover * 0.025 * Math.sin(a));
    }
  };
  useEffect(() => {
    const unregister = registerMotion((t) => {
      phase.current = t;
      if (bridge.camera) place.current(bridge.camera, lastTarget.current);
    });
    bridge.placeLogo = () => {
      if (bridge.camera) place.current(bridge.camera, lastTarget.current);
    };
    // A keyed camera moves without a frame in between when a video renders: the logo follows it there and then.
    const untimed = registerTimeline((tl, t) => {
      const v = tl ? sampleTrack(tl, 'camera', t) : null;
      if (v && bridge.camera) place.current(bridge.camera, new Vector3(v[3], v[4], v[5]));
    });
    return () => {
      unregister();
      untimed();
      bridge.placeLogo = () => {};
    };
  }, []);

  useFrame(({ camera, controls, clock, invalidate }, delta) => {
    const gap = lift - liftNow.current;
    if (Math.abs(gap) > 1e-4) {
      liftNow.current += gap * (1 - Math.exp(-Math.min(0.1, delta) * 10));
      if (Math.abs(lift - liftNow.current) > 1e-3) invalidate();
      else liftNow.current = lift;
    }
    if (moving && !motionHeld()) phase.current = loopPhase(clock.elapsedTime, duration);
    place.current(camera, swing.rest?.target ?? (controls as OrbitControlsImpl | null)?.target ?? fallback);
    // The gizmo follows the resting pose, squared to the camera so its arrows run across, up and toward you.
    gizmoMatrix.compose(rest.current.position, rest.current.facing, ONE);
  });

  const editing = useLogoEdit((s) => s.editing) && on && parts.length > 0;
  const gizmo = useRef<Group>(null);
  useEffect(() => {
    const g = gizmo.current;
    if (!editing || !g) return;
    bridge.helpers.add(g);
    return () => void bridge.helpers.delete(g);
  }, [editing]);
  const invalidate = useThree((s) => s.invalidate);
  const start = useRef({ quaternion: new Quaternion(), facing: new Quaternion(), lift: 0, handle: null as OnDragStartProps | null });
  const onDragStart = (handle: OnDragStartProps) => {
    const r = rest.current;
    // The resting rotation without hover: the camera's facing times turn, tilt and roll.
    start.current.quaternion.copy(r.quaternion);
    start.current.facing.copy(r.facing);
    start.current.lift = liftNow.current;
    start.current.handle = handle;
    dragging.current = { ...pose };
  };
  const onDrag = (_l: Matrix4, _dl: Matrix4, w: Matrix4, dw: Matrix4) => {
    const cam = rest.current.cam;
    const handle = start.current.handle;
    if (!cam || !dragging.current || !handle) return;
    const from = { ...pose };
    if (handle.component === 'Rotator') {
      const dq = new Quaternion();
      dw.decompose(new Vector3(), dq, new Vector3());
      const q = dq.multiply(start.current.quaternion);
      dragging.current = { ...from, ...rotationValues(start.current.facing.clone().invert().multiply(q)) };
    } else {
      // Back from where the gizmo is to where the logo rests, undoing the lift along the same ray.
      const at = new Vector3().setFromMatrixPosition(w);
      const normal = new Vector3(0, 0, 1).applyQuaternion(start.current.quaternion);
      const to = positionValues(cam, at.clone().sub(liftDirection(at, normal, cam).multiplyScalar(start.current.lift)));
      // Each handle moves only what it names: the red arrow Across, green Up, blue Forward; a square moves its two.
      const moves = handle.component === 'Arrow' ? [handle.axis] : [0, 1, 2].filter((a) => a !== handle.axis);
      dragging.current = {
        ...from,
        x: moves.includes(0) ? to.x : from.x,
        y: moves.includes(1) ? to.y : from.y,
        z: moves.includes(2) ? to.z : from.z,
      };
    }
    invalidate();
  };
  const onDragEnd = () => {
    const d = dragging.current;
    dragging.current = null;
    if (!d) return;
    const moved = Math.abs(d.x - pose.x) + Math.abs(d.y - pose.y) + Math.abs(d.z - pose.z) > 1e-4;
    const r3 = (v: number) => Math.round(v * 1000) / 1000;
    const r1 = (v: number) => Math.round(v * 10) / 10;
    useStore.getState().edit((doc) => ({
      ...doc,
      logo: {
        ...doc.logo,
        ...(moved ? { place: 'free', x: r3(d.x), y: r3(d.y), z: r3(d.z) } : {}),
        angle: r1(d.angle),
        tilt: r1(d.tilt),
        roll: r1(d.roll),
      },
    }));
  };

  if (!parts.length) return null;
  return (
    <>
      {editing ? (
        <PivotControls
          ref={gizmo}
          matrix={gizmoMatrix}
          autoTransform={false}
          fixed
          scale={84}
          rotation={GIZMO_VIEW}
          lineWidth={3}
          depthTest={false}
          disableScaling
          hoveredColor="#ff7a3d"
          onDragStart={onDragStart}
          onDrag={onDrag}
          onDragEnd={onDragEnd}
        />
      ) : null}
      <group ref={group} name="Logo">
      {haloOn && halo ? (
        <mesh geometry={halo.geometry} material={halo.material} position={[0, 0, -depth / 2 - 0.002]} renderOrder={-1} userData={{ noExport: true }} />
      ) : null}
      {built ? <mesh geometry={built.backing} material={backingMat} userData={{ noExport: true }} /> : null}
      {parts.map((p, i) => (
        <group key={i} name={`Logo ${p.color}`}>
          <mesh name="Logo face" geometry={p.cap} material={mats[i].cap} castShadow />
          <mesh name="Logo side" geometry={p.side} material={mats[i].side} castShadow />
          <mesh geometry={p.cap} material={mats[i].face} layers={LOGO_FACE_LAYER} userData={{ noExport: true }} />
        </group>
      ))}
      </group>
    </>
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
