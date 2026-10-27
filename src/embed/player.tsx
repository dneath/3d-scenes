// <formscape-scene>: a Formscape scene, live on any web page. The element runs
// Formscape's own renderer (the same scene code, materials, lens chain,
// backdrop and logo pass as the editor) and rebuilds the scene from
// scene.json, so the page shows exactly what was made in the app. Built into
// one self-contained module by `npm run build:player`; the app packs it into
// the web embed export.
//
//   <script type="module" src="./formscape-scene.js"></script>
//   <formscape-scene src="./scene.json" parallax="0.5"></formscape-scene>
//
// Attributes
//   src        scene.json to load (default "scene.json"). Or put the JSON in a
//              <script type="application/json"> inside the element.
//   poster     Image shown until the first frame is ready
//   parallax   0–1, how far the camera follows the pointer (default 0.5; 0 turns it off)
//   follow     window | element: what the pointer is measured against (default window)
//   paused     Present to hold the loop on its first frame
//
// Respects prefers-reduced-motion (holds still, no pointer follow), pauses
// while off screen or in a background tab, and fires `load` once the first
// frame is drawn. The renderer's state is shared, so use one per page.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { Quaternion, Sphere, Vector3, type OrthographicCamera as OrthoImpl, type PerspectiveCamera as PerspImpl } from 'three';
import { create } from 'zustand';
import { useStore } from '../state/store';
import { aspectRatio, defaultDoc, mergeDoc } from '../state/doc';
import { useAssets } from '../state/assets';
import { bool, num, str } from '../state/params';
import { bridge, isPerspective, useSceneInfo } from '../scene/bridge';
import { applyMotion, holdMotion } from '../scene/motion';
import { poseCamera } from '../scene/cameraPose';
import { Capture } from '../scene/Capture';
import { RenderBudget, TRANSMISSION_SCALE } from '../scene/RenderBudget';
import { CANVAS_GL, onCanvasCreated, QUALITY_DPR, SceneStack } from '../scene/SceneStack';
import { readSceneFile, type SceneFile } from './sceneFile';

// Largest pointer-follow turn at parallax="1", in radians.
const MAX_YAW = (10 * Math.PI) / 180;
const MAX_PITCH = (6 * Math.PI) / 180;
const UP = new Vector3(0, 1, 0);

/** What the element tells the scene: whether the loop holds on its first frame, and how far to follow the pointer. */
const usePlayer = create<{ still: boolean; parallax: number }>(() => ({ still: false, parallax: 0.5 }));
const pointer = { x: 0, y: 0 };
/** The scene's own frame: the editor's canvas width in pixels when exported, and the frame shape. */
const frame = { width: 0, aspect: '' };

function Player({ host }: { host: FormscapeScene }) {
  const view = useStore((s) => s.doc.view);
  const moving = useStore((s) => bool(s.doc.motion, 'enabled'));
  const grainAnimated = useStore((s) => bool(s.doc.effects, 'grainAnimate') && Number(s.doc.effects.grain) > 0);
  const still = usePlayer((s) => s.still);
  const dpr = Math.min(window.devicePixelRatio || 1, QUALITY_DPR[str(view, 'quality', 'balanced')] ?? 1.5);
  const live = !still && (moving || bool(view, 'turntable') || grainAnimated);
  return (
    <Canvas
      dpr={dpr}
      performance={{ min: 0.6, max: 1, debounce: 350 }}
      frameloop="demand"
      shadows="percentage"
      flat
      camera={{ fov: 32, position: [0, 1, 15], near: 0.1, far: 400 }}
      gl={CANVAS_GL}
      onCreated={onCanvasCreated}
      style={{ position: 'absolute', inset: 0 }}
    >
      <RenderBudget baseDpr={dpr} transmission={TRANSMISSION_SCALE[str(view, 'quality', 'balanced')] ?? 0.75} watching={live} />
      <Capture />
      <EmbedCamera />
      <SceneStack />
      <PixelScale />
      <Ready host={host} />
    </Canvas>
  );
}

/** The saved camera, with the pointer follow and turntable on top; no orbit controls, so the page scrolls as usual. */
function EmbedCamera() {
  const view = useStore((s) => s.doc.view);
  const iso = str(view, 'projection', 'perspective') === 'iso';
  return (
    <>
      {iso ? (
        <OrthographicCamera makeDefault near={0.1} far={500} position={[30, 25, 30]} />
      ) : (
        <PerspectiveCamera makeDefault near={0.1} far={400} fov={num(view, 'fov', 32)} position={[0, 1, 15]} />
      )}
      <Follow />
    </>
  );
}

