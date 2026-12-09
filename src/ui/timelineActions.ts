// What the timeline's buttons and keys do, shared by the panel and the
// keyboard shortcuts.
import { useStore } from '../state/store';
import { usePlayhead } from '../state/playhead';
import { num } from '../state/params';
import { useInteractPreview } from '../scene/bridge';
import {
  applyMove,
  cameraValue,
  findKey,
  keyAt,
  MOVES,
  neighborKeyTime,
  pasteKeys,
  removeKeys,
  sampleTrack,
  setKey,
  snap,
  TRACK,
  TRACKS,
  timecode,
  type Key,
  type MoveId,
  type TrackId,
} from '../state/timeline';
import { toast } from './toast';

export function toggleTimeline(open = !usePlayhead.getState().open) {
  usePlayhead.getState().setOpen(open);
  // The timeline and Interact both take the camera.
  if (open) useInteractPreview.getState().setOn(false);
}

/** The value a track would key right now: what the scene shows at the playhead. */
export function currentValue(track: TrackId): number[] {
  const { doc } = useStore.getState();
  const t = usePlayhead.getState().time;
  const shown = sampleTrack(doc.timeline, track, t);
  if (shown) return shown;
  if (track === 'camera') return cameraValue(doc.camera, num(doc.view, 'fov', 32));
  const p = TRACK[track].param!;
  return [num(doc[p.section], p.key, 0)];
}

/** Adds a key at the playhead, or takes away the one already there. */
export function toggleKey(track: TrackId) {
  const { doc, editTimeline } = useStore.getState();
  const t = usePlayhead.getState().time;
  const here = keyAt(doc.timeline, track, t);
  if (here) editTimeline((tl) => removeKeys(tl, new Set([here.id])));
  else editTimeline((tl) => setKey(tl, track, t, currentValue(track)));
}

/** Keys the camera where it is now, at the playhead. */
export function keyCamera() {
  const { doc, editTimeline } = useStore.getState();
  const t = usePlayhead.getState().time;
  editTimeline((tl) => setKey(tl, 'camera', t, cameraValue(doc.camera, num(doc.view, 'fov', 32))));
  toast(`Camera keyed at ${timecode(t, doc.timeline.fps)}`);
}

export function addMove(id: MoveId) {
  const move = MOVES.find((m) => m.id === id)!;
  const { doc, editTimeline } = useStore.getState();
  const now =
    move.track === 'camera' ? cameraValue(doc.camera, num(doc.view, 'fov', 32)) : [num(doc[TRACK[move.track].param!.section], TRACK[move.track].param!.key, 0)];
  const replacing = (doc.timeline.tracks[move.track]?.length ?? 0) > 0;
  editTimeline((tl) => applyMove(tl, id, now));
  usePlayhead.getState().seek(0);
  toast(`${move.label} added${replacing ? `, replacing the ${TRACK[move.track].label.toLowerCase()} keys` : ''}. ⌘Z undoes it.`);
}

export function togglePlay() {
  const ph = usePlayhead.getState();
  const tl = useStore.getState().doc.timeline;
  if (!ph.playing && ph.time >= tl.duration - 0.5 / tl.fps) ph.seek(0);
  ph.setPlaying(!ph.playing);
}

export function seek(t: number) {
  const tl = useStore.getState().doc.timeline;
  usePlayhead.getState().seek(Math.min(tl.duration, Math.max(0, snap(t, tl.fps))));
}

export function stepFrames(n: number) {
  const tl = useStore.getState().doc.timeline;
  const ph = usePlayhead.getState();
  ph.setPlaying(false);
  seek(ph.time + n / tl.fps);
}

export function jumpToKey(dir: -1 | 1, track?: TrackId) {
  const tl = useStore.getState().doc.timeline;
  const ph = usePlayhead.getState();
  const t = neighborKeyTime(tl, ph.time, dir, track);
  if (t === null) return;
  ph.setPlaying(false);
  seek(t);
}

export function selectedKeys(): string[] {
  const tl = useStore.getState().doc.timeline;
  return usePlayhead.getState().selected.filter((id) => findKey(tl, id));
}

export function deleteSelected() {
  const ids = selectedKeys();
  if (!ids.length) return false;
  useStore.getState().editTimeline((tl) => removeKeys(tl, new Set(ids)));
  usePlayhead.getState().select([]);
  return true;
}

export function selectAll() {
  const tl = useStore.getState().doc.timeline;
  usePlayhead.getState().select(TRACKS.flatMap((d) => (tl.tracks[d.id] ?? []).map((k) => k.id)));
}

let clipboard: { track: TrackId; key: Key }[] = [];

export function copySelected() {
  const tl = useStore.getState().doc.timeline;
  const found = selectedKeys()
    .map((id) => findKey(tl, id))
    .filter((f): f is { track: TrackId; key: Key } => !!f);
  if (!found.length) return false;
  clipboard = found;
  toast(`Copied ${found.length} ${found.length === 1 ? 'key' : 'keys'}. Move the playhead and paste.`);
  return true;
}

export function pasteAtPlayhead() {
  if (!clipboard.length) return false;
  const t = usePlayhead.getState().time;
  let ids: string[] = [];
  useStore.getState().editTimeline((tl) => {
    const out = pasteKeys(tl, clipboard, t);
    ids = out.ids;
    return out.timeline;
  });
  usePlayhead.getState().select(ids);
  return true;
}
