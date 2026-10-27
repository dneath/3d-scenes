import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/app.css';
import './styles/tokens.css';
import { useStore, lookDoc } from './state/store';
import { mergeDoc } from './state/doc';
import { bridge } from './scene/bridge';
import { renderLoopVideo } from './scene/loopVideo';

if (import.meta.env.DEV) {
  // Lets automated visual checks drive the document. Stripped from production builds.
  (window as unknown as Record<string, unknown>).__seedform = { useStore, lookDoc, mergeDoc, bridge, renderLoopVideo };
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
