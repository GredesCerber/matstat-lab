/**
 * #290: one demo snapshot, computed from the station's own seeded kernel at seed 2048 (the seed the station opens
 * with), its default parameters and replicate counts capped at DEMO_REPLICATES; the convergence laboratory runs its
 * shared CLT sampler the same way. Used inside the preview worker, and on the main thread only if no worker starts.
 */
import { isKernel } from './kernel-contract';
import { buildSnapshot, demoParams, DEMO_REPLICATES, DEMO_SEED, labSnapshot, type PreviewSnapshot } from './preview-snapshot.mjs';

const sources = import.meta.glob('../kernels/*/kernel.mjs');

export async function computeDemo(station: string, kernel: string): Promise<PreviewSnapshot | null> {
  if (kernel === 'lab:convergence') return labDemo();
  const importer = sources[`../kernels/${kernel}/kernel.mjs`];
  if (!importer) return null;
  const mod = (await importer()) as { default?: unknown };
  const k = mod.default ?? mod;
  if (!isKernel(k)) return null;
  const declared = k.stations?.[station]?.params ?? k.meta.params;
  const params = demoParams(declared, station);
  const texts = Object.fromEntries((k.stations?.[station]?.texts ?? []).map((p) => [p.key, p.default]));
  const result = k.run({ ...params, ...texts }, { seed: DEMO_SEED, station });
  return buildSnapshot({ station, kernel, version: k.meta.version, seed: DEMO_SEED, params, texts, declared, result, provenance: 'demo' });
}

/** The laboratory's model at its defaults: the R sample means at n₂ (the CLT panel), with R capped like a kernel demo. */
async function labDemo(): Promise<PreviewSnapshot | null> {
  const [{ LAB_DEFAULTS, LAB_LAWS, labParams }, { simulateClt }] = await Promise.all([
    import('./convergence-lab-math.mjs'),
    import('../../functional/simulation/clt.mjs'),
  ]);
  const model = labParams({ ...LAB_DEFAULTS, R: Math.min(LAB_DEFAULTS.R, DEMO_REPLICATES) });
  const law = LAB_LAWS[model.law].law;
  const run = await simulateClt({ law, n: model.n2, repetitions: model.R, seed: DEMO_SEED });
  return labSnapshot({ seed: DEMO_SEED, params: { ...model }, means: run.means, mu: law.mean, sigma: Math.sqrt(law.variance), n: model.n2, provenance: 'demo' });
}