function Follow() {
  const camera = useThree((s) => s.camera) as PerspImpl | OrthoImpl;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const pose = useStore((s) => s.doc.camera);
  const view = useStore((s) => s.doc.view);
  const base = useRef({ target: new Vector3(), offset: new Vector3() });
  const turn = useRef({ yaw: 0, pitch: 0, spin: 0 });

  // The logo is sized against the frame it is drawn in, so the frame's shape follows the element, unless the
  // element is the scene's own shape give or take pixel rounding: then the scene keeps it exactly.
  useEffect(() => {
    if (!size.width || !size.height || !frame.aspect) return;
    const own = aspectRatio(frame.aspect);
    const aspect = Math.abs(size.width / size.height / own - 1) < 0.01 ? frame.aspect : `${Math.round(size.width)}:${Math.round(size.height)}`;
    if (str(useStore.getState().doc.view, 'aspect', '16:9') !== aspect)
      useStore.setState((s) => ({ doc: { ...s.doc, view: { ...s.doc.view, aspect } } }));
  }, [size.width, size.height]);

  useLayoutEffect(() => {
    if (isPerspective(camera)) {
      camera.fov = num(view, 'fov', 32);
      camera.updateProjectionMatrix();
    }
    const target = poseCamera(camera, pose, useSceneInfo.getState().bounds.getBoundingSphere(new Sphere()).radius);
    base.current.target.copy(target);
    base.current.offset.copy(camera.position).sub(target);
    camera.lookAt(target);
    invalidate();
  }, [camera, pose, view, size.width, size.height, invalidate]);

  useFrame((_, delta) => {
    const dt = Math.min(0.1, delta);
    const { still, parallax } = usePlayer.getState();
    // Held still, every frame is the loop's first, including pieces that joined since (a rebuilt scene, a logo).
    if (still) applyMotion(0);
    // Isometric framing is a visible height: keep it whatever the canvas size.
    if (!isPerspective(camera) && pose.height) {
      const zoom = (camera.top - camera.bottom) / pose.height;
      if (Math.abs(zoom - camera.zoom) > 1e-6) {
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
      }
    }
    const t = turn.current;
    const p = Math.max(0, Math.min(1, parallax));
    // Ease toward the pointer: about a third of a second to settle.
    const k = 1 - Math.exp(-dt * 6);
    const yaw = -pointer.x * MAX_YAW * p;
    const pitch = pointer.y * MAX_PITCH * p;
    t.yaw += (yaw - t.yaw) * k;
    t.pitch += (pitch - t.pitch) * k;
    // Turntable at the editor's rate (OrbitControls' auto-rotate: speed × 2 turns per minute, clockwise from above).
    if (bool(view, 'turntable') && !still) t.spin -= dt * ((2 * Math.PI) / 60) * num(view, 'turntableSpeed', 0.8) * 2;
    const offset = base.current.offset.clone();
    const right = new Vector3().crossVectors(UP, offset).normalize();
    if (right.lengthSq() > 0) offset.applyQuaternion(new Quaternion().setFromAxisAngle(right, t.pitch));
    offset.applyQuaternion(new Quaternion().setFromAxisAngle(UP, t.yaw + t.spin));
    camera.position.copy(base.current.target).add(offset);
    camera.lookAt(base.current.target);
    if (Math.abs(yaw - t.yaw) + Math.abs(pitch - t.pitch) > 1e-4) invalidate();
  }, -1);
  return null;
}

/** Grain and depth-of-field blur are sized in pixels of the editor's canvas; scale them to this one, as PNG exports do. */
function PixelScale() {
  const gl = useThree((s) => s.gl);
  const last = useRef(0);
  useFrame(() => {
    const w = gl.domElement.width;
    if (!frame.width || w === last.current) return;
    last.current = w;
    bridge.setExportScale(w / frame.width);
  });
  return null;
}

/** Fires `load` once the scene has drawn a few frames. */
function Ready({ host }: { host: FormscapeScene }) {
  const frames = useRef(0);
  const invalidate = useThree((s) => s.invalidate);
  useFrame(() => {
    frames.current++;
    if (frames.current === 4) host.ready();
    else if (frames.current < 4) invalidate();
  });
  useEffect(() => invalidate(), [invalidate]);
  return null;
}

const STYLE = `
:host { display: block; position: relative; overflow: hidden; aspect-ratio: var(--formscape-aspect, 16 / 9); contain: content; }
.stage, .poster { position: absolute; inset: 0; }
.poster { background: center / cover no-repeat; pointer-events: none; z-index: 1; transition: opacity 0.4s ease-out; }
:host([data-ready]) .poster { opacity: 0; }
canvas { display: block; }
`;

