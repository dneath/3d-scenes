// <formscape-scene>: a Formscape scene, live on any web page. The element runs
// Formscape's own renderer (the same scene code, materials, lens chain,
// backdrop and logo pass as the editor) and rebuilds the scene from
// scene.json, so the page shows exactly what was made in the app. Built into
// one self-contained module by `npm run build:player`; the app packs it into
// the web embed export.
//
//   <script type="module" src="./formscape-scene.js"></script>
//   <formscape-scene src="./scene.json"></formscape-scene>
//
// Attributes
//   src          scene.json to load (default "scene.json"). Or put the JSON in a
//                <script type="application/json"> inside the element.
//   poster       Image shown until the first frame is ready
//   paused       Present to hold the loop (and the timeline) on its first frame
//   interactive  "off" ignores the pointer, tilt, drags and scrolling
//   follow       window | element: overrides what the pointer is measured against
//   parallax     0–1, from older snippets: overrides the pointer turn (1 is 10°
//                side to side and 6° up and down; 0 turns pointer follow off)
//
// A scene with timeline keys plays its timeline on repeat (or once, when the
// timeline's Loop is off), with the motion loop in step, as its video does.
//
// How the scene answers visitors (pointer, phone tilt, drag, scroll) comes from
// the scene's Interaction settings; see src/scene/interaction.ts. Respects
// prefers-reduced-motion (holds still and ignores the visitor), pauses while
// off screen or in a background tab, and fires `load` once the first frame is
// drawn. The renderer's state is shared, so use one per page.
import { useEffect, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { create } from 'zustand';
import { useStore } from '../state/store';
import { aspectRatio, defaultDoc, mergeDoc } from '../state/doc';
import { useAssets } from '../state/assets';
import { bool, num, str, type Values } from '../state/params';
import { bridge } from '../scene/bridge';
import { applyMotion, holdMotion } from '../scene/motion';
import { releaseTimeline, showTimeline } from '../scene/timelineDrive';
import { keyCount } from '../state/timeline';
import { Capture } from '../scene/Capture';
import { RenderBudget, TRANSMISSION_SCALE } from '../scene/RenderBudget';
import { CANVAS_GL, onCanvasCreated, QUALITY_DPR, SceneStack } from '../scene/SceneStack';
import { SwingCamera } from '../scene/SwingCamera';
import { input, interactionSettings, pointAt, scrollProgress, startDrag, tiltReader } from '../scene/interaction';
import { readSceneFile, type SceneFile } from './sceneFile';

/**
 * What the element tells the scene: whether the loop holds on its first frame, and what its attributes
 * and the visitor's motion preference change about the scene's Interaction settings.
 */
const usePlayer = create<{ still: boolean; overrides: Values; ended: boolean }>(() => ({ still: false, overrides: {}, ended: false }));
/** The scene's own frame: the editor's canvas width in pixels when exported, and the frame shape. */
const frame = { width: 0, aspect: '' };

/** The Interaction settings in effect: the scene's, with the element's overrides on top. */
function liveSettings() {
  return interactionSettings({ ...useStore.getState().doc.interact, ...usePlayer.getState().overrides });
}

function Player({ host }: { host: FormscapeScene }) {
  const view = useStore((s) => s.doc.view);
  const moving = useStore((s) => bool(s.doc.motion, 'enabled'));
  const grainAnimated = useStore((s) => bool(s.doc.effects, 'grainAnimate') && Number(s.doc.effects.grain) > 0);
  const still = usePlayer((s) => s.still);
  const playing = useStore((s) => keyCount(s.doc.timeline) > 0) && !usePlayer((s) => s.ended);
  const dpr = Math.min(window.devicePixelRatio || 1, QUALITY_DPR[str(view, 'quality', 'balanced')] ?? 1.5);
  const live = !still && (moving || playing || bool(view, 'turntable') || grainAnimated);
  return (
    <Canvas
      dpr={dpr}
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
      <TimelinePlayer />
      <EmbedCamera />
      <SceneStack />
      <PixelScale />
      <Ready host={host} />
    </Canvas>
  );
}

/** The saved camera, with the turntable and the visitor's swing on top; no orbit controls, so the page scrolls as usual. */
function EmbedCamera() {
  const view = useStore((s) => s.doc.view);
  const interact = useStore((s) => s.doc.interact);
  const overrides = usePlayer((s) => s.overrides);
  const still = usePlayer((s) => s.still);
  const iso = str(view, 'projection', 'perspective') === 'iso';
  return (
    <>
      {iso ? (
        <OrthographicCamera makeDefault near={0.1} far={500} position={[30, 25, 30]} />
      ) : (
        <PerspectiveCamera makeDefault near={0.1} far={400} fov={num(view, 'fov', 32)} position={[0, 1, 15]} />
      )}
      <Follow />
      <SwingCamera values={{ ...interact, ...overrides }} still={still} />
    </>
  );
}

function Follow() {
  const size = useThree((s) => s.size);

  // The logo is sized against the frame it is drawn in, so the frame's shape follows the element, unless the
  // element is the scene's own shape give or take pixel rounding: then the scene keeps it exactly.
  useEffect(() => {
    if (!size.width || !size.height || !frame.aspect) return;
    const own = aspectRatio(frame.aspect);
    const aspect = Math.abs(size.width / size.height / own - 1) < 0.01 ? frame.aspect : `${Math.round(size.width)}:${Math.round(size.height)}`;
    if (str(useStore.getState().doc.view, 'aspect', '16:9') !== aspect)
      useStore.setState((s) => ({ doc: { ...s.doc, view: { ...s.doc.view, aspect } } }));
  }, [size.width, size.height]);

  useFrame(() => {
    // Held still, every frame is the loop's first, including pieces that joined since (a rebuilt scene, a logo).
    if (usePlayer.getState().still) applyMotion(0);
  }, -1);
  return null;
}

/**
 * Plays the scene's timeline: camera, model, logo and lights, with the motion loop in step. Held still, it shows
 * the first frame. Runs before the camera, so the swing rides on the frame's camera.
 */
function TimelinePlayer() {
  const tl = useStore((s) => s.doc.timeline);
  const still = usePlayer((s) => s.still);
  const keyed = keyCount(tl) > 0;
  const time = useRef(0);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    if (!keyed) return;
    if (still) time.current = 0;
    usePlayer.setState({ ended: !tl.loop && time.current >= tl.duration });
    showTimeline(useStore.getState().doc, time.current);
    invalidate();
  }, [keyed, still, tl, invalidate]);
  useEffect(() => () => releaseTimeline(), []);
  useEffect(() => {
    if (!keyed) releaseTimeline();
  }, [keyed]);

  useFrame((_, delta) => {
    if (!keyed || still || usePlayer.getState().ended) return;
    let t = time.current + Math.min(0.1, delta);
    if (t >= tl.duration) {
      if (tl.loop) t %= tl.duration;
      else {
        t = tl.duration;
        usePlayer.setState({ ended: true });
      }
    }
    time.current = t;
    showTimeline(useStore.getState().doc, t);
  }, -2);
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
/* Draggable: side-to-side drags turn the scene, up-and-down ones still scroll the page. */
:host([data-drag]) { cursor: grab; touch-action: pan-y; }
:host([data-dragging]) { cursor: grabbing; }
.stage, .poster { position: absolute; inset: 0; }
.poster { background: center / cover no-repeat; pointer-events: none; z-index: 1; transition: opacity 0.4s ease-out; }
:host([data-ready]) .poster { opacity: 0; }
canvas { display: block; }
`;

let active: FormscapeScene | null = null;

type Permissioned = { requestPermission?: () => Promise<string> };

class FormscapeScene extends HTMLElement {
  static get observedAttributes() {
    return ['paused', 'parallax', 'poster', 'interactive', 'follow'];
  }

  private root: Root | null = null;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private seen: IntersectionObserver | null = null;
  private visible = true;
  private drag: ReturnType<typeof startDrag> | null = null;
  private dragPointer = -1;
  private readTilt = tiltReader();
  private askedTilt = false;

  /** Measured against the whole window, or the element alone, as the scene's Follows setting (or `follow`) says. */
  private onPointer = (e: PointerEvent) => {
    const s = liveSettings();
    if (this.drag && e.pointerId === this.dragPointer) {
      this.drag.move(e.clientX, e.clientY);
      bridge.invalidate();
    }
    if (!s.on) return;
    if (s.area === 'page') pointAt(e.clientX, e.clientY, { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight });
    else if (e.composedPath().includes(this)) pointAt(e.clientX, e.clientY, this.getBoundingClientRect());
    else input.present = false;
    bridge.invalidate();
  };
  /** The pointer has left the window. */
  private onPointerOut = (e: PointerEvent) => {
    if (e.relatedTarget) return;
    input.present = false;
    bridge.invalidate();
  };
  private onPointerLeave = () => {
    if (liveSettings().area !== 'scene') return;
    input.present = false;
    bridge.invalidate();
  };
  private onPointerDown = (e: PointerEvent) => {
    const s = liveSettings();
    if (!s.on || !s.drag || !e.isPrimary || e.button !== 0) return;
    this.drag = startDrag(e.clientX, e.clientY, this.getBoundingClientRect().width, s);
    this.dragPointer = e.pointerId;
    this.setPointerCapture(e.pointerId);
    this.toggleAttribute('data-dragging', true);
    bridge.invalidate();
  };
  /** A lifted finger leaves nothing to follow; a drag lets go. */
  private onPointerUp = (e: PointerEvent) => {
    if (this.drag && e.pointerId === this.dragPointer) {
      this.drag.end();
      this.drag = null;
      this.dragPointer = -1;
      this.toggleAttribute('data-dragging', false);
    }
    if (e.pointerType === 'touch') input.present = false;
    bridge.invalidate();
  };
  /** iPhone only shares tilt once asked from a tap, so the first tap on the scene asks. */
  private onTap = () => {
    const orientation = window.DeviceOrientationEvent as unknown as Permissioned | undefined;
    const s = liveSettings();
    if (!orientation?.requestPermission || this.askedTilt || !s.on || !s.tilt) return;
    this.askedTilt = true;
    orientation.requestPermission().catch(() => {});
  };
  private onTilt = (e: DeviceOrientationEvent) => {
    const s = liveSettings();
    if (!s.on || !s.tilt) return;
    const angle = screen.orientation?.angle ?? Number((window as unknown as { orientation?: number }).orientation ?? 0);
    this.readTilt(e.beta, e.gamma, angle, e.timeStamp);
    if (!input.present) bridge.invalidate();
  };
  private onScroll = () => {
    if (liveSettings().scroll === 0) return;
    input.scroll = scrollProgress(this.getBoundingClientRect(), window.innerHeight);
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
    window.addEventListener('pointerout', this.onPointerOut, { passive: true });
    window.addEventListener('pointerup', this.onPointerUp, { passive: true });
    window.addEventListener('pointercancel', this.onPointerUp, { passive: true });
    window.addEventListener('deviceorientation', this.onTilt, { passive: true });
    // Capture catches scrolling inside any container the element sits in, not only the page.
    window.addEventListener('scroll', this.onScroll, { passive: true, capture: true });
    window.addEventListener('resize', this.onScroll, { passive: true });
    this.addEventListener('pointerleave', this.onPointerLeave);
    this.addEventListener('pointerdown', this.onPointerDown);
    this.addEventListener('click', this.onTap);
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
    window.removeEventListener('pointerout', this.onPointerOut);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('deviceorientation', this.onTilt);
    window.removeEventListener('scroll', this.onScroll, { capture: true });
    window.removeEventListener('resize', this.onScroll);
    this.removeEventListener('pointerleave', this.onPointerLeave);
    this.removeEventListener('pointerdown', this.onPointerDown);
    this.removeEventListener('click', this.onTap);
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
   * Holds the loop on its first frame when paused; with reduced motion it also ignores the visitor.
   * Stops drawing while hidden.
   */
  private sync() {
    if (active !== this) return;
    const still = this.hasAttribute('paused') || this.reduced.matches;
    usePlayer.setState({ still, overrides: this.overrides() });
    const s = liveSettings();
    this.toggleAttribute('data-drag', s.on && s.drag);
    holdMotion(still);
    if (still) applyMotion(0);
    this.onScroll();
    bridge.pauseLoop(!this.visible || document.visibilityState === 'hidden');
    bridge.invalidate();
  }

  /** What the attributes and the motion preference change about the scene's Interaction settings. */
  private overrides(): Values {
    const o: Values = {};
    if (this.reduced.matches || this.getAttribute('interactive') === 'off') o.enabled = false;
    const follow = this.getAttribute('follow');
    if (follow === 'element' || follow === 'window') o.area = follow === 'element' ? 'scene' : 'page';
    const parallax = this.getAttribute('parallax');
    if (parallax !== null && Number.isFinite(Number(parallax))) {
      const p = Math.max(0, Math.min(1, Number(parallax)));
      o.across = 10 * p;
      o.up = 6 * p;
      // 0 always meant nothing follows the pointer, the logo included.
      if (p === 0) o.logoDrift = 0;
    }
    return o;
  }
}

if (!customElements.get('formscape-scene')) customElements.define('formscape-scene', FormscapeScene);
export { FormscapeScene };
