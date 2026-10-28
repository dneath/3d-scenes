// A small shared handle on the live renderer so UI code outside the Canvas
// (export buttons, the Frame action) can drive it without prop drilling.
import type { Camera, Group, Object3D, OrthographicCamera, PerspectiveCamera, Scene, Texture, WebGLRenderer } from 'three';
import { Box3, Vector3 } from 'three';
import type { EffectComposer } from 'postprocessing';
import { create } from 'zustand';
import type { CameraPose } from '../state/doc';

type Bridge = {
  gl: WebGLRenderer | null;
  scene: Scene | null;
  camera: PerspectiveCamera | OrthographicCamera | null;
  composer: EffectComposer | null;
  content: Group | null;
  /** The logo group, when a logo is on. */
  logo: Group | null;
  stage: Group | null;
  envTexture: Texture | null;
  invalidate: () => void;
  /** Scales pixel-sized effects (grain) while rendering an export larger than the preview. */
  setExportScale: (scale: number) => void;
  frame: () => void;
  setView: (view: CameraView) => void;
  /** A JPEG data URL of the next finished frame, `width` px wide. */
  snapshot: (width: number) => Promise<string | null>;
  /** Pauses (true) or resumes the live render loop, e.g. while an export renders frames itself. */
  pauseLoop: (paused: boolean) => void;
  /** Editing aids drawn in the viewport (the logo gizmo) that images and video must never show. */
  helpers: Set<Object3D>;
  /** Puts the logo where it belongs for the camera as it is now, without waiting for a frame. */
  placeLogo: () => void;
  /**
   * While the Interact preview turns the camera, puts it back on your framing for a render; call the
   * returned function to let the preview carry on.
   */
  park: () => () => void;
};

export type CameraView = 'front' | 'three-quarter' | 'top' | 'low';

export const bridge: Bridge = {
  gl: null,
  scene: null,
  camera: null,
  composer: null,
  content: null,
  logo: null,
  stage: null,
  envTexture: null,
  invalidate: () => {},
  setExportScale: () => {},
  frame: () => {},
  setView: () => {},
  snapshot: () => Promise.resolve(null),
  pauseLoop: () => {},
  helpers: new Set(),
  placeLogo: () => {},
  park: () => () => {},
};

/** Hides the editing aids, and any preview turn, for a render; call the returned function to bring them back. */
export function hideHelpers(): () => void {
  const unpark = bridge.park();
  const shown = [...bridge.helpers].filter((h) => h.visible);
  shown.forEach((h) => (h.visible = false));
  return () => {
    shown.forEach((h) => (h.visible = true));
    unpark();
  };
}

export function isPerspective(c: Camera | null): c is PerspectiveCamera {
  return !!c && (c as PerspectiveCamera).isPerspectiveCamera === true;
}

type SceneInfo = {
  bounds: Box3;
  version: number;
  setBounds: (b: Box3) => void;
  /** How far the logo sits in front of the camera target so the forms under it stay behind it. */
  logoLift: number;
  setLogoLift: (lift: number) => void;
  /** The camera pose while it moves (orbit, turntable), throttled; null when it rests on the saved pose. */
  livePose: CameraPose | null;
  setLivePose: (pose: CameraPose | null) => void;
};

/** World-space bounds of the generated content, for stage placement, particles and framing. */
export const useSceneInfo = create<SceneInfo>((set) => ({
  bounds: new Box3().setFromCenterAndSize(new Vector3(0, 0, 0), new Vector3(8, 4, 4)),
  version: 0,
  setBounds: (bounds) => set((s) => ({ bounds, version: s.version + 1 })),
  logoLift: 0,
  setLogoLift: (logoLift) => set({ logoLift }),
  livePose: null,
  setLivePose: (livePose) => set({ livePose }),
}));

type LogoEdit = {
  /** Move logo: the viewport shows a gizmo to drag and turn the logo. */
  editing: boolean;
  setEditing: (editing: boolean) => void;
};

export const useLogoEdit = create<LogoEdit>((set) => ({
  editing: false,
  setEditing: (editing) => set({ editing }),
}));

type InteractPreview = {
  /** Interact: the viewport answers the pointer, drags and scrolling the way the web embed will. */
  on: boolean;
  setOn: (on: boolean) => void;
};

export const useInteractPreview = create<InteractPreview>((set) => ({
  on: false,
  setOn: (on) => set({ on }),
}));
