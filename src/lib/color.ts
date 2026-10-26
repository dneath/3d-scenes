// Color helpers. Gradients interpolate in OKLab so palettes blend the way
// pigment-minded eyes expect (no muddy grey midpoint between complements).
import { Color } from 'three';
import type { Rng } from './rng';
import { clamp } from './rng';

export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  let h = hex.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  const to = (v: number) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const linearToSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

export function rgbToOklab([r, g, b]: RGB): RGB {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function oklabToRgb([L, a, b]: RGB): RGB {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  return [
    clamp(linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), 0, 1),
    clamp(linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), 0, 1),
    clamp(linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s), 0, 1),
  ];
}

/** Sample a palette as a continuous gradient, t in 0..1. Returns sRGB. */
export function samplePalette(colors: string[], t: number): RGB {
  if (colors.length === 0) return [1, 1, 1];
  if (colors.length === 1) return hexToRgb(colors[0]);
  const x = clamp(t, 0, 1) * (colors.length - 1);
  const i = Math.min(colors.length - 2, Math.floor(x));
  const f = x - i;
  const a = rgbToOklab(hexToRgb(colors[i]));
  const b = rgbToOklab(hexToRgb(colors[i + 1]));
  return oklabToRgb([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
}

export type GradientStop = { color: string; pos: number };

export function sampleStops(stops: GradientStop[], t: number): RGB {
  const sorted = [...stops].sort((a, b) => a.pos - b.pos);
  if (sorted.length === 0) return [0, 0, 0];
  if (t <= sorted[0].pos) return hexToRgb(sorted[0].color);
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (t <= b.pos) {
      const f = (t - a.pos) / Math.max(1e-6, b.pos - a.pos);
      const la = rgbToOklab(hexToRgb(a.color));
      const lb = rgbToOklab(hexToRgb(b.color));
      return oklabToRgb([la[0] + (lb[0] - la[0]) * f, la[1] + (lb[1] - la[1]) * f, la[2] + (lb[2] - la[2]) * f]);
    }
  }
  return hexToRgb(sorted[sorted.length - 1].color);
}

/** sRGB hex → three Color in linear working space. */
export function toThreeColor(hex: string, target = new Color()): Color {
  return target.set(hex);
}

export function rgbToThree(rgb: RGB, target = new Color()): Color {
  return target.setRGB(rgb[0], rgb[1], rgb[2], 'srgb');
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(srgbToLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function averageHex(colors: string[]): string {
  if (!colors.length) return '#808080';
  const labs = colors.map((c) => rgbToOklab(hexToRgb(c)));
  const avg = labs.reduce((acc, l) => [acc[0] + l[0], acc[1] + l[1], acc[2] + l[2]], [0, 0, 0] as RGB);
  return rgbToHex(oklabToRgb([avg[0] / labs.length, avg[1] / labs.length, avg[2] / labs.length]));
}

export function mixHex(a: string, b: string, t: number): string {
  return rgbToHex(samplePalette([a, b], t));
}

function hslToRgb(h: number, s: number, l: number): RGB {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}

/** Harmonious palette from color-theory schemes, used by Shuffle. */
export function generatePalette(rng: Rng, count = 5): string[] {
  const scheme = rng.pick(['analogous', 'complement', 'triad', 'mono', 'split'] as const);
  const h0 = rng.range(0, 360);
  const hues: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    switch (scheme) {
      case 'analogous':
        hues.push(h0 + (t - 0.5) * rng.range(50, 110));
        break;
      case 'complement':
        hues.push(i % 2 === 0 ? h0 + rng.range(-12, 12) : h0 + 180 + rng.range(-12, 12));
        break;
      case 'triad':
        hues.push(h0 + (i % 3) * 120 + rng.range(-10, 10));
        break;
      case 'mono':
        hues.push(h0 + rng.range(-8, 8));
        break;
      case 'split':
        hues.push(i % 3 === 0 ? h0 : h0 + (i % 3 === 1 ? 150 : 210));
        break;
    }
  }
  return hues.map((h, i) => {
    const t = i / Math.max(1, count - 1);
    const s = scheme === 'mono' ? rng.range(0.35, 0.8) : rng.range(0.45, 0.9);
    const l = clamp(0.25 + t * 0.5 + rng.range(-0.08, 0.08), 0.12, 0.88);
    return rgbToHex(hslToRgb(((h % 360) + 360) % 360, s, l));
  });
}
