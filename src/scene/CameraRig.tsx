// Orbit camera. The live camera is the authority while dragging; its pose is
// written back to the document when a gesture ends so exports and Looks
// remember the framing. Isometric switches to an orthographic camera whose
// framing is stored as a visible world height, so it survives resizes and
// large exports unchanged. While Interact previews the scene, orbiting stops
// and the camera answers the pointer exactly as the web embed's will.
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { Sphere, Vector3, type OrthographicCamera as OrthoImpl, type PerspectiveCamera as PerspImpl } from 'three';
import { useThree } from '@react-three/fiber';
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useStore } from '../state/store';
import { bool, num, str } from '../state/params';
import type { CameraPose } from '../state/doc';
import { bridge, isPerspective, useInteractPreview, useSceneInfo, type CameraView } from './bridge';
import { fitOrtho, ISO_DIRECTION, poseCamera } from './cameraPose';
import { parkSwing } from './interaction';
import { SwingCamera } from './SwingCamera';
import { registerTimeline } from './timelineDrive';
import { usePlayhead } from '../state/playhead';
import { cameraPoseOf, cameraValue, hasKeys, sampleTrack, setKey, timecode } from '../state/timeline';
import { toast } from '../ui/toast';

export { ISO_DIRECTION };

/** The first camera key set by moving the camera says what happened, once per session. */
let keyedHint = false;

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
  const previewing = useInteractPreview((s) => s.on);
  const timelineOpen = usePlayhead((s) => s.open);
  // True while the timeline itself moves the camera, so the controls' change events aren't taken for your orbit.
  const applying = useRef(false);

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
    keyCamera(pose(c.target));
    useSceneInfo.getState().setLivePose(null);
  };

  // Once the camera has keys, moving it with the timeline open sets a key at the playhead, as in a video editor.
  const keyCamera = (p: CameraPose) => {
    const ph = usePlayhead.getState();
    const { doc, editTimeline } = useStore.getState();
    if (!ph.open || ph.playing || ph.scrubbing || !hasKeys(doc.timeline, 'camera')) return;
    const value = cameraValue(p, isPerspective(camera) ? camera.fov : num(doc.view, 'fov', 32));
    const shown = sampleTrack(doc.timeline, 'camera', ph.time);
    if (shown && shown.every((x, i) => Math.abs(x - value[i]) < 1e-4)) return;
    editTimeline((tl) => setKey(tl, 'camera', ph.time, value));
    if (!keyedHint) {
      keyedHint = true;
      toast(`Camera keyed at ${timecode(ph.time, doc.timeline.fps)}. Once a track has keys, changing it sets a key at the playhead. ⌘Z undoes it.`);
    }
  };

  // The timeline's camera track: put the camera where the keys say for the playhead's time.
  useEffect(
    () =>
      registerTimeline((tl, t) => {
        const v = tl ? sampleTrack(tl, 'camera', t) : null;
        if (!v) return;
        const { pose: p, fov } = cameraPoseOf(v);
        if (isPerspective(camera) && Math.abs(camera.fov - fov) > 1e-6) {
          camera.fov = fov;
          camera.updateProjectionMatrix();
        }
        const target = poseCamera(camera, p, useSceneInfo.getState().bounds.getBoundingSphere(new Sphere()).radius);
        const c = controls.current;
        applying.current = true;
        if (c) {
          c.target.copy(target);
          c.update();
        } else {
          camera.lookAt(target);
        }
        applying.current = false;
        invalidate();
      }),
    [camera, invalidate],
  );

  // Apply the document's pose when a Look, undo point or saved frame asks for it, or the camera type changes.
  useLayoutEffect(() => {
    const c = controls.current;
    const target = poseCamera(camera, useStore.getState().doc.camera, useSceneInfo.getState().bounds.getBoundingSphere(new Sphere()).radius);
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
      keyCamera(pose(sphere.center));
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
    <>
      {previewing ? <Preview controls={controls} /> : null}
      <OrbitControls
        ref={controls}
        makeDefault
        enabled={!previewing}
        enableDamping
        dampingFactor={0.12}
        rotateSpeed={0.7}
        zoomSpeed={0.8}
        minDistance={1}
        maxDistance={120}
        minZoom={2}
        maxZoom={2000}
        autoRotate={bool(view, 'turntable') && !previewing && !timelineOpen}
        autoRotateSpeed={num(view, 'turntableSpeed', 0.8) * 2}
        onStart={() => {
          phase.current = 'drag';
          clearTimeout(settle.current);
        }}
        onChange={() => {
          const c = controls.current;
          if (!c || applying.current) return;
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
    </>
  );
}

/**
 * Interact: the camera starts from the saved framing, as the embed's does, and answers the pointer. Renders
 * park it back on that framing. When it ends, orbiting picks up from where the turn eased out.
 */
function Preview({ controls }: { controls: RefObject<OrbitControlsImpl | null> }) {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const values = useStore((s) => s.doc.interact);
  useEffect(() => {
    bridge.park = parkSwing;
    return () => {
      bridge.park = () => () => {};
    };
  }, []);
  return (
    <SwingCamera
      values={values}
      onEnd={(rest) => {
        const c = controls.current;
        if (rest) {
          camera.position.copy(rest.position);
          camera.lookAt(rest.target);
          c?.target.copy(rest.target);
        }
        c?.update();
        invalidate();
      }}
    />
  );
}
