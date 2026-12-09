// The timeline: a drawer under the stage, opened from the bottom bar (K).
// It animates the camera, the model (turn, tilt, roll, scale, lift) and the
// lights (key around, rig turn) with keys on a ruler of seconds, plays them
// back in the viewport with the motion loop in step, and renders them to
// video. While it is open, the scene shows the frame under the playhead.
//
// Keys are diamonds: click one to select it and bring the playhead to it,
// drag to retime (it snaps to frames), Shift-click to select more, arrows to
// nudge, Delete to remove. Each track's ◆ sets or removes a key at the
// playhead, and once a track has keys, changing that setting anywhere (its
// slider, orbiting the camera) sets a key at the playhead.
import { useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  CaretDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CubeIcon,
  DiamondIcon,
  FilmSlateIcon,
  FilmStripIcon,
  MagicWandIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RepeatIcon,
  SkipBackIcon,
  SkipForwardIcon,
  SunIcon,
  TimerIcon,
  TrashIcon,
  VideoCameraIcon,
  WaveSineIcon,
  XIcon,
} from '@phosphor-icons/react';
import {
  Button,
  ButtonGroup,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../toolcraft/ui';
import { useStore } from '../state/store';
import { usePlayhead } from '../state/playhead';
import { bool, num, str } from '../state/params';
import {
  cameraPoseOf,
  EASES,
  FPS_CHOICES,
  keyAt,
  keyCount,
  keyedTracks,
  lastKeyTime,
  MOVES,
  moveKeys,
  sampleKeys,
  secondsLabel,
  setDuration,
  setEase,
  setFps,
  TRACK,
  TRACKS,
  timecode,
  clearTrack,
  type Ease,
  type Key,
  type TrackId,
} from '../state/timeline';
import { saveFile } from '../lib/save';
import { canEncodeVideoHere } from '../lib/capabilities';
import { imageSize, slug } from './ExportPanel';
import { toast } from './toast';
import { addMove, deleteSelected, jumpToKey, seek, selectedKeys, togglePlay, toggleKey, toggleTimeline } from './timelineActions';
import styles from './Timeline.module.css';

/** Room inside the lanes so the keys at the start and the end stay whole. */
const PAD = 14;

type Geo = { toX: (t: number) => number; toT: (clientX: number) => number; pxPerSec: number };

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** The bottom bar's switch. With the timeline closed it still says how many keys the scene has. */
export function TimelineToggle() {
  const open = usePlayhead((s) => s.open);
  const count = useStore((s) => keyCount(s.doc.timeline));
  return (
    <button
      type="button"
      className={styles.toggle}
      aria-pressed={open}
      onClick={() => toggleTimeline()}
      title="Timeline: animate the camera, the model and the lights (K)"
    >
      <FilmSlateIcon aria-hidden="true" weight={open ? 'fill' : 'regular'} />
      <span>Timeline</span>
      {count ? <span className={styles.toggleCount}>{count === 1 ? '1 key' : `${count} keys`}</span> : null}
    </button>
  );
}

export function TimelinePanel() {
  const tl = useStore((s) => s.doc.timeline);
  const moving = useStore((s) => bool(s.doc.motion, 'enabled'));
  const lanes = useRef<HTMLDivElement>(null);
  const [laneW, setLaneW] = useState(600);

  useLayoutEffect(() => {
    const el = lanes.current;
    if (!el) return;
    const fit = () => setLaneW(el.clientWidth);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The playhead never sits past the end (after the timeline gets shorter, or an undo).
  useLayoutEffect(() => {
    const ph = usePlayhead.getState();
    if (ph.time > tl.duration) ph.seek(tl.duration);
  }, [tl.duration]);

  const span = Math.max(1, laneW - PAD * 2);
  const geo: Geo = {
    toX: (t) => PAD + (t / tl.duration) * span,
    toT: (clientX) => {
      const r = lanes.current?.getBoundingClientRect();
      return r ? clamp(((clientX - r.left - PAD) / span) * tl.duration, 0, tl.duration) : 0;
    },
    pxPerSec: span / tl.duration,
  };
  const shown: TrackId[] = ['camera', ...keyedTracks(tl).filter((id) => id !== 'camera')];
  const empty = keyCount(tl) === 0;

  // Press on the ruler or an empty stretch of a lane to move the playhead there; drag to scrub.
  const onLanesDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-key]')) return;
    const ph = usePlayhead.getState();
    if (!e.shiftKey && !target.closest('[data-ruler]')) ph.select([]);
    ph.setPlaying(false);
    ph.setScrubbing(true);
    seek(geo.toT(e.clientX));
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => seek(geo.toT(ev.clientX));
    const up = () => {
      usePlayhead.getState().setScrubbing(false);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  return (
    <section className={styles.panel} aria-label="Timeline">
      <Toolbar />
      <div className={styles.body}>
        <div className={styles.heads}>
          <div className={styles.rulerHead}>
            <Readout />
          </div>
          {shown.map((id) => (
            <TrackHead key={id} track={id} />
          ))}
          {moving ? <MotionHead /> : null}
        </div>
        <div className={styles.lanes} ref={lanes} onPointerDown={onLanesDown}>
          <Ruler geo={geo} />
          {shown.map((id) => (
            <Lane key={id} track={id} geo={geo} />
          ))}
          {moving ? <MotionLane geo={geo} /> : null}
          <Playhead geo={geo} />
        </div>
      </div>
      {empty ? <StartHint /> : null}
    </section>
  );
}

// ── Toolbar ─────────────────────────────────────────────────────────

function IconButton({ label, onClick, disabled, pressed, children }: { label: string; onClick: () => void; disabled?: boolean; pressed?: boolean; children: ReactNode }) {
  return (
    <Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      {children}
    </Button>
  );
}

function Toolbar() {
  const tl = useStore((s) => s.doc.timeline);
  const playing = usePlayhead((s) => s.playing);
  const editTimeline = useStore((s) => s.editTimeline);
  return (
    <div className={styles.toolbar} role="toolbar" aria-label="Timeline controls">
      <ButtonGroup aria-label="Transport">
        <IconButton label="Go to start (Home)" onClick={() => seek(0)}>
          <SkipBackIcon weight="fill" />
        </IconButton>
        <IconButton label={playing ? 'Pause (Space)' : 'Play (Space)'} onClick={togglePlay}>
          {playing ? <PauseIcon weight="fill" /> : <PlayIcon weight="fill" />}
        </IconButton>
        <IconButton label="Go to end (End)" onClick={() => seek(tl.duration)}>
          <SkipForwardIcon weight="fill" />
        </IconButton>
      </ButtonGroup>
      <LengthField />
      <FpsMenu />
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-pressed={tl.loop}
        title="Loop playback: start over at the end"
        onClick={() => editTimeline((t) => ({ ...t, loop: !t.loop }))}
      >
        <RepeatIcon /> <span className={styles.label}>Loop</span>
      </Button>
      <MovesMenu />
      <TracksMenu />
      <EaseMenu />
      <SelectionDelete />
      <span className={styles.spacer} />
      <SaveVideo />
      <IconButton label="Close the timeline (K)" onClick={() => toggleTimeline(false)}>
        <XIcon />
      </IconButton>
    </div>
  );
}

/** Where the playhead is, over the whole length, as timecode. */
function Readout() {
  const time = usePlayhead((s) => s.time);
  const tl = useStore((s) => s.doc.timeline);
  return (
    <output className={styles.readout} aria-live="off" title={`${secondsLabel(time)} of ${secondsLabel(tl.duration)} · ${tl.fps} fps`}>
      <b>{timecode(time, tl.fps)}</b>
      <span> / {timecode(tl.duration, tl.fps)}</span>
    </output>
  );
}

function LengthField() {
  const duration = useStore((s) => s.doc.timeline.duration);
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = Number(draft);
    setDraft(null);
    if (!Number.isFinite(v)) return;
    const { doc, editTimeline } = useStore.getState();
    const last = lastKeyTime(doc.timeline);
    if (v < last - 1e-6) toast(`The last key is at ${secondsLabel(last)}. Move or delete it to make the timeline shorter.`);
    editTimeline((t) => setDuration(t, v));
  };
  return (
    <label className={styles.length} title="How long the timeline runs, in seconds">
      <TimerIcon aria-hidden="true" />
      <input
        type="number"
        inputMode="decimal"
        min={1}
        max={120}
        step={0.5}
        value={draft ?? String(duration)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            setDraft(null);
            (e.target as HTMLInputElement).blur();
          }
        }}
        aria-label="Length in seconds"
      />
      <span aria-hidden="true">s</span>
    </label>
  );
}

