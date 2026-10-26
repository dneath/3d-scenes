import { create } from 'zustand';

export type Toast = { id: number; message: string; tone: 'info' | 'error' };

export const useToasts = create<{ toasts: Toast[] }>(() => ({ toasts: [] }));

let id = 1;

export function toast(message: string, tone: Toast['tone'] = 'info') {
  const t = { id: id++, message, tone };
  useToasts.setState((s) => ({ toasts: [...s.toasts.slice(-2), t] }));
  setTimeout(() => useToasts.setState((s) => ({ toasts: s.toasts.filter((x) => x.id !== t.id) })), tone === 'error' ? 7000 : 3200);
}
