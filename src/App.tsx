import { useStore } from './state/store';
import { Viewport } from './scene/Viewport';
import { LeftRail } from './ui/LeftRail';
import { RightRail } from './ui/RightRail';
import { TopBar } from './ui/TopBar';
import { Toasts } from './ui/Toasts';
import { useShortcuts } from './ui/Shortcuts';
import { IconEye } from './ui/icons';
import styles from './ui/panels.module.css';

export function App() {
  useShortcuts();
  const hidden = useStore((s) => s.uiHidden);
  const setUiHidden = useStore((s) => s.setUiHidden);
  return (
    <div className={styles.app} data-hidden={hidden || undefined}>
      <TopBar />
      <LeftRail />
      <Viewport />
      <RightRail />
      {hidden ? (
        <button type="button" className={`${styles.secondary} ${styles.showUi}`} onClick={() => setUiHidden(false)}>
          <IconEye /> Show panels
        </button>
      ) : null}
      <Toasts />
    </div>
  );
}
