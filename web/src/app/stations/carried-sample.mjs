import { replayDraw } from '../kernels/lecture-sampling-goodness-of-fit/kernel.mjs';
import { mean, median, variance, tMeanInterval, chiSquareVarianceInterval } from '../kernels/lecture-estimation-intervals/kernel.mjs';
import { meanTest } from '../kernels/lecture-hypothesis-tests/kernel.mjs';

export { decodeDescriptor, encodeDescriptor } from './carried-descriptor.mjs';
import { encodeDescriptor } from './carried-descriptor.mjs';
export function replaySample(d) { return replayDraw(JSON.parse(encodeDescriptor(d))); }
export function sampleEstimates(x) { return { n: x.length, mean: mean(x), median: median(x), varianceN: variance(x, 'n'), varianceN1: variance(x, 'n-1') }; }
export function sampleInterval(x, gamma, target = 'mean') { return target === 'variance' ? chiSquareVarianceInterval(x, gamma) : tMeanInterval(x, gamma); }
export function sampleTest(x, { a0, alpha, tail, sigma }) { return sigma == null && variance(x, 'n-1') === 0 ? null : meanTest(x, a0, alpha, typeof tail === 'number' ? (['two', 'right', 'left'][tail] ?? 'two') : tail, sigma); }
