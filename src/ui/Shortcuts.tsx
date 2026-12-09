import { useEffect } from 'react';
import { useStore } from '../state/store';
import { GENERATOR_ORDER } from '../generators';
import { bridge } from '../scene/bridge';
import { bool } from '../state/params';
import { exportPng } from './ExportPanel';
import { toast } from './toast';
import { usePlayhead } from '../state/playhead';
import { copySelected, deleteSelected, jumpToKey, keyCamera, pasteAtPlayhead, seek, selectAll, selectedKeys, stepFrames, togglePlay, toggleTimeline } from './timelineActions';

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
  ['K', 'Timeline: animate the camera, model and lights'],
  ['Space', 'Timeline open: play / pause'],
  ['← →', 'Timeline open: step a frame (Shift: jump between keys)'],
  ['Home  End', 'Timeline open: go to the start / end'],
  ['C', 'Timeline open: key the camera at the playhead'],
  ['Delete', 'Timeline open: delete the selected keys'],
  ['⌘A  ⌘C  ⌘V', 'Timeline open: select all keys, copy, paste at the playhead'],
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
      if (timelineKey(e, el)) return;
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

/**
 * Keys that belong to the timeline: K opens and closes it; while it is open, Space plays, the arrows step frames (with
 * Shift, from key to key), Home and End go to the ends, C keys the camera, Delete removes the selected keys, and
 * ⌘A, ⌘C and ⌘V select, copy and paste keys. Returns true when the key was used.
 */
function timelineKey(e: KeyboardEvent, el: HTMLElement | null): boolean {
  const mod = e.metaKey || e.ctrlKey;
  if (!mod && !e.altKey && (e.key === 'k' || e.key === 'K')) {
    toggleTimeline();
    return true;
  }
  const ph = usePlayhead.getState();
  if (!ph.open) return false;
  // Inside the timeline, Space plays even on its buttons; elsewhere a focused control keeps Space for itself.
  const inTimeline = !!el?.closest('[aria-label="Timeline"]');
  const onControl = !!el?.closest('button, [role="switch"], [role="slider"], [role="radio"], [role="tab"], [role="menuitem"], a');
  if (mod) {
    const k = e.key.toLowerCase();
    if (window.getSelection()?.toString()) return false;
    if (k === 'a' && (inTimeline || !onControl)) {
      e.preventDefault();
      selectAll();
      return true;
    }
    if (k === 'c' && selectedKeys().length) {
      e.preventDefault();
      copySelected();
      return true;
    }
    if (k === 'v' && pasteAtPlayhead()) {
      e.preventDefault();
      return true;
    }
    return false;
  }
  if (e.altKey) return false;
  switch (e.key) {
    case ' ':
      if (onControl && !inTimeline) return false;
      e.preventDefault();
      togglePlay();
      return true;
    case 'ArrowLeft':
    case 'ArrowRight': {
      if (onControl && !inTimeline) return false;
      if (el?.closest('[role="slider"], [data-key]')) return false;
      e.preventDefault();
      const dir = e.key === 'ArrowLeft' ? -1 : 1;
      if (e.shiftKey) jumpToKey(dir);
      else stepFrames(dir);
      return true;
    }
    case 'Home':
    case 'End':
      if (onControl && !inTimeline) return false;
      e.preventDefault();
      ph.setPlaying(false);
      seek(e.key === 'Home' ? 0 : Infinity);
      return true;
    case 'c':
    case 'C':
      keyCamera();
      return true;
    case 'Delete':
    case 'Backspace':
      if (!deleteSelected()) return false;
      e.preventDefault();
      return true;
    case 'Escape':
      if (!ph.selected.length) return false;
      ph.select([]);
      return true;
  }
  return false;
}
