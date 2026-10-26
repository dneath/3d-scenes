// Top bar: history on the left, the two moves you make most (Shuffle and a
// 4K still) on the right, with shortcuts and hide-panels beside them.
import { useState, type ReactNode } from 'react';
import {
  ArrowArcLeftIcon,
  ArrowArcRightIcon,
  DownloadSimpleIcon,
  EyeSlashIcon,
  KeyboardIcon,
  ShuffleIcon,
} from '@phosphor-icons/react';
import { Button, Popover, PopoverContent, PopoverTrigger, Tooltip, TooltipContent, TooltipTrigger } from '../toolcraft/ui';
import { cn } from '../toolcraft/ui/lib/utils';
import { useStore } from '../state/store';
import { LOCK_LABELS, type LockKey } from '../state/shuffle';
import { SHORTCUTS } from './Shortcuts';
import { exportPng } from './ExportPanel';
import { toast } from './toast';

export function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button type="button" variant="ghost" size="icon" aria-label={label} disabled={disabled} onClick={onClick} />}>{children}</TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

export function TopBar({ className }: { className?: string }) {
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const shuffle = useStore((s) => s.shuffle);
  const locks = useStore((s) => s.locks);
  const setUiHidden = useStore((s) => s.setUiHidden);
  const [busy, setBusy] = useState(false);
  const locked = (Object.keys(locks) as LockKey[]).filter((k) => locks[k]);

  return (
    <header className={cn('flex min-w-0 items-center gap-2 px-1', className)}>
      <div className="flex items-center gap-2 pr-2 pl-2">
        <svg width="20" height="20" viewBox="0 0 18 18" aria-hidden="true">
          <circle cx="9" cy="9" r="7.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M4.5 11.5c2.5-5 6.5-6 9-5" fill="none" stroke="var(--tungsten)" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <span className="text-sm font-semibold tracking-tight">Seedform</span>
      </div>
      <div className="flex items-center gap-0.5">
        <IconButton label="Undo (⌘Z)" onClick={undo} disabled={!canUndo}>
          <ArrowArcLeftIcon />
        </IconButton>
        <IconButton label="Redo (⇧⌘Z)" onClick={redo} disabled={!canRedo}>
          <ArrowArcRightIcon />
        </IconButton>
      </div>
      <div className="ml-auto flex items-center gap-1.5">
        <Button
          type="button"
          onClick={shuffle}
          title={locked.length ? `Shuffle everything except ${locked.map((k) => LOCK_LABELS[k].toLowerCase()).join(', ')} (S)` : 'Shuffle every unlocked setting (S)'}
        >
          <ShuffleIcon weight="bold" /> Shuffle
          {locked.length ? (
            <span className="ml-1 rounded-sm bg-[color:color-mix(in_oklab,var(--primary-foreground)_14%,transparent)] px-1.5 py-px text-2xs font-medium">
              {locked.length} locked
            </span>
          ) : null}
        </Button>
        <Button
          type="button"
          variant="outline"
          loading={busy}
          disabled={busy}
          title="Save a 4K PNG (E)"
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
        >
          <DownloadSimpleIcon /> <span className="max-[1100px]:hidden">4K PNG</span>
        </Button>
        <Popover>
          <Tooltip>
            <TooltipTrigger render={<PopoverTrigger render={<Button type="button" variant="ghost" size="icon" aria-label="Keyboard shortcuts (?)" />} />}>
              <KeyboardIcon />
            </TooltipTrigger>
            <TooltipContent side="bottom">Keyboard shortcuts (?)</TooltipContent>
          </Tooltip>
          <PopoverContent align="end" className="w-80">
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-xs">
              {SHORTCUTS.map(([k, d]) => (
                <div key={k} className="contents">
                  <dt>
                    <kbd className="rounded-sm border border-[color:color-mix(in_oklab,var(--border)_18%,transparent)] px-1.5 py-0.5 font-mono text-2xs whitespace-nowrap">{k}</kbd>
                  </dt>
                  <dd className="m-0 text-[color:color-mix(in_oklab,var(--foreground)_80%,transparent)]">{d}</dd>
                </div>
              ))}
            </dl>
          </PopoverContent>
        </Popover>
        <IconButton label="Hide panels (H)" onClick={() => setUiHidden(true)}>
          <EyeSlashIcon />
        </IconButton>
      </div>
    </header>
  );
}
