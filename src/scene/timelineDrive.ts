// Plays the timeline into the scene. Parts of the scene that can be animated
// (the camera rig, the composition, the lights) register an applier; while the
// timeline drives, the playhead's time is pushed into them directly, never
// through the document, so playback costs no rebuilds. When the playhead rests
// the values it shows are written into the document ("settled"), so the
// panels, still images and 3D files all match the frame on screen.
//
// The motion loop follows the playhead too: scrub the timeline and the ripple,
// float and wind scrub with it, so a video of the timeline is exact.
import { applyMotion, driveMotion, loopPhase } from './motion';
import { useStore } from '../state/store';
import { bool, num } from '../state/params';
import type { Doc } from '../state/doc';
import { cameraPoseOf, sampleTrack, settleValue, TRACKS, type Timeline } from '../state/timeline';

type Applier = (timeline: Timeline | null, time: number) => void;
const appliers = new Set<Applier>();

/** What the scene is showing: a timeline at a time, or (inactive) the document as it is. */
export const drive = { active: false, timeline: null as Timeline | null, time: 0 };

/** Registers a part of the scene the timeline can move. With a null timeline it goes back to the document's values. */
export function registerTimeline(fn: Applier): () => void {
  appliers.add(fn);
  if (drive.active) fn(drive.timeline, drive.time);
  return () => {
    appliers.delete(fn);
  };
}

/** The motion loop's phase at a time on the timeline. */
export function loopPhaseAt(doc: Doc, time: number): number {
  return loopPhase(time, num(doc.motion, 'duration', 12));
}

/** Puts the scene at a time on the timeline: camera, model, lights and the motion loop. */
export function showTimeline(doc: Doc, time: number) {
  drive.active = true;
  drive.timeline = doc.timeline;
  drive.time = time;
  driveMotion(true);
  appliers.forEach((fn) => fn(doc.timeline, time));
  if (bool(doc.motion, 'enabled')) applyMotion(loopPhaseAt(doc, time));
}

/** Hands the scene back to the document and the free-running motion clock. */
export function releaseTimeline() {
  drive.active = false;
  drive.timeline = null;
  drive.time = 0;
  driveMotion(false);
  appliers.forEach((fn) => fn(null, 0));
}

const near = (a: readonly number[], b: readonly number[], eps = 1e-6) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < eps);

/** The document with the values the timeline shows at `time` written in (the same document when nothing changes). */
export function settledDoc(doc: Doc, time: number): Doc {
  const tl = doc.timeline;
  let next = doc;
  for (const def of TRACKS) {
    const p = def.param;
    if (!p) continue;
    const v = sampleTrack(tl, def.id, time);
    if (!v) continue;
    const value = settleValue(def, v[0]);
    if (next[p.section][p.key] === value) continue;
    next = { ...next, [p.section]: { ...next[p.section], [p.key]: value } };
  }
  const cam = sampleTrack(tl, 'camera', time);
  if (cam) {
    const { pose, fov } = cameraPoseOf(cam);
    const was = doc.camera;
    const same = near(pose.position, was.position) && near(pose.target, was.target) && Math.abs((pose.height ?? 0) - (was.height ?? 0)) < 1e-6;
    if (!same) next = { ...next, camera: pose };
    const rounded = Math.round(fov * 100) / 100;
    if (!pose.height && Number.isFinite(rounded) && num(next.view, 'fov', 32) !== rounded) next = { ...next, view: { ...next.view, fov: rounded } };
  }
  return next;
}

/** Writes what the playhead shows into the document, outside the undo history. */
export function settleTimeline(time: number) {
  useStore.getState().edit((d) => settledDoc(d, time), { history: false });
}