let active: FormscapeScene | null = null;

class FormscapeScene extends HTMLElement {
  static get observedAttributes() {
    return ['paused', 'parallax', 'poster'];
  }

  private root: Root | null = null;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private seen: IntersectionObserver | null = null;
  private visible = true;
  private onPointer = (e: PointerEvent) => {
    const r = this.getAttribute('follow') === 'element' ? this.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    pointer.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1));
    pointer.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1));
    bridge.invalidate();
  };
  private onMotionPref = () => this.sync();
  private onVisibility = () => this.sync();

  connectedCallback() {
    if (active && active !== this) {
      console.warn('<formscape-scene>: only one scene renders per page; this one is skipped.');
      return;
    }
    active = this;
    // An image to assistive technology, named unless the page already did (or hid it as decoration).
    if (!this.hasAttribute('role')) this.setAttribute('role', 'img');
    if (!this.hasAttribute('aria-label') && !this.hasAttribute('aria-labelledby') && !this.hasAttribute('aria-hidden'))
      this.setAttribute('aria-label', 'Animated 3D scene');
    const shadow = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
    shadow.innerHTML = `<style>${STYLE}</style><div class="poster" part="poster"></div><div class="stage" part="stage"></div>`;
    this.paintPoster();
    window.addEventListener('pointermove', this.onPointer, { passive: true });
    this.reduced.addEventListener('change', this.onMotionPref);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.seen = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.sync();
    });
    this.seen.observe(this);
    this.load().catch((err) => {
      console.error('<formscape-scene> could not load the scene:', err);
      this.dispatchEvent(new CustomEvent('error', { detail: err }));
    });
  }

  disconnectedCallback() {
    if (active !== this) return;
    window.removeEventListener('pointermove', this.onPointer);
    this.reduced.removeEventListener('change', this.onMotionPref);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.seen?.disconnect();
    this.root?.unmount();
    this.root = null;
    holdMotion(false);
    active = null;
  }

  attributeChangedCallback(name: string) {
    if (name === 'poster') this.paintPoster();
    else this.sync();
  }

  /** Called by the scene once its first frames are drawn. */
  ready() {
    if (this.hasAttribute('data-ready')) return;
    this.setAttribute('data-ready', '');
    this.dispatchEvent(new Event('load'));
  }

  private paintPoster() {
    const el = this.shadowRoot?.querySelector<HTMLElement>('.poster');
    const src = this.getAttribute('poster');
    if (el) el.style.backgroundImage = src ? `url("${new URL(src, document.baseURI).href}")` : '';
  }

  private async load() {
    const inline = this.querySelector('script[type="application/json"]');
    const file: SceneFile = inline?.textContent
      ? JSON.parse(inline.textContent)
      : await fetch(new URL(this.getAttribute('src') || 'scene.json', document.baseURI)).then((r) => {
          if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
          return r.json();
        });
    const scene = await readSceneFile(file);
    const doc = mergeDoc(defaultDoc(), scene.doc);
    frame.width = scene.frameWidth ?? 0;
    frame.aspect = str(doc.view, 'aspect', '16:9');
    this.style.setProperty('--formscape-aspect', str(doc.view, 'aspect', '16:9').replace(':', ' / '));
    useAssets.setState((s) => ({
      ...(scene.source ? { source: scene.source } : {}),
      backgroundImage: scene.backgroundImage,
      backgroundName: scene.backgroundName,
      version: s.version + 1,
    }));
    useStore.setState((s) => ({ doc, past: [], future: [], cameraRequest: s.cameraRequest + 1 }));
    this.sync();
    const stage = this.shadowRoot?.querySelector<HTMLElement>('.stage');
    if (!stage || active !== this) return;
    this.root = createRoot(stage);
    this.root.render(<Player host={this} />);
  }

  /**
   * Holds the loop on its first frame when paused; with reduced motion it also leaves the pointer alone.
   * Stops drawing while hidden.
   */
  private sync() {
    if (active !== this) return;
    const still = this.hasAttribute('paused') || this.reduced.matches;
    const parallax = this.reduced.matches ? 0 : Number(this.getAttribute('parallax') ?? 0.5);
    usePlayer.setState({ still, parallax: Number.isFinite(parallax) ? parallax : 0.5 });
    holdMotion(still);
    if (still) applyMotion(0);
    bridge.pauseLoop(!this.visible || document.visibilityState === 'hidden');
    bridge.invalidate();
  }
}

if (!customElements.get('formscape-scene')) customElements.define('formscape-scene', FormscapeScene);
export { FormscapeScene };
