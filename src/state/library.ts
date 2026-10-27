// My looks: scenes you save inside the app, with a thumbnail. They live in
// this browser's storage (one library per browser and device); cloud sync is
// on the backlog. Each saved document is re-validated through mergeDoc when
// the library loads, so an older or hand-edited entry can't break the app.
import { create } from 'zustand';
import { defaultDoc, mergeDoc, type Doc } from './doc';

// The key keeps the app's first name so looks saved before the rename stay put.
const STORAGE_KEY = 'seedform.library.v1';

export type SavedLook = { id: string; name: string; savedAt: number; thumb: string | null; doc: Doc };

type Library = {
  looks: SavedLook[];
  /** Adds a look at the top of the list. Throws if the browser refuses to store it. */
  save: (name: string, doc: Doc, thumb: string | null) => SavedLook;
  replace: (id: string, doc: Doc, thumb: string | null) => void;
  rename: (id: string, name: string) => void;
  remove: (id: string) => SavedLook | undefined;
  restore: (look: SavedLook, index: number) => void;
};

function readLibrary(): SavedLook[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e): e is SavedLook => !!e && typeof e === 'object' && typeof (e as SavedLook).id === 'string' && typeof (e as SavedLook).doc === 'object')
      .map((e) => ({
        id: e.id,
        name: typeof e.name === 'string' && e.name.trim() ? e.name.slice(0, 80) : 'Untitled look',
        savedAt: Number.isFinite(e.savedAt) ? e.savedAt : Date.now(),
        thumb: typeof e.thumb === 'string' && e.thumb.startsWith('data:image/') ? e.thumb : null,
        doc: mergeDoc(defaultDoc(), e.doc),
      }));
  } catch {
    return [];
  }
}

/** Writes the library; throws a readable error when storage is full or blocked. */
function writeLibrary(looks: SavedLook[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(looks));
  } catch (err) {
    const quota = err instanceof DOMException && (err.name === 'QuotaExceededError' || err.code === 22);
    throw new Error(
      quota
        ? 'This browser’s storage is full. Delete a few saved looks, or use Export → Look → Save to keep it as a file.'
        : 'This browser won’t let Formscape store looks here (private browsing or blocked storage). Use Export → Look → Save instead.',
    );
  }
}

const newId = () => `look-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;

export const useLibrary = create<Library>((set, get) => ({
  looks: readLibrary(),
  save: (name, doc, thumb) => {
    const look: SavedLook = { id: newId(), name: name.trim().slice(0, 80) || 'Untitled look', savedAt: Date.now(), thumb, doc };
    const looks = [look, ...get().looks];
    writeLibrary(looks);
    set({ looks });
    return look;
  },
  replace: (id, doc, thumb) => {
    const looks = get().looks.map((l) => (l.id === id ? { ...l, doc, thumb: thumb ?? l.thumb, savedAt: Date.now() } : l));
    writeLibrary(looks);
    set({ looks });
  },
  rename: (id, name) => {
    const clean = name.trim().slice(0, 80);
    if (!clean) return;
    const looks = get().looks.map((l) => (l.id === id ? { ...l, name: clean } : l));
    writeLibrary(looks);
    set({ looks });
  },
  remove: (id) => {
    const gone = get().looks.find((l) => l.id === id);
    const looks = get().looks.filter((l) => l.id !== id);
    writeLibrary(looks);
    set({ looks });
    return gone;
  },
  restore: (look, index) => {
    const looks = [...get().looks];
    looks.splice(Math.min(index, looks.length), 0, look);
    writeLibrary(looks);
    set({ looks });
  },
}));
