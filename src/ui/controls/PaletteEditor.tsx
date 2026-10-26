// Palette: one row per color (swatch picker and hex), reorder with Reverse
// and Rotate, or load any of the reference palettes. Also edits the color
// list of the Aurora backdrop, which has no stop positions.
import { MinusIcon, PlusIcon } from '@phosphor-icons/react';
import { Button, ColorValueControl, ControlFieldLabel, StaticSelect } from '../../toolcraft/ui';
import { useStore } from '../../state/store';
import { PALETTES } from '../../state/looks';
import { mixHex } from '../../lib/color';
import { Row } from '../Section';

const MAX_COLORS = 8;

export function ColorList({
  label,
  colors,
  onChange,
  min = 1,
}: {
  label: string;
  colors: string[];
  onChange: (next: string[]) => void;
  min?: number;
}) {
  return (
    <Row>
      <div className="flex min-w-0 flex-col gap-2" role="group" aria-label={label}>
        <div className="flex items-center justify-between gap-2">
          <ControlFieldLabel>{label}</ControlFieldLabel>
          <Button
            aria-label="Add a color"
            disabled={colors.length >= MAX_COLORS}
            onClick={() => onChange([...colors, mixHex(colors[colors.length - 1] ?? '#888888', '#ffffff', 0.4)])}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <PlusIcon />
          </Button>
        </div>
        {colors.map((c, i) => (
          <div key={i} className="flex min-w-0 items-center gap-1">
            <ColorValueControl
              className="min-w-0 flex-1"
              color={c}
              label={`Color ${i + 1}`}
              onColorChange={(hex) => onChange(colors.map((x, j) => (j === i ? hex.toLowerCase() : x)))}
            />
            <Button
              aria-label={`Remove color ${i + 1}`}
              disabled={colors.length <= min}
              onClick={() => onChange(colors.filter((_, j) => j !== i))}
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <MinusIcon />
            </Button>
          </div>
        ))}
      </div>
    </Row>
  );
}

export function PaletteEditor() {
  const colors = useStore((s) => s.doc.colors);
  const edit = useStore((s) => s.edit);
  const set = (next: string[]) => edit((d) => ({ ...d, colors: next }));
  return (
    <>
      <ColorList label="Colors" colors={colors} onChange={set} />
      <Row>
        <div className="flex min-w-0 items-center gap-1.5">
          <div className="min-w-0 flex-1">
            <StaticSelect
              ariaLabel="Load a reference palette"
              value=""
              unlistedValueLabel="Load palette…"
              options={PALETTES.map((p) => ({ value: p.name, label: p.name }))}
              onValueChange={(name) => {
                const p = PALETTES.find((x) => x.name === name);
                if (p) set([...p.colors]);
              }}
            />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => set([...colors].reverse())}>
            Reverse
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => set([...colors.slice(1), colors[0]])}>
            Rotate
          </Button>
        </div>
      </Row>
    </>
  );
}
