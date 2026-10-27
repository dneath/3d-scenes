// Puts a camera on a saved pose. Shared by the editor's orbit rig and the
// web embed's player, so both frame a scene identically. Isometric framing is
// stored as a visible world height, so it holds at any canvas size.
import { Vector3, type OrthographicCamera, type PerspectiveCamera } from 'three';
import type { CameraPose } from '../state/doc';
import { isPerspective } from './bridge';

export const ISO_DIRECTION = new Vector3(1, 0.8165, 1).normalize();

/** Zooms an orthographic camera so the scene's bounding sphere fits the frame. */
export function fitOrtho(cam: OrthographicCamera, radius: number) {
  const h = cam.top - cam.bottom;
  const w = cam.right - cam.left;
  cam.zoom = Math.min(h, w) / (radius * 1.55);
  cam.updateProjectionMatrix();
}

/**
 * Places the camera on the pose and returns the point it looks at. Orthographic cameras look down
 * the stored direction from far enough away to avoid clipping; their zoom comes from the stored
 * visible height (or fits `radius` when there is none). The caller aims the camera (or its controls).
 */
export function poseCamera(camera: PerspectiveCamera | OrthographicCamera, p: CameraPose, radius: number): Vector3 {
  const target = new Vector3(...p.target);
  if (isPerspective(camera)) {
    camera.position.set(...p.position);
  } else {
    const dir = new Vector3(...p.position).sub(target);
    if (dir.lengthSq() < 1e-6) dir.copy(ISO_DIRECTION);
    camera.position.copy(target).addScaledVector(dir.normalize(), 60);
    if (p.height) {
      camera.zoom = (camera.top - camera.bottom) / p.height;
      camera.updateProjectionMatrix();
    } else {
      fitOrtho(camera, radius);
    }
  }
  return target;
}
