// Generator glyphs: tiny 16px line diagrams of what each shape generator
// builds, drawn on the same 1.5 stroke as the kit's Phosphor icons.
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;
const base = (p: P) => ({
  width: 16,
  height: 16,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...p,
});

/** Generator glyphs: tiny diagrams of what each one builds. */
export const GeneratorGlyph = ({ id, ...p }: P & { id: string }) => {
  switch (id) {
    case 'folds':
      return (
        <svg {...base(p)}>
          <path d="M1.5 11c3-6 5.5 2 8-3s3.5-4 5-3" />
          <path d="M1.5 13c3-6 5.5 2 8-3s3.5-4 5-3" opacity=".55" />
        </svg>
      );
    case 'silk':
      return (
        <svg {...base(p)}>
          <path d="M1.5 6c2-2 4 2 6.5 0s4.5-2 6.5 0" />
          <path d="M1.5 9c2-2 4 2 6.5 0s4.5-2 6.5 0" opacity=".7" />
          <path d="M1.5 12c2-2 4 2 6.5 0s4.5-2 6.5 0" opacity=".45" />
        </svg>
      );
    case 'fluid':
      return (
        <svg {...base(p)}>
          <path d="M5 3.5c2.5-1 5 .5 5.5 3S9.5 11 7 11.5 2.5 10.5 2.6 8 3 4.3 5 3.5Z" />
          <circle cx="12" cy="11.5" r="2" />
        </svg>
      );
    case 'stilllife':
      return (
        <svg {...base(p)}>
          <rect x="1.8" y="8.5" width="5" height="5" rx="0.8" />
          <circle cx="10.5" cy="11" r="2.5" />
          <path d="M6.5 8.5 9 3l2.5 5" />
        </svg>
      );
    case 'stage':
      return (
        <svg {...base(p)}>
          <path d="M4 9.5V5.5a2.5 2.5 0 0 1 5 0v4" />
          <ellipse cx="8" cy="12" rx="6" ry="1.6" />
          <circle cx="12.5" cy="4" r="1.2" />
        </svg>
      );
    case 'strata':
      return (
        <svg {...base(p)}>
          <rect x="2.5" y="2.5" width="11" height="11" rx="2.5" />
          <path d="M2.5 6.5c2-1.5 4 1.5 5.5 0s3.5-1.5 5.5 0" opacity=".7" />
          <path d="M2.5 10c2-1.5 4 1.5 5.5 0s3.5-1.5 5.5 0" opacity=".7" />
        </svg>
      );
    case 'terraces':
      return (
        <svg {...base(p)}>
          <path d="M1.5 13.5h13" />
          <path d="M3 13.5V11h2.5V8.5H8V6h2.5v7.5" />
          <path d="M12 13.5V10h2" opacity=".55" />
        </svg>
      );
    case 'horizon':
      return (
        <svg {...base(p)}>
          <path d="M1.5 12c2.5-3 5-3.5 7-2s4-1.5 6-1" />
          <circle cx="11" cy="5" r="2" />
          <path d="M1.5 14h13" opacity=".5" />
        </svg>
      );
    case 'sweeps':
      return (
        <svg {...base(p)}>
          <path d="M2.5 12.5c0-5 4-8 7-7s3.5 4 1 5.5-5-1.5-2.5-5S14 2.5 14 2.5" />
        </svg>
      );
    case 'reef':
      return (
        <svg {...base(p)}>
          <path d="M2 13.5c2.5-.4 3.6-3.4 6-4s4.2-2.6 5.4-5.6" />
          <path d="M4.6 11.6 3.3 9.6M7.4 9.6 6.9 7.3M10.2 8.3l.6-2.2M12.3 6.2l1.8-.9" opacity=".75" />
          <circle cx="3" cy="8.9" r=".8" />
          <circle cx="6.8" cy="6.5" r=".8" />
          <circle cx="11" cy="5.3" r=".8" />
        </svg>
      );
    default:
      return (
        <svg {...base(p)}>
          <path d="M3 12.5 8 3l5 9.5Z" />
          <path d="M5.5 12.5h5" opacity=".5" />
        </svg>
      );
  }
};
