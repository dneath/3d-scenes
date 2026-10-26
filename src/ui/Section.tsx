// A collapsible rail section. The lock keeps its settings when Shuffle runs;
// reset returns its controls to their defaults.
import { useState, type ReactNode } from 'react';
import { useStore } from '../state/store';
import { LOCK_LABELS, type LockKey } from '../state/shuffle';
import { IconChevron, IconLock, IconReset, IconUnlock } from './icons';
import styles from './panels.module.css';

export function Section({
  title,
  lock,
  onReset,
  defaultOpen = true,
  children,
  aside,
}: {
  title: string;
  lock?: LockKey;
  onReset?: () => void;
  defaultOpen?: boolean;
  children: ReactNode;
  aside?: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const locked = useStore((s) => (lock ? s.locks[lock] : false));
  const toggleLock = useStore((s) => s.toggleLock);
  return (
    <section className={styles.section} data-open={open || undefined}>
      <header className={styles.sectionHead}>
        <button type="button" className={styles.sectionToggle} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <IconChevron className={styles.chevron} />
          <span>{title}</span>
        </button>
        {aside}
        {lock ? (
          <button
            type="button"
            className={styles.iconButton}
            aria-pressed={locked}
            onClick={() => toggleLock(lock)}
            title={locked ? `${LOCK_LABELS[lock]} is locked: Shuffle leaves it alone` : `Lock ${LOCK_LABELS[lock].toLowerCase()} so Shuffle leaves it alone`}
          >
            {locked ? <IconLock /> : <IconUnlock />}
            <span className={styles.srOnly}>{locked ? 'Unlock' : 'Lock'} {LOCK_LABELS[lock]}</span>
          </button>
        ) : null}
        {onReset ? (
          <button type="button" className={styles.iconButton} onClick={onReset} title={`Reset ${title.toLowerCase()} to defaults`}>
            <IconReset />
            <span className={styles.srOnly}>Reset {title}</span>
          </button>
        ) : null}
      </header>
      {open ? <div className={styles.sectionBody}>{children}</div> : null}
    </section>
  );
}
