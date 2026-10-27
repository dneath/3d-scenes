// File intake: SVG artwork, 3D models and backdrop images. Everything is
// parsed locally; nothing leaves the browser.
// Model files are read by ./modelImport, loaded on first use.
import type { SvgSource } from '../state/assets';
import { parseSvg } from '../generators/imported';

export const MODEL_EXTENSIONS = ['glb', 'gltf', 'obj', 'stl', 'ply', 'fbx'];
export const ACCEPT_MODELS = MODEL_EXTENSIONS.map((e) => `.${e}`).join(',');
export const MAX_TRIANGLES = 1_500_000;

export function extensionOf(name: string) {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

export async function readSvgFile(file: File): Promise<SvgSource> {
  const text = await file.text();
  if (!/<svg[\s>]/i.test(text)) throw new Error(`${file.name} doesn't look like an SVG file.`);
  const parsed = parseSvg(text);
  if (parsed.strokeOnly)
    throw new Error(
      `${file.name} only has strokes. Convert strokes to filled shapes (Outline Stroke in Figma or Illustrator) and import again.`,
    );
  if (!parsed.layers.length) throw new Error(`${file.name} has no filled shapes to extrude.`);
  return { kind: 'svg', name: file.name, text };
}

export function readImageFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`${file.name} couldn't be opened as an image.`));
    img.src = url;
  });
}
