// Palette: one row per color (swatch picker and hex), reorder with Reverse
// and Rotate, load any of the reference palettes, or save your own to My
// palettes and put them on any look. Also edits the color list of the Aurora
// backdrop, which has no stop positions.
import { useState } from 'react';
import { FloppyDiskIcon, MinusIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { toast as sonner } from 'sonner';
import { Button, ColorValueControl, ControlFieldLabel, Input, PanelIconButton, StaticSelect } from '../../toolcraft/ui';
import { useStore } from '../../state/store';
import { PALETTES } from '../../state/looks';
import { findPalette, usePalettes } from '../../state/palettes';
import { mixHex } from '../../lib/color';
import { Row } from '../Section';
import { toast } from '../toast';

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
      <MyPalettes colors={colors} onApply={set} />
    </>
  );
}

/** Palettes you've saved: name and save the colors above, click one to put it on the scene, delete with undo. */
function MyPalettes({ colors, onApply }: { colors: string[]; onApply: (next: string[]) => void }) {
  const palettes = usePalettes((s) => s.palettes);
  const [name, setName] = useState('');
  const current = findPalette(palettes, colors);
  const save = () => {
    try {
      const saved = usePalettes.getState().save(name, colors);
      setName('');
      toast(`Saved “${saved.name}” to My palettes`);
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error');
    }
  };
  const remove = (id: string) => {
    try {
      const gone = usePalettes.getState().remove(id);
      if (gone)
        sonner(`Deleted “${gone.palette.name}”`, {
          duration: 6000,
          action: { label: 'Undo', onClick: () => usePalettes.getState().restore(gone.palette, gone.index) },
        });
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error');
    }
  };
  return (
    <Row>
      <div className="flex min-w-0 flex-col gap-2" role="group" aria-label="My palettes">
        <ControlFieldLabel>My palettes</ControlFieldLabel>
        <form
          className="flex min-w-0 items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!current) save();
          }}
        >
          <Input
            aria-label="Name for the saved palette"
            className="h-8 min-w-0 flex-1"
            placeholder={current ? `Saved as “${current.name}”` : `Palette ${palettes.length + 1}`}
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" variant="outline" size="sm" disabled={!!current} title={current ? `These colors are saved as “${current.name}”` : 'Save these colors to My palettes'}>
            <FloppyDiskIcon /> Save
          </Button>
        </form>
        {palettes.length ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Saved palettes">
            {palettes.map((p) => {
              const on = current?.id === p.id;
              return (
                <li key={p.id} className="group flex min-w-0 items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => onApply([...p.colors])}
                    title={`Use “${p.name}”`}
                    className={`flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-md border px-1.5 py-1.5 text-left hover:bg-[color:color-mix(in_oklab,var(--foreground)_5%,transparent)] ${
                      on ? 'border-[color:var(--ember)]' : 'border-transparent'
                    }`}
                  >
                    <span className="flex h-4 w-24 shrink-0 overflow-hidden rounded-sm" aria-hidden="true">
                      {p.colors.map((c, i) => (
                        <span key={i} className="h-full flex-1" style={{ background: c }} />
                      ))}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs-plus">{p.name}</span>
                  </button>
                  <span className="shrink-0 opacity-70 group-focus-within:opacity-100 group-hover:opacity-100">
                    <PanelIconButton label={`Delete “${p.name}”`} onClick={() => remove(p.id)}>
                      <TrashIcon />
                    </PanelIconButton>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="m-0 text-xs text-[color:color-mix(in_oklab,var(--foreground)_68%,transparent)]">
            Save the colors above to use them on any look. They stay in this browser.
          </p>
        )}
      </div>
    </Row>
  );
}
