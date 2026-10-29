import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { readOutline, ringArea, type Poly } from './outline';
import { buildLogoGeometry, parseLogo } from './ingest';
import { parseSvg } from '../generators/imported';

const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`;
const area = (polys: Poly[]) => polys.reduce((a, p) => a + Math.abs(ringArea(p.outer)) - p.holes.reduce((h, r) => h + Math.abs(ringArea(r)), 0), 0);

describe('logo outlines', () => {
  it('cuts stacked colors so none overlap, keeping paint order', () => {
    // A red square, a white disc over it, and a red dot over the white.
    const o = readOutline(
      svg('<rect width="100" height="100" fill="#ff0000"/><circle cx="50" cy="50" r="30" fill="#ffffff"/><circle cx="50" cy="50" r="10" fill="#ff0000"/>'),
    )!;
    const red = o.layers.find((l) => l.color === '#ff0000')!;
    const white = o.layers.find((l) => l.color === '#ffffff')!;
    expect(o.layers).toHaveLength(2);
    expect(area(o.silhouette)).toBeCloseTo(1, 3);
    // The white shows as a ring: the red dot on top cuts it.
    expect(area(white.polys)).toBeCloseTo(Math.PI * (0.3 ** 2 - 0.1 ** 2), 2);
    expect(area(red.polys) + area(white.polys)).toBeCloseTo(1, 3);
  });

  it('fills each path by its own fill rule', () => {
    // Two nested squares drawn the same way round: nonzero fills the middle, even-odd leaves a hole.
    const d = 'M0 0H100V100H0Z M25 25H75V75H25Z';
    const nonzero = readOutline(svg(`<path d="${d}"/>`))!;
    const evenodd = readOutline(svg(`<path fill-rule="evenodd" d="${d}"/>`))!;
    expect(area(nonzero.silhouette)).toBeCloseTo(1, 3);
    expect(area(evenodd.silhouette)).toBeCloseTo(0.75, 3);
  });

  it('flattens curves only as much as they bend', () => {
    const o = readOutline(svg('<rect width="100" height="100"/><circle cx="50" cy="50" r="40" fill="#ffffff"/>'))!;
    // The square stays four points; the circle gets enough to stay within half a pixel at 1000 px.
    expect(o.silhouette[0].outer).toHaveLength(4);
    const disc = o.layers.find((l) => l.color === '#ffffff')!.polys[0].outer;
    expect(disc.length).toBeGreaterThan(40);
    expect(disc.length).toBeLessThan(200);
  });
});

/** Outlines that trip naive bevels: a closing point a hair off the start, needle tips, tapered crescents, hairlines, tiny rounded corners. */
const TRICKY: Record<string, string> = {
  hairpin: svg('<path d="M10 10L90 10L90 90L10 90L10.02 10.3Z"/>'),
  star: svg('<path d="M50 2L58 40L98 50L58 60L50 98L42 60L2 50L42 40Z"/>'),
  crescent: svg('<path fill-rule="evenodd" d="M50 5a45 45 0 1 1 0 90a45 45 0 1 1 0-90zM62 12a36 36 0 1 0 0 76a36 36 0 1 0 0-76z"/>'),
  hairline: svg('<rect width="100" height="40"/><rect y="60" width="100" height="0.6"/>'),
  roundedCorners: svg('<rect x="5" y="5" width="90" height="90" rx="1.5"/>'),
  stacked: svg('<circle cx="50" cy="50" r="48" fill="#3366cc"/><path fill="#ffffff" d="M30 30h40v10H55v35H45V40H30z"/><circle cx="50" cy="50" r="48" fill="none" stroke="#000"/>'),
};

function check(g: BufferGeometry, half: { x: number; y: number; z: number }) {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const tol = 1e-4;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    expect(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)).toBe(true);
    // Nothing pokes out of the mark's own box: the bevel only ever goes inward.
    expect(Math.abs(x)).toBeLessThanOrEqual(half.x + tol);
    expect(Math.abs(y)).toBeLessThanOrEqual(half.y + tol);
    expect(Math.abs(z)).toBeLessThanOrEqual(half.z + tol);
    const l = Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i));
    expect(l).toBeGreaterThan(0.99);
    expect(l).toBeLessThan(1.01);
  }
}

/** Area of side triangles that face against their own normals (a bevel folding through itself). */
function foldedArea(g: BufferGeometry) {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const idx = g.getIndex()!;
  let folded = 0;
  for (let t = 0; t < idx.count; t += 3) {
    const [a, b, c] = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
    const ux = pos.getX(b) - pos.getX(a);
    const uy = pos.getY(b) - pos.getY(a);
    const uz = pos.getZ(b) - pos.getZ(a);
    const vx = pos.getX(c) - pos.getX(a);
    const vy = pos.getY(c) - pos.getY(a);
    const vz = pos.getZ(c) - pos.getZ(a);
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    const nx = nor.getX(a) + nor.getX(b) + nor.getX(c);
    const ny = nor.getY(a) + nor.getY(b) + nor.getY(c);
    const nz = nor.getZ(a) + nor.getZ(b) + nor.getZ(c);
    if (cx * nx + cy * ny + cz * nz < 0) folded += Math.hypot(cx, cy, cz) / 2;
  }
  return folded;
}

describe('logo solid', () => {
  for (const [name, text] of Object.entries(TRICKY)) {
    it(`extrudes ${name} cleanly at every depth and bevel`, () => {
      const logo = parseLogo(text)!;
      expect(logo).not.toBeNull();
      const markArea = area(logo.silhouette);
      for (const [depth, bevel] of [
        [0.025, 0],
        [0.18, 0.35],
        [0.6, 1],
      ]) {
        const { parts, backing } = buildLogoGeometry(logo, depth, bevel);
        expect(parts.length).toBe(logo.layers.length);
        const half = { x: logo.width / 2, y: logo.height / 2, z: depth / 2 };
        for (const p of parts) {
          check(p.cap, half);
          check(p.side, half);
          expect(foldedArea(p.side)).toBeLessThan(markArea * 0.002);
        }
        check(backing, half);
      }
    });
  }

  it('prints each color as its own face region, side by side', () => {
    const logo = parseLogo(TRICKY.stacked)!;
    const { parts } = buildLogoGeometry(logo, 0.18, 0.35);
    // Front faces of the colors together cover the cap once: no two colors share a pixel.
    const front = (g: BufferGeometry) => {
      const pos = g.getAttribute('position');
      const idx = g.getIndex()!;
      let a = 0;
      for (let t = 0; t < idx.count; t += 3) {
        const [i, j, k] = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
        if (pos.getZ(i) < 0) continue;
        a += ((pos.getX(j) - pos.getX(i)) * (pos.getY(k) - pos.getY(i)) - (pos.getY(j) - pos.getY(i)) * (pos.getX(k) - pos.getX(i))) / 2;
      }
      return a;
    };
    const blue = front(parts[0].cap);
    const white = front(parts[1].cap);
    expect(white).toBeGreaterThan(0.02);
    expect(blue + white).toBeLessThan((Math.PI / 4) * 1.001);
  });
});

describe('Your file SVG layers', () => {
  it('keeps every path, whole and as it shows, and spots stroke-only files', () => {
    const parsed = parseSvg(TRICKY.stacked);
    expect(parsed.layers).toHaveLength(2);
    expect(area(parsed.layers[0].visible)).toBeLessThan(area(parsed.layers[0].own));
    expect(parseSvg(svg('<path d="M0 0L100 100" fill="none" stroke="#000"/>')).strokeOnly).toBe(true);
  });
});
