import { describe, expect, it } from 'vitest';
import { buildField2D, extrudeField, type Contour } from './sdf';

const square = (s: number): Contour => [
  [-s, -s],
  [s, -s],
  [s, s],
  [-s, s],
];

describe('signed distance fields', () => {
  it('is negative inside, positive outside, and about right in distance', () => {
    const f = buildField2D([[square(1)]], 256);
    expect(f.sample(0, 0)).toBeLessThan(-0.9);
    expect(f.sample(2, 0)).toBeGreaterThan(0.9);
    expect(f.sample(2, 0)).toBeLessThan(1.1);
    expect(Math.abs(f.sample(1, 0))).toBeLessThan(0.05);
  });

  it('keeps holes open with the even-odd rule', () => {
    const f = buildField2D([[square(1), square(0.5)]], 256);
    expect(f.sample(0, 0)).toBeGreaterThan(0.3);
    expect(f.sample(0.75, 0)).toBeLessThan(0);
  });

  it('unions overlapping shapes instead of punching holes', () => {
    const f = buildField2D([[square(1)], [square(0.5)]], 256);
    expect(f.sample(0, 0)).toBeLessThan(-0.9);
  });

  it('estimates the thinnest stroke', () => {
    const bar: Contour = [
      [-2, -0.1],
      [2, -0.1],
      [2, 0.1],
      [-2, 0.1],
    ];
    const f = buildField2D([[square(1)], [bar.map(([x, y]) => [x, y + 3] as [number, number])]], 512);
    expect(f.thinHalfWidth).toBeGreaterThan(0.05);
    expect(f.thinHalfWidth).toBeLessThan(0.2);
  });

  it('extrudes to a closed 3D field', () => {
    const d = extrudeField(buildField2D([[square(1)]], 128), 0.5);
    expect(d(0, 0, 0)).toBeLessThan(0);
    expect(d(0, 0, 1)).toBeGreaterThan(0.6);
    expect(d(0, 0, 1)).toBeLessThan(0.85);
  });
});
