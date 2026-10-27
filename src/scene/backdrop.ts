// Paints the backdrop (solid, gradient, aurora, image) into a canvas that
// three draws behind the scene in screen space.
import { averageHex, mixHex, rgbToHex, sampleStops, type GradientStop } from '../lib/color';
import { createRng } from '../lib/rng';
import { num, str, type Values } from '../state/params';

export function backdropCanvasSize(aspect: number, long = 1600): [number, number] {
  return aspect >= 1 ? [long, Math.round(long / aspect)] : [Math.round(long * aspect), long];
}

export function paintBackdrop(
  canvas: HTMLCanvasElement,
  bg: Values,
  stops: GradientStop[],
  image: HTMLImageElement | null,
  seed: number,
) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  const type = str(bg, 'type', 'solid');
  ctx.save();
  ctx.clearRect(0, 0, W, H);

  if (type === 'solid') {
    ctx.fillStyle = str(bg, 'color', '#e9e4de');
    ctx.fillRect(0, 0, W, H);
  } else if (type === 'gradient') {
    paintGradient(ctx, W, H, bg, stops);
  } else if (type === 'aurora') {
    paintAurora(ctx, W, H, bg, stops, seed);
  } else if (type === 'image') {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, W, H);
    if (image) {
      const blur = num(bg, 'imageBlur', 0) * (W / 1600);
      const scale = Math.max(W / image.naturalWidth, H / image.naturalHeight);
      const w = image.naturalWidth * scale;
      const h = image.naturalHeight * scale;
      if (blur > 0) ctx.filter = `blur(${blur}px)`;
      // Overdraw by the blur radius so edges don't fade to transparent.
      ctx.drawImage(image, (W - w) / 2 - blur * 2, (H - h) / 2 - blur * 2, w + blur * 4, h + blur * 4);
      ctx.filter = 'none';
      const dim = num(bg, 'imageDim', 0);
      if (dim !== 0) {
        ctx.fillStyle = dim > 0 ? `rgba(255,255,255,${dim * 0.8})` : `rgba(0,0,0,${-dim * 0.85})`;
        ctx.fillRect(0, 0, W, H);
      }
    }
  }
  ctx.restore();
  if (type === 'gradient' || type === 'aurora') dither(ctx, W, H);
}

function paintGradient(ctx: CanvasRenderingContext2D, W: number, H: number, bg: Values, stops: GradientStop[]) {
  // Sample in OKLab ourselves; canvas gradients interpolate in sRGB and go muddy.
  const sorted = [...stops].sort((a, b) => a.pos - b.pos);
  const shape = str(bg, 'gradType', 'linear');
  if (shape === 'angular' || shape === 'diamond') {
    paintField(ctx, W, H, sorted, fieldFor(shape, W, H, bg));
    return;
  }
  const radial = shape === 'radial';
  let grad: CanvasGradient;
  if (radial) {
    const cy = num(bg, 'centerY', 0.45) * H;
    const r = Math.hypot(W, H) * 0.62;
    grad = ctx.createRadialGradient(W / 2, cy, 0, W / 2, cy, r);
  } else {
    // CSS convention: 0° points up, 90° points right, 180° points down.
    const a = (num(bg, 'angle', 180) * Math.PI) / 180;
    const dx = Math.sin(a);
    const dy = -Math.cos(a);
    const half = (Math.abs(W * dx) + Math.abs(H * dy)) / 2;
    grad = ctx.createLinearGradient(W / 2 - dx * half, H / 2 - dy * half, W / 2 + dx * half, H / 2 + dy * half);
  }
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    grad.addColorStop(t, rgbToHex(sampleStops(sorted, t)));
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
}