function FpsMenu() {
  const fps = useStore((s) => s.doc.timeline.fps);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" className="font-mono" title="Frames per second: keys snap to this grid, and videos render at it" />}>
        {fps} fps <CaretDownIcon className="size-2.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto min-w-48">
        <DropdownMenuRadioGroup value={String(fps)} onValueChange={(v) => useStore.getState().editTimeline((t) => setFps(t, Number(v)))}>
          <DropdownMenuLabel>Frame rate</DropdownMenuLabel>
          {FPS_CHOICES.map((f) => (
            <DropdownMenuRadioItem key={f} value={String(f)} closeOnClick className="items-start py-1.5">
              <span className="flex flex-col">
                <span>{f} fps</span>
                <span className={styles.menuHint}>{FPS_HINT[f]}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const FPS_HINT: Record<number, string> = {
  24: 'The film look. Keys sit further apart.',
  30: 'Smooth on screens and social feeds.',
  60: 'Smoothest motion, twice the frames to render.',
};

const GROUP_ICON = { Camera: VideoCameraIcon, Model: CubeIcon, Light: SunIcon } as const;

function MovesMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" title="Start from a ready-made move, from where things are now" />}>
        <MagicWandIcon /> <span className={styles.label}>Add move</span> <CaretDownIcon className="size-2.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto min-w-64">
        {(['Camera', 'Model', 'Light'] as const).map((group, gi) => (
          <DropdownMenuGroup key={group}>
            {gi ? <DropdownMenuSeparator /> : null}
            <DropdownMenuLabel>{group}</DropdownMenuLabel>
            {MOVES.filter((m) => TRACK[m.track].group === group).map((m) => (
              <DropdownMenuItem key={m.id} onClick={() => addMove(m.id)} className="flex-col items-start gap-0 py-1.5">
                <span>{m.label}</span>
                <span className={styles.menuHint}>{m.hint}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TracksMenu() {
  const tl = useStore((s) => s.doc.timeline);
  const free = TRACKS.filter((d) => d.id !== 'camera' && !(tl.tracks[d.id]?.length ?? 0));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" disabled={!free.length} title="Animate another setting: adds a key at the playhead" />}>
        <PlusIcon /> <span className={styles.label}>Track</span> <CaretDownIcon className="size-2.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto min-w-60">
        {(['Model', 'Light'] as const).map((group, gi) => {
          const items = free.filter((d) => d.group === group);
          if (!items.length) return null;
          const Icon = GROUP_ICON[group];
          return (
            <DropdownMenuGroup key={group}>
              {gi && free.some((d) => d.group === 'Model') ? <DropdownMenuSeparator /> : null}
              <DropdownMenuLabel>{group}</DropdownMenuLabel>
              {items.map((d) => (
                <DropdownMenuItem key={d.id} onClick={() => toggleKey(d.id)} className="items-start py-1.5">
                  <Icon className="mt-0.5" />
                  <span className="flex flex-col">
                    <span>{d.label}</span>
                    <span className={styles.menuHint}>{d.hint}</span>
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function useSelection(): string[] {
  const selected = usePlayhead((s) => s.selected);
  const tl = useStore((s) => s.doc.timeline);
  return selected.filter((id) => TRACKS.some((d) => tl.tracks[d.id]?.some((k) => k.id === id)));
}

function EaseMenu() {
  const ids = useSelection();
  const tl = useStore((s) => s.doc.timeline);
  const eases = new Set<Ease>();
  for (const d of TRACKS) for (const k of tl.tracks[d.id] ?? []) if (ids.includes(k.id)) eases.add(k.ease);
  const one = eases.size === 1 ? [...eases][0] : null;
  const label = one ? EASES.find((e) => e.value === one)!.label : ids.length ? 'Mixed' : 'Ease';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!ids.length}
            title={ids.length ? 'How the move leaves the selected keys' : 'Select keys to set how the move leaves them'}
          />
        }
      >
        <EaseGlyph ease={one ?? 'ease'} /> <span className={styles.label}>{label}</span> <CaretDownIcon className="size-2.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto min-w-60">
        <DropdownMenuRadioGroup
          value={one ?? ''}
          onValueChange={(v) => useStore.getState().editTimeline((t) => setEase(t, new Set(selectedKeys()), v as Ease))}
        >
          <DropdownMenuLabel>{ids.length === 1 ? 'Leaving the selected key' : `Leaving ${ids.length} selected keys`}</DropdownMenuLabel>
          {EASES.map((e) => (
            <DropdownMenuRadioItem key={e.value} value={e.value} closeOnClick className="items-start py-1.5">
              <span className="flex flex-col">
                <span className="flex items-center gap-2">
                  <EaseGlyph ease={e.value} /> {e.label}
                </span>
                <span className={styles.menuHint}>{e.hint}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A small drawing of an ease's speed curve. */
function EaseGlyph({ ease }: { ease: Ease }) {
  const d: Record<Ease, string> = {
    ease: 'M1 11 C5 11 7 1 11 1',
    in: 'M1 11 C6 11 11 6 11 1',
    out: 'M1 11 C1 6 6 1 11 1',
    linear: 'M1 11 L11 1',
    glide: 'M1 9 C3 9 4 5 6 5 C8 5 9 1 11 1',
    hold: 'M1 11 H9 V1 H11',
  };
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" className={styles.easeGlyph}>
      <path d={d[ease]} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SelectionDelete() {
  const ids = useSelection();
  return (
    <IconButton label={ids.length ? `Delete ${ids.length === 1 ? 'the selected key' : `${ids.length} selected keys`} (Delete)` : 'Delete selected keys'} disabled={!ids.length} onClick={() => deleteSelected()}>
      <TrashIcon />
    </IconButton>
  );
}

function SaveVideo() {
  const aspect = useStore((s) => str(s.doc.view, 'aspect', '16:9'));
  const tl = useStore((s) => s.doc.timeline);
  const [progress, setProgress] = useState<string | null>(null);
  const [w, h] = imageSize(aspect, 1920).map((x) => Math.round(x / 2) * 2);
  const frames = Math.round(tl.duration * tl.fps);
  const can = canEncodeVideoHere();
  const run = async () => {
    if (progress) return;
    setProgress('…');
    try {
      const { renderTimelineVideo } = await import('../scene/loopVideo');
      const { blob, ext } = await renderTimelineVideo({ width: w, height: h, onProgress: (done, total) => setProgress(`${done}/${total}`) });
      const doc = useStore.getState().doc;
      const r = await saveFile(`${slug(doc)}-timeline-${w}x${h}.${ext}`, blob);
      if (r === 'saved') toast(`Saved ${ext.toUpperCase()} · ${(blob.size / 1024 / 1024).toFixed(1)} MB`);
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setProgress(null);
    }
  };
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={!can || keyCount(tl) === 0}
      loading={!!progress}
      onClick={run}
      title={
        !can
          ? 'This browser can’t encode video. Chrome, Edge and Safari 17+ can.'
          : `Render the timeline: ${w} × ${h}, ${tl.fps} fps, ${frames} frames, one by one. Other sizes are in Export → Video.`
      }
    >
      <FilmStripIcon /> <span className={styles.label}>{progress ? `Frame ${progress}` : 'Save video'}</span>
    </Button>
  );
}

// ── Tracks ──────────────────────────────────────────────────────────

function TrackHead({ track }: { track: TrackId }) {
  const def = TRACK[track];
  const Icon = GROUP_ICON[def.group];
  const tl = useStore((s) => s.doc.timeline);
  const time = usePlayhead((s) => s.time);
  const keyed = (tl.tracks[track]?.length ?? 0) > 0;
  const atKey = !!keyAt(tl, track, time);
  const tc = timecode(time, tl.fps);
  return (
    <div className={styles.head} data-keyed={keyed || undefined} title={def.hint}>
      <Icon className={styles.headIcon} aria-hidden="true" />
      <span className={styles.headName}>{def.label}</span>
      <TrackValue track={track} />
      <span className={styles.nav}>
        <IconButton label={`Previous ${def.label} key (Shift ←)`} disabled={!keyed} onClick={() => jumpToKey(-1, track)}>
          <CaretLeftIcon />
        </IconButton>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className={styles.keyToggle}
          aria-pressed={atKey}
          aria-label={atKey ? `Remove the ${def.label} key at ${tc}` : `Set a ${def.label} key at ${tc}`}
          title={atKey ? `Remove the ${def.label} key at ${tc}` : `Set a ${def.label} key at ${tc}${track === 'camera' ? ' (C)' : ''}`}
          onClick={() => toggleKey(track)}
        >
          <DiamondIcon weight={atKey ? 'fill' : 'regular'} />
        </Button>
        <IconButton label={`Next ${def.label} key (Shift →)`} disabled={!keyed} onClick={() => jumpToKey(1, track)}>
          <CaretRightIcon />
        </IconButton>
        {track !== 'camera' || keyed ? (
          <IconButton label={`Remove all ${def.label} keys`} onClick={() => useStore.getState().editTimeline((t) => clearTrack(t, track))}>
            <XIcon />
          </IconButton>
        ) : (
          <span className={styles.navGap} />
        )}
      </span>
    </div>
  );
}

/** The track's value at the playhead. */
function TrackValue({ track }: { track: TrackId }) {
  const def = TRACK[track];
  const keys = useStore((s) => s.doc.timeline.tracks[track]);
  const time = usePlayhead((s) => s.time);
  const value = sampleKeys(track, keys, time);
  if (!value) return <span className={styles.headValue} />;
  if (track === 'camera') {
    const { pose, fov } = cameraPoseOf(value);
    return <span className={styles.headValue}>{pose.height ? `${pose.height.toFixed(1)} high` : `${fov.toFixed(0)}° lens`}</span>;
  }
  return (
    <span className={styles.headValue}>
      {value[0].toFixed(def.digits)}
      {def.unit}
    </span>
  );
}

function Lane({ track, geo }: { track: TrackId; geo: Geo }) {
  const keys = useStore((s) => s.doc.timeline.tracks[track]) ?? [];
  const selected = usePlayhead((s) => s.selected);
  const [drag, setDrag] = useState<string | null>(null);
  return (
    <div className={styles.lane} data-track={track}>
      {keys.slice(0, -1).map((k, i) => {
        const x0 = geo.toX(k.t);
        const x1 = geo.toX(keys[i + 1].t);
        return <span key={k.id} className={styles.segment} data-ease={k.ease} style={{ left: x0, width: Math.max(0, x1 - x0) }} />;
      })}
      {keys.map((k) => (
        <KeyMark key={k.id} k={k} track={track} geo={geo} selected={selected.includes(k.id)} dragging={drag === k.id} onDrag={setDrag} />
      ))}
    </div>
  );
}

function KeyMark({ k, track, geo, selected, dragging, onDrag }: { k: Key; track: TrackId; geo: Geo; selected: boolean; dragging: boolean; onDrag: (id: string | null) => void }) {
  const fps = useStore((s) => s.doc.timeline.fps);
  const current = usePlayhead((s) => Math.abs(s.time - k.t) < 0.5 / fps);
  const def = TRACK[track];
  const easeLabel = EASES.find((e) => e.value === k.ease)!.label;
  const value = track === 'camera' ? '' : ` · ${k.v[0].toFixed(def.digits)}${def.unit}`;

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const ph = usePlayhead.getState();
    const wasSelected = ph.selected.includes(k.id);
    const ids = wasSelected ? ph.selected : e.shiftKey ? [...ph.selected, k.id] : [k.id];
    ph.select(ids);
    ph.setPlaying(false);
    const start = { x: e.clientX, tl: useStore.getState().doc.timeline, ids: new Set(ids), moved: false, first: true };
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x;
      if (!start.moved && Math.abs(dx) < 3) return;
      if (!start.moved) {
        start.moved = true;
        onDrag(k.id);
      }
      useStore.getState().editTimeline(() => moveKeys(start.tl, start.ids, dx / geo.pxPerSec), { history: start.first });
      start.first = false;
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      onDrag(null);
      if (start.moved) return;
      // A click: Shift takes a selected key back out; otherwise the playhead comes to the key, ready to change it.
      if (e.shiftKey && wasSelected) usePlayhead.getState().select(usePlayhead.getState().selected.filter((id) => id !== k.id));
      else if (!e.shiftKey) seek(k.t);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const ph = usePlayhead.getState();
    const ids = ph.selected.includes(k.id) ? ph.selected : [k.id];
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      ph.select(ids);
      const frames = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 10 : 1);
      useStore.getState().editTimeline((t) => moveKeys(t, new Set(ids), frames / t.fps));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      ph.select([k.id]);
      seek(k.t);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      ph.select(ids);
      deleteSelected();
    }
  };

  return (
    <button
      type="button"
      data-key=""
      className={styles.key}
      style={{ transform: `translateX(${geo.toX(k.t)}px)` }}
      aria-pressed={selected}
      data-current={current || undefined}
      data-dragging={dragging || undefined}
      aria-label={`${def.label} key at ${timecode(k.t, fps)}${value}, ${easeLabel}`}
      title={`${def.label} · ${timecode(k.t, fps)}${value} · ${easeLabel}. Drag to move it, arrows nudge it, Delete removes it.`}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
    >
      <span className={styles.diamond} />
      {dragging ? <span className={styles.dragTime}>{timecode(k.t, fps)}</span> : null}
    </button>
  );
}

// ── Ruler and playhead ──────────────────────────────────────────────

function Ruler({ geo }: { geo: Geo }) {
  const tl = useStore((s) => s.doc.timeline);
  const time = usePlayhead((s) => s.time);
  const steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60];
  const step = steps.find((s) => s * geo.pxPerSec >= 56) ?? 60;
  const minor = step >= 1 && step % 5 === 0 ? step / 5 : step / 2;
  const ticks: { t: number; major: boolean }[] = [];
  for (let i = 0; i * minor <= tl.duration + 1e-9; i++) {
    const t = i * minor;
    ticks.push({ t, major: Math.abs(t / step - Math.round(t / step)) < 1e-6 });
  }
  const fmt = (t: number) => `${step < 1 ? Number(t.toFixed(2)) : Math.round(t)}s`;
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const big = e.shiftKey ? tl.fps : 1;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') seek(time - big / tl.fps);
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') seek(time + big / tl.fps);
    else if (e.key === 'Home') seek(0);
    else if (e.key === 'End') seek(tl.duration);
    else if (e.key === 'PageDown') seek(time - 1);
    else if (e.key === 'PageUp') seek(time + 1);
    else return;
    e.preventDefault();
    e.stopPropagation();
    usePlayhead.getState().setPlaying(false);
  };
  return (
    <div
      className={styles.ruler}
      data-ruler=""
      role="slider"
      tabIndex={0}
      aria-label="Playhead"
      aria-valuemin={0}
      aria-valuemax={tl.duration}
      aria-valuenow={Math.round(time * 1000) / 1000}
      aria-valuetext={`${timecode(time, tl.fps)}, ${secondsLabel(time)}`}
      onKeyDown={onKeyDown}
    >
      {ticks.map(({ t, major }) => (
        <span key={t} className={major ? styles.tickMajor : styles.tick} style={{ transform: `translateX(${geo.toX(t)}px)` }}>
          {major ? <span className={geo.toX(tl.duration) - geo.toX(t) < 24 ? styles.tickLabelEnd : styles.tickLabel}>{fmt(t)}</span> : null}
        </span>
      ))}
    </div>
  );
}

function Playhead({ geo }: { geo: Geo }) {
  const time = usePlayhead((s) => s.time);
  return (
    <div className={styles.playhead} style={{ transform: `translateX(${geo.toX(time)}px)` }} aria-hidden="true">
      <span className={styles.playheadCap} />
    </div>
  );
}

// ── The motion loop, for reference ──────────────────────────────────

function MotionHead() {
  const loop = useStore((s) => num(s.doc.motion, 'duration', 12));
  const tl = useStore((s) => s.doc.timeline);
  const fits = Math.abs(tl.duration / loop - Math.round(tl.duration / loop)) < 1e-3;
  const match = () => {
    const { editTimeline } = useStore.getState();
    editTimeline((t) => setDuration(t, loop * Math.max(1, Math.ceil((Math.max(t.duration, lastKeyTime(t)) - 1e-6) / loop))));
  };
  return (
    <div className={styles.head} title={`Ripple, float, drift and wind repeat every ${loop} s and follow the playhead while the timeline is open.`}>
      <WaveSineIcon className={styles.headIcon} aria-hidden="true" />
      <span className={styles.headName}>Motion loop</span>
      <span className={styles.headValue}>{loop} s</span>
      <span className={styles.nav}>
        {fits ? (
          <span className={styles.fit}>Loops</span>
        ) : (
          <Button type="button" variant="ghost" size="sm" onClick={match} title={`Make the timeline a whole number of ${loop} s loops, so its video loops without a seam`}>
            Fit
          </Button>
        )}
      </span>
    </div>
  );
}

function MotionLane({ geo }: { geo: Geo }) {
  const loop = useStore((s) => num(s.doc.motion, 'duration', 12));
  const duration = useStore((s) => s.doc.timeline.duration);
  const marks: number[] = [];
  for (let t = loop; t < duration - 1e-6 && marks.length < 200; t += loop) marks.push(t);
  return (
    <div className={styles.lane} data-motion="">
      <span className={styles.motionBand} style={{ left: geo.toX(0), width: geo.toX(duration) - geo.toX(0) }} />
      {marks.map((t) => (
        <span key={t} className={styles.loopMark} style={{ transform: `translateX(${geo.toX(t)}px)` }} />
      ))}
    </div>
  );
}

function StartHint() {
  const quick: (typeof MOVES)[number]['id'][] = ['push-in', 'orbit-full', 'turn-full'];
  return (
    <div className={styles.start}>
      <span>Start from a move</span>
      {quick.map((id) => (
        <Button key={id} type="button" variant="outline" size="sm" onClick={() => addMove(id)} title={MOVES.find((m) => m.id === id)!.hint}>
          {MOVES.find((m) => m.id === id)!.label}
        </Button>
      ))}
      <span className={styles.startNote}>or press ◆ on a track, or C, to key the camera where the playhead is.</span>
    </div>
  );
}
