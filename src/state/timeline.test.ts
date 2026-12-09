import { describe, expect, it } from 'vitest';
import {
  applyMove,
  cameraValue,
  defaultTimeline,
  easeAt,
  keyAt,
  moveKeys,
  neighborKeyTime,
  pasteKeys,
  removeKeys,
  sampleTrack,
  sanitizeTimeline,
  setDuration,
  setEase,
  setFps,
  setKey,
  settleValue,
  TRACK,
  timecode,
  wrapDegrees,
  type Timeline,
} from './timeline';
import { defaultDoc, mergeDoc } from './doc';

const close = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);

function turnKeys(...pairs: [number, number][]): Timeline {
  let tl = defaultTimeline();
  for (const [t, v] of pairs) tl = setKey(tl, 'turn', t, [v], 'linear');
  return tl;
}

describe('easing', () => {
  it('every ease starts at 0 and ends at 1, except Hold', () => {
    for (const e of ['ease', 'in', 'out', 'linear', 'glide'] as const) {
      close(easeAt(e, 0), 0, 1e-4);
      close(easeAt(e, 1), 1, 1e-4);
    }
    expect(easeAt('hold', 0.99)).toBe(0);
  });

  it('ease in starts slow and ease out ends slow', () => {
    expect(easeAt('in', 0.25)).toBeLessThan(0.25);
    expect(easeAt('out', 0.25)).toBeGreaterThan(0.25);
    close(easeAt('ease', 0.5), 0.5, 1e-3);
  });

  it('is monotonic', () => {
    for (const e of ['ease', 'in', 'out'] as const) {
      let last = -1;
      for (let u = 0; u <= 1.0001; u += 0.01) {
        const v = easeAt(e, u);
        expect(v).toBeGreaterThanOrEqual(last - 1e-9);
        last = v;
      }
    }
  });
});

describe('sampling', () => {
  it('holds the nearest key outside the keyed range and interpolates inside it', () => {
    const tl = turnKeys([1, 0], [3, 90]);
    expect(sampleTrack(tl, 'turn', 0)).toEqual([0]);
    expect(sampleTrack(tl, 'turn', 5)).toEqual([90]);
    close(sampleTrack(tl, 'turn', 2)![0], 45);
    expect(sampleTrack(tl, 'tilt', 2)).toBeNull();
  });

  it('keeps full turns (0 → 360 is a spin, not a standstill)', () => {
    const tl = turnKeys([0, 0], [8, 360]);
    close(sampleTrack(tl, 'turn', 4)![0], 180);
  });

  it('hold jumps at the next key', () => {
    let tl = turnKeys([0, 0], [2, 10]);
    tl = setEase(tl, new Set(tl.tracks.turn!.map((k) => k.id)), 'hold');
    expect(sampleTrack(tl, 'turn', 1.99)).toEqual([0]);
    expect(sampleTrack(tl, 'turn', 2)).toEqual([10]);
  });

  it('glide passes through the middle key without stopping on it', () => {
    let tl = turnKeys([0, 0], [2, 10], [4, 20]);
    tl = setEase(tl, new Set(tl.tracks.turn!.map((k) => k.id)), 'glide');
    const before = sampleTrack(tl, 'turn', 1.95)![0];
    const after = sampleTrack(tl, 'turn', 2.05)![0];
    // Speed through the middle key ≈ the average speed (5 per second), not zero.
    close((after - before) / 0.1, 5, 0.6);
    close(sampleTrack(tl, 'turn', 2)![0], 10);
  });

  it('arcs the camera around its target instead of cutting through', () => {
    let tl = defaultTimeline();
    tl = setKey(tl, 'camera', 0, cameraValue({ position: [0, 0, 10], target: [0, 0, 0] }, 32), 'linear');
    tl = setKey(tl, 'camera', 2, cameraValue({ position: [10, 0, 0], target: [0, 0, 0] }, 32), 'linear');
    const mid = sampleTrack(tl, 'camera', 1)!;
    close(Math.hypot(mid[0], mid[1], mid[2]), 10, 1e-4);
    close(mid[0], mid[2], 1e-4);
    // The short way round: −170° to 170° passes behind (through 180°), not the front.
    tl = setKey(defaultTimeline(), 'camera', 0, cameraValue({ position: [-Math.sin(0.17), 0, -Math.cos(0.17)], target: [0, 0, 0] }, 32), 'linear');
    tl = setKey(tl, 'camera', 2, cameraValue({ position: [Math.sin(0.17), 0, -Math.cos(0.17)], target: [0, 0, 0] }, 32), 'linear');
    expect(sampleTrack(tl, 'camera', 1)![2]).toBeLessThan(-0.99);
  });

  it('pushes in at a steady pace and interpolates the lens', () => {
    let tl = defaultTimeline();
    tl = setKey(tl, 'camera', 0, cameraValue({ position: [0, 0, 16], target: [0, 0, 0] }, 30), 'linear');
    tl = setKey(tl, 'camera', 2, cameraValue({ position: [0, 0, 4], target: [0, 0, 0] }, 50), 'linear');
    const mid = sampleTrack(tl, 'camera', 1)!;
    // Halfway in time is halfway in ratio (16 → 8 → 4), so the frame grows at an even rate.
    close(mid[2], 8, 1e-4);
    close(mid[6], 40, 1e-6);
  });
});

