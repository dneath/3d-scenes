// The editor's timeline clock. While the timeline panel is open it owns time:
// it advances the playhead during playback, puts the scene at the playhead
// whenever the time, the keys or the motion change, and once the playhead
// rests it settles those values into the document. Closing the panel leaves
// the scene on the last frame shown and hands motion back to its own clock.
import { useLayoutEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useStore } from '../state/store';
import { usePlayhead } from '../state/playhead';
import { releaseTimeline, settleTimeline, showTimeline } from './timelineDrive';

/** How long the playhead rests before its values are written into the document. */
const SETTLE_MS = 220;

export function TimelineClock() {
  const open = usePlayhead((s) => s.open);
  const invalidate = useThree((s) => s.invalidate);

  useLayoutEffect(() => {
    if (!open) return;
    const put = () => {
      showTimeline(useStore.getState().doc, usePlayhead.getState().time);
      invalidate();
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settleSoon = () => {
      clearTimeout(timer);
      const ph = usePlayhead.getState();
      if (ph.playing || ph.scrubbing) return;
      timer = setTimeout(() => settleTimeline(usePlayhead.getState().time), SETTLE_MS);
    };
    put();
    settleSoon();
    const offPlayhead = usePlayhead.subscribe((s, p) => {
      if (s.time !== p.time) put();
      if (s.time !== p.time || s.playing !== p.playing || s.scrubbing !== p.scrubbing) settleSoon();
    });
    const offDoc = useStore.subscribe((s, p) => {
      if (s.doc.timeline !== p.doc.timeline || s.doc.motion !== p.doc.motion) {
        put();
        settleSoon();
      }
    });
    return () => {
      clearTimeout(timer);
      offPlayhead();
      offDoc();
      settleTimeline(usePlayhead.getState().time);
      releaseTimeline();
      invalidate();
    };
  }, [open, invalidate]);

  // Playback: real time, paced by the render loop. At the end it starts over or stops, as the timeline says.
  useFrame((_, delta) => {
    const ph = usePlayhead.getState();
    if (!ph.open || !ph.playing || ph.scrubbing) return;
    const tl = useStore.getState().doc.timeline;
    let t = ph.time + Math.min(delta, 0.1);
    if (t >= tl.duration) {
      if (tl.loop) t %= tl.duration;
      else {
        usePlayhead.setState({ time: tl.duration, playing: false });
        return;
      }
    }
    ph.seek(t);
  }, -2);

  return null;
}
