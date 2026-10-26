// Palette strip: click a swatch to pick, × to remove, + to add, and load
// any of the reference palettes.
import { useStore } from '../../state/store';
import { PALETTES } from '../../state/looks';
import { mixHex } from '../../lib/color';
import { IconClose, IconPlus } from '../icons';
import styles from './controls.module.css';

export function PaletteEditor() {
  const colors = useStore((s) => s.doc.colors);
  const edit = useStore((s) => s.edit);
  const set = (next: string[]) => edit((d) => ({ ...d, colors: next }));

  return (
    <div className={styles.palette}>
      <div className={styles.swatches} role="list" aria-label="Palette colors">
        {colors.map((c, i) => (
          <div key={i} className={styles.swatch} role="listitem" style={{ background: c }}>
            <input
              type="color"
              aria-label={`Palette color ${i + 1}, ${c}`}
              value={c}
              onChange={(e) => set(colors.map((x, j) => (j === i ? e.target.value : x)))}
            />
            {colors.length > 1 ? (
              <button type="button" className={styles.swatchRemove} aria-label={`Remove color ${i + 1}`} onClick={() => set(colors.filter((_, j) => j !== i))}>
                <IconClose width={10} height={10} />
              </button>
            ) : null}
          </div>
        ))}
        {colors.length < 8 ? (
          <button
            type="button"
            className={styles.swatchAdd}
            aria-label="Add a color"
            onClick={() => set([...colors, mixHex(colors[colors.length - 1] ?? '#888888', '#ffffff', 0.4)])}
          >
            <IconPlus />
          </button>
        ) : null}
      </div>
      <div className={styles.paletteActions}>
        <label className={styles.paletteLoad}>
          <span className={styles.srOnly}>Load a palette</span>
          <select
            value=""
            onChange={(e) => {
              const p = PALETTES.find((x) => x.name === e.target.value);
              if (p) set([...p.colors]);
            }}
          >
            <option value="" disabled>
              Load palette…
            </option>
            {PALETTES.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={styles.textButton} onClick={() => set([...colors].reverse())}>
          Reverse
        </button>
        <button type="button" className={styles.textButton} onClick={() => set([...colors.slice(1), colors[0]])}>
          Rotate
        </button>
      </div>
    </div>
  );
}