describe('editing', () => {
  it('setKey snaps to frames and updates a key already on that frame', () => {
    let tl = defaultTimeline();
    tl = setKey(tl, 'turn', 1.004, [5]);
    expect(tl.tracks.turn![0].t).toBeCloseTo(1, 6);
    const id = tl.tracks.turn![0].id;
    tl = setKey(tl, 'turn', 1.01, [9]);
    expect(tl.tracks.turn).toHaveLength(1);
    expect(tl.tracks.turn![0]).toMatchObject({ id, v: [9] });
    expect(keyAt(tl, 'turn', 1)?.id).toBe(id);
  });

  it('a new key between two keys takes the ease of the one before it', () => {
    let tl = turnKeys([0, 0], [4, 10]);
    tl = setKey(tl, 'turn', 2, [3]);
    expect(tl.tracks.turn!.map((k) => k.ease)).toEqual(['linear', 'linear', 'linear']);
  });

  it('moveKeys keeps the selection inside the timeline and replaces keys it lands on', () => {
    const tl = turnKeys([0, 0], [2, 10], [4, 20]);
    const [a, b, c] = tl.tracks.turn!;
    const moved = moveKeys(tl, new Set([c.id]), 100);
    expect(moved.tracks.turn!.at(-1)!.t).toBe(tl.duration);
    const landed = moveKeys(tl, new Set([a.id]), 2);
    expect(landed.tracks.turn!.map((k) => k.id)).toEqual([a.id, c.id]);
    expect(landed.tracks.turn!.some((k) => k.id === b.id)).toBe(false);
  });

  it('removes keys and drops empty tracks', () => {
    const tl = turnKeys([0, 0], [2, 10]);
    const gone = removeKeys(tl, new Set(tl.tracks.turn!.map((k) => k.id)));
    expect(gone.tracks.turn).toBeUndefined();
  });

  it('never shortens the timeline past its last key', () => {
    const tl = turnKeys([0, 0], [6, 10]);
    expect(setDuration(tl, 2).duration).toBe(6);
    expect(setDuration(tl, 12).duration).toBe(12);
  });

  it('moves keys onto the new frame grid when the frame rate changes', () => {
    const tl = setFps(turnKeys([0, 0], [1 + 1 / 30, 10]), 24);
    expect(tl.fps).toBe(24);
    for (const k of tl.tracks.turn!) close(k.t * 24, Math.round(k.t * 24), 1e-9);
  });

  it('pastes copies at the playhead keeping their spacing', () => {
    const tl = turnKeys([1, 0], [2, 10]);
    const { timeline, ids } = pasteKeys(tl, tl.tracks.turn!.map((key) => ({ track: 'turn' as const, key })), 5);
    expect(ids).toHaveLength(2);
    expect(timeline.tracks.turn!.map((k) => k.t)).toEqual([1, 2, 5, 6]);
  });

  it('finds the neighboring keys', () => {
    const tl = turnKeys([1, 0], [3, 10]);
    expect(neighborKeyTime(tl, 2, 1)).toBe(3);
    expect(neighborKeyTime(tl, 2, -1)).toBe(1);
    expect(neighborKeyTime(tl, 3, 1)).toBeNull();
  });
});

