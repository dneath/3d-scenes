// Contact sheet: every seed, shuffle and look you try gets photographed here,
// newest first. Click a frame to go back to it exactly.
import { useStore } from '../state/store';

export function ContactSheet() {
  const sheet = useStore((s) => s.sheet);
  const restore = useStore((s) => s.restoreSheet);
  if (!sheet.length) return null;
  return (
    <div className="flex gap-2 overflow-x-auto px-4 pt-1 pb-3" role="list" aria-label="Contact sheet of recent frames">
      {sheet.map((e, i) => (
        <button
          key={e.id}
          type="button"
          role="listitem"
          className="group flex w-[132px] shrink-0 cursor-pointer flex-col gap-1 rounded-md border border-[color:color-mix(in_oklab,var(--border)_10%,transparent)] bg-[color:var(--card)] p-1 text-left transition-colors hover:border-[color:color-mix(in_oklab,var(--link)_60%,transparent)]"
          onClick={() => restore(e.id)}
          title={`Restore frame ${sheet.length - i}: ${e.label}, seed ${e.doc.seed}`}
        >
          {e.thumb ? (
            <img src={e.thumb} alt="" draggable={false} className="block aspect-video w-full rounded-sm object-cover" />
          ) : (
            <span className="block aspect-video w-full rounded-sm bg-[color:var(--muted)]" />
          )}
          <span className="flex min-w-0 items-baseline gap-1.5 px-0.5 font-mono text-2xs text-[color:color-mix(in_oklab,var(--foreground)_70%,transparent)]">
            <span className="text-[color:var(--tungsten)]">{String(sheet.length - i).padStart(2, '0')}</span>
            <span className="min-w-0 flex-1 truncate font-sans">{e.label}</span>
            <span>{String(e.doc.seed).padStart(6, '0')}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
