// My palettes: color sets you save from the Palette section and can put on
// any look. Like My looks they live in this browser's storage; each entry is
// checked when it loads, so a hand-edited or older entry can't break the app.
import { create } from 'zustand';

const STORAGE_KEY = 'seedform.palettes.v1';
const MAX_COLORS = 8;

export type SavedPalette = { id: string; name: string; colors: string[] };

type Palettes = {
  palettes: SavedPalette[];
  /** Adds a palette at the top of the list. Throws if the browser refuses to store it. */
  save: (name: string, colors: string[]) => SavedPalette;
  remove: (id: string) => { palette: SavedPalette; index: number } | null;
  restore: (palette: SavedPalette, index: number) => void;
};

const isHex = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
export const cleanColors = (colors: unknown[]) => colors.filter(isHex).map((c) => c.toLowerCase()).slice(0, MAX_COLORS);

/** The saved palette with exactly these colors in this order, if there is one. */
export function findPalette(palettes: SavedPalette[], colors: string[]) {
  const key = cleanColors(colors).join();
  return palettes.find((p) => p.colors.join() === key);
}

function readPalettes(): SavedPalette[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e): e is SavedPalette => !!e && typeof e === 'object' && typeof (e as SavedPalette).id === 'string' && Array.isArray((e as SavedPalette).colors))
      .map((e) => ({ id: e.id, name: typeof e.name === 'string' && e.name.trim() ? e.name.slice(0, 60) : 'Palette', colors: cleanColors(e.colors) }))
      .filter((e) => e.colors.length > 0);
  } catch {
    return [];
  }
}

function writePalettes(palettes: SavedPalette[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(palettes));
  } catch {
    throw new Error('This browser won’t let Formscape store palettes here (private browsing or blocked storage).');
  }
}

const newId = () => `pal-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;

export const usePalettes = create<Palettes>((set, get) => ({
  palettes: readPalettes(),
  save: (name, colors) => {
    const palette: SavedPalette = { id: newId(), name: name.trim().slice(0, 60) || `Palette ${get().palettes.length + 1}`, colors: cleanColors(colors) };
    const palettes = [palette, ...get().palettes];
    writePalettes(palettes);
    set({ palettes });
    return palette;
  },
  remove: (id) => {
    const index = get().palettes.findIndex((p) => p.id === id);
    if (index < 0) return null;
    const palette = get().palettes[index];
    const palettes = get().palettes.filter((p) => p.id !== id);
    writePalettes(palettes);
    set({ palettes });
    return { palette, index };
  },
  restore: (palette, index) => {
    const palettes = [...get().palettes];
    palettes.splice(Math.min(index, palettes.length), 0, palette);
    writePalettes(palettes);
    set({ palettes });
  },
}));
