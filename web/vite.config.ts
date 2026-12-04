import { defineConfig } from 'vite';

// Kernels live in src/app/kernels/<id>/kernel.mjs and run in a module worker (src/app/stations/kernel-worker.ts),
// which lazy-loads them: ES format. Nothing is read from outside web/.
export default defineConfig({
  worker: { format: 'es' },
  // Compile the app and its kernels when the dev server starts, not on the first visit to each station:
  // the e2e suite opens many stations at once, and on-demand compiles made its first assertions time out.
  server: { warmup: { clientFiles: ['./src/main.tsx', './src/app/**/*.{ts,tsx,mjs}'] } },
});
