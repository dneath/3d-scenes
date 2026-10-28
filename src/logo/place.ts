// Where the logo sits. By default it is centered: at the camera's target,
// facing the camera, sized so its longest side is a fixed share of the
// frame's short side. With Position set to Free it can sit anywhere in the
// frame (Across and Up, as shares of the frame) and nearer or deeper (Forward,
// as a share of the camera's distance), and either way it can be turned,
// tilted and rolled. The pose is anchored to the frame, so it holds its spot
// as you orbit, and its size in the frame never changes with depth. When a
// visitor turns the scene (src/scene/interaction.ts), it's anchored to the
// frame as it was before the turn, so it moves with the forms.
//
// One formula serves the document (for building geometry around the logo)
// and the live camera (for drawing it), so the two agree whenever the camera
// rests on its saved pose.
import { Euler, MathUtils, Matrix4, Quaternion, Vector3, type Camera, type OrthographicCamera, type PerspectiveCamera } from 'three';
import { aspectRatio, type Doc } from '../state/doc';
import { num, str, type Values } from '../state/params';

export type LogoPlacement = {
  center: Vector3;
  /** Logo-plane axes in world space; `normal` is the face's outward direction (at the camera when unrotated). */
  right: Vector3;
  up: Vector3;
  normal: Vector3;
  /** World units per logo unit (the logo's longest side is 1 unit). */
  scale: number;
  camera: Vector3;
  /** Unit vector from the scene toward the camera, along its axis. */
  view: Vector3;
  ortho: boolean;
};

/** Limits for the pose controls, shared by the sliders and the viewport gizmo. */
export const POSE_LIMITS = {
  x: [-0.5, 0.5],
  y: [-0.5, 0.5],
  z: [-1, 0.6],
  angle: [-80, 80],
  tilt: [-80, 80],
  roll: [-180, 180],
} as const;

const WORLD_UP = new Vector3(0, 1, 0);

export function logoBasis(cameraPos: Vector3, target: Vector3) {
  const forward = target.clone().sub(cameraPos);
  if (forward.lengthSq() < 1e-9) forward.set(0, 0, -1);
  forward.normalize();
  const right = new Vector3().crossVectors(forward, WORLD_UP);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const up = new Vector3().crossVectors(right, forward).normalize();
  return { forward, right, up, normal: forward.clone().negate() };
}

/** World length of the frame's short side at the logo's distance. */
export function shortSideAt(distance: number, fovDeg: number, aspect: number, orthoHeight?: number) {
  const h = orthoHeight ?? 2 * distance * Math.tan(MathUtils.degToRad(fovDeg) / 2);
  return aspect >= 1 ? h : h * aspect;
}

/** A camera reduced to what placing the logo needs. */
export type FrameCamera = {
  position: Vector3;
  forward: Vector3;
  right: Vector3;
  up: Vector3;
  /** Distance from the camera to its target, along `forward`. */
  distance: number;
  fov: number;
  /** The frame's aspect (width / height). */
  aspect: number;
  /** Visible world height, for the isometric (orthographic) camera. */
  orthoHeight?: number;
};

const DEG = Math.PI / 180;
const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));

/** The pose values in effect: Across, Up and Forward only count when Position is Free. */
export function poseValues(vals: Values) {
  const free = str(vals, 'place', 'center') === 'free';
  return {
    x: free ? clamp(num(vals, 'x', 0), POSE_LIMITS.x) : 0,
    y: free ? clamp(num(vals, 'y', 0), POSE_LIMITS.y) : 0,
    z: free ? clamp(num(vals, 'z', 0), POSE_LIMITS.z) : 0,
    angle: num(vals, 'angle', 0),
    tilt: num(vals, 'tilt', 0),
    roll: num(vals, 'roll', 0),
  };
}
export type PoseValues = ReturnType<typeof poseValues>;

/** The logo's rotation relative to a camera that faces it squarely: turn, then tilt, then roll. */
export function poseRotation(p: Pick<PoseValues, 'angle' | 'tilt' | 'roll'>, out = new Quaternion()) {
  return out.setFromEuler(new Euler(p.tilt * DEG, p.angle * DEG, p.roll * DEG, 'YXZ'));
}

/** The inverse of `poseRotation`: turn, tilt and roll (degrees) from a rotation relative to the camera. */
export function rotationValues(q: Quaternion) {
  const e = new Euler().setFromQuaternion(q, 'YXZ');
  return {
    angle: clamp(e.y / DEG, POSE_LIMITS.angle),
    tilt: clamp(e.x / DEG, POSE_LIMITS.tilt),
    roll: clamp(e.z / DEG, POSE_LIMITS.roll),
  };
}

/** How far along the camera's axis the logo's resting plane sits. */
function axisDistance(cam: FrameCamera, z: number) {
  return cam.orthoHeight !== undefined ? cam.distance - z * cam.orthoHeight : cam.distance * (1 - z);
}

