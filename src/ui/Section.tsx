// A collapsible panel section in the Toolcraft layout. The lock keeps its
// settings when Shuffle runs; reset returns its controls to their defaults.
// Children are control rows (see Row) laid out by the kit's ControlList.
import { useState, type ReactNode } from 'react';
import { ArrowCounterClockwiseIcon, LockSimpleIcon, LockSimpleOpenIcon } from '@phosphor-icons/react';
import { ControlItem, ControlList, ControlSection, ControlSectionHeader, PanelIconButton, PanelTitle } from '../toolcraft/ui';
import { useStore } from '../state/store';
import { LOCK_LABELS, type LockKey } from '../state/shuffle';

export function Section({
  title,
  lock,
  onReset,
  defaultOpen = true,
  description,
  children,
}: {
  title: string;
  lock?: LockKey;
  onReset?: () => void;
  defaultOpen?: boolean;
  description?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const locked = useStore((s) => (lock ? s.locks[lock] : false));
  const toggleLock = useStore((s) => s.toggleLock);
  const actions =
    lock || onReset ? (
      <>
        {lock ? (
          <PanelIconButton
            label={locked ? `Unlock ${LOCK_LABELS[lock].toLowerCase()} (Shuffle leaves it alone while locked)` : `Lock ${LOCK_LABELS[lock].toLowerCase()} so Shuffle leaves it alone`}
            onClick={() => toggleLock(lock)}
          >
            {locked ? <LockSimpleIcon weight="fill" className="text-[color:var(--tungsten)] !opacity-100" /> : <LockSimpleOpenIcon />}
          </PanelIconButton>
        ) : null}
        {onReset ? (
          <PanelIconButton label={`Reset ${title.toLowerCase()} to defaults`} onClick={onReset} spinOnClick>
            <ArrowCounterClockwiseIcon />
          </PanelIconButton>
        ) : null}
      </>
    ) : undefined;
  return (
    <ControlSection className="gap-0 py-0" data-locked={locked || undefined}>
      <ControlSectionHeader collapsible collapsed={!open} onCollapsedChange={(c) => setOpen(!c)} action={actions} description={description}>
        <PanelTitle>{title}</PanelTitle>
      </ControlSectionHeader>
      {open ? <ControlList className="pt-1.5 pb-5">{children}</ControlList> : null}
    </ControlSection>
  );
}

/** One control row inside a Section, with the kit's side padding. */
export function Row({ children }: { children: ReactNode }) {
  return <ControlItem>{children}</ControlItem>;
}

/** Secondary text under a control: what a setting does or what a file will contain. */
export function Note({ children, tone }: { children: ReactNode; tone?: 'error' }) {
  return (
    <ControlItem>
      <p
        className={
          tone === 'error'
            ? 'm-0 text-xs text-[color:var(--destructive)]'
            : 'm-0 text-xs text-[color:color-mix(in_oklab,var(--foreground)_68%,transparent)]'
        }
        role={tone === 'error' ? 'alert' : undefined}
      >
        {children}
      </p>
    </ControlItem>
  );
}
