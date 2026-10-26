// Contact sheet: every seed, shuffle and look you try gets photographed here,
// newest first. Click a frame to go back to it exactly.
import { useStore } from '../state/store';
import styles from './panels.module.css';

export function ContactSheet() {
  const sheet = useStore((s) => s.sheet);
  const restore = useStore((s) => s.restoreSheet);
  if (!sheet.length) return null;
  return (
    <div className={styles.sheet} role="list" aria-label="Contact sheet of recent frames">
      {sheet.map((e, i) => (
        <button
          key={e.id}
          type="button"
          role="listitem"
          className={styles.frame}
          onClick={() => restore(e.id)}
          title={`Restore frame ${sheet.length - i}: ${e.label}, seed ${e.doc.seed}`}
        >
          {e.thumb ? <img src={e.thumb} alt="" draggable={false} /> : <span className={styles.frameEmpty} />}
          <span className={styles.frameMeta}>
            <span>{String(sheet.length - i).padStart(2, '0')}</span>
            <span>{e.label}</span>
            <span>{String(e.doc.seed).padStart(6, '0')}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
