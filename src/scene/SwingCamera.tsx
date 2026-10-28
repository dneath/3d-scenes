// Drives the camera from the saved pose: the turntable's spin, then the
// visitor's swing (src/scene/interaction.ts). The web embed's player and the
// viewport's Interact preview both mount it, so a scene answers the pointer
// the same way in both.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Sphere, Vector3, type OrthographicCamera as OrthoImpl, type PerspectiveCamera as PerspImpl } from 'three';
import { useStore } from '../state/store';
import { bool, num, type Values } from '../state/params';
import { isPerspective, useSceneInfo } from './bridge';
import { poseCamera } from './cameraPose';
import { aimCamera, interactionSettings, resetSwing, stepSwing, swing } from './interaction';

export function SwingCamera({
  values,
  still = false,
  onEnd,
}: {
  /** The Interaction settings to run. */
  values: Values;
  /** Holds the turntable (the embed's `paused`). */
  still?: boolean;
  /** Called on unmount with the resting camera, before the swing is cleared. */
  onEnd?: (rest: { position: Vector3; target: Vector3 } | null) => void;
}) {
  const camera = useThree((s) => s.camera) as PerspImpl | OrthoImpl;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const pose = useStore((s) => s.doc.camera);
  const view = useStore((s) => s.doc.view);
  const base = useRef({ target: new Vector3(), offset: new Vector3() });
  const spin = useRef(0);
  const ended = useRef(onEnd);
  ended.current = onEnd;

  useLayoutEffect(() => {
    if (isPerspective(camera)) {
      camera.fov = num(view, 'fov', 32);
      camera.updateProjectionMatrix();
    }
    const target = poseCamera(camera, pose, useSceneInfo.getState().bounds.getBoundingSphere(new Sphere()).radius);
    base.current.target.copy(target);
    base.current.offset.copy(camera.position).sub(target);
    aimCamera(camera, base.current.target, base.current.offset, spin.current);
    invalidate();
  }, [camera, pose, view, size.width, size.height, invalidate]);

  useEffect(
    () => () => {
      ended.current?.(swing.rest ? { position: swing.rest.position.clone(), target: swing.rest.target.clone() } : null);
      resetSwing();
    },
    [],
  );

  useFrame((_, delta) => {
    const dt = Math.min(0.1, delta);
    // Isometric framing is a visible height: keep it whatever the canvas size.
    if (!isPerspective(camera) && pose.height) {
      const zoom = (camera.top - camera.bottom) / pose.height;
      if (Math.abs(zoom - camera.zoom) > 1e-6) {
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
      }
    }
    // Turntable at the editor's rate (OrbitControls' auto-rotate: speed × 2 turns per minute, clockwise from above).
    if (bool(view, 'turntable') && !still) spin.current -= dt * ((2 * Math.PI) / 60) * num(view, 'turntableSpeed', 0.8) * 2;
    const moving = stepSwing(interactionSettings(values), dt);
    aimCamera(camera, base.current.target, base.current.offset, spin.current);
    if (moving) invalidate();
  }, -1);

  return null;
}
