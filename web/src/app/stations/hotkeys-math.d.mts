import type { KernelParam } from './kernel-contract';

export function sizeScale(param: Pick<KernelParam, 'min' | 'max' | 'step'>): number[];
export function stepOnScale(param: Pick<KernelParam, 'min' | 'max' | 'step'>, value: number, dir: 1 | -1): number;
export function ownsKey(el: unknown, key: string): boolean;
export function inLab(target: unknown, root: { contains(node: unknown): boolean } | null | undefined): boolean;
