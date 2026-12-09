// Single store for the document, undo history, shuffle locks and the
// contact sheet of recent explorations.
import { create } from 'zustand';
import type { GeneratorId } from '../generators';
import { randomSeed } from '../lib/rng';
import { defaultDoc, mergeDoc, type CameraPose, type DeepPartialDoc, type Doc, type SectionKey } from './doc';
import { LOOKS } from './looks';
import type { ParamValue } from './params';
import { FINISHES, FUZZ_STYLES } from './sections';
import { shuffleDoc, type LockKey } from './shuffle';
import { cameraValue, hasKeys, setKey, trackFor, type Timeline } from './timeline';
import { usePlayhead } from './playhead';

// The key keeps the app's first name so the last session survives the rename.
const STORAGE_KEY = 'seedform.doc.v1';
const HISTORY_LIMIT = 120;
const COALESCE_MS = 450;

export type SheetEntry = { id: number; doc: Doc; thumb: string | null; label: string };

type State = {
  doc: Doc;
  past: Doc[];
  future: Doc[];
  lastEditAt: number;
  locks: Record<LockKey, boolean>;
  sheet: SheetEntry[];
  /** Incremented whenever doc.camera should be pushed into the live camera. */
  cameraRequest: number;
  /** Set when a new exploration should be photographed for the contact sheet. */
  captureRequest: { id: number; label: string } | null;
  activeLook: string | null;
  uiHidden: boolean;
};

type Actions = {
  edit: (fn: (doc: Doc) => Doc, opts?: { history?: boolean }) => void;
  setParam: (section: SectionKey, key: string, value: ParamValue) => void;
  setShapeParam: (key: string, value: ParamValue) => void;
  /** Changes the timeline (keys, length, frame rate) as one undoable step. */
  editTimeline: (fn: (timeline: Timeline, doc: Doc) => Timeline, opts?: { history?: boolean }) => void;
  resetSection: (section: SectionKey | 'shape') => void;
  setGenerator: (id: GeneratorId) => void;
  setSeed: (seed: number) => void;
  stepSeed: (delta: number) => void;
  newSeed: () => void;
  shuffle: () => void;
  toggleLock: (key: LockKey) => void;
  applyLook: (id: string) => void;
  loadDoc: (doc: DeepPartialDoc, label: string) => void;
  setCamera: (pose: CameraPose, push?: boolean) => void;
  undo: () => void;
  redo: () => void;
  pin: () => void;
  addSheet: (thumb: string | null, label: string) => void;
  restoreSheet: (id: number) => void;
  /** Takes one frame off the contact sheet, returning it and where it was so it can be put back. */
  removeSheet: (id: number) => { entry: SheetEntry; index: number } | null;
  /** Empties the contact sheet, returning what was on it. */
  clearSheet: () => SheetEntry[];
  /** Puts frames back (an undone delete or clear). */
  putSheet: (entries: SheetEntry[], index: number) => void;
  clearCapture: () => void;
  setUiHidden: (hidden: boolean) => void;
};

function loadInitial(): Doc {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return mergeDoc(lookDoc(LOOKS[0].id), JSON.parse(raw));
  } catch {
    // Storage blocked or corrupt: fall through to the first look.
  }
  return lookDoc(LOOKS[0].id);
}

export function lookDoc(id: string): Doc {
  const look = LOOKS.find((l) => l.id === id) ?? LOOKS[0];
  return mergeDoc(defaultDoc(), look.doc);
}

let sheetId = 1;
let captureId = 1;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function persist(doc: Doc) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
    } catch {
      // Private mode or quota: autosave is a convenience only.
    }
  }, 500);
}

