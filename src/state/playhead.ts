// Where the timeline's playhead is and what the timeline panel shows. This is
// editor state, not part of the scene: it is never saved or undone.
import { create } from 'zustand';

type Playhead = {
  /** The timeline panel is open and drives the scene. */
  open: boolean;
  playing: boolean;
  /** Seconds. */
  time: number;
  /** Dragging on the ruler or a key: the scene follows without writing the document until you let go. */
  scrubbing: boolean;
  /** Selected keys, by id. */
  selected: string[];
  setOpen: (open: boolean) => void;
  setPlaying: (playing: boolean) => void;
  seek: (time: number) => void;
  setScrubbing: (scrubbing: boolean) => void;
  select: (ids: string[]) => void;
};

export const usePlayhead = create<Playhead>((set) => ({
  open: false,
  playing: false,
  time: 0,
  scrubbing: false,
  selected: [],
  setOpen: (open) => set(open ? { open } : { open, playing: false, scrubbing: false }),
  setPlaying: (playing) => set({ playing }),
  seek: (time) => set({ time: Math.max(0, time) }),
  setScrubbing: (scrubbing) => set({ scrubbing }),
  select: (selected) => set({ selected }),
}));
