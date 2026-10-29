// Contact sheet: every seed, shuffle and look you try gets photographed here,
// newest first. Click a frame to go back to it exactly; remove the ones you
// don't want (the × on a frame, or Delete while it's focused), or clear the
// sheet. Each removal can be undone from its message.
import { useRef } from 'react';
import { TrashIcon, XIcon } from '@phosphor-icons/react';
import { toast as sonner } from 'sonner';
import { useStore } from '../state/store';

export function ContactSheet() {
  const sheet = useStore((s) => s.sheet);
  const restore = useStore((s) => s.restoreSheet);
  const list = useRef<HTMLUListElement>(null);
  if (!sheet.length) return null;

  const remove = (id: number) => {
    const { removeSheet, putSheet } = useStore.getState();
    const number = sheet.length - sheet.findIndex((e) => e.id === id);
    const gone = removeSheet(id);
    if (!gone) return;
    sonner(`Removed frame ${String(number).padStart(2, '0')}`, {
      duration: 6000,
      action: { label: 'Undo', onClick: () => putSheet([gone.entry], gone.index) },
    });
  };
  const clear = () => {
    const { clearSheet, putSheet } = useStore.getState();
    const gone = clearSheet();
    sonner(`Cleared ${gone.length} ${gone.length === 1 ? 'frame' : 'frames'} from the contact sheet`, {
      duration: 6000,
      action: { label: 'Undo', onClick: () => putSheet(gone, 0) },
    });
  };
  // Keyboard: after removing a frame, focus lands on its neighbor rather than falling off the strip.
  const removeFocused = (id: number, i: number) => {
    remove(id);
    requestAnimationFrame(() => {
      const frames = list.current?.querySelectorAll<HTMLButtonElement>('[data-frame]');
      if (frames?.length) frames[Math.min(i, frames.length - 1)].focus();
    });
  };

  return (
    <div className="flex min-w-0 items-stretch gap-2 px-4 pt-1 pb-3">
      <button
        type="button"
        onClick={clear}
        title="Clear the contact sheet (you can undo it)"
        className="flex w-12 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-[color:color-mix(in_oklab,var(--border)_18%,transparent)] font-mono text-2xs tracking-wider text-[color:color-mix(in_oklab,var(--foreground)_62%,transparent)] uppercase hover:border-[color:color-mix(in_oklab,var(--link)_60%,transparent)] hover:text-[color:var(--foreground)] focus-visible:outline-2 focus-visible:outline-[color:var(--ring)]"
      >
        <TrashIcon className="size-4" aria-hidden="true" />
        Clear
      </button>
      <ul ref={list} className="m-0 flex min-w-0 list-none gap-2 overflow-x-auto p-0" aria-label="Contact sheet of recent frames">
        {sheet.map((e, i) => {
          const number = String(sheet.length - i).padStart(2, '0');
          return (
            <li key={e.id} className="group relative w-[132px] shrink-0">
              <button
                type="button"
                data-frame=""
                className="flex w-full cursor-pointer flex-col gap-1 rounded-md border border-[color:color-mix(in_oklab,var(--border)_10%,transparent)] bg-[color:var(--card)] p-1 text-left transition-colors hover:border-[color:color-mix(in_oklab,var(--link)_60%,transparent)]"
                onClick={() => restore(e.id)}
                onKeyDown={(ev) => {
                  if (ev.key !== 'Delete' && ev.key !== 'Backspace') return;
                  ev.preventDefault();
                  removeFocused(e.id, i);
                }}
                title={`Restore frame ${number}: ${e.label}, seed ${e.doc.seed}. Delete removes it.`}
              >
                {e.thumb ? (
                  <img src={e.thumb} alt="" draggable={false} className="block aspect-video w-full rounded-sm object-cover" />
                ) : (
                  <span className="block aspect-video w-full rounded-sm bg-[color:var(--muted)]" />
                )}
                <span className="flex min-w-0 items-baseline gap-1.5 px-0.5 font-mono text-2xs text-[color:color-mix(in_oklab,var(--foreground)_70%,transparent)]">
                  <span className="text-[color:var(--ember)]">{number}</span>
                  <span className="min-w-0 flex-1 truncate font-sans">{e.label}</span>
                  <span>{String(e.doc.seed).padStart(6, '0')}</span>
                </span>
              </button>
              <button
                type="button"
                aria-label={`Remove frame ${number}`}
                title={`Remove frame ${number}`}
                onClick={() => remove(e.id)}
                className="absolute top-2 right-2 grid size-6 cursor-pointer place-items-center rounded-full bg-[color:color-mix(in_oklab,var(--background)_78%,transparent)] text-[color:var(--foreground)] opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-[color:var(--background)] focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[color:var(--ring)] [@media(hover:none)]:opacity-100"
              >
                <XIcon className="size-3.5" weight="bold" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
