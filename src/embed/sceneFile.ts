// scene.json: everything the web embed's player needs to rebuild a scene
// exactly. The document carries every setting (and the logo); imported files
// live outside it in the app, so they travel alongside: an SVG as text, a 3D
// model as three.js JSON, a backdrop image as a data URL.
import { Group, Mesh, MeshStandardMaterial, ObjectLoader, type Material, type Object3D } from 'three';
import type { Doc } from '../state/doc';
import { str } from '../state/params';
import type { ImportedAssets, ModelMesh, ModelSource, SvgSource } from '../state/assets';

export type SceneFile = {
  /** 'seedbed-scene' in files made before the rename to Formscape; still read. */
  format: 'formscape-scene' | 'seedbed-scene';
  version: 1;
  doc: Doc;
  /** The editor's canvas width in pixels when exported: pixel-sized effects (grain, blur) scale against it. */
  frame?: { width: number };
  assets: {
    svg?: { name: string; text: string };
    model?: { name: string; triangles: number; object: unknown };
    background?: { name: string; image: string };
  };
};

export function writeSceneFile(
  doc: Doc,
  assets: Pick<ImportedAssets, 'source' | 'backgroundImage' | 'backgroundName'>,
  frameWidth?: number,
): SceneFile {
  const out: SceneFile = { format: 'formscape-scene', version: 1, doc, ...(frameWidth ? { frame: { width: Math.round(frameWidth) } } : {}), assets: {} };
  if (doc.generator === 'imported') {
    const src = assets.source;
    if (src.kind === 'svg') out.assets.svg = { name: src.name, text: src.text };
    else {
      const group = new Group();
      for (const m of src.meshes) {
        const mesh = new Mesh(m.geometry, m.material ?? new MeshStandardMaterial());
        mesh.name = m.name;
        mesh.userData = { color: m.color ?? null, ownMaterial: !!m.material };
        group.add(mesh);
      }
      out.assets.model = { name: src.name, triangles: src.triangles, object: group.toJSON() };
    }
  }
  const img = assets.backgroundImage;
  if (str(doc.background, 'type', 'solid') === 'image' && img) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    c.getContext('2d')?.drawImage(img, 0, 0);
    out.assets.background = { name: assets.backgroundName ?? 'Backdrop', image: c.toDataURL('image/jpeg', 0.92) };
  }
  return out;
}

export type LoadedScene = {
  doc: Doc;
  frameWidth: number | null;
  source: SvgSource | ModelSource | null;
  backgroundImage: HTMLImageElement | null;
  backgroundName: string | null;
};

export async function readSceneFile(file: SceneFile): Promise<LoadedScene> {
  if (!file || (file.format !== 'formscape-scene' && file.format !== 'seedbed-scene') || !file.doc) throw new Error('This is not a Formscape scene file.');
  let source: SvgSource | ModelSource | null = null;
  if (file.assets?.svg) source = { kind: 'svg', name: file.assets.svg.name, text: file.assets.svg.text };
  if (file.assets?.model) {
    const root = new ObjectLoader().parse(file.assets.model.object as Parameters<ObjectLoader['parse']>[0]);
    const meshes: ModelMesh[] = [];
    root.traverse((o: Object3D) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      meshes.push({
        geometry: m.geometry,
        material: m.userData.ownMaterial ? (m.material as Material) : undefined,
        color: m.userData.color ?? undefined,
        name: m.name,
      });
    });
    source = { kind: 'model', name: file.assets.model.name, meshes, triangles: file.assets.model.triangles };
  }
  let backgroundImage: HTMLImageElement | null = null;
  if (file.assets?.background) {
    backgroundImage = new Image();
    backgroundImage.src = file.assets.background.image;
    await backgroundImage.decode();
  }
  return { doc: file.doc, frameWidth: file.frame?.width ?? null, source, backgroundImage, backgroundName: file.assets?.background?.name ?? null };
}
