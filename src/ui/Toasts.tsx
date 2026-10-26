import { useToasts } from './toast';
import styles from './panels.module.css';

export function Toasts() {
  const toasts = useToasts((s) => s.toasts);
  return (
    <div className={styles.toasts} role="status" aria-live="polite">
      {toasts.map((t) => (
        <p key={t.id} className={styles.toast} data-tone={t.tone}>
          {t.message}
        </p>
      ))}
    </div>
  );
}
