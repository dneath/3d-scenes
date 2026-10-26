// A slider drawn as an engraved scale with a tungsten needle, like a lens
// ring. Drag the track to set, drag the label to scrub (Shift for fine),
// type in the readout, double-click the track to reset.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import styles from './controls.module.css';

type Props = {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  digits?: number;
  bipolar?: boolean;
  hint?: string;
  defaultValue?: number;
  onChange: (v: number) => void;
};

function decimals(step: number, digits?: number) {
  if (digits !== undefined) return digits;
  if (step >= 1) return 0;
  if (step >= 0.1) return 1;
  if (step >= 0.01) return 2;
  return 3;
}

export function Slider({ label, value, min, max, step = 0.01, unit, digits, bipolar, hint, defaultValue, onChange }: Props) {
  const id = useId();
  const track = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const dp = decimals(step, digits);
  const clampQ = (v: number) => {
    const q = Math.round((v - min) / step) * step + min;
    return Math.min(max, Math.max(min, Number(q.toFixed(6))));
  };
  const pct = ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 100;
  const zeroPct = bipolar ? ((Math.min(max, Math.max(min, 0)) - min) / (max - min)) * 100 : 0;
  const fillLeft = Math.min(pct, zeroPct);
  const fillWidth = Math.abs(pct - zeroPct);

  const fromClientX = (x: number) => {
    const r = track.current?.getBoundingClientRect();
    if (!r) return value;
    return clampQ(min + ((x - r.left) / r.width) * (max - min));
  };

  const onTrackDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    onChange(fromClientX(e.clientX));
  };
  const onTrackMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) onChange(fromClientX(e.clientX));
  };

  const scrub = useRef<{ x: number; v: number } | null>(null);
  const onLabelDown = (e: PointerEvent<HTMLSpanElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    scrub.current = { x: e.clientX, v: value };
  };
  const onLabelMove = (e: PointerEvent<HTMLSpanElement>) => {
    const s = scrub.current;
    if (!s || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const perPx = ((max - min) / 260) * (e.shiftKey ? 0.1 : 1);
    onChange(clampQ(s.v + (e.clientX - s.x) * perPx));
  };
  const onLabelUp = () => {
    scrub.current = null;
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const big = e.shiftKey ? 10 : 1;
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = value + step * big;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = value - step * big;
    if (e.key === 'PageUp') next = value + (max - min) / 10;
    if (e.key === 'PageDown') next = value - (max - min) / 10;
    if (e.key === 'Home') next = min;
    if (e.key === 'End') next = max;
    if (next !== null) {
      e.preventDefault();
      onChange(clampQ(next));
    }
  };

  const commitDraft = () => {
    if (draft === null) return;
    const parsed = parseFloat(draft);
    if (Number.isFinite(parsed)) onChange(clampQ(parsed));
    setDraft(null);
  };

  useEffect(() => {
    setDraft(null);
  }, [value]);

  const shown = draft ?? value.toFixed(dp);

  return (
    <div className={styles.slider} title={hint}>
      <span
        className={styles.sliderLabel}
        id={`${id}-l`}
        onPointerDown={onLabelDown}
        onPointerMove={onLabelMove}
        onPointerUp={onLabelUp}
        onPointerCancel={onLabelUp}
      >
        {label}
      </span>
      <div
        ref={track}
        className={styles.track}
        role="slider"
        tabIndex={0}
        aria-labelledby={`${id}-l`}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${value.toFixed(dp)}${unit ? ` ${unit}` : ''}`}
        onPointerDown={onTrackDown}
        onPointerMove={onTrackMove}
        onKeyDown={onKey}
        onDoubleClick={() => defaultValue !== undefined && onChange(defaultValue)}
      >
        <span className={styles.ticks} />
        <span className={styles.fill} style={{ left: `${fillLeft}%`, width: `${fillWidth}%` }} />
        {bipolar ? <span className={styles.zero} style={{ left: `${zeroPct}%` }} /> : null}
        <span className={styles.needle} style={{ transform: `translateX(${pct}cqw)` }} />
      </div>
      <label className={styles.readout}>
        <span className={styles.srOnly}>{label} value</span>
        <input
          inputMode="decimal"
          value={shown}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitDraft();
              e.currentTarget.blur();
            }
            if (e.key === 'Escape') {
              setDraft(null);
              e.currentTarget.blur();
            }
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              onChange(clampQ(value + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)));
            }
          }}
        />
        {unit ? <span className={styles.unit}>{unit}</span> : null}
      </label>
    </div>
  );
}
