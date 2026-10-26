// Small console fields: segmented choices, menus, switches and color wells.
import { useEffect, useId, useState } from 'react';
import { IconChevron } from '../icons';
import styles from './controls.module.css';

type Option = { value: string; label: string };

export function Segmented({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (v: string) => void;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className={styles.field} title={hint}>
      <span className={styles.fieldLabel} id={id}>
        {label}
      </span>
      <div className={styles.segmented} role="radiogroup" aria-labelledby={id}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            className={styles.segment}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Menu({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (v: string) => void;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className={styles.field} title={hint}>
      <label className={styles.fieldLabel} htmlFor={id}>
        {label}
      </label>
      <div className={styles.menu}>
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <IconChevron className={styles.menuChevron} />
      </div>
    </div>
  );
}

export function Switch({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = useId();
  return (
    <div className={styles.field} title={hint}>
      <span className={styles.fieldLabel} id={id}>
        {label}
      </span>
      <button type="button" role="switch" aria-checked={value} aria-labelledby={id} className={styles.switch} onClick={() => onChange(!value)}>
        <span className={styles.switchKnob} />
        <span className={styles.switchText}>{value ? 'On' : 'Off'}</span>
      </button>
    </div>
  );
}

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function ColorField({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => {
    if (HEX.test(draft)) {
      let h = draft.startsWith('#') ? draft : `#${draft}`;
      if (h.length === 4) h = `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}`;
      onChange(h.toLowerCase());
    } else setDraft(value);
  };
  return (
    <div className={styles.field} title={hint}>
      <label className={styles.fieldLabel} htmlFor={`${id}-hex`}>
        {label}
      </label>
      <div className={styles.color}>
        <span className={styles.well} style={{ background: value }}>
          <input type="color" aria-label={`${label} picker`} value={value} onChange={(e) => onChange(e.target.value)} />
        </span>
        <input
          id={`${id}-hex`}
          className={styles.hex}
          value={draft}
          spellCheck={false}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
        />
      </div>
    </div>
  );
}
