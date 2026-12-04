import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// #332: the scientist portraits are product assets in web/public/portraits (area web), not spike files.
// The spike serves them at the same URL as before, <base>portraits/<slug>.txt, in dev and in the build.
const portraitsDir = fileURLToPath(new URL('../../web/public/portraits/', import.meta.url));

function webPortraits() {
  return {
    name: 'web-portraits',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        const base = server.config.base;
        const m = path.startsWith(base) && /^portraits\/([a-z0-9-]+\.txt)$/.exec(path.slice(base.length));
        if (!m) return next();
        try {
          const body = readFileSync(portraitsDir + m[1]);
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(body);
        } catch {
          res.statusCode = 404;
          res.end('Not found');
        }
      });
    },
    generateBundle() {
      for (const name of readdirSync(portraitsDir)) {
        if (!name.endsWith('.txt')) continue;
        this.emitFile({ type: 'asset', fileName: `portraits/${name}`, source: readFileSync(portraitsDir + name) });
      }
    },
  };
}

// Lecture kernels live in sibling spikes (spikes/<id>/kernel.mjs); the dev server may read them.
// Kernels run in a module worker (src/stations/kernel-worker.ts), which lazy-loads them: ES format.
export default defineConfig({
  plugins: [webPortraits()],
  server: { fs: { allow: ['..'] } },
  worker: { format: 'es' },
});
