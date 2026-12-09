// The timeline: keyframes for the camera and for a few of the scene's own
// settings (how the model is turned, scaled and lifted, where the key light
// and the studio rig sit), laid out over a length in seconds. It lives in the
// document, so it is undone, autosaved, saved with a look and carried by the
// web embed. Everything here is plain math on arrays, so it is cheap enough to
// sample every frame and easy to test.
//
// Each key holds a value and how the move leaves it (its ease). The camera is
// sampled around its target rather than in a straight line, so a move from
// one side of the model to the other arcs around it instead of cutting
// through it, and a push-in keeps the same pace all the way.
import type { CameraPose } from './doc';

export type Ease = 'ease' | 'in' | 'out' | 'linear' | 'glide' | 'hold';

export const EASES: { value: Ease; label: string; hint: string }[] = [
  { value: 'ease', label: 'Ease', hint: 'Starts and stops gently.' },
  { value: 'in', label: 'Ease in', hint: 'Starts gently and arrives at full speed.' },
  { value: 'out', label: 'Ease out', hint: 'Leaves at full speed and settles gently.' },
  { value: 'linear', label: 'Linear', hint: 'Constant speed. Use it for spins that loop.' },
  { value: 'glide', label: 'Glide', hint: 'Keeps moving through the next key instead of stopping on it.' },
  { value: 'hold', label: 'Hold', hint: 'Stays put, then jumps to the next key.' },
];

export type TrackId = 'camera' | 'turn' | 'tilt' | 'roll' | 'scale' | 'lift' | 'keyLight' | 'rigTurn';

export type TrackDef = {
  id: TrackId;
  label: string;
  group: 'Camera' | 'Model' | 'Light';
  /** The document setting a scalar track animates. The camera track has none: it keys the whole view. */
  param?: { section: 'composition' | 'lighting'; key: string; min: number; max: number; angle?: boolean };
  unit: string;
  digits: number;
  hint: string;
};

export const TRACKS: TrackDef[] = [
  { id: 'camera', label: 'Camera', group: 'Camera', unit: '', digits: 0, hint: 'Where the camera stands, what it looks at, and its lens.' },
  { id: 'turn', label: 'Turn', group: 'Model', param: { section: 'composition', key: 'rotY', min: -180, max: 180, angle: true }, unit: '°', digits: 0, hint: 'Turns the model around its vertical axis.' },
  { id: 'tilt', label: 'Tilt', group: 'Model', param: { section: 'composition', key: 'rotX', min: -180, max: 180, angle: true }, unit: '°', digits: 0, hint: 'Tips the model toward or away from the camera.' },
  { id: 'roll', label: 'Roll', group: 'Model', param: { section: 'composition', key: 'rotZ', min: -180, max: 180, angle: true }, unit: '°', digits: 0, hint: 'Rolls the model like a steering wheel.' },
  { id: 'scale', label: 'Scale', group: 'Model', param: { section: 'composition', key: 'scale', min: 0.3, max: 2.5 }, unit: '×', digits: 2, hint: 'Grows or shrinks the model.' },
  { id: 'lift', label: 'Lift', group: 'Model', param: { section: 'composition', key: 'lift', min: -3, max: 3 }, unit: '', digits: 2, hint: 'Raises or lowers the model.' },
  { id: 'keyLight', label: 'Key around', group: 'Light', param: { section: 'lighting', key: 'keyAzimuth', min: -180, max: 180, angle: true }, unit: '°', digits: 0, hint: 'Walks the key light around the model, so highlights and shadows travel.' },
  { id: 'rigTurn', label: 'Rig turn', group: 'Light', param: { section: 'lighting', key: 'envRotation', min: -180, max: 180, angle: true }, unit: '°', digits: 0, hint: 'Turns the studio rig, so reflections slide across glossy surfaces.' },
];

export const TRACK: Record<TrackId, TrackDef> = Object.fromEntries(TRACKS.map((t) => [t.id, t])) as Record<TrackId, TrackDef>;

/** The track a document setting belongs to, if it can be animated. */
export function trackFor(section: string, key: string): TrackDef | null {
  return TRACKS.find((t) => t.param?.section === section && t.param.key === key) ?? null;
}

export type Key = { id: string; t: number; v: number[]; ease: Ease };

