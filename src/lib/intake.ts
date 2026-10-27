// One entry point for every file a person drops or picks: route by type.
import { useAssets } from '../state/assets';
import { useStore } from '../state/store';
import { extensionOf, MODEL_EXTENSIONS, readImageFile, readSvgFile } from './importers';
import { toast } from '../ui/toast';

const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif'];

export async function intakeFile(file: File): Promise<void> {
  const ext = extensionOf(file.name);
  const assets = useAssets.getState();
  const store = useStore.getState();
  try {
    if (ext === 'svg') {
      const src = await readSvgFile(file);
      assets.setSource(src);
      store.setGenerator('imported');
      toast(`Extruded ${file.name}`);
    } else if (MODEL_EXTENSIONS.includes(ext)) {
      toast(`Reading ${file.name}…`);
      const { readModelFile } = await import('./modelImport');
      const src = await readModelFile(file);
      assets.setSource(src);
      store.setGenerator('imported');
      toast(`Imported ${file.name} · ${src.meshes.length} mesh${src.meshes.length === 1 ? '' : 'es'}, ${src.triangles.toLocaleString()} triangles`);
    } else if (IMAGE_EXTENSIONS.includes(ext)) {
      const img = await readImageFile(file);
      assets.setBackgroundImage(img, file.name);
      store.setParam('background', 'type', 'image');
      toast(`Backdrop set to ${file.name}`);
    } else if (ext === 'json') {
      const data = JSON.parse(await file.text());
      store.loadDoc(data?.doc ?? data, 'Loaded');
      toast(`Loaded look from ${file.name}`);
    } else {
      throw new Error(`Formscape doesn't open .${ext} files. Drop an SVG, a GLB/OBJ/STL/PLY/FBX model, an image, or a saved look (.json).`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    assets.setError(message);
    toast(message, 'error');
  }
}
