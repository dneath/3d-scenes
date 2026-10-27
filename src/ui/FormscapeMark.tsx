// Formscape's mark: an orb over two folded bands, a form in a landscape, drawn
// on a 16×16 pixel grid. Designed with QuiverAI and set on an exact grid here;
// the same drawing is public/formscape-mark.svg (the favicon) and the sample
// logo in src/logo/sample.ts.
import type { SVGProps } from 'react';

const ORB: [number, number, number][] = [
  [9, 1, 4],
  [8, 2, 6],
  [8, 3, 6],
  [8, 4, 6],
  [8, 5, 6],
  [9, 6, 4],
];
const BANDS: [number, number, number][] = [
  [2, 7, 3],
  [1, 8, 7],
  [1, 9, 1],
  [5, 9, 6],
  [8, 10, 7],
  [2, 11, 3],
  [11, 11, 4],
  [1, 12, 7],
  [1, 13, 1],
  [5, 13, 6],
  [8, 14, 7],
  [11, 15, 4],
];

export function FormscapeMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true" {...props}>
      <g fill="var(--ember)">
        {ORB.map(([x, y, w]) => (
          <rect key={`o${x}-${y}`} x={x} y={y} width={w} height={1} />
        ))}
      </g>
      <g fill="var(--ember-deep)">
        {BANDS.map(([x, y, w]) => (
          <rect key={`b${x}-${y}`} x={x} y={y} width={w} height={1} />
        ))}
      </g>
    </svg>
  );
}