describe('moves', () => {
  const cam = cameraValue({ position: [0, 2, 12], target: [0, 0, 0] }, 32);

  it('a full orbit comes back to where it started, so it loops', () => {
    const tl = applyMove(defaultTimeline(), 'orbit-full', cam);
    const start = sampleTrack(tl, 'camera', 0)!;
    const end = sampleTrack(tl, 'camera', tl.duration)!;
    start.forEach((v, i) => close(v, end[i], 1e-6));
    // Halfway, it is behind the model.
    expect(sampleTrack(tl, 'camera', tl.duration / 2)![2]).toBeLessThan(-11);
  });

  it('push in ends closer and pull out ends further', () => {
    const dist = (v: number[]) => Math.hypot(v[0] - v[3], v[1] - v[4], v[2] - v[5]);
    const inTl = applyMove(defaultTimeline(), 'push-in', cam);
    const outTl = applyMove(defaultTimeline(), 'pull-out', cam);
    expect(dist(sampleTrack(inTl, 'camera', inTl.duration)!)).toBeLessThan(dist(cam));
    expect(dist(sampleTrack(outTl, 'camera', outTl.duration)!)).toBeGreaterThan(dist(cam));
  });

  it('spin turns once and sway comes back', () => {
    const spin = applyMove(defaultTimeline(), 'turn-full', [20]);
    expect(sampleTrack(spin, 'turn', spin.duration)).toEqual([380]);
    const sway = applyMove(defaultTimeline(), 'sway', [0]);
    expect(sampleTrack(sway, 'turn', 0)).toEqual(sampleTrack(sway, 'turn', sway.duration));
  });
});

describe('document', () => {
  it('settles values into what the sliders can show', () => {
    expect(wrapDegrees(380)).toBe(20);
    expect(wrapDegrees(-190)).toBe(170);
    expect(settleValue(TRACK.turn, 380)).toBe(20);
    expect(settleValue(TRACK.scale, 9)).toBe(2.5);
  });

  it('timecode counts frames', () => {
    expect(timecode(2.5, 30)).toBe('00:02:15');
    expect(timecode(61, 24)).toBe('01:01:00');
  });

  it('sanitizes timelines from files', () => {
    const tl = sanitizeTimeline({
      duration: 999,
      fps: 25,
      loop: 'yes',
      tracks: {
        turn: [{ t: 1, v: [10], ease: 'bouncy', id: 'a' }, { t: 1.001, v: [20] }, { t: 'x', v: [1] }, { t: 2, v: [Infinity] }],
        camera: [{ t: 0, v: [1, 2, 3] }],
        bogus: [{ t: 0, v: [1] }],
      },
    });
    expect(tl.duration).toBe(120);
    expect(tl.fps).toBe(30);
    expect(tl.loop).toBe(true);
    expect(tl.tracks.turn).toEqual([{ id: 'a', t: 1, v: [10], ease: 'ease' }]);
    expect(tl.tracks.camera).toBeUndefined();
    expect(Object.keys(tl.tracks)).toEqual(['turn']);
  });

  it('travels with the document and survives a merge', () => {
    const doc = defaultDoc();
    const keyed = { ...doc, timeline: turnKeys([0, 0], [8, 360]) };
    const round = mergeDoc(defaultDoc(), JSON.parse(JSON.stringify(keyed)));
    expect(round.timeline.tracks.turn?.map((k) => k.v[0])).toEqual([0, 360]);
    // A look without a timeline leaves the one you have alone.
    expect(mergeDoc(keyed, { seed: 3 }).timeline).toBe(keyed.timeline);
  });
});
