import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/app.css';
import './styles/tokens.css';
import { useStore, lookDoc } from './state/store';
import { defaultDoc, mergeDoc } from './state/doc';
import { bridge } from './scene/bridge';
import { LOOKS } from './state/looks';
import { usePlayhead } from './state/playhead';

if (import.meta.env.DEV) {
  // Lets automated visual checks drive the document. Stripped from production builds.
  (window as unknown as Record<string, unknown>).__formscape = {
    useStore,
    lookDoc,
    mergeDoc,
    defaultDoc,
    bridge,
    looks: LOOKS,
    usePlayhead,
    renderLoopVideo: (opts: Parameters<typeof import('./scene/loopVideo').renderLoopVideo>[0]) => import('./scene/loopVideo').then((m) => m.renderLoopVideo(opts)),
  };
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
