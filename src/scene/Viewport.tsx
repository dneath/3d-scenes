// The stage: a letterboxed artboard at the export aspect, framed by
// registration marks, with the camera bar above and the contact sheet below.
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
import { SceneContents } from './SceneContents';
import { LogoLayer } from './LogoLayer';
import { Lighting } from './Lighting';
import { Atmosphere } from './Atmosphere';
import { Effects } from './Effects';
import { CameraRig } from './CameraRig';
import { Capture } from './Capture';
import { RenderBudget, TRANSMISSION_SCALE } from './RenderBudget';
import { bridge, useLogoEdit, type CameraView } from './bridge';
import { ContactSheet } from '../ui/ContactSheet';
import { ArrowsClockwiseIcon, ArrowsOutCardinalIcon, FrameCornersIcon, GridNineIcon, PushPinIcon } from '@phosphor-icons/react';
import { Button, ButtonGroup, CanvasDotPattern } from '../toolcraft/ui';
import styles from './Viewport.module.css';

const QUALITY_DPR: Record<string, number> = { draft: 1, balanced: 1.5, crisp: 2 };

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
  const [box, setBox] = useState({ w: 800, h: 450 });
  const [guides, setGuides] = useState(false);
  const [dragging, setDragging] = useState(false);
  const logoOn = useStore((s) => bool(s.doc.logo, 'enabled'));
  const editing = useLogoEdit((s) => s.editing);
  const setEditing = useLogoEdit((s) => s.setEditing);
  // Move logo ends when the logo is turned off.
  useEffect(() => {
    if (!logoOn) setEditing(false);
  }, [logoOn, setEditing]);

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (e.key === 'g' && !e.metaKey && !e.ctrlKey) setGuides((g) => !g);
      const edit = useLogoEdit.getState();
      if (e.key === 'l' && !e.metaKey && !e.ctrlKey && bool(useStore.getState().doc.logo, 'enabled')) edit.setEditing(!edit.editing);
      if (e.key === 'Escape' && edit.editing) edit.setEditing(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const dpr = Math.min(window.devicePixelRatio || 1, QUALITY_DPR[str(view, 'quality', 'balanced')] ?? 1.5);
  const loop = bool(view, 'turntable') || grainAnimated || moving ? 'always' : 'demand';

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
      <div className={styles.cameraBar} role="toolbar" aria-label="Camera">
        <Button type="button" variant="outline" size="sm" onClick={() => bridge.frame()} title="Frame the composition (F)">
          <FrameCornersIcon /> Frame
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
          onClick={() => setParam('view', 'turntable', !bool(view, 'turntable'))}
          title="Turntable (T)"
        >
          <ArrowsClockwiseIcon /> Turntable
        </Button>
        <Button type="button" variant="outline" size="sm" aria-pressed={guides} onClick={() => setGuides((g) => !g)} title="Guides: thirds, title-safe area and the logo's clear space (G)">
          <GridNineIcon /> Guides
        </Button>
        {logoOn ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={editing}
            onClick={() => setEditing(!editing)}
            title="Move logo: drag the arrows to move it, the rings to turn it (L). Esc to finish."
          >
            <ArrowsOutCardinalIcon /> Move logo
          </Button>
        ) : null}
        <span className={styles.spacer} />
        <Button type="button" variant="outline" size="sm" onClick={() => useStore.getState().pin()} title="Pin this frame to the contact sheet (P)">
          <PushPinIcon /> Pin frame
        </Button>
      </div>

      <div className={styles.area} ref={area}>
        <CanvasDotPattern offset={{ x: 0, y: 0 }} scale={1} />
        <div className={styles.artboard} style={{ width: box.w, height: box.h }} data-transparent={transparent || undefined}>
          <Canvas
            className={styles.canvas}
            dpr={dpr}
            performance={{ min: 0.6, max: 1, debounce: 350 }}
            frameloop="demand"
            shadows="percentage"
            flat
            camera={{ fov: 32, position: [0, 1, 15], near: 0.1, far: 400 }}
            gl={{ antialias: false, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
            onCreated={({ gl }) => {
              // Shader error checks make every compile block the main thread; keep them for development only.
              gl.debug.checkShaderErrors = import.meta.env.DEV;
            }}
          >
            <RenderBudget baseDpr={dpr} transmission={TRANSMISSION_SCALE[str(view, 'quality', 'balanced')] ?? 0.75} watching={loop === 'always'} />
            <Capture />
            <CameraRig />
            <Lighting />
            <Atmosphere />
            <SceneContents />
            <LogoLayer />
            <Effects />
          </Canvas>
          <Marks guides={guides} box={box} />
        </div>
        {dragging ? (
          <div className={styles.dropOverlay}>
            <p>Drop an SVG to extrude it, a 3D model (GLB, OBJ, STL, PLY, FBX) to restyle it, an image for the backdrop, or a saved look (.json)</p>
          </div>
        ) : null}
      </div>

      <div className={styles.caption}>
        <span className={styles.counter}>
          SEED <b>{String(seed).padStart(6, '0')}</b>
        </span>
        <span>{GENERATORS[generator].name}</span>
        <span>{str(view, 'aspect', '16:9')}</span>
        <span className={styles.hint}>
          {editing ? 'Arrows move the logo · Rings turn it · Esc to finish' : 'Drag to orbit · Right-drag to pan · Scroll to zoom'}
        </span>
      </div>
      <ContactSheet />
    </section>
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
