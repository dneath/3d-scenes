import { describe, expect, it } from 'vitest';
import { BoxGeometry, MeshStandardMaterial } from 'three';
import { defaultDoc } from '../state/doc';
import { lookDoc } from '../state/store';
import { readSceneFile, writeSceneFile, type SceneFile } from './sceneFile';

const noBackdrop = { backgroundImage: null, backgroundName: null };

describe('scene file', () => {
  it('carries the whole document through JSON unchanged', async () => {
    const doc = { ...lookDoc('agent-loop'), logo: { ...lookDoc('agent-loop').logo, enabled: true, place: 'free', x: 0.2 } };
    const file = writeSceneFile(doc, { source: { kind: 'svg', name: 'x', text: '<svg/>' }, ...noBackdrop }, 1280);
    const back = await readSceneFile(JSON.parse(JSON.stringify(file)) as SceneFile);
    expect(back.doc).toEqual(doc);
    expect(back.frameWidth).toBe(1280);
    // Only the "Your file" generator needs the imported file.
    expect(file.assets.svg).toBeUndefined();
    expect(back.source).toBeNull();
  });

  it('brings an imported SVG along', async () => {
    const doc = { ...defaultDoc(), generator: 'imported' as const };
    const file = writeSceneFile(doc, { source: { kind: 'svg', name: 'mark.svg', text: '<svg viewBox="0 0 10 10"><path d="M0 0h10v10z"/></svg>' }, ...noBackdrop });
    const back = await readSceneFile(JSON.parse(JSON.stringify(file)) as SceneFile);
    expect(back.source).toEqual({ kind: 'svg', name: 'mark.svg', text: '<svg viewBox="0 0 10 10"><path d="M0 0h10v10z"/></svg>' });
  });

  it('brings an imported model along, geometry, color and own materials included', async () => {
    const doc = { ...defaultDoc(), generator: 'imported' as const };
    const box = new BoxGeometry(1, 2, 3);
    const own = new MeshStandardMaterial({ color: '#ff0000' });
    const file = writeSceneFile(doc, {
      source: { kind: 'model', name: 'part.glb', triangles: 24, meshes: [{ geometry: box, color: '#00ff00', name: 'Body' }, { geometry: box, material: own, name: 'Cap' }] },
      ...noBackdrop,
    });
    const back = await readSceneFile(JSON.parse(JSON.stringify(file)) as SceneFile);
    expect(back.source?.kind).toBe('model');
    if (back.source?.kind !== 'model') return;
    expect(back.source.meshes.map((m) => m.name)).toEqual(['Body', 'Cap']);
    expect(back.source.meshes[0].color).toBe('#00ff00');
    expect(back.source.meshes[0].material).toBeUndefined();
    expect((back.source.meshes[1].material as MeshStandardMaterial).color.getHexString()).toBe('ff0000');
    expect(back.source.meshes[0].geometry.getAttribute('position').count).toBe(box.getAttribute('position').count);
  });

  it('refuses something that is not a scene file', async () => {
    await expect(readSceneFile({} as SceneFile)).rejects.toThrow();
  });
});
