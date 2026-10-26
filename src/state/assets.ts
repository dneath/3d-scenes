// Imported files live outside the undoable document: they can be large and
// binary, so they stay in memory for the session only.
import type { BufferGeometry, Material } from 'three';
import { create } from 'zustand';
import { SAMPLE_SVG } from '../generators/sample-svg';

export type SvgSource = { kind: 'svg'; name: string; text: string; sample?: boolean };
export type ModelMesh = { geometry: BufferGeometry; material?: Material; color?: string; name: string };
export type ModelSource = { kind: 'model'; name: string; meshes: ModelMesh[]; triangles: number };

export type ImportedAssets = {
  source: SvgSource | ModelSource;
  /** Bumped on every import so memoized geometry rebuilds. */
  version: number;
  backgroundImage: HTMLImageElement | null;
  backgroundName: string | null;
  error: string | null;
};

type AssetStore = ImportedAssets & {
  setSource: (source: SvgSource | ModelSource) => void;
  setBackgroundImage: (img: HTMLImageElement | null, name: string | null) => void;
  setError: (error: string | null) => void;
  resetSample: () => void;
};

export const useAssets = create<AssetStore>((set) => ({
  source: { kind: 'svg', name: 'Sample bloom', text: SAMPLE_SVG, sample: true },
  version: 0,
  backgroundImage: null,
  backgroundName: null,
  error: null,
  setSource: (source) => set((s) => ({ source, version: s.version + 1, error: null })),
  setBackgroundImage: (backgroundImage, backgroundName) => set({ backgroundImage, backgroundName }),
  setError: (error) => set({ error }),
  resetSample: () =>
    set((s) => ({ source: { kind: 'svg', name: 'Sample bloom', text: SAMPLE_SVG, sample: true }, version: s.version + 1, error: null })),
}));
