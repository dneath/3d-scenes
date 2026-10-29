import { describe, expect, it } from 'vitest';
import { defaultDoc, mergeDoc } from './doc';
import { shuffleDoc, type LockKey } from './shuffle';
import { LOOKS } from './looks';
import { createRng } from '../lib/rng';
import { samplePalette, sampleStops, rgbToHex } from '../lib/color';

const allLocked: Record<LockKey, boolean> = { shape: true, palette: true, material: true, pattern: true, lighting: true, world: true, lens: true };

describe('document', () => {
  it('mergeDoc ignores unknown keys and bad values', () => {
    const base = defaultDoc();
    const merged = mergeDoc(base, {
      seed: 42,
      generator: 'nope' as never,
      material: { roughness: 'high' as never, metalness: 0.5 },
      colors: [],
    });
    expect(merged.seed).toBe(42);
    expect(merged.generator).toBe(base.generator);
    expect(merged.material.roughness).toBe(base.material.roughness);
    expect(merged.material.metalness).toBe(0.5);
    expect(merged.colors).toEqual(base.colors);
  });

  it('every look merges into a complete document', () => {
    for (const look of LOOKS) {
      const doc = mergeDoc(defaultDoc(), look.doc);
      expect(doc.colors.length).toBeGreaterThan(0);
      expect(doc.shape[doc.generator]).toBeTruthy();
    }
  });
});

describe('shuffle', () => {
  it('leaves everything alone when every group is locked', () => {
    const doc = defaultDoc();
    expect(shuffleDoc(doc, allLocked)).toEqual(doc);
  });

  it('only changes the unlocked group', () => {
    const doc = defaultDoc();
    const next = shuffleDoc(doc, { ...allLocked, palette: false });
    expect(next.material).toEqual(doc.material);
    expect(next.seed).toBe(doc.seed);
    expect(next.colors.length).toBeGreaterThan(0);
  });
});

describe('randomness and color', () => {
  it('rng is deterministic per seed and salt', () => {
    const a = createRng(7, 'x');
    const b = createRng(7, 'x');
    const c = createRng(7, 'y');
    const sa = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(sa);
    expect([c(), c(), c()]).not.toEqual(sa);
  });

  it('palette sampling hits the end colors exactly', () => {
    expect(rgbToHex(samplePalette(['#ff0000', '#0000ff'], 0))).toBe('#ff0000');
    expect(rgbToHex(samplePalette(['#ff0000', '#0000ff'], 1))).toBe('#0000ff');
    expect(rgbToHex(sampleStops([{ color: '#000000', pos: 0.2 }, { color: '#ffffff', pos: 0.8 }], 0))).toBe('#000000');
  });
});

describe('contact sheet', () => {
  it('removes, clears and puts frames back where they were', async () => {
    const { useStore } = await import('./store');
    const entry = (id: number) => ({ id, doc: { ...defaultDoc(), seed: id }, thumb: null, label: `F${id}` });
    useStore.setState({ sheet: [entry(3), entry(2), entry(1)] });
    const gone = useStore.getState().removeSheet(2)!;
    expect(gone.index).toBe(1);
    expect(useStore.getState().sheet.map((e) => e.id)).toEqual([3, 1]);
    expect(useStore.getState().removeSheet(99)).toBeNull();
    useStore.getState().putSheet([gone.entry], gone.index);
    expect(useStore.getState().sheet.map((e) => e.id)).toEqual([3, 2, 1]);
    const all = useStore.getState().clearSheet();
    expect(useStore.getState().sheet).toEqual([]);
    useStore.getState().putSheet(all, 0);
    // Putting back twice never duplicates a frame.
    useStore.getState().putSheet(all, 0);
    expect(useStore.getState().sheet.map((e) => e.id)).toEqual([3, 2, 1]);
  });
});
