/**
 * The lecture kernels (src/app/kernels/<id>/kernel.mjs), each a lazy chunk. Kept apart from the station code so the scene can
 * tell which stations are live without loading the station UI, which loads only when a station opens.
 */
export const sources = import.meta.glob('../kernels/*/kernel.mjs');
export const keyFor = (kernel: string) => `../kernels/${kernel}/kernel.mjs`;
export const kernelAvailable = (kernel: string) => keyFor(kernel) in sources;