/** Frame width and height at a distance along the camera's axis. */
function frameAt(cam: FrameCamera, along: number) {
  const h = cam.orthoHeight ?? 2 * along * Math.tan((cam.fov * DEG) / 2);
  return { w: h * cam.aspect, h };
}

/** The logo's resting pose (before it lifts past forms or hovers): center, rotation and world scale. */
export function logoPose(cam: FrameCamera, p: PoseValues, size: number) {
  const along = axisDistance(cam, p.z);
  const { w, h } = frameAt(cam, along);
  const center = cam.position
    .clone()
    .addScaledVector(cam.forward, along)
    .addScaledVector(cam.right, p.x * w)
    .addScaledVector(cam.up, p.y * h);
  const facing = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(cam.right, cam.up, cam.forward.clone().negate()));
  const quaternion = facing.multiply(poseRotation(p));
  return { center, quaternion, scale: size * shortSideAt(along, cam.fov, cam.aspect, cam.orthoHeight) };
}

/**
 * The direction the logo comes forward along when forms cross it: the view ray, so its spot in
 * the frame doesn't change, lengthened for a turned face so that moving `lift` along it clears
 * `lift` along the face's normal.
 */
export function liftDirection(center: Vector3, normal: Vector3, cam: FrameCamera, out = new Vector3()) {
  if (cam.orthoHeight !== undefined) out.copy(cam.forward).negate();
  else out.copy(cam.position).sub(center).normalize();
  return out.divideScalar(Math.max(0.35, out.dot(normal)));
}

/** Across, Up and Forward for a resting center, the inverse of `logoPose`'s position. */
export function positionValues(cam: FrameCamera, center: Vector3) {
  const rel = center.clone().sub(cam.position);
  const along = rel.dot(cam.forward);
  const z = cam.orthoHeight !== undefined ? (cam.distance - along) / cam.orthoHeight : 1 - along / Math.max(1e-6, cam.distance);
  const { w, h } = frameAt(cam, Math.max(1e-6, along));
  return { x: clamp(rel.dot(cam.right) / w, POSE_LIMITS.x), y: clamp(rel.dot(cam.up) / h, POSE_LIMITS.y), z: clamp(z, POSE_LIMITS.z) };
}

/** The live camera as a FrameCamera, looking at `target`. */
export function liveFrameCamera(camera: Camera, target: Vector3, aspect: number): FrameCamera {
  camera.updateMatrixWorld();
  const e = camera.matrixWorld.elements;
  const right = new Vector3(e[0], e[1], e[2]).normalize();
  const up = new Vector3(e[4], e[5], e[6]).normalize();
  const forward = new Vector3(-e[8], -e[9], -e[10]).normalize();
  const position = new Vector3().setFromMatrixPosition(camera.matrixWorld);
  const ortho = (camera as OrthographicCamera).isOrthographicCamera === true;
  const distance = Math.max(1e-3, target.clone().sub(position).dot(forward));
  if (ortho) {
    const c = camera as OrthographicCamera;
    return { position, forward, right, up, distance, fov: 0, aspect, orthoHeight: (c.top - c.bottom) / c.zoom };
  }
  return { position, forward, right, up, distance, fov: (camera as PerspectiveCamera).fov, aspect };
}

/** The same lens moved to look at `target` from `position`: the camera before a visitor's swing turned it. */
export function frameCameraAt(cam: FrameCamera, position: Vector3, target: Vector3): FrameCamera {
  const { forward, right, up } = logoBasis(position, target);
  return { ...cam, position: position.clone(), forward, right, up, distance: Math.max(1e-3, position.distanceTo(target)) };
}

/** The saved camera pose as a FrameCamera. */
export function docFrameCamera(doc: Pick<Doc, 'camera' | 'view'>): FrameCamera {
  const position = new Vector3(...doc.camera.position);
  const target = new Vector3(...doc.camera.target);
  const { forward, right, up } = logoBasis(position, target);
  const ortho = str(doc.view, 'projection', 'perspective') === 'iso';
  return {
    position,
    forward,
    right,
    up,
    distance: Math.max(1e-3, position.distanceTo(target)),
    fov: num(doc.view, 'fov', 32),
    aspect: aspectRatio(str(doc.view, 'aspect', '16:9')),
    orthoHeight: ortho ? (doc.camera.height ?? 12) : undefined,
  };
}

export function placeLogo(doc: Pick<Doc, 'camera' | 'view' | 'logo'>): LogoPlacement {
  const cam = docFrameCamera(doc);
  const { center, quaternion, scale } = logoPose(cam, poseValues(doc.logo), num(doc.logo, 'size', 0.22));
  return {
    center,
    right: new Vector3(1, 0, 0).applyQuaternion(quaternion),
    up: new Vector3(0, 1, 0).applyQuaternion(quaternion),
    normal: new Vector3(0, 0, 1).applyQuaternion(quaternion),
    scale,
    camera: cam.position,
    view: cam.forward.clone().negate(),
    ortho: cam.orthoHeight !== undefined,
  };
}