export const useStore = create<State & Actions>((set, get) => ({
  doc: loadInitial(),
  past: [],
  future: [],
  lastEditAt: 0,
  locks: { shape: false, palette: false, material: false, pattern: false, lighting: false, world: false, lens: false },
  sheet: [],
  cameraRequest: 1,
  captureRequest: { id: captureId++, label: 'Start' },
  activeLook: null,
  uiHidden: false,

  edit: (fn, opts = {}) => {
    const { doc, past, lastEditAt } = get();
    const next = fn(doc);
    if (next === doc) return;
    const now = performance.now();
    const pushHistory = opts.history !== false;
    const coalesce = now - lastEditAt < COALESCE_MS;
    set({
      doc: next,
      past: pushHistory && !coalesce ? [...past, doc].slice(-HISTORY_LIMIT) : past,
      future: pushHistory ? [] : get().future,
      lastEditAt: pushHistory ? now : lastEditAt,
    });
    persist(next);
  },

  setParam: (section, key, value) =>
    get().edit((d) => {
      // Once a setting has keys, changing it while the timeline is open sets a key at the playhead, as in a video editor.
      const track = typeof value === 'number' ? trackFor(section, key) : null;
      const ph = usePlayhead.getState();
      const keyed = track && ph.open && hasKeys(d.timeline, track.id);
      if (d[section][key] === value && !keyed) return d;
      let values = { ...d[section], [key]: value };
      if (section === 'material' && key === 'finish' && typeof value === 'string' && FINISHES[value])
        values = { ...values, ...FINISHES[value] };
      if (section === 'fuzz' && key === 'style' && typeof value === 'string' && FUZZ_STYLES[value])
        values = { ...values, ...FUZZ_STYLES[value] };
      const next = { ...d, [section]: values };
      if (keyed) return { ...next, timeline: setKey(d.timeline, track.id, ph.time, [value as number]) };
      // The lens is part of the camera's key.
      if (section === 'view' && key === 'fov' && typeof value === 'number' && ph.open && !d.camera.height && hasKeys(d.timeline, 'camera'))
        return { ...next, timeline: setKey(d.timeline, 'camera', ph.time, cameraValue(d.camera, value)) };
      return next;
    }),

  editTimeline: (fn, opts) =>
    get().edit((d) => {
      const timeline = fn(d.timeline, d);
      return timeline === d.timeline ? d : { ...d, timeline };
    }, opts),

  setShapeParam: (key, value) =>
    get().edit((d) => {
      const g = d.generator;
      if (d.shape[g][key] === value) return d;
      return { ...d, shape: { ...d.shape, [g]: { ...d.shape[g], [key]: value } } };
    }),

  resetSection: (section) =>
    get().edit((d) => {
      const fresh = defaultDoc();
      if (section === 'shape') return { ...d, shape: { ...d.shape, [d.generator]: fresh.shape[d.generator] } };
      return { ...d, [section]: fresh[section] };
    }),

  setGenerator: (id) => {
    get().edit((d) => (d.generator === id ? d : { ...d, generator: id }));
    set({ captureRequest: { id: captureId++, label: 'Shape' } });
  },

  setSeed: (seed) => {
    const s = Math.max(0, Math.min(999_999, Math.round(seed)));
    get().edit((d) => (d.seed === s ? d : { ...d, seed: s }));
    set({ captureRequest: { id: captureId++, label: 'Seed' } });
  },
  stepSeed: (delta) => get().setSeed((get().doc.seed + delta + 1_000_000) % 1_000_000),
  newSeed: () => get().setSeed(randomSeed()),

  shuffle: () => {
    get().edit((d) => shuffleDoc(d, get().locks));
    set({ captureRequest: { id: captureId++, label: 'Shuffle' }, activeLook: null });
  },

  toggleLock: (key) => set((s) => ({ locks: { ...s.locks, [key]: !s.locks[key] } })),

  applyLook: (id) => {
    // Your logo is yours, not the look's: it carries over to whichever look you start from, as does how the scene answers visitors.
    const { logo, logoFile, interact } = get().doc;
    const next = { ...lookDoc(id), logo, logoFile, interact };
    get().edit(() => next);
    set((s) => ({ cameraRequest: s.cameraRequest + 1, captureRequest: { id: captureId++, label: 'Look' }, activeLook: id }));
  },

  loadDoc: (patch, label) => {
    get().edit((d) => mergeDoc(d, patch));
    set((s) => ({ cameraRequest: s.cameraRequest + 1, captureRequest: { id: captureId++, label } }));
  },

  setCamera: (pose, push = false) => {
    get().edit((d) => ({ ...d, camera: pose }), { history: false });
    if (push) set((s) => ({ cameraRequest: s.cameraRequest + 1 }));
  },

  undo: () => {
    const { past, doc, future } = get();
    const prev = past[past.length - 1];
    if (!prev) return;
    const restored = { ...prev, camera: doc.camera };
    set({ doc: restored, past: past.slice(0, -1), future: [doc, ...future].slice(0, HISTORY_LIMIT), lastEditAt: 0 });
    persist(restored);
  },
  redo: () => {
    const { past, doc, future } = get();
    const next = future[0];
    if (!next) return;
    const restored = { ...next, camera: doc.camera };
    set({ doc: restored, past: [...past, doc].slice(-HISTORY_LIMIT), future: future.slice(1), lastEditAt: 0 });
    persist(restored);
  },

  pin: () => set({ captureRequest: { id: captureId++, label: 'Pinned' } }),

  addSheet: (thumb, label) => {
    const { doc, sheet } = get();
    const key = JSON.stringify({ ...doc, camera: null });
    if (label !== 'Pinned' && sheet.length && JSON.stringify({ ...sheet[0].doc, camera: null }) === key) {
      // Same scene: refresh the photo instead of adding a duplicate frame.
      set({ sheet: [{ ...sheet[0], thumb: thumb ?? sheet[0].thumb }, ...sheet.slice(1)] });
      return;
    }
    set({ sheet: [{ id: sheetId++, doc, thumb, label }, ...sheet].slice(0, 24) });
  },
  restoreSheet: (id) => {
    const entry = get().sheet.find((e) => e.id === id);
    if (!entry) return;
    get().edit(() => entry.doc);
    set((s) => ({ cameraRequest: s.cameraRequest + 1 }));
  },
  removeSheet: (id) => {
    const { sheet } = get();
    const index = sheet.findIndex((e) => e.id === id);
    if (index < 0) return null;
    set({ sheet: sheet.filter((e) => e.id !== id) });
    return { entry: sheet[index], index };
  },
  clearSheet: () => {
    const { sheet } = get();
    set({ sheet: [] });
    return sheet;
  },
  putSheet: (entries, index) =>
    set((s) => {
      const have = new Set(s.sheet.map((e) => e.id));
      const back = entries.filter((e) => !have.has(e.id));
      const sheet = [...s.sheet];
      sheet.splice(Math.min(index, sheet.length), 0, ...back);
      return { sheet: sheet.slice(0, 24) };
    }),
  clearCapture: () => set({ captureRequest: null }),
  setUiHidden: (uiHidden) => set({ uiHidden }),
}));

export const useDoc = <T>(selector: (d: Doc) => T) => useStore((s) => selector(s.doc));
