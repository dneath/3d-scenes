// Orbit camera. The live camera is the authority while dragging; its pose is
// written back to the document when a gesture ends so exports and Looks
// remember the framing. Isometric switches to an orthographic camera whose
// framing is stored as a visible world height, so it survives resizes and
// large exports unchanged.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Sphere, Vector3, type OrthographicCamera as OrthoImpl, type PerspectiveCamera as PerspImpl } from 'three';
import { useThree } from '@react-three/fiber';
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useStore } from '../state/store';
import { bool, num, str } from '../state/params';
import type { CameraPose } from '../state/doc';
import { bridge, isPerspective, useSceneInfo, type CameraView } from './bridge';

export const ISO_DIRECTION = new Vector3(1, 0.8165, 1).normalize();

export function CameraRig() {
  const view = useStore((s) => s.doc.view);
  const iso = str(view, 'projection', 'perspective') === 'iso';
  return (
    <>
      {iso ? (
        <OrthographicCamera makeDefault near={0.1} far={500} position={[30, 25, 30]} />
      ) : (
        <PerspectiveCamera makeDefault near={0.1} far={400} fov={num(view, 'fov', 32)} position={[0, 1, 15]} />
      )}
      <Rig />
    </>
  );
}

function Rig() {
  const camera = useThree((s) => s.camera) as PerspImpl | OrthoImpl;
  const invalidate = useThree((s) => s.invalidate);
  const controls = useRef<OrbitControlsImpl>(null);
  const lastLive = useRef(0);
  // An orbit runs drag → glide (damping eases it to a stop) → idle. The pose is saved once the glide ends.
  const phase = useRef<'idle' | 'drag' | 'glide'>('idle');
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(settle.current), []);
  const view = useStore((s) => s.doc.view);
  const request = useStore((s) => s.cameraRequest);
  const setCamera = useStore((s) => s.setCamera);

  useLayoutEffect(() => {
    if (isPerspective(camera)) {
      camera.fov = num(view, 'fov', 32);
      camera.updateProjectionMatrix();
    }
    invalidate();
  }, [view, camera, invalidate]);

  const pose = (target: Vector3): CameraPose => {
    const p: CameraPose = { position: camera.position.toArray() as [number, number, number], target: target.toArray() as [number, number, number] };
    if (!isPerspective(camera)) p.height = (camera.top - camera.bottom) / camera.zoom;
    return p;
  };

  const rest = () => {
    const c = controls.current;
    phase.current = 'idle';
    if (!c) return;
    setCamera(pose(c.target));
    useSceneInfo.getState().setLivePose(null);
  };

  const fitOrtho = (cam: OrthoImpl, radius: number) => {
    const h = cam.top - cam.bottom;
    const w = cam.right - cam.left;
    cam.zoom = Math.min(h, w) / (radius * 1.55);
    cam.updateProjectionMatrix();
  };

  // Apply the document's pose when a Look, undo point or saved frame asks for it, or the camera type changes.
  useLayoutEffect(() => {
    const p = useStore.getState().doc.camera;
    const c = controls.current;
    const target = new Vector3(...p.target);
    if (isPerspective(camera)) {
      camera.position.set(...p.position);
    } else {
      // Orthographic: keep looking down the stored direction from far enough away to avoid clipping.
      const dir = new Vector3(...p.position).sub(target);
      if (dir.lengthSq() < 1e-6) dir.copy(ISO_DIRECTION);
      camera.position.copy(target).addScaledVector(dir.normalize(), 60);
      if (p.height) {
        camera.zoom = (camera.top - camera.bottom) / p.height;
        camera.updateProjectionMatrix();
      } else {
        fitOrtho(camera, useSceneInfo.getState().bounds.getBoundingSphere(new Sphere()).radius);
      }
    }
    if (c) {
      c.target.copy(target);
      c.update();
    } else {
      camera.lookAt(target);
    }
    invalidate();
  }, [request, camera, invalidate]);

  useEffect(() => {
    const place = (dir: Vector3) => {
      const c = controls.current;
      const sphere = useSceneInfo.getState().bounds.getBoundingSphere(new Sphere());
      if (isPerspective(camera)) {
        const fov = (camera.fov * Math.PI) / 180;
        const fit = Math.min(fov, 2 * Math.atan(Math.tan(fov / 2) * camera.aspect));
        camera.position.copy(sphere.center).addScaledVector(dir, (sphere.radius / Math.sin(fit / 2)) * 0.92);
      } else {
        camera.position.copy(sphere.center).addScaledVector(dir, 60);
        fitOrtho(camera, sphere.radius);
      }
      if (c) {
        c.target.copy(sphere.center);
        c.update();
      }
      setCamera(pose(sphere.center));
      invalidate();
    };
    bridge.frame = () => {
      const c = controls.current;
      place(camera.position.clone().sub(c ? c.target : new Vector3()).normalize());
    };
    bridge.setView = (v: CameraView) => {
      const dirs: Record<CameraView, Vector3> = {
        front: new Vector3(0, 0.08, 1),
        'three-quarter': isPerspective(camera) ? new Vector3(0.75, 0.38, 0.8) : ISO_DIRECTION.clone(),
        top: new Vector3(0, 1, 0.02),
        low: new Vector3(0.15, -0.22, 1),
      };
      place(dirs[v].normalize());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, setCamera, invalidate]);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      regress
      enableDamping
      dampingFactor={0.12}
      rotateSpeed={0.7}
      zoomSpeed={0.8}
      minDistance={1}
      maxDistance={120}
      minZoom={2}
      maxZoom={2000}
      autoRotate={bool(view, 'turntable')}
      autoRotateSpeed={num(view, 'turntableSpeed', 0.8) * 2}
      onStart={() => {
        phase.current = 'drag';
        clearTimeout(settle.current);
      }}
      onChange={() => {
        const c = controls.current;
        if (!c) return;
        if (phase.current === 'glide') {
          clearTimeout(settle.current);
          settle.current = setTimeout(rest, 150);
        }
        // Only your own orbit and the turntable count as live; a look or undo placing the camera does not.
        if (phase.current === 'idle' && !c.autoRotate) return;
        // With a logo on, share the moving pose a few times a second so the logo can stay clear while you orbit.
        if (!useStore.getState().doc.logo.enabled) return;
        const now = performance.now();
        if (now - lastLive.current < 120) return;
        lastLive.current = now;
        useSceneInfo.getState().setLivePose(pose(c.target));
      }}
      onEnd={() => {
        phase.current = 'glide';
        clearTimeout(settle.current);
        settle.current = setTimeout(rest, 150);
      }}
    />
  );
}
