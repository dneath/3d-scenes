// The stage: a letterboxed artboard at the export aspect, framed by
// registration marks, with the camera bar above and the contact sheet below.
// Interact (I) turns the stage into the page around a web embed: the scene
// answers the pointer, drags and scrolling as it will on a website.
import { useEffect, useLayoutEffect, useRef, useState, type DragEvent } from 'react';
import { Canvas } from '@react-three/fiber';
import { useStore } from '../state/store';
import { aspectRatio } from '../state/doc';
import { bool, num, str } from '../state/params';
import { parseLogo } from '../logo/ingest';
import { SAMPLE_LOGO } from '../logo/sample';
import { poseRotation, poseValues } from '../logo/place';
import { Vector3 } from 'three';
import { GENERATORS } from '../generators';
import { intakeFile } from '../lib/intake';
import { CameraRig } from './CameraRig';
import { CANVAS_GL, onCanvasCreated, QUALITY_DPR, SceneStack } from './SceneStack';
import { Capture } from './Capture';
import { RenderBudget, TRANSMISSION_SCALE } from './RenderBudget';
import { bridge, useInteractPreview, useLogoEdit, type CameraView } from './bridge';
import { input, interactionSettings, pointAt, startDrag, swing } from './interaction';
import { ContactSheet } from '../ui/ContactSheet';
import { TimelinePanel, TimelineToggle } from '../ui/Timeline';
import { usePlayhead } from '../state/playhead';
import { TimelineClock } from './TimelineClock';
import { ArrowsClockwiseIcon, ArrowsOutCardinalIcon, EyeIcon, FrameCornersIcon, GridNineIcon, HandPointingIcon, PushPinIcon } from '@phosphor-icons/react';
import { Button, ButtonGroup, CanvasDotPattern } from '../toolcraft/ui';
import styles from './Viewport.module.css';

