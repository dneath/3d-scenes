// Where the logo sits: at the camera's target, facing the camera, sized so
// its longest side is a fixed share of the frame's short side. Computed from
// the document (for building geometry around it) and from the live camera
// (for drawing it), with the same formula, so the two agree whenever the
// camera rests on its saved pose.
import { MathUtils, Vector3 } from 'three';
import { aspectRatio, type Doc } from '../state/doc';
import { num, str } from '../state/params';

export type LogoPlacement = {
  center: Vector3;
  /** Logo-plane axes in world space; `normal` points at the camera. */
  right: Vector3;
  up: Vector3;
  normal: Vector3;
  /** World units per logo unit (the logo's longest side is 1 unit). */
  scale: number;
  camera: Vector3;
  ortho: boolean;
};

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

export function placeLogo(doc: Pick<Doc, 'camera' | 'view' | 'logo'>): LogoPlacement {
  const camera = new Vector3(...doc.camera.position);
  const center = new Vector3(...doc.camera.target);
  const ortho = str(doc.view, 'projection', 'perspective') === 'iso';
  const { right, up, normal } = logoBasis(camera, center);
  const short = shortSideAt(camera.distanceTo(center), num(doc.view, 'fov', 32), aspectRatio(str(doc.view, 'aspect', '16:9')), ortho ? (doc.camera.height ?? 12) : undefined);
  return { center, right, up, normal, scale: num(doc.logo, 'size', 0.22) * short, camera, ortho };
}
