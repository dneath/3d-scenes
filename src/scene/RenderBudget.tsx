// Keeps the viewport smooth without making it flicker. Changing the canvas
// resolution clears the canvas and reallocates every render target in the lens
// chain, so it happens rarely: never because you edited something or orbited
// (it used to dip on every change and come back a beat later, so changing
// scenes quickly made the frame pump between resolutions and stutter), only
// when motion has run slow, or had headroom, for several seconds at a time,
// and never twice within a few seconds. Glass refraction renders at a share of
// the canvas set by Quality. Exports ignore all of this and render at full
// resolution (see renderImage and loopVideo). Continuous rendering is paced
// here too, at 60 fps. When the resolution does change, the canvas is redrawn
// in the same task, so the browser never shows it cleared, and a GPU context
// that was lost (a driver reset, the GPU switching) is redrawn once restored.
import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useStore } from '../state/store';
import { BUDGET, nextAuto } from './budget';

/** Glass refraction resolution per Quality setting. */
export const TRANSMISSION_SCALE: Record<string, number> = { draft: 0.5, balanced: 0.75, crisp: 1 };

export function RenderBudget({ baseDpr, transmission, watching }: { baseDpr: number; transmission: number; watching: boolean }) {
  const gl = useThree((s) => s.gl);
  const setDpr = useThree((s) => s.setDpr);
  const advance = useThree((s) => s.advance);
  const [auto, setAuto] = useState(1);

  useEffect(() => {
    const next = Math.max(0.75, baseDpr * auto);
    if (Math.abs(gl.getPixelRatio() - next) < 1e-3) return;
    setDpr(next);
    advance(performance.now());
  }, [baseDpr, auto, setDpr, gl, advance]);

  useEffect(() => {
    gl.transmissionResolutionScale = transmission;
  }, [gl, transmission]);

  // A window with an edit in it is skipped: a new look or seed compiles shaders and builds geometry,
  // and those frames say nothing about how fast the scene draws.
  const lastEdit = useRef(0);
  useEffect(() => useStore.subscribe((s, prev) => void (s.doc !== prev.doc && (lastEdit.current = performance.now()))), []);

  const measure = useRef({ start: 0, frames: 0, streak: { slow: 0, fast: 0 }, changedAt: -Infinity });
  useEffect(() => {
    measure.current.start = 0;
  }, [watching]);
  useFrame((_, delta) => {
    if (!watching) return;
    const m = measure.current;
    const now = performance.now();
    // A long gap (a hidden tab, an export pausing the loop) starts a fresh window.
    if (!m.start || delta > 0.25) {
      m.start = now;
      m.frames = 0;
      return;
    }
    m.frames++;
    if (now - m.start < BUDGET.windowMs) return;
    const edited = lastEdit.current > m.start;
    const frameMs = (now - m.start) / m.frames;
    m.start = now;
    m.frames = 0;
    if (edited) return;
    const next = nextAuto(auto, frameMs, m.streak, now - m.changedAt);
    m.streak = next.streak;
    if (next.auto !== auto) {
      m.changedAt = now;
      setAuto(next.auto);
    }
  });

  // Continuous rendering (motion, turntable, animated grain) is paced at 60 fps: a 120 Hz screen
  // would otherwise draw every heavy frame twice as often for a loop that moves this gently.
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!watching) return;
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / 60 - 2) return;
      last = now;
      invalidate();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [watching, invalidate]);

  useEffect(() => {
    const canvas = gl.domElement;
    const restored = () => invalidate();
    canvas.addEventListener('webglcontextrestored', restored);
    return () => canvas.removeEventListener('webglcontextrestored', restored);
  }, [gl, invalidate]);

  return null;
}
