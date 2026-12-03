import { defineConfig } from 'vite';

// Kernels live in src/app/kernels/<id>/kernel.mjs and run in a module worker (src/app/stations/kernel-worker.ts),
// which lazy-loads them: ES format. Nothing is read from outside web/.
export default defineConfig({
  worker: { format: 'es' },
});
