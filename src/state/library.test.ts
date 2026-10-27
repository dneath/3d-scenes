import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultDoc } from './doc';

describe('My looks library', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('saves, renames, deletes and restores looks, and persists them', async () => {
    const { useLibrary } = await import('./library');
    const lib = useLibrary.getState();
    const a = lib.save('  First  ', { ...defaultDoc(), seed: 11 }, null);
    const b = useLibrary.getState().save('', { ...defaultDoc(), seed: 22 }, 'data:image/jpeg;base64,AAAA');
    expect(a.name).toBe('First');
    expect(b.name).toBe('Untitled look');
    expect(useLibrary.getState().looks.map((l) => l.doc.seed)).toEqual([22, 11]);

    useLibrary.getState().rename(a.id, 'Renamed');
    const gone = useLibrary.getState().remove(b.id)!;
    expect(useLibrary.getState().looks.map((l) => l.name)).toEqual(['Renamed']);
    useLibrary.getState().restore(gone, 0);

    vi.resetModules();
    const fresh = (await import('./library')).useLibrary.getState();
    expect(fresh.looks.map((l) => l.name)).toEqual(['Untitled look', 'Renamed']);
    expect(fresh.looks[0].thumb).toBe('data:image/jpeg;base64,AAAA');
  });

  it('drops malformed entries and repairs partial documents', async () => {
    localStorage.setItem(
      'seedform.library.v1',
      JSON.stringify([{ nope: true }, { id: 'x', name: 'Partial', savedAt: 1, thumb: 'javascript:alert(1)', doc: { seed: 5, generator: 'silk' } }]),
    );
    const { useLibrary } = await import('./library');
    const looks = useLibrary.getState().looks;
    expect(looks).toHaveLength(1);
    expect(looks[0].thumb).toBeNull();
    expect(looks[0].doc.seed).toBe(5);
    expect(looks[0].doc.generator).toBe('silk');
    expect(typeof looks[0].doc.material.roughness).toBe('number');
  });
});
