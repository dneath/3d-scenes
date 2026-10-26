import { useState } from 'react';
import { useStore } from '../state/store';
import { LOCK_LABELS, type LockKey } from '../state/shuffle';
import { IconEye, IconKeyboard, IconRedo, IconShuffle, IconUndo, IconDownload } from './icons';
import { SHORTCUTS } from './Shortcuts';
import { exportPng } from './ExportPanel';
import { toast } from './toast';
import styles from './panels.module.css';

export function TopBar() {
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const shuffle = useStore((s) => s.shuffle);
  const locks = useStore((s) => s.locks);
  const setUiHidden = useStore((s) => s.setUiHidden);
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = (Object.keys(locks) as LockKey[]).filter((k) => locks[k]);

  return (
    <header className={styles.topbar}>
      <div className={styles.brand}>
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <circle cx="9" cy="9" r="7.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M4.5 11.5c2.5-5 6.5-6 9-5" fill="none" stroke="var(--tungsten)" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <span>Seedform</span>
      </div>
      <div className={styles.history}>
        <button type="button" className={styles.iconButton} onClick={undo} disabled={!canUndo} title="Undo (⌘Z)">
          <IconUndo />
          <span className={styles.srOnly}>Undo</span>
        </button>
        <button type="button" className={styles.iconButton} onClick={redo} disabled={!canRedo} title="Redo (⇧⌘Z)">
          <IconRedo />
          <span className={styles.srOnly}>Redo</span>
        </button>
      </div>
      <div className={styles.topActions}>
        <button
          type="button"
          className={styles.shuffle}
          onClick={shuffle}
          title={locked.length ? `Shuffle everything except ${locked.map((k) => LOCK_LABELS[k].toLowerCase()).join(', ')} (S)` : 'Shuffle every unlocked setting (S)'}
        >
          <IconShuffle />
          <span>Shuffle</span>
          {locked.length ? <span className={styles.lockCount}>{locked.length} locked</span> : null}
        </button>
        <button
          type="button"
          className={styles.secondary}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await exportPng(3840);
            } catch (err) {
              toast(err instanceof Error ? err.message : String(err), 'error');
            } finally {
              setBusy(false);
            }
          }}
          title="Save a 4K PNG (E)"
        >
          <IconDownload /> <span className={styles.hideNarrow}>{busy ? 'Rendering…' : '4K PNG'}</span>
        </button>
        <div className={styles.popoverAnchor}>
          <button type="button" className={styles.iconButton} aria-expanded={help} onClick={() => setHelp((h) => !h)} title="Keyboard shortcuts (?)">
            <IconKeyboard />
            <span className={styles.srOnly}>Keyboard shortcuts</span>
          </button>
          {help ? (
            <div className={styles.popover} role="dialog" aria-label="Keyboard shortcuts">
              <dl>
                {SHORTCUTS.map(([k, d]) => (
                  <div key={k}>
                    <dt>
                      <kbd>{k}</kbd>
                    </dt>
                    <dd>{d}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
        </div>
        <button type="button" className={styles.iconButton} onClick={() => setUiHidden(true)} title="Hide panels (H)">
          <IconEye />
          <span className={styles.srOnly}>Hide panels</span>
        </button>
      </div>
    </header>
  );
}
