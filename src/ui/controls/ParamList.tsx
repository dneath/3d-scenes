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
import type { ParamDef, ParamValue, RangeDef, Values } from '../../state/params';
import { DiamondIcon } from '@phosphor-icons/react';
import { Button } from '../../toolcraft/ui';
import { useStore } from '../../state/store';
import { usePlayhead } from '../../state/playhead';
import { keyAt, sampleKeys, settleValue, timecode, trackFor } from '../../state/timeline';
import { toggleKey } from '../timelineActions';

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
  section,
}: {
  defs: ParamDef[];
  values: Values;
  onChange: (key: string, v: ParamValue) => void;
  /** Keys drawn by a custom control elsewhere in the section. */
  skip?: string[];
  /** The document section these values belong to: settings the timeline can animate get a key button while it is open. */
  section?: string;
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
            if (section && trackFor(section, d.key)) {
              control = <AnimatableRange section={section} def={d} value={typeof v === 'number' ? v : d.default} onChange={(x) => onChange(d.key, x)} />;
              break;
            }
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

/**
 * A slider the timeline can animate. While the timeline is open it shows the value at the playhead, and a ◆ beside it
 * sets or removes a key there; once the setting has keys, moving the slider keys it at the playhead.
 */
function AnimatableRange({ section, def, value, onChange }: { section: string; def: RangeDef; value: number; onChange: (v: number) => void }) {
  const track = trackFor(section, def.key)!;
  const open = usePlayhead((s) => s.open);
  const time = usePlayhead((s) => (s.open ? s.time : 0));
  const keys = useStore((s) => s.doc.timeline.tracks[track.id]);
  const fps = useStore((s) => s.doc.timeline.fps);
  const shown = open ? sampleKeys(track.id, keys, time)?.[0] : undefined;
  const slider = (
    <SliderControl
      name={def.label}
      value={shown !== undefined ? settleValue(track, shown) : value}
      min={def.min}
      max={def.max}
      step={def.step ?? 0.01}
      unit={def.unit}
      baseValue={def.bipolar ? 0 : undefined}
      onValueChange={onChange}
    />
  );
  if (!open) return slider;
  const atKey = !!keys && !!keyAt(useStore.getState().doc.timeline, track.id, time);
  const tc = timecode(time, fps);
  const label = atKey ? `Remove the ${def.label} key at ${tc}` : `Set a ${def.label} key at ${tc}`;
  return (
    <div className="flex min-w-0 items-center gap-1">
      <div className="min-w-0 flex-1">{slider}</div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-pressed={atKey}
        aria-label={label}
        title={keys?.length ? `${label}. ${def.label} is animated: moving the slider keys it at the playhead.` : label}
        className={keys?.length ? 'text-[color:var(--ember)]' : 'text-[color:color-mix(in_oklab,var(--foreground)_60%,transparent)]'}
        onClick={() => toggleKey(track.id)}
      >
        <DiamondIcon weight={atKey ? 'fill' : 'regular'} />
      </Button>
    </div>
  );
}