export function Viewport() {
  const view = useStore((s) => s.doc.view);
  const seed = useStore((s) => s.doc.seed);
  const generator = useStore((s) => s.doc.generator);
  const transparent = useStore((s) => s.doc.background.type === 'transparent');
  const grainAnimated = useStore((s) => bool(s.doc.effects, 'grainAnimate') && Number(s.doc.effects.grain) > 0);
  const moving = useStore((s) => bool(s.doc.motion, 'enabled'));
  const setParam = useStore((s) => s.setParam);
  const aspect = aspectRatio(str(view, 'aspect', '16:9'));

  const area = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const uiHidden = useStore((s) => s.uiHidden);
  // The camera bar drops its button labels (icons stay, named for screen readers and tooltips) when they
  // would overflow it, rather than scrolling buttons out of reach. It measures itself with labels on
  // whenever its set of buttons changes, then keeps that width to compare against.
  const [compact, setCompact] = useState(false);
  const fullWidth = useRef(0);
  const artboard = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 800, h: 450 });
  const [guides, setGuides] = useState(false);
  const [dragging, setDragging] = useState(false);
  const logoOn = useStore((s) => bool(s.doc.logo, 'enabled'));
  const editing = useLogoEdit((s) => s.editing);
  const setEditing = useLogoEdit((s) => s.setEditing);
  const interact = useStore((s) => s.doc.interact);
  const interactive = bool(interact, 'enabled');
  const previewing = useInteractPreview((s) => s.on);
  const setPreviewing = useInteractPreview((s) => s.setOn);
  const timelineOpen = usePlayhead((s) => s.open);
  const playing = usePlayhead((s) => s.open && s.playing);
  // The timeline and Interact both take the camera: starting Interact closes the timeline.
  useEffect(() => {
    if (previewing) usePlayhead.getState().setOpen(false);
  }, [previewing]);
  // Move logo ends when the logo is turned off.
  useEffect(() => {
    if (!logoOn) setEditing(false);
  }, [logoOn, setEditing]);
  // Interact and Move logo both take the camera, so starting one ends the other; Interact ends when interaction is turned off.
  useEffect(() => {
    if (editing) setPreviewing(false);
  }, [editing, setPreviewing]);
  useEffect(() => {
    if (previewing) setEditing(false);
  }, [previewing, setEditing]);
  useEffect(() => {
    if (!interactive) setPreviewing(false);
  }, [interactive, setPreviewing]);

  // While Interact runs, the stage stands in for the page: the pointer over it, drags on the scene, and the wheel over the scene for scrolling it past.
  useEffect(() => {
    const page = stage.current;
    const board = artboard.current;
    if (!previewing || !page || !board) return;
    const settings = () => interactionSettings(useStore.getState().doc.interact);
    let drag: ReturnType<typeof startDrag> | null = null;
    let dragPointer = -1;
    const onMove = (e: PointerEvent) => {
      const s = settings();
      if (drag && e.pointerId === dragPointer) drag.move(e.clientX, e.clientY);
      const r = (s.area === 'scene' ? board : page).getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) pointAt(e.clientX, e.clientY, r);
      else input.present = false;
      bridge.invalidate();
    };
    const onLeave = () => {
      input.present = false;
      bridge.invalidate();
    };
    const onDown = (e: PointerEvent) => {
      const s = settings();
      if (!s.drag || !e.isPrimary || e.button !== 0) return;
      drag = startDrag(e.clientX, e.clientY, board.getBoundingClientRect().width, s);
      dragPointer = e.pointerId;
      board.setPointerCapture(e.pointerId);
      board.dataset.dragging = '';
      bridge.invalidate();
    };
    const onUp = (e: PointerEvent) => {
      if (!drag || e.pointerId !== dragPointer) return;
      drag.end();
      drag = null;
      delete board.dataset.dragging;
      bridge.invalidate();
    };
    const onWheel = (e: WheelEvent) => {
      if (settings().scroll === 0) return;
      e.preventDefault();
      const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? board.clientHeight : 1);
      // Scrolling down carries the scene up the page, from coming in (1) toward leaving (−1); about one screen either way.
      input.scroll = Math.max(-1, Math.min(1, input.scroll - px / 700));
      bridge.invalidate();
    };
    page.addEventListener('pointermove', onMove);
    page.addEventListener('pointerleave', onLeave);
    board.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    board.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      page.removeEventListener('pointermove', onMove);
      page.removeEventListener('pointerleave', onLeave);
      board.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      board.removeEventListener('wheel', onWheel);
      delete board.dataset.dragging;
    };
  }, [previewing]);

  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    const fit = () => {
      const pad = 28;
      const aw = Math.max(80, el.clientWidth - pad * 2);
      const ah = Math.max(80, el.clientHeight - pad * 2);
      const w = Math.min(aw, ah * aspect);
      setBox({ w: Math.floor(w), h: Math.floor(w / aspect) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect]);

  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const measure = () => {
      el.removeAttribute('data-compact');
      const css = getComputedStyle(el);
      const gap = parseFloat(css.columnGap) || 0;
      const kids = [...el.children].filter((c) => !c.classList.contains(styles.spacer));
      fullWidth.current =
        kids.reduce((w, c) => w + c.getBoundingClientRect().width, 0) + gap * kids.length + parseFloat(css.paddingLeft) + parseFloat(css.paddingRight);
      const tight = el.clientWidth < fullWidth.current;
      el.toggleAttribute('data-compact', tight);
      setCompact(tight);
    };
    measure();
    void document.fonts?.ready.then(measure);
    const ro = new ResizeObserver(() => setCompact(el.clientWidth < fullWidth.current));
    ro.observe(el);
    return () => ro.disconnect();
  }, [logoOn, interactive, uiHidden]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (e.key === 'g' && !e.metaKey && !e.ctrlKey) setGuides((g) => !g);
      const edit = useLogoEdit.getState();
      if (e.key === 'l' && !e.metaKey && !e.ctrlKey && bool(useStore.getState().doc.logo, 'enabled')) edit.setEditing(!edit.editing);
      if (e.key === 'Escape' && edit.editing) edit.setEditing(false);
      const preview = useInteractPreview.getState();
      if (e.key === 'i' && !e.metaKey && !e.ctrlKey && bool(useStore.getState().doc.interact, 'enabled')) preview.setOn(!preview.on);
      if (e.key === 'Escape' && preview.on) preview.setOn(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const dpr = Math.min(window.devicePixelRatio || 1, QUALITY_DPR[str(view, 'quality', 'balanced')] ?? 1.5);
  const loop = bool(view, 'turntable') || grainAnimated || moving || playing ? 'always' : 'demand';
  const tryIt = interactionSettings(interact);
  const hint = editing
    ? 'Arrows move the logo · Rings turn it · Esc to finish'
    : timelineOpen
      ? 'Space plays · ←→ a frame · Shift ←→ a key · C keys the camera'
      : previewing
      ? [
          tryIt.area === 'scene' ? 'Move the pointer over the scene' : 'Move the pointer around the stage',
          tryIt.drag ? 'Drag to turn it' : null,
          tryIt.scroll !== 0 ? 'Scroll over it to scroll it past' : null,
          'I or Esc to stop',
        ]
          .filter(Boolean)
          .join(' · ')
      : 'Drag to orbit · Right-drag to pan · Scroll to zoom';

  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await intakeFile(file);
  };

  const views: [CameraView, string][] = [
    ['front', 'Front'],
    ['three-quarter', '45°'],
    ['top', 'Top'],
    ['low', 'Low'],
  ];

  return (
    <section
      ref={stage}
      className={styles.stage}
      aria-label="Viewport"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <div ref={bar} className={styles.cameraBar} role="toolbar" aria-label="Camera" data-compact={compact || undefined}>
        <Button type="button" variant="outline" size="sm" onClick={() => bridge.frame()} title="Frame the composition (F)" aria-label="Frame">
          <FrameCornersIcon /> <span className={styles.label}>Frame</span>
        </Button>
        <ButtonGroup aria-label="Camera views">
          {views.map(([v, label]) => (
            <Button key={v} type="button" variant="outline" size="sm" className="min-w-11 font-mono" onClick={() => bridge.setView(v)} title={`${label} view`}>
              {label}
            </Button>
          ))}
        </ButtonGroup>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-pressed={bool(view, 'turntable')}
          aria-label="Turntable"
          onClick={() => setParam('view', 'turntable', !bool(view, 'turntable'))}
          title="Turntable (T)"
        >
          <ArrowsClockwiseIcon /> <span className={styles.label}>Turntable</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-pressed={guides}
          aria-label="Guides"
          onClick={() => setGuides((g) => !g)}
          title="Guides: thirds, title-safe area and the logo's clear space (G)"
        >
          <GridNineIcon /> <span className={styles.label}>Guides</span>
        </Button>
        {logoOn ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={editing}
            aria-label="Move logo"
            onClick={() => setEditing(!editing)}
            title="Move logo: drag the arrows to move it, the rings to turn it (L). Esc to finish."
          >
            <ArrowsOutCardinalIcon /> <span className={styles.label}>Move logo</span>
          </Button>
        ) : null}
        {interactive ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={previewing}
            aria-label="Interact"
            onClick={() => setPreviewing(!previewing)}
            title="Interact: try the scene as a visitor will on a website. It answers the pointer, drags and scrolling as set in Lens → Interaction (I). Esc to stop."
          >
            <HandPointingIcon /> <span className={styles.label}>Interact</span>
          </Button>
        ) : null}
        <span className={styles.spacer} />
        <Button type="button" variant="outline" size="sm" onClick={() => useStore.getState().pin()} title="Pin this frame to the contact sheet (P)" aria-label="Pin frame">
          <PushPinIcon /> <span className={styles.label}>Pin frame</span>
        </Button>
        {/* With the panels hidden, the way back sits at the end of the bar rather than floating over it. */}
        {uiHidden ? (
          <Button type="button" variant="outline" size="sm" onClick={() => useStore.getState().setUiHidden(false)} title="Show panels (H or Esc)" aria-label="Show panels">
            <EyeIcon /> <span className={styles.label}>Show panels</span>
          </Button>
        ) : null}
      </div>

      <div className={styles.area} ref={area}>
        <CanvasDotPattern offset={{ x: 0, y: 0 }} scale={1} />
        <div
          ref={artboard}
          className={styles.artboard}
          style={{ width: box.w, height: box.h }}
          data-transparent={transparent || undefined}
          data-grab={(previewing && tryIt.drag) || undefined}
        >
          <Canvas
            className={styles.canvas}
            dpr={dpr}
            frameloop="demand"
            shadows="percentage"
            flat
            camera={{ fov: 32, position: [0, 1, 15], near: 0.1, far: 400 }}
            gl={CANVAS_GL}
            onCreated={onCanvasCreated}
          >
            <RenderBudget baseDpr={dpr} transmission={TRANSMISSION_SCALE[str(view, 'quality', 'balanced')] ?? 0.75} watching={loop === 'always'} />
            <Capture />
            <TimelineClock />
            <CameraRig />
            <SceneStack />
          </Canvas>
          <Marks guides={guides} box={box} />
          {previewing ? <Needles box={box} /> : null}
        </div>
        {dragging ? (
          <div className={styles.dropOverlay}>
            <p>Drop an SVG to extrude it, a 3D model (GLB, OBJ, STL, PLY, FBX) to restyle it, an image for the backdrop, or a saved look (.json)</p>
          </div>
        ) : null}
      </div>

      <div className={styles.caption}>
        <TimelineToggle />
        <span className={styles.counter}>
          SEED <b>{String(seed).padStart(6, '0')}</b>
        </span>
        <span>{GENERATORS[generator].name}</span>
        <span>{str(view, 'aspect', '16:9')}</span>
        <span className={styles.hint}>{hint}</span>
      </div>
      {timelineOpen ? <TimelinePanel /> : <ContactSheet />}
    </section>
  );
}

