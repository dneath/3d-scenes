// Short status messages, shown by the kit's Toaster (sonner) at the bottom of the stage.
import { toast as sonner } from 'sonner';

export function toast(message: string, tone: 'info' | 'error' = 'info') {
  if (tone === 'error') sonner.error(message, { duration: 7000 });
  else sonner(message, { duration: 3200 });
}
