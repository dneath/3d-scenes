// Renders a list of parameter definitions as controls, hiding the ones whose
// `when` condition is false for the current values.
import type { ParamDef, ParamValue, Values } from '../../state/params';
import { ColorField, Menu, Segmented, Switch } from './Fields';
import { Slider } from './Slider';

export function ParamList({ defs, values, onChange }: { defs: ParamDef[]; values: Values; onChange: (key: string, v: ParamValue) => void }) {
  return (
    <>
      {defs.map((d) => {
        if (d.when && !d.when(values)) return null;
        const v = values[d.key] ?? d.default;
        switch (d.type) {
          case 'range':
            return (
              <Slider
                key={d.key}
                label={d.label}
                value={typeof v === 'number' ? v : d.default}
                min={d.min}
                max={d.max}
                step={d.step}
                unit={d.unit}
                digits={d.digits}
                bipolar={d.bipolar}
                hint={d.hint}
                defaultValue={d.default}
                onChange={(x) => onChange(d.key, x)}
              />
            );
          case 'toggle':
            return <Switch key={d.key} label={d.label} value={v === true} hint={d.hint} onChange={(x) => onChange(d.key, x)} />;
          case 'select':
            return (d.display ?? (d.options.length <= 3 ? 'segmented' : 'menu')) === 'segmented' ? (
              <Segmented key={d.key} label={d.label} value={String(v)} options={d.options} hint={d.hint} onChange={(x) => onChange(d.key, x)} />
            ) : (
              <Menu key={d.key} label={d.label} value={String(v)} options={d.options} hint={d.hint} onChange={(x) => onChange(d.key, x)} />
            );
          case 'color':
            return <ColorField key={d.key} label={d.label} value={String(v)} hint={d.hint} onChange={(x) => onChange(d.key, x)} />;
        }
      })}
    </>
  );
}
