// Wires the renderer into the bridge and photographs new explorations for
// the contact sheet right after the composer draws them.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { OrthographicCamera, PerspectiveCamera } from 'three';
import { useAssets } from '../state/assets';
import { useStore } from '../state/store';
import { bridge, hideHelpers } from './bridge';

const THUMB_W = 192;

export function Capture() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const get = useThree((s) => s.get);
  const request = useStore((s) => s.captureRequest);
  const pending = useRef<{ id: number; label: string; frames: number } | null>(null);
  const snapshots = useRef<{ width: number; resolve: (url: string | null) => void }[]>([]);
  // Editing aids (the logo gizmo) stay out of photographs: hidden until the photo is taken.
  const showHelpers = useRef<(() => void) | null>(null);

  useEffect(() => {
    bridge.gl = gl;
    bridge.scene = scene;
    bridge.camera = camera as PerspectiveCamera | OrthographicCamera;
    bridge.invalidate = invalidate;
    let resume: 'always' | 'demand' | 'never' | null = null;
    bridge.pauseLoop = (paused) => {
      const state = get();
      if (paused) {
        resume ??= state.frameloop;
        state.setFrameloop('never');
      } else if (resume) {
        state.setFrameloop(resume);
        resume = null;
      }
    };
    bridge.snapshot = (width) =>
      new Promise((resolve) => {
        snapshots.current.push({ width, resolve });
        if (bridge.helpers.size) showHelpers.current ??= hideHelpers();
        invalidate();
      });
  }, [gl, scene, camera, invalidate, get]);

  // Any document or asset change asks for a fresh frame (the loop renders on demand).
  useEffect(() => {
    const a = useStore.subscribe(() => invalidate());
    const b = useAssets.subscribe(() => invalidate());
    return () => {
      a();
      b();
    };
  }, [invalidate]);

  useEffect(() => {
    if (!request) return;
    // Wait a few frames so deferred geometry and the environment have settled.
    pending.current = { id: request.id, label: request.label, frames: 4 };
    if (bridge.helpers.size) showHelpers.current ??= hideHelpers();
    invalidate();
  }, [request, invalidate]);

  useFrame(() => {
    // Read the canvas right after the frame is drawn, while its drawing buffer is still valid.
    for (const s of snapshots.current.splice(0)) s.resolve(photograph(gl.domElement, s.width, 0.8));
    const p = pending.current;
    if (!p) {
      if (showHelpers.current && !snapshots.current.length) {
        showHelpers.current();
        showHelpers.current = null;
        invalidate();
      }
      return;
    }
    if (p.frames > 0) {
      p.frames--;
      invalidate();
      return;
    }
    pending.current = null;
    useStore.getState().addSheet(photograph(gl.domElement, THUMB_W, 0.78), p.label);
    useStore.getState().clearCapture();
    if (showHelpers.current) {
      showHelpers.current();
      showHelpers.current = null;
      invalidate();
    }
  }, 2);

  return null;
}

/** A downscaled JPEG of the canvas, or null if it can't be read. */
function photograph(src: HTMLCanvasElement, width: number, quality: number): string | null {
  const h = Math.round((width * src.height) / Math.max(1, src.width));
  const c = document.createElement('canvas');
  c.width = width;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  try {
    ctx.drawImage(src, 0, 0, width, h);
    return c.toDataURL('image/jpeg', quality);
  } catch {
    return null;
  }
}
