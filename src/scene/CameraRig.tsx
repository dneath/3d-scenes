// Orbit camera. The live camera is the authority while dragging; its pose is
// written back to the document when a gesture ends so exports and Looks
// remember the framing.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Sphere, Vector3, type PerspectiveCamera } from 'three';
import { useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useStore } from '../state/store';
import { bool, num } from '../state/params';
import { bridge, useSceneInfo, type CameraView } from './bridge';

export function CameraRig() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const invalidate = useThree((s) => s.invalidate);
  const controls = useRef<OrbitControlsImpl>(null);
  const view = useStore((s) => s.doc.view);
  const request = useStore((s) => s.cameraRequest);
  const setCamera = useStore((s) => s.setCamera);

  useLayoutEffect(() => {
    camera.fov = num(view, 'fov', 32);
    camera.near = 0.1;
    camera.far = 400;
    camera.updateProjectionMatrix();
    invalidate();
  }, [view, camera, invalidate]);

  // Apply the document's pose when a Look, undo point or saved frame asks for it.
  useLayoutEffect(() => {
    const pose = useStore.getState().doc.camera;
    camera.position.set(...pose.position);
    const c = controls.current;
    if (c) {
      c.target.set(...pose.target);
      c.update();
    } else {
      camera.lookAt(...pose.target);
    }
    invalidate();
  }, [request, camera, invalidate]);

  useEffect(() => {
    bridge.frame = () => {
      const c = controls.current;
      const box = useSceneInfo.getState().bounds;
      const sphere = box.getBoundingSphere(new Sphere());
      const dir = camera.position.clone().sub(c ? c.target : new Vector3()).normalize();
      const fov = (camera.fov * Math.PI) / 180;
      const fit = Math.min(fov, 2 * Math.atan(Math.tan(fov / 2) * camera.aspect));
      const dist = (sphere.radius / Math.sin(fit / 2)) * 0.92;
      camera.position.copy(sphere.center).addScaledVector(dir, dist);
      if (c) {
        c.target.copy(sphere.center);
        c.update();
      }
      setCamera({ position: camera.position.toArray() as [number, number, number], target: sphere.center.toArray() as [number, number, number] });
      invalidate();
    };
    bridge.setView = (view: CameraView) => {
      const c = controls.current;
      const sphere = useSceneInfo.getState().bounds.getBoundingSphere(new Sphere());
      const fov = (camera.fov * Math.PI) / 180;
      const dist = (sphere.radius / Math.sin(Math.min(fov, 2 * Math.atan(Math.tan(fov / 2) * camera.aspect)) / 2)) * 0.95;
      const dirs: Record<CameraView, Vector3> = {
        front: new Vector3(0, 0.08, 1),
        'three-quarter': new Vector3(0.75, 0.38, 0.8),
        top: new Vector3(0, 1, 0.02),
        low: new Vector3(0.15, -0.22, 1),
      };
      camera.position.copy(sphere.center).addScaledVector(dirs[view].normalize(), dist);
      if (c) {
        c.target.copy(sphere.center);
        c.update();
      }
      setCamera({ position: camera.position.toArray() as [number, number, number], target: sphere.center.toArray() as [number, number, number] });
      invalidate();
    };
  }, [camera, setCamera, invalidate]);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      rotateSpeed={0.7}
      zoomSpeed={0.8}
      minDistance={1}
      maxDistance={120}
      autoRotate={bool(view, 'turntable')}
      autoRotateSpeed={num(view, 'turntableSpeed', 0.8) * 2}
      onEnd={() => {
        const c = controls.current;
        if (!c) return;
        setCamera({ position: camera.position.toArray() as [number, number, number], target: c.target.toArray() as [number, number, number] });
      }}
    />
  );
}
