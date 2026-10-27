// Seedbed's mark: a sprout rising from a bed, drawn on a 16×16 pixel grid.
// Designed with QuiverAI and set on an exact grid here; the same drawing is
// public/seedbed-mark.svg (the favicon) and the sample logo in src/logo/sample.ts.
import type { SVGProps } from 'react';

const LEAF: [number, number, number][] = [
  [2, 2, 3],
  [11, 2, 3],
  [2, 3, 4],
  [10, 3, 4],
  [3, 4, 4],
  [9, 4, 4],
  [4, 5, 4],
  [8, 5, 4],
  [5, 6, 6],
  [7, 7, 2],
  [7, 8, 2],
  [7, 9, 2],
];
const BED: [number, number, number][] = [
  [6, 10, 4],
  [4, 11, 8],
  [2, 12, 12],
  [0, 13, 16],
];

export function SeedbedMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true" {...props}>
      <g fill="var(--ember)">
        {LEAF.map(([x, y, w]) => (
          <rect key={`l${x}-${y}`} x={x} y={y} width={w} height={1} />
        ))}
      </g>
      <g fill="var(--ember-deep)">
        {BED.map(([x, y, w]) => (
          <rect key={`b${x}-${y}`} x={x} y={y} width={w} height={1} />
        ))}
      </g>
    </svg>
  );
}
