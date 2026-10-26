// Wires the renderer into the bridge and photographs new explorations for
// the contact sheet right after the composer draws them.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { OrthographicCamera, PerspectiveCamera } from 'three';
import { useAssets } from '../state/assets';
import { useStore } from '../state/store';
import { bridge } from './bridge';

const THUMB_W = 192;

export function Capture() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const request = useStore((s) => s.captureRequest);
  const pending = useRef<{ id: number; label: string; frames: number } | null>(null);

  useEffect(() => {
    bridge.gl = gl;
    bridge.scene = scene;
    bridge.camera = camera as PerspectiveCamera | OrthographicCamera;
    bridge.invalidate = invalidate;
  }, [gl, scene, camera, invalidate]);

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
    invalidate();
  }, [request, invalidate]);

  useFrame(() => {
    const p = pending.current;
    if (!p) return;
    if (p.frames > 0) {
      p.frames--;
      invalidate();
      return;
    }
    pending.current = null;
    const src = gl.domElement;
    const h = Math.round((THUMB_W * src.height) / Math.max(1, src.width));
    const c = document.createElement('canvas');
    c.width = THUMB_W;
    c.height = h;
    const ctx = c.getContext('2d');
    let thumb: string | null = null;
    if (ctx) {
      try {
        ctx.drawImage(src, 0, 0, THUMB_W, h);
        thumb = c.toDataURL('image/jpeg', 0.78);
      } catch {
        thumb = null;
      }
    }
    useStore.getState().addSheet(thumb, p.label);
    useStore.getState().clearCapture();
  }, 2);

  return null;
}
