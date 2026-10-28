import { useEffect } from 'react';
import { useStore } from '../state/store';
import { GENERATOR_ORDER } from '../generators';
import { bridge } from '../scene/bridge';
import { bool } from '../state/params';
import { exportPng } from './ExportPanel';
import { toast } from './toast';

export const SHORTCUTS: [string, string][] = [
  ['Space', 'New random seed'],
  ['← →', 'Previous / next seed'],
  ['S', 'Shuffle unlocked settings'],
  ['1 – 9, 0', 'Switch shape generator'],
  ['F', 'Frame the composition'],
  ['T', 'Turntable on / off'],
  ['G', 'Guides: thirds, title-safe area, logo clear space'],
  ['L', 'Move logo: drag to move it, rings to turn it (Esc to finish)'],
  ['I', 'Interact: try the scene as a website visitor will (Esc to stop)'],
  ['P', 'Pin frame to contact sheet'],
  ['E', 'Save 4K PNG'],
  ['H', 'Hide / show panels'],
  ['⌘Z  ⇧⌘Z', 'Undo / redo'],
];

export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const s = useStore.getState();
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        s.redo();
        return;
      }
      if (mod || e.altKey) return;
      // Sliders and radio groups use arrows themselves.
      const onWidget = el?.closest('[role="slider"], [role="radiogroup"], [role="tablist"], button');
      switch (e.key) {
        case ' ':
          if (el?.closest('button')) return;
          e.preventDefault();
          s.newSeed();
          break;
        case 'ArrowLeft':
          if (onWidget) return;
          s.stepSeed(-1);
          break;
        case 'ArrowRight':
          if (onWidget) return;
          s.stepSeed(1);
          break;
        case 's':
        case 'S':
          s.shuffle();
          break;
        case 'f':
        case 'F':
          bridge.frame();
          break;
        case 't':
        case 'T':
          s.setParam('view', 'turntable', !bool(s.doc.view, 'turntable'));
          break;
        case 'p':
        case 'P':
          s.pin();
          break;
        case 'h':
        case 'H':
          s.setUiHidden(!s.uiHidden);
          break;
        case 'e':
        case 'E':
          exportPng(3840).catch((err) => toast(err instanceof Error ? err.message : String(err), 'error'));
          break;
        case 'Escape':
          if (s.uiHidden) s.setUiHidden(false);
          break;
        default:
          // 1–9, then 0 for the tenth.
          if (/^[0-9]$/.test(e.key)) {
            const id = GENERATOR_ORDER[e.key === '0' ? 9 : Number(e.key) - 1];
            if (id) s.setGenerator(id);
          }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
