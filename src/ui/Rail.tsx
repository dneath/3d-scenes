// A docked panel built from the Toolcraft surfaces: an opaque, rounded sheet
// with a fixed header and a body that scrolls with the kit's edge fades.
import type { ReactNode } from 'react';
import { PanelContentSurface, PanelSurface } from '../toolcraft/ui';
import { cn } from '../toolcraft/ui/lib/utils';

export function Rail({ label, header, children, className }: { label: string; header?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={label} className={cn('flex min-h-0 min-w-0 flex-col', className)}>
      <PanelSurface className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg">
        {header ? <div className="shrink-0">{header}</div> : null}
        <PanelContentSurface className="pb-3">{children}</PanelContentSurface>
      </PanelSurface>
    </section>
  );
}
