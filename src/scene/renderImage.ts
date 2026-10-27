// Still images: renders the current frame through the full lens chain at any
// size. Kept apart from the 3D exporters so the PNG buttons don't pull the
// exporter code into the first load.
import { Vector2, type WebGLRenderer } from 'three';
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
    const blob = opts.transparent
      ? await transparentPNG(gl, width, height)
      : await new Promise<Blob | null>((resolve) => gl.domElement.toBlob(resolve, 'image/png'));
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

/**
 * The frame as a PNG with transparency. The canvas holds color as the viewport shows it over any page,
 * where light such as glow and glass highlights adds to what's behind, with color but little alpha.
 * A PNG stores color and alpha separately, so those pixels get the alpha they need to keep their
 * brightness (letting the browser convert would clip them). Over a dark page the PNG then looks exactly
 * like the viewport; over a light one, glow covers a little more of it.
 */
function transparentPNG(gl: WebGLRenderer, width: number, height: number): Promise<Blob | null> {
  const ctx = gl.getContext();
  const px = new Uint8Array(width * height * 4);
  gl.setRenderTarget(null);
  ctx.readPixels(0, 0, width, height, ctx.RGBA, ctx.UNSIGNED_BYTE, px);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c2d = canvas.getContext('2d');
  if (!c2d) return Promise.resolve(null);
  const img = c2d.createImageData(width, height);
  const out = img.data;
  for (let y = 0; y < height; y++) {
    // readPixels rows run bottom-up; images run top-down.
    const src = (height - 1 - y) * width * 4;
    const dst = y * width * 4;
    for (let x = 0; x < width * 4; x += 4) {
      const r = px[src + x];
      const g = px[src + x + 1];
      const b = px[src + x + 2];
      const a = Math.max(px[src + x + 3], r, g, b);
      if (a === 0) continue;
      out[dst + x] = Math.round((r * 255) / a);
      out[dst + x + 1] = Math.round((g * 255) / a);
      out[dst + x + 2] = Math.round((b * 255) / a);
      out[dst + x + 3] = a;
    }
  }
  c2d.putImageData(img, 0, 0);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
