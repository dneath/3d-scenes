// A six-petal bloom drawn as separate paths, so extrusion, bevels and
// layer gaps are visible before anyone imports their own file.
const petal = (deg: number, fill: string) =>
  `<path fill="${fill}" transform="rotate(${deg} 120 120)" d="M120 120 C 132 84 156 52 180 44 C 196 39 205 52 198 70 C 188 96 156 114 120 120 Z"/>`;

export const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
${[0, 60, 120, 180, 240, 300].map((d, i) => petal(d, ['#e86f5a', '#f2a65a', '#f6d07a', '#7cc6b7', '#5a8fd8', '#9a7bd8'][i])).join('\n')}
<circle cx="120" cy="120" r="22" fill="#fff4e6"/>
</svg>`;
