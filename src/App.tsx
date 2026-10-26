// Layout: the stage between two docked Toolcraft panels, under a slim top bar.
// Hiding the panels (H) gives the stage the whole window.
import { EyeIcon } from '@phosphor-icons/react';
import { Button } from './toolcraft/ui';
import { useStore } from './state/store';
import { Viewport } from './scene/Viewport';
import { LeftRail } from './ui/LeftRail';
import { RightRail } from './ui/RightRail';
import { TopBar } from './ui/TopBar';
import { Toasts } from './ui/Toasts';
import { useShortcuts } from './ui/Shortcuts';

export function App() {
  useShortcuts();
  const hidden = useStore((s) => s.uiHidden);
  const setUiHidden = useStore((s) => s.setUiHidden);
  return (
    <div
      className="seedform-app grid h-dvh grid-cols-[300px_minmax(0,1fr)_340px] grid-rows-[44px_minmax(0,1fr)] gap-2 p-2 data-[hidden]:grid-cols-[minmax(0,1fr)] data-[hidden]:grid-rows-[minmax(0,1fr)] data-[hidden]:p-0 max-[900px]:h-auto max-[900px]:min-h-dvh max-[900px]:grid-cols-[minmax(0,1fr)] max-[900px]:grid-rows-none"
      data-hidden={hidden || undefined}
    >
      {hidden ? null : <TopBar className="col-span-3 max-[900px]:col-span-1" />}
      {hidden ? null : <LeftRail className="max-[900px]:order-3" />}
      <Viewport />
      {hidden ? null : <RightRail className="max-[900px]:order-2" />}
      {hidden ? (
        <Button type="button" variant="outline" className="fixed top-3 right-3 z-10 bg-[color:var(--popover)]" onClick={() => setUiHidden(false)}>
          <EyeIcon /> Show panels
        </Button>
      ) : null}
      <Toasts />
    </div>
  );
}
