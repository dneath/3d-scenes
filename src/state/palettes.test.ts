import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('My palettes', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('saves, deletes and restores palettes, and persists them', async () => {
    const { usePalettes } = await import('./palettes');
    const a = usePalettes.getState().save('  Sunset  ', ['#FF8800', '#2200aa']);
    const b = usePalettes.getState().save('', ['#112233']);
    expect(a.name).toBe('Sunset');
    expect(a.colors).toEqual(['#ff8800', '#2200aa']);
    expect(b.name).toBe('Palette 2');
    expect(usePalettes.getState().palettes.map((p) => p.name)).toEqual(['Palette 2', 'Sunset']);

    const gone = usePalettes.getState().remove(a.id)!;
    expect(gone.index).toBe(1);
    expect(usePalettes.getState().palettes.map((p) => p.name)).toEqual(['Palette 2']);
    usePalettes.getState().restore(gone.palette, gone.index);

    vi.resetModules();
    const fresh = (await import('./palettes')).usePalettes.getState();
    expect(fresh.palettes.map((p) => p.name)).toEqual(['Palette 2', 'Sunset']);
  });

  it('finds a saved palette by its exact colors, in order', async () => {
    const { usePalettes, findPalette } = await import('./palettes');
    usePalettes.getState().save('Pair', ['#000000', '#ffffff']);
    const all = usePalettes.getState().palettes;
    expect(findPalette(all, ['#000000', '#FFFFFF'])?.name).toBe('Pair');
    expect(findPalette(all, ['#ffffff', '#000000'])).toBeUndefined();
  });

  it('drops malformed entries and colors from storage', async () => {
    localStorage.setItem(
      'seedform.palettes.v1',
      JSON.stringify([{ id: 'a', name: 'Good', colors: ['#123456', 'red', 42, '#abcdef'] }, { id: 'b', colors: ['nope'] }, 'junk', { name: 'no id', colors: ['#000000'] }]),
    );
    const { usePalettes } = await import('./palettes');
    expect(usePalettes.getState().palettes).toEqual([{ id: 'a', name: 'Good', colors: ['#123456', '#abcdef'] }]);
  });
});
