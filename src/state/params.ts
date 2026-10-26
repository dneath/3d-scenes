// Declarative parameter definitions. One definition drives the control that
// edits it, its reset value, and the range Shuffle is allowed to roam.

export type ParamValue = number | boolean | string;
export type Values = Record<string, ParamValue>;

type Base = {
  key: string;
  label: string;
  hint?: string;
  /** Hide the control unless this returns true for the section's values. */
  when?: (v: Values) => boolean;
};

export type RangeDef = Base & {
  type: 'range';
  min: number;
  max: number;
  step?: number;
  default: number;
  unit?: string;
  /** Draw the fill from the centre (for signed values like contrast). */
  bipolar?: boolean;
  /** Shuffle range; false keeps the value untouched. Defaults to [min, max]. */
  rand?: [number, number] | false;
  digits?: number;
};

export type ToggleDef = Base & { type: 'toggle'; default: boolean; rand?: number | false };

export type SelectDef = Base & {
  type: 'select';
  default: string;
  options: { value: string; label: string }[];
  /** Segmented buttons read faster than a menu for ≤ 4 short options. */
  display?: 'segmented' | 'menu';
  rand?: string[] | false;
};

export type ColorDef = Base & { type: 'color'; default: string; rand?: false };

export type ParamDef = RangeDef | ToggleDef | SelectDef | ColorDef;

export function defaultsOf(defs: ParamDef[]): Values {
  const out: Values = {};
  for (const d of defs) out[d.key] = d.default;
  return out;
}

export const range = (
  key: string,
  label: string,
  min: number,
  max: number,
  def: number,
  extra: Partial<RangeDef> = {},
): RangeDef => ({ type: 'range', key, label, min, max, default: def, ...extra });

export const toggle = (key: string, label: string, def: boolean, extra: Partial<ToggleDef> = {}): ToggleDef => ({
  type: 'toggle',
  key,
  label,
  default: def,
  ...extra,
});

export const select = (
  key: string,
  label: string,
  options: [string, string][],
  def: string,
  extra: Partial<SelectDef> = {},
): SelectDef => ({
  type: 'select',
  key,
  label,
  options: options.map(([value, l]) => ({ value, label: l })),
  default: def,
  ...extra,
});

export const color = (key: string, label: string, def: string, extra: Partial<ColorDef> = {}): ColorDef => ({
  type: 'color',
  key,
  label,
  default: def,
  ...extra,
});

export const num = (v: Values, key: string, fallback = 0): number => {
  const x = v[key];
  return typeof x === 'number' && Number.isFinite(x) ? x : fallback;
};
export const bool = (v: Values, key: string): boolean => v[key] === true;
export const str = (v: Values, key: string, fallback = ''): string => {
  const x = v[key];
  return typeof x === 'string' ? x : fallback;
};