/** Gradient position (0–1) for each pixel of the shapes canvas gradients can't draw. */
function fieldFor(shape: string, W: number, H: number, bg: Values): (x: number, y: number) => number {
  const cx = W / 2;
  const cy = num(bg, 'centerY', 0.45) * H;
  if (shape === 'angular') {
    // Sweeps clockwise from the angle, CSS conic-gradient style (0° points up).
    const start = (num(bg, 'angle', 180) * Math.PI) / 180;
    return (x, y) => {
      const a = Math.atan2(x - cx, cy - y) - start;
      return (((a / (Math.PI * 2)) % 1) + 1) % 1;
    };
  }
  const rx = Math.max(cx, W - cx);
  const ry = Math.max(cy, H - cy);
  return (x, y) => Math.min(1, Math.abs(x - cx) / rx + Math.abs(y - cy) / ry);
}

function paintField(ctx: CanvasRenderingContext2D, W: number, H: number, stops: GradientStop[], field: (x: number, y: number) => number) {
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const [r, g, b] = sampleStops(stops, i / 255);
    lut[i * 3] = r * 255;
    lut[i * 3 + 1] = g * 255;
    lut[i * 3 + 2] = b * 255;
  }
  const img = ctx.createImageData(W, H);
  const d = img.data;
  for (let y = 0, p = 0; y < H; y++) {
    for (let x = 0; x < W; x++, p += 4) {
      const k = Math.round(field(x + 0.5, y + 0.5) * 255) * 3;
      d[p] = lut[k];
      d[p + 1] = lut[k + 1];
      d[p + 2] = lut[k + 2];
      d[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function paintAurora(ctx: CanvasRenderingContext2D, W: number, H: number, bg: Values, stops: GradientStop[], seed: number) {
  // The color fields are painted at an eighth of the size and scaled up: a blur
  // this wide costs over a second at full size on a CPU canvas, and the soft
  // result looks the same.
  const w = Math.max(24, Math.round(W / 8));
  const h = Math.max(24, Math.round(H / 8));
  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const sctx = small.getContext('2d');
  if (!sctx) return;
  const colors = stops.map((s) => s.color);
  const rng = createRng(seed, 'aurora');
  sctx.fillStyle = mixHex(averageHex(colors), '#ffffff', 0.25);
  sctx.fillRect(0, 0, w, h);
  const soft = num(bg, 'auroraSoftness', 0.6);
  const scale = num(bg, 'auroraScale', 0.7);
  const blobs = 7;
  sctx.filter = `blur(${Math.max(1, Math.round((0.04 + soft * 0.12) * Math.max(w, h)))}px)`;
  for (let i = 0; i < blobs; i++) {
    const c = colors[i % colors.length];
    const x = rng.range(-0.1, 1.1) * w;
    const y = rng.range(-0.1, 1.1) * h;
    const r = rng.range(0.25, 0.55) * Math.max(w, h) * scale;
    sctx.fillStyle = c;
    sctx.globalAlpha = rng.range(0.55, 0.95);
    sctx.beginPath();
    sctx.ellipse(x, y, r, r * rng.range(0.5, 1), rng.range(0, Math.PI), 0, Math.PI * 2);
    sctx.fill();
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, W, H);
}

/** One step of noise breaks the 8-bit banding that smooth gradients show on large displays. */
function dither(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  let s = 1234567;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const n = ((s >> 16) & 3) - 1.5;
    d[i] = Math.min(255, Math.max(0, d[i] + n));
    d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + n));
    d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

/** The color fog should fade toward so objects melt into the backdrop. */
export function backdropFogColor(bg: Values, stops: GradientStop[], image: HTMLImageElement | null, ambient: string): string {
  const type = str(bg, 'type', 'solid');
  if (type === 'solid') return str(bg, 'color', '#e9e4de');
  if (type === 'gradient') return rgbToHex(sampleStops(stops, str(bg, 'gradType') === 'radial' ? 0.35 : 0.6));
  if (type === 'aurora') return mixHex(averageHex(stops.map((s) => s.color)), '#ffffff', 0.2);
  if (type === 'image' && image) {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.drawImage(image, 0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      return rgbToHex([r / 255, g / 255, b / 255]);
    }
  }
  if (type === 'studio') return ambient;
  return '#808080';
}