export type Timeline = {
  /** Seconds. */
  duration: number;
  /** The frame grid keys snap to, and the video's frame rate. */
  fps: number;
  /** Playback starts over at the end instead of stopping. */
  loop: boolean;
  tracks: Partial<Record<TrackId, Key[]>>;
};

export const FPS_CHOICES = [24, 30, 60];
export const MIN_DURATION = 1;
export const MAX_DURATION = 120;

export const defaultTimeline = (): Timeline => ({ duration: 8, fps: 30, loop: true, tracks: {} });

let idCount = 0;
const idSalt = Math.random().toString(36).slice(2, 6);
export const newKeyId = () => `k${idSalt}${(idCount++).toString(36)}`;

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export const snap = (t: number, fps: number) => Math.round(t * fps) / fps;

/** "00:02:15": minutes, seconds and the frame within the second. */
export function timecode(t: number, fps: number): string {
  const frames = Math.max(0, Math.round(t * fps));
  const f = frames % fps;
  const s = Math.floor(frames / fps) % 60;
  const m = Math.floor(frames / fps / 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(m)}:${two(s)}:${two(f)}`;
}

/** Spoken form of a time, for screen readers and tooltips. */
export function secondsLabel(t: number): string {
  return `${(Math.round(t * 100) / 100).toFixed(2)} s`;
}

// ── Easing ──────────────────────────────────────────────────────────

const BEZIER: Partial<Record<Ease, [number, number, number, number]>> = {
  ease: [0.33, 0, 0.67, 1],
  in: [0.42, 0, 1, 1],
  out: [0, 0, 0.58, 1],
};

/** A CSS-style cubic Bézier timing curve: progress at time u. */
function bezier(x1: number, y1: number, x2: number, y2: number, u: number): number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const x = (s: number) => ((ax * s + bx) * s + cx) * s;
  const dx = (s: number) => (3 * ax * s + 2 * bx) * s + cx;
  let s = u;
  for (let i = 0; i < 8; i++) {
    const err = x(s) - u;
    const d = dx(s);
    if (Math.abs(err) < 1e-6) break;
    if (Math.abs(d) < 1e-6) break;
    s -= err / d;
  }
  if (Math.abs(x(s) - u) > 1e-4) {
    // Newton wandered (flat ends): bisect instead.
    let lo = 0;
    let hi = 1;
    s = u;
    for (let i = 0; i < 30; i++) {
      if (x(s) < u) lo = s;
      else hi = s;
      s = (lo + hi) / 2;
    }
  }
  return ((ay * s + by) * s + cy) * s;
}

export function easeAt(ease: Ease, u: number): number {
  const x = clamp(u, 0, 1);
  if (ease === 'hold') return 0;
  if (ease === 'linear' || ease === 'glide') return x;
  const b = BEZIER[ease];
  return b ? bezier(b[0], b[1], b[2], b[3], x) : x;
}

// ── Camera values ───────────────────────────────────────────────────

/** A camera key's value: position (3), target (3), lens (field of view in degrees) and, for isometric, the visible height (0 when perspective). */
export const CAMERA_SIZE = 8;

export function cameraValue(pose: CameraPose, fov: number): number[] {
  return [...pose.position, ...pose.target, fov, pose.height ?? 0];
}

export function cameraPoseOf(v: number[]): { pose: CameraPose; fov: number } {
  const pose: CameraPose = { position: [v[0], v[1], v[2]], target: [v[3], v[4], v[5]] };
  if (v[7] > 0) pose.height = v[7];
  return { pose, fov: v[6] };
}

/** Camera value → what gets interpolated: target, log distance, angle around, angle from the top, lens, log height. */
function cameraParams(v: number[]): number[] {
  const ox = v[0] - v[3];
  const oy = v[1] - v[4];
  const oz = v[2] - v[5];
  const r = Math.max(1e-4, Math.hypot(ox, oy, oz));
  const around = Math.atan2(ox, oz);
  const fromTop = Math.acos(clamp(oy / r, -1, 1));
  return [v[3], v[4], v[5], Math.log(r), around, fromTop, v[6], v[7] > 0 ? Math.log(v[7]) : -Infinity];
}

function cameraFromParams(p: number[]): number[] {
  const r = Math.exp(p[3]);
  const pol = clamp(p[5], 1e-4, Math.PI - 1e-4);
  const ox = r * Math.sin(pol) * Math.sin(p[4]);
  const oy = r * Math.cos(pol);
  const oz = r * Math.sin(pol) * Math.cos(p[4]);
  return [p[0] + ox, p[1] + oy, p[2] + oz, p[0], p[1], p[2], p[6], Number.isFinite(p[7]) ? Math.exp(p[7]) : 0];
}

/** The keys' values in the space they are interpolated in. Angles around the target take the short way from key to key. */
function keyParams(track: TrackId, keys: Key[]): number[][] {
  if (track !== 'camera') return keys.map((k) => k.v);
  const out = keys.map((k) => cameraParams(k.v));
  for (let i = 1; i < out.length; i++) {
    let a = out[i][4];
    const prev = out[i - 1][4];
    while (a - prev > Math.PI) a -= Math.PI * 2;
    while (a - prev < -Math.PI) a += Math.PI * 2;
    out[i][4] = a;
  }
  // A perspective key has no height (−∞ here); next to an isometric key the height switches halfway (see sampleKeys).
  return out;
}

// ── Sampling ────────────────────────────────────────────────────────

/** Velocity at key i for Glide (Catmull-Rom through the neighbors; at the first and last keys the move starts and ends at rest). */
function tangent(keys: Key[], p: number[][], i: number, c: number): number {
  if (i <= 0 || i >= keys.length - 1) return 0;
  const dt = keys[i + 1].t - keys[i - 1].t;
  return dt > 1e-9 ? (p[i + 1][c] - p[i - 1][c]) / dt : 0;
}

/** The track's value at time t, or null when it has no keys. Before the first key and after the last, the nearest key holds. */
export function sampleKeys(track: TrackId, keys: Key[] | undefined, t: number): number[] | null {
  if (!keys || !keys.length) return null;
  if (keys.length === 1 || t <= keys[0].t) return keys[0].v.slice();
  const last = keys[keys.length - 1];
  if (t >= last.t) return last.v.slice();
  let i = 0;
  // Keys are few; a linear walk is faster than bisecting for them.
  while (i < keys.length - 2 && keys[i + 1].t <= t) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const span = b.t - a.t;
  const u = span > 1e-9 ? (t - a.t) / span : 1;
  const p = keyParams(track, keys);
  const n = p[i].length;
  const out = new Array<number>(n);
  if (a.ease === 'hold') {
    for (let c = 0; c < n; c++) out[c] = p[i][c];
  } else if (a.ease === 'glide') {
    const u2 = u * u;
    const u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1;
    const h10 = u3 - 2 * u2 + u;
    const h01 = -2 * u3 + 3 * u2;
    const h11 = u3 - u2;
    for (let c = 0; c < n; c++) {
      const p0 = p[i][c];
      const p1 = p[i + 1][c];
      if (!Number.isFinite(p0) || !Number.isFinite(p1)) {
        out[c] = u < 0.5 ? p0 : p1;
        continue;
      }
      out[c] = h00 * p0 + h10 * span * tangent(keys, p, i, c) + h01 * p1 + h11 * span * tangent(keys, p, i + 1, c);
    }
  } else {
    const e = easeAt(a.ease, u);
    for (let c = 0; c < n; c++) {
      const p0 = p[i][c];
      const p1 = p[i + 1][c];
      out[c] = Number.isFinite(p0) && Number.isFinite(p1) ? p0 + (p1 - p0) * e : e < 0.5 ? p0 : p1;
    }
  }
  return track === 'camera' ? cameraFromParams(out) : out;
}

export function sampleTrack(tl: Timeline, track: TrackId, t: number): number[] | null {
  return sampleKeys(track, tl.tracks[track], t);
}

export function hasKeys(tl: Timeline | null | undefined, track?: TrackId): boolean {
  if (!tl) return false;
  if (track) return (tl.tracks[track]?.length ?? 0) > 0;
  return TRACKS.some((d) => (tl.tracks[d.id]?.length ?? 0) > 0);
}

export function keyedTracks(tl: Timeline): TrackId[] {
  return TRACKS.filter((d) => (tl.tracks[d.id]?.length ?? 0) > 0).map((d) => d.id);
}

export function keyCount(tl: Timeline): number {
  return TRACKS.reduce((n, d) => n + (tl.tracks[d.id]?.length ?? 0), 0);
}

export function lastKeyTime(tl: Timeline): number {
  let last = 0;
  for (const d of TRACKS) for (const k of tl.tracks[d.id] ?? []) last = Math.max(last, k.t);
  return last;
}

/** The key on this track within half a frame of t. */
export function keyAt(tl: Timeline, track: TrackId, t: number): Key | null {
  const half = 0.5 / tl.fps;
  return tl.tracks[track]?.find((k) => Math.abs(k.t - t) < half) ?? null;
}

/** The nearest key time before (dir −1) or after (dir 1) t, on one track or any. */
export function neighborKeyTime(tl: Timeline, t: number, dir: -1 | 1, track?: TrackId): number | null {
  const half = 0.5 / tl.fps;
  let best: number | null = null;
  for (const d of TRACKS) {
    if (track && d.id !== track) continue;
    for (const k of tl.tracks[d.id] ?? []) {
      if (dir > 0 ? k.t > t + half && (best === null || k.t < best) : k.t < t - half && (best === null || k.t > best)) best = k.t;
    }
  }
  return best;
}

export function findKey(tl: Timeline, id: string): { track: TrackId; key: Key } | null {
  for (const d of TRACKS) {
    const key = tl.tracks[d.id]?.find((k) => k.id === id);
    if (key) return { track: d.id, key };
  }
  return null;
}

// ── Editing (each returns a new timeline) ───────────────────────────

const sorted = (keys: Key[]) => [...keys].sort((a, b) => a.t - b.t);

function withTrack(tl: Timeline, track: TrackId, keys: Key[]): Timeline {
  const tracks = { ...tl.tracks };
  if (keys.length) tracks[track] = sorted(keys);
  else delete tracks[track];
  return { ...tl, tracks };
}

/** Sets the track's value at t (snapped to a frame): updates the key already there, or adds one. */
export function setKey(tl: Timeline, track: TrackId, t: number, v: number[], ease?: Ease): Timeline {
  const at = clamp(snap(t, tl.fps), 0, tl.duration);
  const keys = tl.tracks[track] ?? [];
  const here = keyAt(tl, track, at);
  if (here) return withTrack(tl, track, keys.map((k) => (k === here ? { ...k, v: v.slice(), ...(ease ? { ease } : {}) } : k)));
  // A new key between two others takes the ease of the one before it, so a run of Glide or Linear keys stays one.
  const before = [...keys].reverse().find((k) => k.t < at);
  return withTrack(tl, track, [...keys, { id: newKeyId(), t: at, v: v.slice(), ease: ease ?? before?.ease ?? 'ease' }]);
}

export function removeKeys(tl: Timeline, ids: ReadonlySet<string>): Timeline {
  let out = tl;
  for (const d of TRACKS) {
    const keys = tl.tracks[d.id];
    if (keys?.some((k) => ids.has(k.id))) out = withTrack(out, d.id, keys.filter((k) => !ids.has(k.id)));
  }
  return out;
}

export function clearTrack(tl: Timeline, track: TrackId): Timeline {
  return withTrack(tl, track, []);
}

export function setEase(tl: Timeline, ids: ReadonlySet<string>, ease: Ease): Timeline {
  let out = tl;
  for (const d of TRACKS) {
    const keys = tl.tracks[d.id];
    if (keys?.some((k) => ids.has(k.id))) out = withTrack(out, d.id, keys.map((k) => (ids.has(k.id) ? { ...k, ease } : k)));
  }
  return out;
}

/**
 * Moves keys by dt seconds, snapped to frames and kept inside the timeline. A moved key that lands on the frame of a key
 * that stayed replaces it, as in a video editor. Pass the timeline as it was when the drag began, so a drag is exact
 * however many steps it takes.
 */
export function moveKeys(tl: Timeline, ids: ReadonlySet<string>, dt: number): Timeline {
  if (!ids.size) return tl;
  // Keep the whole selection inside the timeline, so keys don't bunch up at an end.
  let lo = Infinity;
  let hi = -Infinity;
  for (const d of TRACKS) for (const k of tl.tracks[d.id] ?? []) if (ids.has(k.id)) ((lo = Math.min(lo, k.t)), (hi = Math.max(hi, k.t)));
  if (!Number.isFinite(lo)) return tl;
  const shift = snap(clamp(dt, -lo, tl.duration - hi), tl.fps);
  let out = tl;
  for (const d of TRACKS) {
    const keys = tl.tracks[d.id];
    if (!keys?.some((k) => ids.has(k.id))) continue;
    const moved = keys.filter((k) => ids.has(k.id)).map((k) => ({ ...k, t: clamp(snap(k.t + shift, tl.fps), 0, tl.duration) }));
    const half = 0.5 / tl.fps;
    const stayed = keys.filter((k) => !ids.has(k.id) && !moved.some((m) => Math.abs(m.t - k.t) < half));
    out = withTrack(out, d.id, [...stayed, ...moved]);
  }
  return out;
}

/** Copies keys to start at time t (the earliest one lands on t), keeping their spacing. Returns the new timeline and the copies' ids. */
export function pasteKeys(tl: Timeline, clip: { track: TrackId; key: Key }[], t: number): { timeline: Timeline; ids: string[] } {
  if (!clip.length) return { timeline: tl, ids: [] };
  const first = Math.min(...clip.map((c) => c.key.t));
  let out = tl;
  const ids: string[] = [];
  for (const c of clip) {
    const at = c.key.t - first + t;
    if (at > tl.duration + 1e-9) continue;
    out = setKey(out, c.track, at, c.key.v, c.key.ease);
    const k = keyAt(out, c.track, clamp(snap(at, out.fps), 0, out.duration));
    if (k) ids.push(k.id);
  }
  return { timeline: out, ids };
}

/** A new length, never shorter than the last key (so no key is lost off the end). */
export function setDuration(tl: Timeline, seconds: number): Timeline {
  const d = clamp(Math.max(seconds, lastKeyTime(tl)), MIN_DURATION, MAX_DURATION);
  return d === tl.duration ? tl : { ...tl, duration: Math.round(d * 1000) / 1000 };
}

/** A new frame rate; keys move onto the new frame grid. */
export function setFps(tl: Timeline, fps: number): Timeline {
  if (!FPS_CHOICES.includes(fps) || fps === tl.fps) return tl;
  const tracks: Timeline['tracks'] = {};
  for (const d of TRACKS) {
    const keys = tl.tracks[d.id];
    if (!keys?.length) continue;
    const seen = new Set<number>();
    tracks[d.id] = keys
      .map((k) => ({ ...k, t: clamp(snap(k.t, fps), 0, tl.duration) }))
      .filter((k) => {
        const f = Math.round(k.t * fps);
        if (seen.has(f)) return false;
        seen.add(f);
        return true;
      });
  }
  return { ...tl, fps, tracks };
}

// ── Moves: a starting animation from where things are now ──────────

export type MoveId = 'push-in' | 'pull-out' | 'orbit' | 'orbit-full' | 'crane' | 'turn-full' | 'sway' | 'rise' | 'light-sweep';

export const MOVES: { id: MoveId; label: string; hint: string; track: TrackId; loops?: boolean }[] = [
  { id: 'push-in', label: 'Push in', hint: 'The camera eases closer over the whole timeline.', track: 'camera' },
  { id: 'pull-out', label: 'Pull out', hint: 'The camera eases back to reveal more.', track: 'camera' },
  { id: 'orbit', label: 'Orbit 45°', hint: 'The camera arcs a quarter of the way around the model.', track: 'camera' },
  { id: 'orbit-full', label: 'Orbit 360°', hint: 'One full circle at a steady pace. Loops without a seam.', track: 'camera', loops: true },
  { id: 'crane', label: 'Crane up', hint: 'The camera rises and looks down on the model.', track: 'camera' },
  { id: 'turn-full', label: 'Spin model 360°', hint: 'The model turns once at a steady pace. Loops without a seam.', track: 'turn', loops: true },
  { id: 'sway', label: 'Sway model', hint: 'The model rocks a little each way and back. Loops without a seam.', track: 'turn', loops: true },
  { id: 'rise', label: 'Rise into place', hint: 'The model rises into its spot and settles.', track: 'lift' },
  { id: 'light-sweep', label: 'Light sweep', hint: 'The key light walks across the model, so highlights travel over it.', track: 'keyLight' },
];

/** Replaces the move's track with keys that start from the current value (`now`: the camera value or the setting). */
export function applyMove(tl: Timeline, move: MoveId, now: number[]): Timeline {
  const d = tl.duration;
  const key = (t: number, v: number[], ease: Ease): Key => ({ id: newKeyId(), t: snap(t, tl.fps), v, ease });
  const orbitBy = (deg: number) => {
    const p = cameraParams(now);
    p[4] += (deg * Math.PI) / 180;
    return cameraFromParams(p);
  };
  switch (move) {
    case 'push-in':
    case 'pull-out': {
      const f = move === 'push-in' ? 0.72 : 1.38;
      const p = cameraParams(now);
      // Isometric framing is a visible height; perspective is a distance.
      if (now[7] > 0) p[7] += Math.log(f);
      else p[3] += Math.log(f);
      return withTrack(tl, 'camera', [key(0, now.slice(), 'ease'), key(d, cameraFromParams(p), 'ease')]);
    }
    case 'orbit':
      return withTrack(tl, 'camera', [key(0, now.slice(), 'ease'), key(d, orbitBy(45), 'ease')]);
    case 'orbit-full':
      return withTrack(
        tl,
        'camera',
        [0, 1, 2, 3, 4].map((i) => key((d * i) / 4, i === 0 ? now.slice() : orbitBy(90 * i), 'linear')),
      );
    case 'crane': {
      const p = cameraParams(now);
      p[5] = Math.max(0.12, p[5] - (20 * Math.PI) / 180);
      return withTrack(tl, 'camera', [key(0, now.slice(), 'ease'), key(d, cameraFromParams(p), 'ease')]);
    }
    case 'turn-full':
      return withTrack(tl, 'turn', [key(0, [now[0]], 'linear'), key(d, [now[0] + 360], 'linear')]);
    case 'sway':
      return withTrack(tl, 'turn', [key(0, [now[0] - 12], 'ease'), key(d / 2, [now[0] + 12], 'ease'), key(d, [now[0] - 12], 'ease')]);
    case 'rise':
      return withTrack(tl, 'lift', [key(0, [now[0] - 1.2], 'out'), key(d * 0.6, [now[0]], 'ease')]);
    case 'light-sweep':
      return withTrack(tl, 'keyLight', [key(0, [now[0] - 70], 'ease'), key(d, [now[0] + 70], 'ease')]);
  }
}

// ── Values in the document ─────────────────────────────────────────

/** Wraps an angle in degrees into −180…180, the range the panel's sliders show. */
export function wrapDegrees(a: number): number {
  return ((((a + 180) % 360) + 360) % 360) - 180;
}

/** A scalar track's value as the panel's slider can show it: angles wrapped, others clamped to the slider's range. */
export function settleValue(def: TrackDef, v: number): number {
  const p = def.param;
  if (!p) return v;
  const x = p.angle ? wrapDegrees(v) : v;
  return Math.round(clamp(x, p.min, p.max) * 1e4) / 1e4;
}

/** Reads a timeline from a file or older autosave, keeping only well-formed keys. */
export function sanitizeTimeline(raw: unknown, base: Timeline = defaultTimeline()): Timeline {
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<Timeline>;
  const fps = typeof r.fps === 'number' && FPS_CHOICES.includes(r.fps) ? r.fps : base.fps;
  const duration = typeof r.duration === 'number' && Number.isFinite(r.duration) ? clamp(r.duration, MIN_DURATION, MAX_DURATION) : base.duration;
  const loop = typeof r.loop === 'boolean' ? r.loop : base.loop;
  const tracks: Timeline['tracks'] = {};
  const easeOk = new Set(EASES.map((e) => e.value));
  if (r.tracks && typeof r.tracks === 'object') {
    for (const d of TRACKS) {
      const list = (r.tracks as Record<string, unknown>)[d.id];
      if (!Array.isArray(list)) continue;
      const size = d.id === 'camera' ? CAMERA_SIZE : 1;
      const seen = new Set<string>();
      const keys: Key[] = [];
      for (const k of list.slice(0, 500)) {
        if (!k || typeof k !== 'object') continue;
        const { t, v, ease, id } = k as Partial<Key>;
        if (typeof t !== 'number' || !Number.isFinite(t) || !Array.isArray(v) || v.length !== size || !v.every((x) => typeof x === 'number' && Number.isFinite(x))) continue;
        const key: Key = {
          id: typeof id === 'string' && id.length <= 40 && !seen.has(id) ? id : newKeyId(),
          t: clamp(snap(t, fps), 0, duration),
          v: v.slice(),
          ease: typeof ease === 'string' && easeOk.has(ease as Ease) ? (ease as Ease) : 'ease',
        };
        seen.add(key.id);
        if (!keys.some((o) => Math.abs(o.t - key.t) < 0.5 / fps)) keys.push(key);
      }
      if (keys.length) tracks[d.id] = sorted(keys);
    }
  }
  return { duration, fps, loop, tracks };
}
