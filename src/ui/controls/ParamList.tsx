// Renders parameter definitions as Toolcraft controls, one row each, hiding
// the ones whose `when` condition is false for the current values. Hints
// become the kit's "?" help tooltip beside the label.
import type { ReactNode } from 'react';
import {
  ColorControl,
  ControlFieldLabelHelpProvider,
  ControlItem,
  SegmentedControl,
  SelectControl,
  SliderControl,
  SwitchControl,
} from '../../toolcraft/ui';
import type { ParamDef, ParamValue, Values } from '../../state/params';

/** Segmented buttons only while every label fits in a quarter of the panel. */
function fitsSegmented(d: Extract<ParamDef, { type: 'select' }>) {
  if (d.display === 'menu') return false;
  const longest = Math.max(...d.options.map((o) => o.label.length));
  if (d.options.length <= 2) return longest <= 14;
  if (d.options.length === 3) return longest <= 9;
  return d.options.length === 4 && longest <= 7;
}

export function ParamList({
  defs,
  values,
  onChange,
  skip,
}: {
  defs: ParamDef[];
  values: Values;
  onChange: (key: string, v: ParamValue) => void;
  /** Keys drawn by a custom control elsewhere in the section. */
  skip?: string[];
}) {
  return (
    <>
      {defs.map((d) => {
        if (skip?.includes(d.key)) return null;
        if (d.when && !d.when(values)) return null;
        const v = values[d.key] ?? d.default;
        let control: ReactNode;
        switch (d.type) {
          case 'range':
            control = (
              <SliderControl
                name={d.label}
                value={typeof v === 'number' ? v : d.default}
                min={d.min}
                max={d.max}
                step={d.step ?? 0.01}
                unit={d.unit}
                baseValue={d.bipolar ? 0 : undefined}
                onValueChange={(x) => onChange(d.key, x)}
              />
            );
            break;
          case 'toggle':
            control = <SwitchControl name={d.label} checked={v === true} onCheckedChange={(x) => onChange(d.key, x)} />;
            break;
          case 'select':
            control = fitsSegmented(d) ? (
              <SegmentedControl name={d.label} value={String(v)} options={d.options} onValueChange={(x) => onChange(d.key, x)} />
            ) : (
              <SelectControl name={d.label} value={String(v)} options={d.options} onValueChange={(x) => onChange(d.key, x)} />
            );
            break;
          case 'color':
            control = <ColorControl name={d.label} showLabel hex={String(v)} onValueChange={({ hex }) => onChange(d.key, hex.toLowerCase())} />;
            break;
        }
        return (
          <ControlItem key={d.key}>
            {d.hint ? (
              <ControlFieldLabelHelpProvider label={d.label} help={d.hint}>
                {control}
              </ControlFieldLabelHelpProvider>
            ) : (
              control
            )}
          </ControlItem>
        );
      })}
    </>
  );
}
