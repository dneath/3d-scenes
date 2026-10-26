// Gradient bar with draggable stops. Click empty bar to add a stop; select
// a stop to change its color or position; Delete removes it.
import { useRef, useState, type PointerEvent } from 'react';
import { useStore } from '../../state/store';
import { rgbToHex, sampleStops, type GradientStop } from '../../lib/color';
import { ColorField } from './Fields';
import { Slider } from './Slider';
import styles from './controls.module.css';

export function GradientEditor({ label = 'Stops' }: { label?: string }) {
  const stops = useStore((s) => s.doc.stops);
  const edit = useStore((s) => s.edit);
  const [selected, setSelected] = useState(0);
  const bar = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const set = (next: GradientStop[]) => edit((d) => ({ ...d, stops: next }));
  const sel = Math.min(selected, stops.length - 1);

  const css = [...stops]
    .sort((a, b) => a.pos - b.pos)
    .map((s) => `${s.color} ${(s.pos * 100).toFixed(1)}%`)
    .join(', ');

  const posFromX = (x: number) => {
    const r = bar.current?.getBoundingClientRect();
    if (!r) return 0;
    return Math.min(1, Math.max(0, (x - r.left) / r.width));
  };

  const onBarDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || stops.length >= 8) return;
    const pos = posFromX(e.clientX);
    const color = rgbToHex(sampleStops(stops, pos));
    const next = [...stops, { color, pos }];
    set(next);
    setSelected(next.length - 1);
  };

  const onStopDown = (i: number) => (e: PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setSelected(i);
    dragging.current = i;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onStopMove = (i: number) => (e: PointerEvent<HTMLButtonElement>) => {
    if (dragging.current !== i || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const pos = posFromX(e.clientX);
    set(stops.map((s, j) => (j === i ? { ...s, pos } : s)));
  };

  const current = stops[sel];

  return (
    <div className={styles.gradient}>
      <span className={styles.fieldLabel}>{label}</span>
      <div ref={bar} className={styles.gradientBar} style={{ background: `linear-gradient(to right, ${css})` }} onPointerDown={onBarDown} title="Click to add a stop">
        {stops.map((s, i) => (
          <button
            key={i}
            type="button"
            className={styles.stop}
            aria-label={`Stop ${i + 1}, ${s.color} at ${Math.round(s.pos * 100)}%`}
            aria-pressed={i === sel}
            style={{ left: `${s.pos * 100}%`, background: s.color }}
            onPointerDown={onStopDown(i)}
            onPointerMove={onStopMove(i)}
            onPointerUp={() => (dragging.current = null)}
            onKeyDown={(e) => {
              if ((e.key === 'Delete' || e.key === 'Backspace') && stops.length > 2) {
                set(stops.filter((_, j) => j !== i));
                setSelected(0);
              }
              if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                e.preventDefault();
                const d = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.1 : 0.01);
                set(stops.map((x, j) => (j === i ? { ...x, pos: Math.min(1, Math.max(0, x.pos + d)) } : x)));
              }
            }}
          />
        ))}
      </div>
      {current ? (
        <div className={styles.stopEditor}>
          <ColorField label={`Stop ${sel + 1}`} value={current.color} onChange={(c) => set(stops.map((s, j) => (j === sel ? { ...s, color: c } : s)))} />
          <Slider
            label="Position"
            value={current.pos * 100}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => set(stops.map((s, j) => (j === sel ? { ...s, pos: v / 100 } : s)))}
          />
          {stops.length > 2 ? (
            <button
              type="button"
              className={styles.textButton}
              onClick={() => {
                set(stops.filter((_, j) => j !== sel));
                setSelected(0);
              }}
            >
              Remove stop {sel + 1}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
