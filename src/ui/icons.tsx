// Hand-drawn 16px line icons on a 1.5 stroke, so the console reads as one instrument.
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

export const IconDice = (p: P) => (
  <svg {...base(p)}>
    <rect x="2.5" y="2.5" width="11" height="11" rx="2.5" />
    <circle cx="5.6" cy="5.6" r="0.6" fill="currentColor" />
    <circle cx="10.4" cy="10.4" r="0.6" fill="currentColor" />
    <circle cx="8" cy="8" r="0.6" fill="currentColor" />
    <circle cx="10.4" cy="5.6" r="0.6" fill="currentColor" />
    <circle cx="5.6" cy="10.4" r="0.6" fill="currentColor" />
  </svg>
);
export const IconShuffle = (p: P) => (
  <svg {...base(p)}>
    <path d="M2 4.5h2.5c3 0 4 7 7 7H14M2 11.5h2.5c1.2 0 2-1 2.6-2.2M9.2 6.6c.6-1.1 1.4-2.1 2.3-2.1H14" />
    <path d="M12.5 3 14 4.5 12.5 6M12.5 10 14 11.5 12.5 13" />
  </svg>
);
export const IconUndo = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 4 2.5 6.5 5 9" />
    <path d="M2.5 6.5H10a3.5 3.5 0 0 1 0 7H6" />
  </svg>
);
export const IconRedo = (p: P) => (
  <svg {...base(p)}>
    <path d="M11 4l2.5 2.5L11 9" />
    <path d="M13.5 6.5H6a3.5 3.5 0 0 0 0 7h4" />
  </svg>
);
export const IconLock = (p: P) => (
  <svg {...base(p)}>
    <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
    <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
  </svg>
);
export const IconUnlock = (p: P) => (
  <svg {...base(p)}>
    <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
    <path d="M5.5 7V5a2.5 2.5 0 0 1 4.8-1" />
  </svg>
);
export const IconReset = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 8a5 5 0 1 0 1.6-3.7" />
    <path d="M2.8 2.5v2.6h2.6" />
  </svg>
);
export const IconChevron = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 6.5 8 9.5l3-3" />
  </svg>
);
export const IconFrame = (p: P) => (
  <svg {...base(p)}>
    <path d="M2.5 5.5v-3h3M10.5 2.5h3v3M13.5 10.5v3h-3M5.5 13.5h-3v-3" />
    <circle cx="8" cy="8" r="2" />
  </svg>
);
export const IconTurntable = (p: P) => (
  <svg {...base(p)}>
    <ellipse cx="8" cy="10.5" rx="5.5" ry="2" />
    <path d="M8 3v5.5" />
    <path d="M11.5 4.5 13 3l.3 2" />
  </svg>
);
export const IconGuides = (p: P) => (
  <svg {...base(p)}>
    <rect x="2.5" y="3" width="11" height="10" rx="1" />
    <path d="M6.2 3v10M9.8 3v10M2.5 6.4h11M2.5 9.6h11" opacity=".7" />
  </svg>
);
export const IconPin = (p: P) => (
  <svg {...base(p)}>
    <rect x="2.5" y="3.5" width="11" height="9" rx="1" />
    <path d="M2.5 6h11M2.5 10h11M5 3.5V6M8 3.5V6M11 3.5V6M5 10v2.5M8 10v2.5M11 10v2.5" />
  </svg>
);
export const IconUpload = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 10.5V2.5M5 5.5l3-3 3 3" />
    <path d="M2.5 10v2.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V10" />
  </svg>
);
export const IconDownload = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 2.5v8M5 7.5l3 3 3-3" />
    <path d="M2.5 10v2.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V10" />
  </svg>
);
export const IconEye = (p: P) => (
  <svg {...base(p)}>
    <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8Z" />
    <circle cx="8" cy="8" r="1.8" />
  </svg>
);
export const IconArrowLeft = (p: P) => (
  <svg {...base(p)}>
    <path d="M9.5 4 5.5 8l4 4" />
  </svg>
);
export const IconArrowRight = (p: P) => (
  <svg {...base(p)}>
    <path d="M6.5 4l4 4-4 4" />
  </svg>
);
export const IconPlus = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 3.5v9M3.5 8h9" />
  </svg>
);
export const IconClose = (p: P) => (
  <svg {...base(p)}>
    <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
  </svg>
);
export const IconCopy = (p: P) => (
  <svg {...base(p)}>
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
    <path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" />
  </svg>
);
export const IconKeyboard = (p: P) => (
  <svg {...base(p)}>
    <rect x="1.5" y="4" width="13" height="8.5" rx="1.5" />
    <path d="M4 6.8h.01M6.5 6.8h.01M9 6.8h.01M11.5 6.8h.01M4.5 9.8h7" />
  </svg>
);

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
    default:
      return (
        <svg {...base(p)}>
          <path d="M3 12.5 8 3l5 9.5Z" />
          <path d="M5.5 12.5h5" opacity=".5" />
        </svg>
      );
  }
};
