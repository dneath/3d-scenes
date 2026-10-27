// Still images: renders the current frame through the full lens chain at any
// size. Kept apart from the 3D exporters so the PNG buttons don't pull the
// exporter code into the first load.
import { Vector2 } from 'three';
import { bridge, hideHelpers, isPerspective } from './bridge';

export async function renderImage(width: number, height: number, opts: { transparent?: boolean } = {}): Promise<Blob> {
  const { gl, composer, camera, scene } = bridge;
  if (!gl || !composer || !camera || !scene) throw new Error('The renderer is still starting. Try again in a moment.');
  const max = gl.capabilities.maxTextureSize;
  if (width > max || height > max) throw new Error(`This GPU can render up to ${max}px per side. Pick a smaller size.`);

  const prevSize = gl.getSize(new Vector2());
  const prevRatio = gl.getPixelRatio();
  const persp = isPerspective(camera) ? camera : null;
  const prevAspect = persp?.aspect ?? 1;
  const prevBackground = scene.background;
  const prevClear = gl.getClearAlpha();
  const prevTransmission = gl.transmissionResolutionScale;
  const showHelpers = hideHelpers();

  try {
    gl.setPixelRatio(1);
    gl.transmissionResolutionScale = 1;
    composer.setSize(width, height, false);
    // Orthographic frusta are in preview pixels and the export keeps the same aspect, so only perspective needs updating.
    if (persp) {
      persp.aspect = width / height;
      persp.updateProjectionMatrix();
    }
    bridge.setExportScale(width / Math.max(1, prevSize.x * prevRatio));
    if (opts.transparent) {
      scene.background = null;
      gl.setClearAlpha(0);
    }
    composer.render(0);
    const blob = await new Promise<Blob | null>((resolve) => gl.domElement.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('The image could not be encoded.');
    return blob;
  } finally {
    showHelpers();
    scene.background = prevBackground;
    gl.setClearAlpha(prevClear);
    gl.transmissionResolutionScale = prevTransmission;
    bridge.setExportScale(1);
    gl.setPixelRatio(prevRatio);
    composer.setSize(prevSize.x, prevSize.y, false);
    if (persp) {
      persp.aspect = prevAspect;
      persp.updateProjectionMatrix();
    }
    bridge.invalidate();
  }
}
