/**
 * The lecture kernels (spikes/<id>/kernel.mjs), each a lazy chunk. Kept apart from the station code so the scene can
 * tell which stations are live without loading the station UI, which loads only when a station opens.
 */
export const sources = import.meta.glob('../../../*/kernel.mjs');
export const keyFor = (kernel: string) => `../../../${kernel}/kernel.mjs`;
export const kernelAvailable = (kernel: string) => keyFor(kernel) in sources;
