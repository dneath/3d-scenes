// Keeps the viewport smooth. While you orbit or drag a control, resolution
// drops for a moment and comes back a beat after you stop. With motion on, the
// frame rate is watched: if frames run long, the base resolution steps down a
// little, and it climbs back when there is headroom. Glass refraction renders
// at a share of the canvas set by Quality. Exports ignore all of this and
// render at full resolution (see renderImage and loopVideo). Continuous
// rendering is paced here too, at 60 fps.
import { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { useStore } from '../state/store';

/** Glass refraction resolution per Quality setting. */
export const TRANSMISSION_SCALE: Record<string, number> = { draft: 0.5, balanced: 0.75, crisp: 1 };

export function RenderBudget({ baseDpr, transmission, watching }: { baseDpr: number; transmission: number; watching: boolean }) {
  const gl = useThree((s) => s.gl);
  const setDpr = useThree((s) => s.setDpr);
  const performance = useThree((s) => s.performance);
  const current = useThree((s) => s.performance.current);
  const [auto, setAuto] = useState(1);

  // Editing regresses like orbiting does (OrbitControls regress on their own).
  useEffect(() => useStore.subscribe((s, prev) => void (s.doc !== prev.doc && performance.regress())), [performance]);

  useEffect(() => {
    setDpr(Math.max(0.75, baseDpr * auto * current));
  }, [baseDpr, auto, current, setDpr]);

  useEffect(() => {
    gl.transmissionResolutionScale = transmission;
  }, [gl, transmission]);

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

  // The monitor only learns anything while frames render continuously.
  if (!watching) return null;
  return (
    <PerformanceMonitor
      bounds={() => [45, 57]}
      flipflops={3}
      onDecline={() => setAuto((a) => Math.max(0.6, +(a - 0.15).toFixed(2)))}
      onIncline={() => setAuto((a) => Math.min(1, +(a + 0.15).toFixed(2)))}
      onFallback={() => setAuto(0.7)}
    />
  );
}
