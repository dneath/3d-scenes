import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  // Relative asset URLs so the build works from any folder or as a single-file artifact.
  base: './',
  build: {
    outDir: mode === 'artifact' ? 'dist-artifact' : 'dist',
    chunkSizeWarningLimit: 4000,
    // The single-file artifact inlines everything; the website keeps look previews as cached files that load lazily.
    assetsInlineLimit: (file: string) => (mode === 'artifact' ? true : file.includes('/assets/looks/') ? false : undefined),
    rollupOptions:
      mode === 'artifact'
        ? { output: { inlineDynamicImports: true, entryFileNames: 'app.js', assetFileNames: '[name][extname]' } }
        : undefined,
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
}));
