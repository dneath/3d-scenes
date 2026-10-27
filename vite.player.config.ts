// Builds the web embed's player (src/embed/player.tsx) into one self-contained
// ES module, embed-dist/formscape-scene.js, which the app packs into web embed
// exports. It bundles the same scene code as the app, so embeds render what
// the editor renders.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  publicDir: false,
  build: {
    outDir: 'embed-dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 4000,
    lib: { entry: 'src/embed/player.tsx', formats: ['es'], fileName: () => 'formscape-scene.js' },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