/** While Interact runs: ember needles on the edge rulers mark where the scene hears the pointer, eased as it follows. */
function Needles({ box }: { box: { w: number; h: number } }) {
  const across = useRef<HTMLSpanElement>(null);
  const up = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    let last = '';
    const draw = () => {
      const sign = bool(useStore.getState().doc.interact, 'invert') ? -1 : 1;
      const x = ((sign * swing.look.x * box.w) / 2).toFixed(1);
      const y = ((-sign * swing.look.y * box.h) / 2).toFixed(1);
      if (`${x},${y}` !== last && across.current && up.current) {
        last = `${x},${y}`;
        across.current.style.transform = `translateX(${x}px)`;
        up.current.style.transform = `translateY(${y}px)`;
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [box.w, box.h]);
  return (
    <div className={styles.marks} aria-hidden="true">
      <span ref={across} className={styles.needleAcross} />
      <span ref={up} className={styles.needleUp} />
    </div>
  );
}

/** Registration marks and edge rulers: the frame the export will crop to. Guides add thirds, the title-safe area and the logo's clear space. */
function Marks({ guides, box }: { guides: boolean; box: { w: number; h: number } }) {
  const logoVals = useStore((s) => s.doc.logo);
  const logoFile = useStore((s) => s.doc.logoFile);
  const logo = guides && bool(logoVals, 'enabled') ? parseLogo(logoFile?.text ?? SAMPLE_LOGO) : null;
  let clear: { w: number; h: number; left: number; top: number } | null = null;
  if (logo && !logo.strokeOnly) {
    const unit = num(logoVals, 'size', 0.22) * Math.min(box.w, box.h);
    const pad = num(logoVals, 'clearance', 0.5) * logo.height * unit;
    // The logo's box grown by its clear space, turned with the logo and flattened onto the frame.
    const pose = poseValues(logoVals);
    const q = poseRotation(pose);
    const hw = (logo.width * unit) / 2 + pad;
    const hh = (logo.height * unit) / 2 + pad;
    let ex = 0;
    let ey = 0;
    for (const [cx, cy] of [
      [hw, hh],
      [hw, -hh],
    ]) {
      const c = new Vector3(cx, cy, 0).applyQuaternion(q);
      ex = Math.max(ex, Math.abs(c.x));
      ey = Math.max(ey, Math.abs(c.y));
    }
    clear = { w: ex * 2, h: ey * 2, left: (0.5 + pose.x) * box.w, top: (0.5 - pose.y) * box.h };
  }
  return (
    <div className={styles.marks} aria-hidden="true">
      <span className={`${styles.corner} ${styles.tl}`} />
      <span className={`${styles.corner} ${styles.tr}`} />
      <span className={`${styles.corner} ${styles.bl}`} />
      <span className={`${styles.corner} ${styles.br}`} />
      <span className={styles.rulerTop} />
      <span className={styles.rulerLeft} />
      {guides ? <span className={styles.thirds} /> : null}
      {guides ? <span className={styles.safeArea} /> : null}
      {clear ? (
        <span className={styles.clearSpace} style={{ width: clear.w, height: clear.h, left: clear.left, top: clear.top }}>
          <span className={styles.guideLabel}>Logo clear space</span>
        </span>
      ) : null}
    </div>
  );
}
