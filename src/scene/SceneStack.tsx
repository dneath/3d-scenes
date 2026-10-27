// The scene as the renderer draws it, minus the camera. The editor's viewport
// and the web embed's player both mount exactly this, with the same canvas
// settings, so a scene renders the same in both.
import type { WebGLRenderer } from 'three';
import { Lighting } from './Lighting';
import { Atmosphere } from './Atmosphere';
import { SceneContents } from './SceneContents';
import { LogoLayer } from './LogoLayer';
import { Effects } from './Effects';

/** Canvas resolution cap per Quality setting. */
export const QUALITY_DPR: Record<string, number> = { draft: 1, balanced: 1.5, crisp: 2 };

/** Renderer settings: the lens chain does tone mapping and antialiasing, and the canvas can be transparent. */
export const CANVAS_GL = { antialias: false, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false } as const;

export function onCanvasCreated({ gl }: { gl: WebGLRenderer }) {
  // Shader error checks make every compile block the main thread; keep them for development only.
  gl.debug.checkShaderErrors = import.meta.env.DEV;
}

export function SceneStack() {
  return (
    <>
      <Lighting />
      <Atmosphere />
      <SceneContents />
      <LogoLayer />
      <Effects />
    </>
  );
}
